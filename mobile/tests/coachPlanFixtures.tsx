import type { CoachPlan, CoachPlanRequest } from "@htcoaching/contracts";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { AuthGate } from "../src/auth/AuthGate";
import { CoachClients } from "../src/coach/CoachClients";
import { vietnamDateKey } from "../src/ui/dates";
import { displayDay } from "../src/workouts/labels";
import { coachMember, trainer } from "./coachFixtures";
import { ok } from "./fixtures";

export const an = { id: "a".repeat(24), name: "Đặng Bảo Anh" };
export const minh = { id: "b".repeat(24), name: "Lê Minh" };
export const planId = "c".repeat(24);
export const root = "/coach-workout-plans";
export const today = vietnamDateKey();
const updatedAt = "2026-12-23T03:00:00.000Z";

export const entry = (name: string, change = {}): CoachPlan["sections"][number]["exercises"][number] => ({
  name, sets: "4", reps: "10", tempo: "", duration: "", coachingTips: "", maxWeight: "", failReason: "", assessment: "",
  setsAssessment: "", repsAssessment: "", tempoAssessment: "", exerciseId: "f".repeat(24), ...change,
});
export const planOf = (change: Partial<CoachPlan> = {}): CoachPlan => ({
  id: planId, client: an, title: "Thân dưới", dateKey: today, status: "draft", exerciseCount: 3, overallAssessment: "",
  trainerNote: "Mang giày bệt", updatedAt, sections: [
    { name: "WARM UP", icon: "🔥", exercises: [entry("Jumping Jack", { sets: "", reps: "", duration: "5 phút" })] },
    { name: "Phần chính", icon: "📋", exercises: [entry("Goblet Squat", { tempo: "3-1-1" }), entry("Leg Press")] },
  ], ...change,
});
export const rowLabel = ({ title, client, dateKey }: CoachPlan, state: string) =>
  ["Mở " + title, client.name, displayDay(dateKey), state].join(", ");

export type Write = { method: string; path: string; body: Record<string, unknown> };
type Handler = (call: Write) => Response | Promise<Response> | undefined;

/** Máy chủ giả trả lại đúng nội dung vừa gửi, như máy chủ thật. */
function saved({ path, body }: Write, plan: CoachPlan) {
  if (path.endsWith("/assessment")) {
    const { results, status, overallAssessment } = body as { results: object[]; status: CoachPlan["status"]; overallAssessment: string };
    const next = [...results];
    return { ...plan, status, overallAssessment, updatedAt: "2026-12-23T04:00:00.000Z",
      sections: plan.sections.map(section => ({ ...section, exercises: section.exercises.map(item => ({ ...item, ...next.shift() })) })) };
  }
  if (path.endsWith("/duplicate")) return planOf({ id: "d".repeat(24), title: plan.title + " (Bản sao)" });
  const { title, clientId, dateKey, status } = body as CoachPlanRequest;
  return planOf({ title, dateKey, status, client: [an, minh].find(item => item.id === clientId)! });
}

export async function mountPlans({ plans = [], write, read }: { plans?: CoachPlan[]; write?: Handler; read?: (path: string) => Response | undefined } = {}) {
  const context = coachMember({ ...trainer, clientsEnabled: true });
  const calls: Write[] = [];
  const reads: string[] = [];
  let current = plans[0];
  context.fetchImpl.mockImplementation((path: string, method: string, body: Record<string, unknown>) => {
    if (method && method !== "GET") {
      const call = { method, path, body };
      calls.push(call);
      const answer = write?.(call);
      if (answer) return answer;
      if (method === "DELETE") return ok({ id: planId });
      const next = saved(call, current ?? planOf());
      if (path.endsWith("/assessment")) current = next;
      return ok(next);
    }
    reads.push(path);
    const answer = read?.(path);
    if (answer) return answer;
    if (path === "/coach-clients") return ok([{ ...an, sessions: 6 }, { ...minh, sessions: 2 }]);
    if (path.startsWith(root + "?")) {
      return ok({ page: 1, limit: 20, total: plans.length, items: plans.map(({ id, client, title, dateKey, status, exerciseCount, overallAssessment }) =>
        ({ id, client, title, dateKey, status, exerciseCount, overallAssessment })) });
    }
    if (path.startsWith("/coach-wellness-targets/")) return ok(null);
    if (path.includes("/comments?")) return ok({ pagination: { page: 1, limit: 20, total: 0 }, canComment: true, items: [] });
    if (path.startsWith(root + "/")) return ok(current ?? planOf());
    throw new Error("Yêu cầu ngoài kịch bản: " + path);
  });
  const show = (children: ReactNode) => <AuthGate session={context.session}>{children}</AuthGate>;
  await render(show(<CoachClients />));
  await tap("Giáo án");
  return { ...context, calls, reads, leave: () => screen.rerender(show(null)), enter: () => screen.rerender(show(<CoachClients />)) };
}

export const tap = async (label: string) => fireEvent.press(await screen.findByLabelText(label));
export const type = async (label: string, value: string) => fireEvent.changeText(await screen.findByLabelText(label), value);
