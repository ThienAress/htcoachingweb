import type { SelfAssessment, SelfAssessmentCompleted } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import { StyleSheet, View, type ScrollView } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { ConfirmSheet } from "../src/coach/ConfirmSheet";
import { stateKey } from "../src/selfAssessment/access";
import { startWork } from "../src/selfAssessment/form";
import { History } from "../src/selfAssessment/History";
import { steps } from "../src/selfAssessment/labels";
import { Result } from "../src/selfAssessment/Result";
import { Wizard } from "../src/selfAssessment/Wizard";
import { useAssessWork } from "../src/selfAssessment/work";
import { font, type, useTheme } from "../src/theme";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { Action, Notice, Page } from "../src/ui/controls";
import { shortDate } from "../src/ui/dates";
import { Header, Sheet } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";

const hints = [
  "Dấu hiệu cần lưu ý, chỗ đau, bệnh lý nếu có", "Số đo, thói quen và kinh nghiệm tập", "Vài bài đơn giản, làm được bài nào nhập bài đó",
];

function Intro({ start }: { start: () => void }) {
  const c = useTheme();
  return (
    <Sheet one flat style={{ gap: 20 }}>
      <View style={{ gap: 4 }}>
        <Text accessibilityRole="header" style={[type.title, { color: c.text }]}>Tự đánh giá thể lực của bạn</Text>
        <Text style={type.body}>
          Mất khoảng 10 đến 15 phút. Bạn nhận lại mức thể lực cùng gợi ý lịch tập, dinh dưỡng và bài tập phù hợp.
        </Text>
      </View>
      {steps.map((title, index) => (
        <View key={title} style={{ flexDirection: "row", gap: 14 }}>
          <View style={[styles.number, { backgroundColor: c.tint }]}>
            <Text style={{ fontFamily: font.display, fontSize: 18, lineHeight: 26, color: c.onTint }}>{index + 1}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[type.label, { color: c.text }]}>{title}</Text>
            <Text style={[type.body, { color: c.secondary }]}>{hints[index]}</Text>
          </View>
        </View>
      ))}
      <Action big tone="primary" label="Bắt đầu đánh giá" onPress={start} />
      <Text style={[type.small, { textAlign: "center" }]}>Chỉ bạn xem được kết quả. HLV và quản trị viên không đọc được.</Text>
    </Sheet>
  );
}

function Locked() {
  const c = useTheme();
  return (
    <Sheet one flat style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={[type.title, { color: c.text }]}>Dành cho thành viên HT Fitness+</Text>
      <Text style={type.body}>Tài khoản của bạn hiện không có gói HT Fitness+ còn hiệu lực nên chưa làm đánh giá được.</Text>
    </Sheet>
  );
}

export default function SelfAssessmentScreen() {
  const { profile, session } = useMember();
  const { work, setWork } = useAssessWork();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [viewed, setViewed] = useState<SelfAssessmentCompleted>();
  /** Đang xem kết quả gần nhất trong lúc còn một bản làm dở. */
  const [peek, setPeek] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string>();
  const query = useQuery({
    ...sessionRead, queryKey: stateKey(profile.id), queryFn: () => session.selfAssessments.read(),
  });
  const data = readable(query);
  const leave = () => router.canGoBack() ? router.back() : router.replace("/");

  function begin(state: SelfAssessment) {
    setConfirming(false);
    setMessage(undefined);
    setPeek(false);
    setWork(work ?? startWork(state));
  }
  function show(item?: SelfAssessmentCompleted) {
    setViewed(item);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  if (data?.canWrite && !peek && !viewed && (work || data.draft)) {
    return <Wizard data={data} leave={leave} showLatest={() => setPeek(true)} gone={setMessage} />;
  }
  const shown = viewed ?? data?.latest;
  return (
    <Page tab edge scrollRef={scroll} refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); }}>
      <Header title="Đánh giá bản thân" backLabel={viewed ? "Quay lại kết quả mới nhất" : undefined} onBack={viewed ? () => show() : leave} />
      {(!!message || query.isPending || !!query.error) && (
        <View style={styles.status}>
          {!!message && <Notice>{message}</Notice>}
          <ReadStatus query={query} loading="Đang tải đánh giá của bạn…" errorTitle="Chưa tải được đánh giá"
            offlineHint="Kiểm tra mạng rồi thử lại. Kết quả cũ của bạn không bị mất." />
        </View>
      )}
      {data && (shown ? (
        <Result key={shown.id} item={shown} state={data} latest={!viewed} again={() => {
          if (!data.draft && !work && data.retestEarly) setConfirming(true);
          else begin(data);
        }}>
          <History current={shown.id} open={show} />
        </Result>
      ) : data.canWrite ? <Intro start={() => begin(data)} /> : <Locked />)}
      {confirming && data && (
        <ConfirmSheet title="Làm lại sớm hơn khuyến nghị?" confirm="Vẫn làm lại" cancel="Để sau" close={() => setConfirming(false)}
          text={"Nên làm lại sau " + data.retestDays + " ngày" +
            (data.retestAt ? ", từ " + shortDate.format(new Date(data.retestAt)) : "") + ", để thấy rõ tiến bộ."}
          onConfirm={() => begin(data)} />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  status: { gap: 12, paddingHorizontal: 20, paddingBottom: 16 },
  number: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" },
});
