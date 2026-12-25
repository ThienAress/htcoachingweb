import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useRef } from "react";

type Attempt<T> = { input: T; requestId: string; submitId: string };

export function useReportWrite<Input, Result>(
  key: string[],
  send: (attempt: Attempt<Input>) => Promise<Result>,
  saved: (result: Result, input: Input) => void | Promise<void>,
  /** Nơi giữ mã của lần gửi trước khi bảng nhập có thể bị đóng rồi mở lại. */
  kept?: { current: unknown },
) {
  const client = useQueryClient();
  const active = useIsMutating({ mutationKey: key }) > 0;
  const own = useRef<Attempt<Input> | null>(null);
  const previous = kept as typeof own | undefined ?? own;
  const mutation = useMutation({
    mutationKey: key,
    networkMode: "always",
    mutationFn: send,
    onSuccess: async (result, attempt) => {
      previous.current = null;
      await saved(result, attempt.input);
    },
  });

  function run(input: Input) {
    if (client.isMutating({ mutationKey: key })) return;
    // Sau khi mất phản hồi, thử lại cùng lệnh, kể cả mã của bước nộp sau lưu nháp.
    if (!previous.current || JSON.stringify(previous.current.input) !== JSON.stringify(input)) {
      previous.current = { input, requestId: randomUUID(), submitId: randomUUID() };
    }
    mutation.mutate(previous.current);
  }

  return {
    active, pending: mutation.isPending, error: mutation.error,
    success: mutation.isSuccess ? mutation.variables.input : undefined,
    reset: mutation.reset, run,
    retry: () => { if (previous.current) run(previous.current.input); },
  };
}
