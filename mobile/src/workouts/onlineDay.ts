import type { OnlineWorkout } from "@htcoaching/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useMember } from "../auth/AuthGate";
import { userMessage } from "../api/client";
import { lostAccess } from "../coach/mealAccess";

export type OnlineExercise = OnlineWorkout["exercises"][number];
/** `gone` báo cho cả trang khi HLV vừa bỏ bài đang mở, vì thẻ của bài đó sẽ biến mất. */
export type OnlineDay = { dateKey: string; gone: (message: string) => void };
export const dayKey = (userId: string, dateKey: string) => ["online-workout", userId, dateKey];
export const videoKey = (dateKey: string) => ["online-workout-video", dateKey];
export const isDone = (item: OnlineExercise) => item.completed || !!item.feedbackVideoUrl;

/** Ghi kết quả một bài. Máy chủ trả lại cả buổi nên màn hình cập nhật ngay, không phải tải lại. */
export function useDayWrite<Input = void>(
  { dateKey, gone }: OnlineDay, write: (input: Input) => Promise<OnlineWorkout>, mutationKey?: readonly string[],
) {
  const { profile } = useMember();
  const cache = useQueryClient();
  const queryKey = dayKey(profile.id, dateKey);
  return useMutation({
    mutationKey, networkMode: "always", mutationFn: write,
    onSuccess: async day => {
      await cache.cancelQueries({ queryKey });
      cache.setQueryData(queryKey, day);
      void cache.invalidateQueries({ queryKey: ["online-workouts", profile.id] });
    },
    onError: error => {
      if (!lostAccess(error)) return;
      gone(userMessage(error));
      void cache.invalidateQueries({ queryKey });
    },
  });
}
