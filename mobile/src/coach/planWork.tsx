import type { CoachPlan, CoachPlanAssessmentRequest, CoachPlanRequest } from "@htcoaching/contracts";
import { randomUUID } from "expo-crypto";
import { createContext, useContext, useState, type ReactNode } from "react";
import { sectionLabel } from "../workouts/labels";
import type { SelectedClient } from "./ClientProfile";

type Exercise = CoachPlanRequest["sections"][number]["exercises"][number];
export type DraftExercise = Exercise & { key: string };
export type DraftSection = { key: string; name: string; icon: string; exercises: DraftExercise[] };
export type PlanDraft = { client?: SelectedClient; title: string; dateKey: string; note: string; sections: DraftSection[] };
export type PlanResult = CoachPlanAssessmentRequest["results"][number];
export type EditWork = { kind: "edit"; id: string; plan?: CoachPlan; draft: PlanDraft; initial: string };
export type ReviewWork = { kind: "review"; plan: CoachPlan; results: PlanResult[]; overall: string };
export type PlanWork = EditWork | ReviewWork;
/** Xong một việc: báo cho HLV, rồi về danh sách, mở giáo án khác hoặc tải lại đúng giáo án đó. */
export type PlanDone = (message?: string, next?: { work?: PlanWork; open?: string }) => void;

/** Các phần giống web. Biểu tượng chỉ để trang web hiển thị, app gửi lại nguyên như cũ. */
export const planSections = [
  { name: "WARM UP", icon: "🔥" }, { name: "STRENGTH PREPARATION", icon: "🏋️" }, { name: "COMPOUND TRAINING", icon: "💪" },
  { name: "ISOLATION TRAINING", icon: "🍑" }, { name: "COOLDOWN / STRETCHING", icon: "🧘" },
];
const firstSections = planSections.filter(section => section.name !== "COMPOUND TRAINING");

/** Tên HLV gõ trùng nhãn tiếng Việt có sẵn thì lưu đúng tên gốc, để web và app của khách cùng hiểu. */
export function newSection(label: string): DraftSection {
  const text = label.trim();
  const known = planSections.find(item => [item.name, sectionLabel(item.name)].some(name => name.toLowerCase() === text.toLowerCase()));
  return { key: randomUUID(), name: known?.name ?? text, icon: known?.icon ?? "📋", exercises: [] };
}

/** Nội dung gửi lên máy chủ, cũng dùng để biết HLV đã đổi gì chưa. */
export function planContent({ client, title, dateKey, note, sections }: PlanDraft) {
  return {
    clientId: client?.id ?? "", title: title.trim(), dateKey, trainerNote: note.trim(),
    sections: sections.map(({ name, icon, exercises }) => ({
      name, icon, exercises: exercises.map(({ name, sets, reps, tempo, duration, coachingTips }) =>
        ({ name, sets, reps, tempo, duration, coachingTips })),
    })),
  };
}

function editing(draft: PlanDraft, plan?: CoachPlan): EditWork {
  return { kind: "edit", id: randomUUID(), plan, draft, initial: JSON.stringify(planContent(draft)) };
}

export function newPlan(dateKey: string, client?: SelectedClient) {
  return editing({
    client: client && { id: client.id, name: client.name }, title: "", dateKey, note: "",
    sections: firstSections.map(section => ({ ...section, key: section.name, exercises: [] })),
  });
}

/** Nháp thì mở để soạn. Đã giao hoặc hoàn thành thì mở phần đánh giá. */
export function openPlan(plan: CoachPlan): PlanWork {
  const { client, title, dateKey, trainerNote, sections } = plan;
  if (plan.status !== "draft") {
    return {
      kind: "review", plan, overall: plan.overallAssessment,
      results: sections.flatMap(section => section.exercises.map(item => ({
        setsAssessment: item.setsAssessment, repsAssessment: item.repsAssessment, tempoAssessment: item.tempoAssessment,
        maxWeight: item.maxWeight, failReason: item.failReason,
      }))),
    };
  }
  return editing({
    client: client.id ? { id: client.id, name: client.name } : undefined, title, dateKey, note: trainerNote,
    sections: sections.map((section, index) => ({
      key: "section-" + index, name: section.name, icon: section.icon,
      exercises: section.exercises.map((item, row) => ({
        key: index + "-" + row, name: item.name, sets: item.sets, reps: item.reps, tempo: item.tempo,
        duration: item.duration, coachingTips: item.coachingTips,
      })),
    })),
  }, plan);
}

type Store = {
  work?: PlanWork; setWork: (work?: PlanWork) => void;
  /** Cùng nội dung thì cùng một mã yêu cầu, để bấm lại sau khi mất mạng không tạo thêm giáo án. */
  requestId: (body: string) => string;
};
const PlanWorkContext = createContext<Store | null>(null);

/**
 * Tab Khách tự đóng khi rời màn hoặc app xuống nền. Giáo án đang soạn nằm ở đây, trong bộ nhớ của phiên đăng nhập,
 * nên nghe điện thoại hay khóa máy giữa chừng không mất. Đăng xuất hoặc đổi tài khoản thì mất theo phiên.
 */
export function PlanWorkProvider({ children }: { children: ReactNode }) {
  const [work, setWork] = useState<PlanWork>();
  const [requests] = useState(() => new Map<string, string>());
  function requestId(body: string) {
    const id = requests.get(body) ?? randomUUID();
    requests.set(body, id);
    return id;
  }
  return <PlanWorkContext.Provider value={{ work, setWork, requestId }}>{children}</PlanWorkContext.Provider>;
}

export function usePlanWork() {
  const store = useContext(PlanWorkContext);
  if (!store) throw new Error("Thiếu PlanWorkProvider");
  return store;
}
