import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { ApiError } from "../api/client";
import type { SignedIn } from "./member";

/** Rời app lâu hơn mức này thì dữ liệu đang mở được tải mới khi quay lại. */
const awayLimit = 60_000;
const retryAfter = 15_000;
const rights = "coach-capabilities";
/** Tải lại lúc này có thể đóng cuộc trò chuyện đang mở. */
const untouched = [rights, "assistant-access", "assistant-detail"];

/** Mất mạng hoặc máy chủ bận không có nghĩa là mất quyền. Máy chủ vẫn kiểm quyền ở từng yêu cầu. */
const temporary = (error: unknown) => error instanceof ApiError &&
  (error.status === 0 || error.status === 429 || error.status >= 500);

export function useCapabilities({ profile, session }: SignedIn) {
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: [rights, profile.id],
    queryFn: session.checkins.capabilities,
    networkMode: "always",
    refetchInterval: ({ state }) => state.data && temporary(state.error) ? retryAfter : false,
  });
  const { data, dataUpdatedAt, error, isFetching, refetch } = query;
  const ready = !!data;
  const leftAt = useRef<number | undefined>(undefined);
  const outdated = useRef(false);

  useEffect(() => {
    if (!ready) return;
    const listener = AppState.addEventListener("change", state => {
      if (state === "background") leftAt.current ??= Date.now();
      if (state !== "active") return;
      if (leftAt.current !== undefined && Date.now() - leftAt.current >= awayLimit) outdated.current = true;
      leftAt.current = undefined;
      void refetch();
    });
    return () => listener.remove();
  }, [ready, refetch]);

  // Hỏi được quyền nghĩa là đã nối lại máy chủ. Tải trước đó chỉ làm màn đang xem báo lỗi mạng.
  useEffect(() => {
    if (!outdated.current) return;
    outdated.current = false;
    void cache.refetchQueries({
      type: "active", stale: true, predicate: ({ queryKey }) => !untouched.includes(String(queryKey[0])),
    }, { cancelRefetch: false });
  }, [cache, dataUpdatedAt]);

  return { data, error, isFetching, refetch, denied: !!error && !temporary(error) };
}
