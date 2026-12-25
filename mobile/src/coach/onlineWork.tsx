import type { CoachOnlineWorkout, CoachOnlineWorkoutRequest } from "@htcoaching/contracts";
import { randomUUID } from "expo-crypto";
import { createContext, useContext, useState, type ReactNode } from "react";
import type { SelectedClient } from "./ClientProfile";

export type OnlineExercise = CoachOnlineWorkoutRequest["exercises"][number] & { key: string };
export type OnlineDraft = { title: string; note: string; exercises: OnlineExercise[] };
/** `revision` là bản đang sửa, null khi ngày đó chưa có bài tập. */
export type OnlineWork = { client: SelectedClient; dateKey: string; revision: number | null; draft: OnlineDraft };

/** Điền sẵn như web: 4 hiệp, 10-12 lần, nghỉ 60 giây. */
export const newExercise = (): OnlineExercise =>
  ({ key: randomUUID(), id: null, name: "", sets: 4, reps: "10-12", rest: "60s", videoUrl: "", videoUrl2: "" });

export function onlineDraft(saved: CoachOnlineWorkout | null): OnlineDraft {
  return {
    title: saved?.title ?? "", note: saved?.note ?? "",
    exercises: (saved?.exercises ?? []).map(({ id, name, sets, reps, rest, videoUrl, videoUrl2 }) =>
      ({ key: id, id, name, sets: Math.min(20, Math.max(1, Math.round(sets))), reps, rest, videoUrl, videoUrl2 })),
  };
}

/** Nội dung gửi lên máy chủ, cũng dùng để biết HLV đã đổi gì chưa. */
export function onlineContent({ title, note, exercises }: OnlineDraft) {
  return {
    title: title.trim(), note: note.trim(),
    exercises: exercises.map(({ id, name, sets, reps, rest, videoUrl, videoUrl2 }) =>
      ({ id, name, sets, reps, rest, videoUrl, videoUrl2 })),
  };
}
export const sameOnline = (a: OnlineDraft, b: OnlineDraft) => JSON.stringify(onlineContent(a)) === JSON.stringify(onlineContent(b));

type Store = { work?: OnlineWork; setWork: (work?: OnlineWork) => void };
const OnlineWorkContext = createContext<Store | null>(null);

/** Buổi đang soạn nằm trong bộ nhớ của phiên đăng nhập như giáo án và phiếu đo, nên khóa máy giữa chừng không mất. */
export function OnlineWorkProvider({ children }: { children: ReactNode }) {
  const [work, setWork] = useState<OnlineWork>();
  return <OnlineWorkContext.Provider value={{ work, setWork }}>{children}</OnlineWorkContext.Provider>;
}

export function useOnlineWork() {
  const store = useContext(OnlineWorkContext);
  if (!store) throw new Error("Thiếu OnlineWorkProvider");
  return store;
}
