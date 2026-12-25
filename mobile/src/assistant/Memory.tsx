import type { AiMemory, AiMemoryEntry, AiMemoryKind, AiMemoryValue } from "@htcoaching/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Share from "lucide-react-native/icons/share";
import Trash from "lucide-react-native/icons/trash-2";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { ConfirmSheet } from "../coach/ConfirmSheet";
import { size, type, useTheme } from "../theme";
import { ReadStatus } from "../ui/Catalog";
import { Action, Notice, Page } from "../ui/controls";
import { Chip, Toggle } from "../ui/Inputs";
import { Header, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import { shareMemory } from "./memoryCopy";

type Field = { kind: AiMemoryKind; title: string; options: readonly (readonly [AiMemoryValue, string])[] };
const field = <K extends AiMemoryKind>(
  kind: K, title: string, options: readonly (readonly [Extract<AiMemoryEntry, { kind: K }>["value"], string])[],
): Field => ({ kind, title, options });

const fields = [
  field("response_style", "Cách trả lời", [["concise", "Ngắn gọn"], ["balanced", "Cân bằng"], ["detailed", "Chi tiết"]]),
  field("training_environment", "Nơi tập", [["home", "Tại nhà"], ["gym", "Phòng gym"], ["outdoors", "Ngoài trời"]]),
  field("preferred_workout_time", "Giờ tập", [["morning", "Buổi sáng"], ["afternoon", "Buổi chiều"], ["evening", "Buổi tối"]]),
  field("dietary_style", "Kiểu ăn", [
    ["balanced", "Cân bằng"], ["vegetarian", "Ăn chay"], ["vegan", "Thuần chay"], ["pescatarian", "Chay có cá (Pescatarian)"],
  ]),
  field("fitness_goal", "Mục tiêu", [["fat_loss", "Giảm mỡ"], ["maintenance", "Duy trì"], ["muscle_gain", "Tăng cơ"]]),
];

type Change = { run: () => Promise<AiMemory>; enabled?: boolean; kind?: AiMemoryKind; value?: AiMemoryValue; cleared?: boolean };

/** Khách tự chọn điều trợ lý được nhớ, như mục Trí nhớ AI trên web. Trợ lý không tự lấy gì từ cuộc trò chuyện. */
export function Memory({ back }: { back: () => void }) {
  const c = useTheme();
  const { session: { assistant }, profile } = useMember();
  const offline = useOffline();
  const client = useQueryClient();
  const [asking, setAsking] = useState(false);
  // Nút chỉ khóa sau khi màn vẽ lại, nên bấm nhanh hai lần phải chặn ngay tại đây.
  const sending = useRef(false);
  const queryKey = ["assistant-memory", profile.id];
  const query = useQuery({ queryKey, queryFn: assistant.memory, networkMode: "always" });
  const save = useMutation({
    mutationFn: (change: Change) => change.run(),
    networkMode: "always", retry: false,
    // Lần đọc đang dở có thể về sau và ghi đè trạng thái vừa lưu.
    onMutate: () => client.cancelQueries({ queryKey }),
    onSuccess: data => {
      client.setQueryData(queryKey, data);
      setAsking(false);
    },
    onError: error => {
      if (error instanceof ApiError && error.status === 409) void client.invalidateQueries({ queryKey });
    },
    onSettled: () => { sending.current = false; },
  });
  const change = (next: Change) => {
    if (sending.current) return;
    sending.current = true;
    save.mutate(next);
  };
  const copy = useMutation({
    networkMode: "always", retry: false,
    mutationFn: async ({ enabled, entries }: AiMemory) => {
      const choices = fields.flatMap(({ kind, title, options }) => {
        const entry = entries.find(item => item.kind === kind);
        const value = options.find(([key]) => key === entry?.value)?.[1];
        return entry && value ? [{ title, value, expiresAt: entry.expiresAt }] : [];
      });
      if (!(await shareMemory(enabled, choices))) throw new ApiError("Máy này chưa hỗ trợ lưu tệp.");
    },
  });
  const { data } = query;
  const pending = save.isPending ? save.variables : undefined;
  const blocked = offline || save.isPending;
  const enabled = pending?.enabled ?? data?.enabled === true;
  const problem = save.error && userMessage(save.error);

  return (
    <Page tab refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); }}>
      <Header title="Trí nhớ AI" backLabel="Quay lại lịch sử" onBack={back} style={{ paddingHorizontal: 0, paddingTop: 0 }} />
      <ReadStatus query={query} loading="Đang tải trí nhớ AI…" />
      {data && (
        <>
          <Sheet flat style={styles.sheet}>
            <View style={styles.row}>
              <Text style={[type.heading, { flex: 1, color: c.text }]}>Cho phép trợ lý ghi nhớ</Text>
              <Toggle accessibilityLabel="Cho phép trợ lý ghi nhớ" value={enabled} disabled={blocked}
                onValueChange={next => change({ run: () => assistant.allowMemory(next), enabled: next })} />
            </View>
            <Text style={[type.body, { color: c.secondary }]}>
              Khi bật, các lựa chọn dưới đây được gửi cho DeepSeek và Google Gemini cùng câu hỏi của bạn. Trợ lý không tự ghi nhớ từ cuộc trò chuyện.
            </Text>
            {!enabled && data.entries.length > 0 && (
              <Text style={[type.body, { color: c.text }]}>Đang tắt nên trợ lý không dùng các lựa chọn này. Muốn bỏ hẳn thì xóa bên dưới.</Text>
            )}
          </Sheet>
          {offline && <Notice tone="offline">Đang mất mạng. Hãy kết nối lại để thay đổi trí nhớ.</Notice>}
          {!!problem && !asking && <Notice>{problem}</Notice>}
          {save.isSuccess && save.variables.cleared && <Notice success>Đã xóa toàn bộ trí nhớ AI.</Notice>}
          <Sheet flat style={[styles.sheet, { gap: 12 }]}>
            {fields.map(({ kind, title, options }) => {
              const saved = data.entries.find(item => item.kind === kind)?.value;
              const value = pending?.kind === kind ? pending.value : saved;
              return (
                <View key={kind} style={{ gap: 4 }}>
                  <View style={styles.row}>
                    <Text style={[type.label, { flex: 1, color: c.text }]}>{title}</Text>
                    {!!saved && (
                      <Action small tone="link" label="Bỏ chọn" accessibilityLabel={"Bỏ chọn " + title} disabled={blocked}
                        onPress={() => change({ run: () => assistant.forget(kind), kind })} />
                    )}
                  </View>
                  <View accessibilityRole="radiogroup" accessibilityLabel={title} style={styles.chips}>
                    {options.map(([key, label]) => (
                      <Chip key={key} soft label={label} accessibilityLabel={title + ": " + label} selected={value === key}
                        disabled={blocked || !enabled}
                        onPress={() => change({ run: () => assistant.remember(kind, key), kind, value: key })} />
                    ))}
                  </View>
                </View>
              );
            })}
          </Sheet>
          <Text style={[type.small, { color: c.secondary }]}>Mỗi lựa chọn được giữ 180 ngày rồi tự xóa. Chọn lại thì tính lại từ đầu.</Text>
          {(data.enabled || data.entries.length > 0) && (
            <View style={{ gap: 12 }}>
              {copy.error && <Notice>{userMessage(copy.error, "Chưa tạo được bản sao. Hãy kiểm tra bộ nhớ máy rồi thử lại.")}</Notice>}
              <Action label="Tải bản sao về máy" busy={copy.isPending} disabled={save.isPending} style={{ backgroundColor: c.surface }}
                icon={<Share size={20} color={save.isPending ? c.secondary : c.text} />} onPress={() => copy.mutate(data)} />
              <Action label="Xóa toàn bộ trí nhớ" tone="danger" disabled={blocked} icon={<Trash size={20} color={blocked ? c.secondary : c.danger} />}
                onPress={() => { save.reset(); setAsking(true); }} />
            </View>
          )}
        </>
      )}
      {asking && (
        <ConfirmSheet danger title="Xóa toàn bộ trí nhớ AI?" confirm="Xóa hết" cancel="Giữ lại" close={() => setAsking(false)}
          text="Mọi lựa chọn bị xóa và trí nhớ được tắt, cả trên web. Các cuộc trò chuyện vẫn còn." error={problem || undefined}
          busy={save.isPending} disabled={offline} onConfirm={() => change({ run: assistant.clearMemory, cleared: true })} />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: 4, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20 },
  row: { flexDirection: "row", gap: 12, minHeight: size.touch, alignItems: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
