import { useMutation } from "@tanstack/react-query";
import CheckCheck from "lucide-react-native/icons/check-check";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { ReportComments } from "../meals/MealComments";
import { type, useTheme } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { Chip } from "../ui/Inputs";
import { Header } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import { dayLabel } from "../workouts/bookingTime";
import { sectionLabel } from "../workouts/labels";
import { TimeWarning } from "../workouts/TimeWarning";
import { WorkoutTag } from "../workouts/WorkoutTag";
import { ConfirmSheet } from "./ConfirmSheet";
import { useMealAccessError } from "./mealAccess";
import { PlanManage } from "./PlanManage";
import { failed, PlanResult, targets } from "./PlanResult";
import { PlanTarget } from "./PlanTarget";
import { openPlan, usePlanWork, type PlanDone, type PlanResult as Result, type ReviewWork } from "./planWork";

// Giá trị lưu giống hệt web, khách và bản in trên web đọc cùng chữ này.
const overalls = [["ĐẠT YÊU CẦU", "Đạt yêu cầu"], ["CẦN CẢI THIỆN", "Cần cải thiện"], ["XUẤT SẮC", "Xuất sắc"]] as const;
const overallLabel = (value: string) => overalls.find(([key]) => key === value)?.[1] ?? value;
const answers = ({ results, overall }: { results: Result[]; overall: string }) => JSON.stringify([results, overall]);

