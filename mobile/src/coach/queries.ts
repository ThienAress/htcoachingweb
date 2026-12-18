import type { CoachCheckin } from "@htcoaching/contracts";
import { skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { ApiError } from "../api/client";
import { useMember } from "../auth/AuthGate";
import type { Session } from "../auth/session";

export function checkAccess(error: unknown, session: Session) {
  if (error instanceof ApiError && error.status === 403 &&
      ["APP_CHECKIN_DISABLED", "TRAINER_ACCESS_REQUIRED", "FORBIDDEN"].includes(error.code)) {
    void session.restore();
  }
}

export function useCheckinQuery<T>(key: unknown[], read: () => Promise<T>) {
  const { profile, session, canDelete } = useMember();
  return useQuery({
    queryKey: ["checkins", profile.id, canDelete, ...key],
    networkMode: "always",
    queryFn: async () => {
      try {
        return await read();
      } catch (error) {
        checkAccess(error, session);
        throw error;
      }
    },
  });
}

// Đồng bộ nút Sửa nhanh với lần sửa hoặc xóa cùng buổi ở tab Lịch sử.
export function useReceipt() {
  const { profile } = useMember();
  const client = useQueryClient();
  const queryKey = ["last-checkin", profile.id];
  const { data } = useQuery<CoachCheckin | null>({ queryKey, queryFn: skipToken });
  return {
    receipt: data,
    show: (checkin: CoachCheckin) => client.setQueryData(queryKey, checkin),
    replace: (id: string, checkin: CoachCheckin | null) =>
      client.setQueryData<CoachCheckin | null>(queryKey, old => old?.id === id ? checkin : old),
  };
}

export function useCheckinMutation<T>(save: () => Promise<T>, done: (value: T) => void) {
  const { session, profile } = useMember();
  const client = useQueryClient();
  const locked = useRef(false);
  const refresh = () => client.invalidateQueries({ queryKey: ["checkins", profile.id] });
  const mutation = useMutation({
    mutationFn: save,
    networkMode: "always",
    retry: false,
    onSuccess: value => {
      done(value);
      void refresh();
    },
    onError: error => {
      checkAccess(error, session);
      if (error instanceof ApiError && ["CHECKIN_ORDER_UNAVAILABLE", "CHECKIN_ORDER_FORBIDDEN",
        "CHECKIN_EDIT_FORBIDDEN", "TRAINING_CHECKIN_NOT_FOUND"].includes(error.code)) {
        void refresh();
      }
    },
    onSettled: () => { locked.current = false; },
  });
  return {
    busy: mutation.isPending,
    error: mutation.error,
    reset: mutation.reset,
    submit() {
      if (locked.current) return;
      locked.current = true;
      mutation.mutate();
    },
  };
}
