import type { F1Customer } from "@htcoaching/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Check from "lucide-react-native/icons/check";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { ConfirmSheet } from "../coach/ConfirmSheet";
import { useMealAccessError } from "../coach/mealAccess";
import { font, type, useTheme } from "../theme";
import { Avatar } from "../ui/Avatar";
import { Action, Notice, Page } from "../ui/controls";
import { QueryContent } from "../ui/QueryContent";
import { Header, ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { WorkoutTag } from "../workouts/WorkoutTag";
import { openAssessment } from "./assessmentForm";
import { genderLabels, permissions, readiness, stages } from "./labels";
import { useF1Read } from "./queries";
import { ReviewSheet } from "./ReviewSheet";
import { openSurvey } from "./surveyForm";
import { useF1Work } from "./work";

const progress = ["intake", "assessment", "report", "prediction"] as const;
/** Đã có đánh giá thể chất. Khách lưu trữ không rõ đã làm tới đâu nên không tính. */
const analysed = (stage: F1Customer["stage"]) => stage === "report" || stage === "prediction" || stage === "done";

function Progress({ stage }: Pick<F1Customer, "stage">) {
  const c = useTheme();
  if (stage === "archived") return null;
  const current = stage === "done" ? progress.length : progress.indexOf(stage);
  return (
    <View style={{ gap: 12 }}>
      <Text accessibilityRole="header" style={[type.title, { color: c.text }]}>Tiến độ</Text>
      {["Hồ sơ cơ bản", ...progress.map(key => key === "prediction" ? "Dự đoán kết quả" : stages[key])].map((title, index) => {
        const done = index <= current;
        const now = index === current + 1;
        return (
          <View key={title} style={styles.step} accessible accessibilityLabel={title + (done ? ", đã xong" : now ? ", đang chờ" : ", chưa tới")}>
            <View style={[styles.dot, { backgroundColor: done ? c.successBg : now ? c.tint : c.muted }]}>
              {done ? <Check size={16} color={c.success} />
                : <Text style={[styles.number, { color: now ? c.onTint : c.secondary }]}>{index + 1}</Text>}
            </View>
            <Text style={[now ? type.label : type.body, { flex: 1, color: done || now ? c.text : c.secondary }]}>{title}</Text>
          </View>
        );
      })}
    </View>
  );
}

function Reasons({ title, items }: { title: string; items: F1Customer["holdReasons"] }) {
  const c = useTheme();
  if (!items.length) return null;
  return (
    <View style={{ gap: 6 }}>
      <Text style={[type.label, { color: c.text }]}>{title}</Text>
      {items.map(({ label, values }) => (
        <Text key={label} style={[type.body, { color: c.text }]}>{values.length ? label + ": " + values.join(", ") : label}</Text>
      ))}
    </View>
  );
}

function Info({ customer }: { customer: F1Customer }) {
  const c = useTheme();
  const facts = [
    ["Tuổi", customer.age], ["Giới tính", genderLabels[customer.gender]], ["Nghề nghiệp", customer.occupation],
    ["Số điện thoại", customer.phone], ["Email", customer.email],
  ] as const;
  return (
    <View style={{ gap: 12 }}>
      <Text accessibilityRole="header" style={[type.title, { color: c.text }]}>Thông tin liên hệ</Text>
      {facts.map(([label, value]) => (
        <View key={label} style={styles.fact}>
          <Text style={[type.body, { color: c.secondary }]}>{label}</Text>
          <Text selectable style={[type.label, styles.value, { color: c.text }]}>{value || "Chưa có"}</Text>
        </View>
      ))}
    </View>
  );
}

type Props = { id: string; message?: string; say: (message?: string) => void; close: (message?: string) => void };

export function Detail({ id, message, say, close }: Props) {
  const c = useTheme();
  const { session: { f1Customers }, profile } = useMember();
  const { work: { review }, setWork } = useF1Work();
  const cache = useQueryClient();
  const query = useF1Read([id, "detail"], () => f1Customers.read(id));
  const [deleting, setDeleting] = useState(false);
  const active = useRef(false);
  const onSettled = () => { active.current = false; };
  const survey = useMutation({
    networkMode: "always", onSettled,
    mutationFn: async (customer: F1Customer) => openSurvey(id, customer.name, await f1Customers.intake(id)),
    onSuccess: work => {
      say();
      setWork({ survey: work });
    },
  });
  const assess = useMutation({
    networkMode: "always", onSettled,
    mutationFn: async (customer: F1Customer) => openAssessment(id, customer.name, await f1Customers.assessment(id)),
    onSuccess: work => {
      say();
      setWork({ assessment: work });
    },
  });
  const remove = useMutation({
    networkMode: "always", onSettled,
    mutationFn: async (_: F1Customer) => {
      try {
        await f1Customers.remove(id);
      } catch (error) {
        // Lần xóa trước đã xong mà app chưa nhận được phản hồi.
        if (!(error instanceof ApiError && error.code === "F1_CUSTOMER_SOFT_DELETED")) throw error;
      }
    },
    onSuccess: (_, { name }) => close("Đã xóa " + name + ". Bạn có 7 ngày để khôi phục trong mục Khách đã xóa."),
  });
  useMealAccessError(survey.error ?? assess.error ?? remove.error);
  const busy = survey.isPending || assess.isPending || remove.isPending;
  function run(mutation: { mutate: (customer: F1Customer) => void }, customer: F1Customer) {
    if (active.current) return;
    active.current = true;
    mutation.mutate(customer);
  }
  function open(part: { report: true } | { photos: true } | { prediction: true } | { stages: true }) {
    say();
    setWork(part);
  }
  const openReport = () => open({ report: true });
  function reviewed(customer: F1Customer) {
    setWork({ review: undefined });
    cache.setQueryData(["f1-customers", profile.id, id, "detail"], customer);
    say("Đã lưu quyết định: " + permissions[customer.testPermission!].toLowerCase() + ".");
  }
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); }}>
      <Header title="Hồ sơ khách F1" backLabel="Danh sách khách F1" onBack={() => { if (!busy) close(); }} />
      <Sheet one flat style={{ gap: 28 }}>
        {!!message && <Notice success>{message}</Notice>}
        <QueryContent query={query} loading="Đang tải hồ sơ khách…">
          {customer => {
            const { stage, testPermission } = customer;
            const hold = testPermission === "hold_test";
            const assessing = stage === "assessment";
            return (
              <>
                <View style={styles.hero}>
                  <Avatar size={72} name={customer.name} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text style={[styles.name, { color: c.text }]}>{customer.name}</Text>
                    <Text style={type.body}>{customer.code}</Text>
                    <WorkoutTag {...readiness[customer.readiness]} />
                  </View>
                </View>
                {testPermission && (
                  <View style={[styles.permission, { backgroundColor: testPermission === "full_test" ? c.successBg : c.warningBg }]}>
                    <Text accessibilityRole="header" style={[type.heading, { color: c.text }]}>{permissions[testPermission]}</Text>
                    <Reasons title="Lý do tạm hoãn" items={customer.holdReasons} />
                    <Reasons title="Điểm cần lưu ý khi đánh giá" items={customer.cautionReasons} />
                    {!customer.holdReasons.length && !customer.cautionReasons.length && (
                      <Text style={[type.body, { color: c.text }]}>Khảo sát không có dấu hiệu cần lưu ý.</Text>
                    )}
                  </View>
                )}
                <View style={{ gap: 12 }}>
                  {(survey.error || assess.error) && <Notice>{userMessage((survey.error ?? assess.error)!)}</Notice>}
                  {assessing && testPermission && !hold && (
                    <Action big tone="primary" label="Đánh giá thể chất" busy={assess.isPending} disabled={busy} onPress={() => run(assess, customer)} />
                  )}
                  {stage === "report" && <Action big tone="primary" label="Phân tích tự động" disabled={busy} onPress={openReport} />}
                  {(hold || (assessing && customer.holdReasons.length > 0)) && (
                    <Action big tone={hold ? "primary" : "secondary"} label={hold ? "Xem xét và quyết định" : "Đổi quyết định"} disabled={busy}
                      onPress={() => setWork({ review: { note: "" } })} />
                  )}
                  {stage === "intake" && (
                    <Action big tone="primary" label="Làm khảo sát" busy={survey.isPending} disabled={busy} onPress={() => run(survey, customer)} />
                  )}
                  {stage === "prediction" && (
                    <Action big tone="primary" label="Dự đoán kết quả" disabled={busy} onPress={() => open({ prediction: true })} />
                  )}
                </View>
                {stage !== "intake" && (
                  <View style={{ gap: 12 }}>
                    <Text accessibilityRole="header" style={[type.title, { color: c.text }]}>Hồ sơ đánh giá</Text>
                    <View style={{ borderRadius: 20, backgroundColor: c.muted }}>
                      <ListRow title="Khảo sát" label="Xem lại khảo sát" busy={survey.isPending} disabled={busy} onPress={() => run(survey, customer)} />
                      <ListRow divider title="Ảnh tư thế" label="Mở ảnh tư thế" disabled={busy} onPress={() => open({ photos: true })} />
                      {analysed(stage) && testPermission && !hold && (
                        <ListRow divider title="Đánh giá thể chất" label="Xem lại đánh giá thể chất" busy={assess.isPending} disabled={busy}
                          onPress={() => run(assess, customer)} />
                      )}
                      {analysed(stage) && stage !== "report" && (
                        <ListRow divider title="Phân tích tự động" label="Xem phân tích tự động" disabled={busy} onPress={openReport} />
                      )}
                      {stage === "done" && (
                        <>
                          <ListRow divider title="Dự đoán kết quả" label="Xem dự đoán kết quả" disabled={busy} onPress={() => open({ prediction: true })} />
                          <ListRow divider title="Đánh giá cuối giai đoạn" label="Mở đánh giá cuối giai đoạn" disabled={busy} onPress={() => open({ stages: true })} />
                        </>
                      )}
                    </View>
                  </View>
                )}
                <Progress stage={stage} />
                <Info customer={customer} />
                <Action tone="danger" label="Xóa khách" disabled={busy} onPress={() => { remove.reset(); setDeleting(true); }} />
                {deleting && (
                  <ConfirmSheet title={"Xóa " + customer.name + "?"} confirm="Xóa khách" cancel="Giữ lại" danger busy={remove.isPending}
                    text="Bạn có thể khôi phục trong 7 ngày, sau đó khách bị xóa vĩnh viễn. Khách đã tạo vẫn tính vào giới hạn của gói, kể cả khi đã xóa."
                    error={remove.error ? userMessage(remove.error) : undefined} close={() => setDeleting(false)}
                    onConfirm={() => run(remove, customer)} />
                )}
                {review && <ReviewSheet id={id} review={review} saved={reviewed} />}
              </>
            );
          }}
        </QueryContent>
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: "row", alignItems: "center", gap: 16 },
  name: { fontFamily: font.display, fontSize: 24, lineHeight: 34 },
  permission: { borderRadius: 18, padding: 16, gap: 12 },
  step: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 32 },
  dot: { minWidth: 32, minHeight: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  number: { fontFamily: font.bold, fontSize: 14, lineHeight: 20 },
  fact: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, justifyContent: "space-between" },
  value: { flexShrink: 1, textAlign: "right" },
});
