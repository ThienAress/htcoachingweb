import type { PracticeCenter as Center, PracticeEmailRequest, PracticeScenario } from "@htcoaching/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import CircleCheck from "lucide-react-native/icons/circle-check";
import Circle from "lucide-react-native/icons/circle";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { size, type, useTheme } from "../theme";
import { ReadStatus } from "../ui/Catalog";
import { Action, Notice, Page } from "../ui/controls";
import { dateTime } from "../ui/dates";
import { Header, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import { useClientRead } from "./clientQueries";

const names: Record<PracticeScenario, [title: string, hint: string]> = {
  order: ["Gói tập được duyệt", "Email xác nhận khi gói tập bắt đầu."],
  checkin: ["Check-in buổi tập", "Email ghi nhận buổi tập và số buổi còn lại."],
  journey: ["Cả hai email", "Nhận lần lượt hai email ở trên."],
};
const failed = (error: unknown, code: string) => error instanceof ApiError && error.code === code;

function Option({ title, hint, note, selected, disabled, divider, onPress }: {
  title: string; hint: string; note: string; selected: boolean; disabled: boolean; divider: boolean; onPress: () => void;
}) {
  const c = useTheme();
  const Mark = selected ? CircleCheck : Circle;
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={title} accessibilityHint={hint + " " + note + "."} disabled={disabled}
      accessibilityState={{ checked: selected, disabled }} onPress={onPress}
      style={({ pressed }) => [styles.option, divider && { borderTopWidth: 1, borderColor: c.border }, (pressed || disabled) && { opacity: 0.7 }]}>
      <Mark size={24} color={selected ? c.primary : c.secondary} />
      <View style={{ flex: 1 }}>
        <Text style={[type.label, { color: c.text }]}>{title}</Text>
        <Text style={[type.small, { color: c.secondary }]}>{hint}</Text>
      </View>
      <Text style={[type.small, { color: c.secondary }]}>{note}</Text>
    </Pressable>
  );
}

/** HLV gửi thử email của khách cho chính mình, như Trung tâm thực hành trên web. */
export function PracticeCenter() {
  const c = useTheme();
  const { session: { practiceCenter }, profile } = useMember();
  const client = useQueryClient();
  const offline = useOffline();
  const query = useClientRead(["practice-center"], practiceCenter.read);
  const { data } = query;
  const [scenario, setScenario] = useState<PracticeScenario>("order");
  // Giữ mã của lần gửi chưa trọn: gửi lại thì máy chủ chỉ bù email còn thiếu, không trừ lượt hai lần.
  const [unfinished, setUnfinished] = useState<PracticeEmailRequest & { missing?: number }>();
  const sending = useRef(false);
  const send = useMutation({
    mutationFn: practiceCenter.send,
    networkMode: "always", retry: false,
    onMutate: ({ scenario, requestId }) => setUnfinished(old => old?.requestId === requestId ? old : { scenario, requestId }),
    onSuccess: ({ quota }) => {
      setUnfinished(undefined);
      client.setQueryData<Center>(["coach-clients", profile.id, "practice-center"], old => old && { ...old, quota });
    },
    onError: (error, input) => {
      if (failed(error, "PRACTICE_REFUND_UNCONFIRMED") || failed(error, "PRACTICE_REQUEST_ID_CONFLICT")) setUnfinished(undefined);
      if (failed(error, "PRACTICE_EMAIL_PARTIAL_DELIVERY")) setUnfinished({ ...input, missing: 1 });
      // Lượt còn lại do máy chủ tính, kể cả khi gửi lỗi và đã hoàn lượt.
      void query.refetch();
    },
    onSettled: () => { sending.current = false; },
  });
  const cost = (key: PracticeScenario) => unfinished?.scenario === key && unfinished.missing
    || data?.scenarios.find(item => item.key === key)?.cost || 1;
  const remaining = data?.quota.remaining ?? 0;
  const again = unfinished?.scenario === scenario && !!send.error;
  // Mất phản hồi giữa chừng thì chưa rõ đã gửi chưa. Cho gửi lại cùng mã để biết kết quả, kể cả khi đã hết lượt.
  const unsure = again && send.error instanceof ApiError && send.error.status === 0;
  const short = !unsure && cost(scenario) > remaining;

  function submit() {
    // Hai lần chạm sát nhau tới trước khi nút kịp khóa sẽ thành hai mã, tức hai email và hai lượt.
    if (sending.current) return;
    sending.current = true;
    const requestId = unfinished?.scenario === scenario ? unfinished.requestId : randomUUID();
    send.mutate({ scenario, requestId });
  }

  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); }}>
      <Header title="Trung tâm thực hành" />
      <View style={styles.body}>
        <ReadStatus query={query} loading="Đang tải Trung tâm thực hành…" />
        {data && (
          <>
            <Text style={[type.body, { color: c.secondary }]}>
              Gửi thử cho chính bạn những email khách sẽ nhận. Không tạo gói tập hay buổi check-in thật.
            </Text>
            <Sheet flat style={styles.options}>
              <View accessibilityRole="radiogroup" accessibilityLabel="Email muốn gửi thử">
                {data.scenarios.map(({ key }, index) => (
                  <Option key={key} title={names[key][0]} hint={names[key][1]} note={cost(key) + " lượt"} divider={index > 0}
                    selected={scenario === key} disabled={send.isPending} onPress={() => { send.reset(); setScenario(key); }} />
                ))}
              </View>
            </Sheet>
            <Sheet flat style={styles.info}>
              <Text style={[type.small, { color: c.secondary }]}>Gửi tới</Text>
              <Text style={[type.label, { color: c.text }]}>{data.recipient}</Text>
              <Text style={[type.small, { color: c.secondary, marginTop: 12 }]}>Lượt gửi trong 24 giờ</Text>
              <Text style={[type.label, { color: c.text }]}>{"Còn " + remaining + " trên " + data.quota.limit + " lượt"}</Text>
              {!!data.quota.resetAt && (
                <Text style={[type.small, { color: c.secondary }]}>{"Có thêm lượt lúc " + dateTime.format(new Date(data.quota.resetAt)) + "."}</Text>
              )}
            </Sheet>
            {offline && <Notice tone="offline">Đang mất mạng. Hãy kết nối lại để gửi email.</Notice>}
            {!!send.error && <Notice>{userMessage(send.error)}</Notice>}
            {send.isSuccess && <Notice success>{"Đã gửi tới " + data.recipient + ". Email có nhãn [MÔ PHỎNG] ở tiêu đề."}</Notice>}
            {short && !send.isPending && !send.isSuccess && !failed(send.error, "PRACTICE_EMAIL_QUOTA_EXCEEDED") && (
              <Text accessibilityRole="alert" style={[type.small, { color: c.secondary }]}>
                {remaining ? "Bạn không còn đủ lượt cho lựa chọn này." : "Bạn đã dùng hết lượt gửi trong 24 giờ."}
              </Text>
            )}
            <Action tone="primary" label={again ? "Gửi lại" : "Gửi email thử"} busy={send.isPending}
              disabled={offline || short || send.isPending} onPress={submit} />
          </>
        )}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  body: { gap: 20, paddingHorizontal: 20 },
  options: { paddingVertical: 4, paddingHorizontal: 0 },
  option: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: size.touch, marginHorizontal: 20, paddingVertical: 14 },
  info: { gap: 4, padding: 20 },
});