/** Giáo án đã giao: chấm kết quả sau tập. Đã hoàn thành: chỉ xem và trao đổi. */
export function PlanReview({ work, notice, done }: { work: ReviewWork; notice?: string; done: PlanDone }) {
  const c = useTheme();
  const { session: { coachPlans } } = useMember();
  const { setWork } = usePlanWork();
  const offline = useOffline();
  const [panel, setPanel] = useState<"finish" | "discard">();
  const [problem, setProblem] = useState<string>();
  const { plan, results, overall } = work;
  const open = plan.status === "published";
  const changed = answers(work) !== answers(openPlan(plan) as ReviewWork);
  const exercises = plan.sections.flatMap(section => section.exercises);

  const active = useRef(false);
  const save = useMutation({
    networkMode: "always",
    mutationFn: (status: "published" | "completed") => coachPlans.assess(plan.id, {
      updatedAt: plan.updatedAt, status, overallAssessment: overall,
      results: results.map(item => ({ ...item, failReason: item.failReason.trim() })),
    }),
    onSuccess: (saved, status) => done(status === "completed" ? "Đã hoàn thành giáo án. Khách xem được kết quả rồi." : "Đã lưu đánh giá.",
      { work: openPlan(saved) }),
    onSettled: () => { active.current = false; },
  });
  useMealAccessError(save.error);
  const saving = save.isPending;
  const conflict = save.error instanceof ApiError && save.error.status === 409;
  const error = save.error ? userMessage(save.error) : undefined;

  function change(part: Partial<Pick<ReviewWork, "results" | "overall">>) {
    save.reset();
    setProblem(undefined);
    setWork({ ...work, ...part });
  }
  const mark = (index: number, part: Partial<Result>) =>
    change({ results: results.map((item, at) => at === index ? { ...item, ...part } : item) });
  /** Chỉ điền chỗ chưa chấm, giữ nguyên chỗ HLV đã ghi không đạt. */
  const passAll = () => change({ results: results.map((item, index) => ({
    ...item, ...Object.fromEntries(targets(exercises[index]!).map(({ field }) => [field, item[field] || "pass"])),
  })) });

  function submit(status: "published" | "completed") {
    if (active.current || offline) return;
    active.current = true;
    save.mutate(status);
  }
  function finish() {
    const missing = exercises.filter((_, index) => failed(results[index]!) && !results[index]!.failReason.trim());
    save.reset();
    setProblem(missing.length ? "Hãy ghi lý do không đạt cho " + missing.map(item => item.name).join(", ") + "." : undefined);
    if (!missing.length) setPanel("finish");
  }
  function back() {
    if (saving) return;
    if (changed) setPanel("discard");
    else done();
  }

  return (
    <Page tab edge>
      <Header title="Giáo án" backLabel="Danh sách giáo án" onBack={back} />
      <View style={styles.body}>
        {!!notice && !changed && <Notice success>{notice}</Notice>}
        <View style={styles.intro}>
          <WorkoutTag label={open ? "Đã giao" : "Hoàn thành"} tone={open ? "assigned" : "pass"} check={!open} />
          <Text style={[type.title, { color: c.text }]} accessibilityRole="header">{plan.title}</Text>
          <Text style={[type.body, { color: c.secondary }]}>{plan.client.name}, {dayLabel(plan.dateKey)}</Text>
          {!!plan.trainerNote && <Text style={[type.body, { color: c.text }]}>{plan.trainerNote}</Text>}
        </View>
        {plan.client.id && <PlanTarget card client={{ id: plan.client.id, name: plan.client.name }} disabled={saving} />}
        {open && (
          <View style={[styles.intro, { gap: 8 }]}>
            <Text style={[type.heading, { color: c.text }]} accessibilityRole="header">Đánh giá sau tập</Text>
            <Text style={type.small}>Chạm một lần là đạt, chạm lần nữa là không đạt.</Text>
            <Action small label="Đạt hết các bài" disabled={saving} style={[styles.all, { backgroundColor: c.surface }]}
              icon={<CheckCheck size={18} color={saving ? c.secondary : c.text} />} onPress={passAll} />
          </View>
        )}
        {plan.sections.map((section, at) => {
          const start = plan.sections.slice(0, at).reduce((count, item) => count + item.exercises.length, 0);
          return section.exercises.length > 0 && (
            <View key={at} style={{ gap: 10 }}>
              <Text style={[type.heading, styles.edge, { color: c.text }]} accessibilityRole="header">{sectionLabel(section.name)}</Text>
              {section.exercises.map((exercise, row) => (
                <PlanResult key={row} exercise={exercise} result={results[start + row]!} disabled={saving}
                  change={open ? part => mark(start + row, part) : undefined} />
              ))}
            </View>
          );
        })}
        {open ? (
          <View style={{ gap: 10 }}>
            <Text style={[type.heading, styles.edge, { color: c.text }]} accessibilityRole="header">Đánh giá cả buổi</Text>
            <View style={styles.choices}>
              {overalls.map(([value, label]) => (
                <Chip key={value} label={label} selected={overall === value} disabled={saving}
                  onPress={() => change({ overall: overall === value ? "" : value })} />
              ))}
            </View>
          </View>
        ) : !!overall && (
          <Text style={[type.label, styles.edge, { color: c.text }]}>Đánh giá cả buổi: {overallLabel(overall)}</Text>
        )}
        {open && (
          <View style={{ gap: 12 }}>
            {!!error && !panel && <Notice>{error}</Notice>}
            {conflict && !panel && <Action label="Bỏ bản đang sửa, mở bản mới" onPress={() => done(undefined, { open: plan.id })} />}
            {offline && <Notice tone="offline">Đang mất mạng. Phần đã chấm vẫn giữ, có mạng lại thì lưu.</Notice>}
            {!!problem && <TimeWarning>{problem}</TimeWarning>}
            <Action big tone="primary" label="Hoàn thành giáo án" disabled={offline || saving} onPress={finish} />
            <Action big label="Lưu đánh giá" disabled={offline || saving || !changed} busy={saving && !panel} onPress={() => submit("published")} />
          </View>
        )}
        <ReportComments key={plan.id} coach workout targetId={plan.id} />
        <PlanManage plan={plan} changed={changed} disabled={saving} done={done} />
      </View>
      {panel === "finish" && (
        <ConfirmSheet title="Hoàn thành giáo án?" confirm="Hoàn thành" cancel="Xem lại" busy={saving} disabled={offline} error={error}
          text={"Kết quả sẽ khóa lại, không sửa được nữa. " + plan.client.name + " xem được đánh giá này."}
          close={() => setPanel(undefined)} onConfirm={() => submit("completed")} />
      )}
      {panel === "discard" && (
        <ConfirmSheet title="Bỏ phần đang chấm?" text="Những thay đổi chưa lưu sẽ mất." confirm="Bỏ thay đổi" cancel="Chấm tiếp" danger
          close={() => setPanel(undefined)} onConfirm={() => done()} />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  body: { gap: 24, paddingHorizontal: 16, paddingTop: 4 },
  intro: { gap: 6, paddingHorizontal: 4 },
  edge: { paddingHorizontal: 4 },
  all: { alignSelf: "flex-start" },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
