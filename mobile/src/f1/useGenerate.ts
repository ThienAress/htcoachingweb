import type { F1ReportRequest } from "@htcoaching/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useRef } from "react";
import { useMember } from "../auth/AuthGate";
import { useMealAccessError } from "../coach/mealAccess";

/** Bản do máy chủ dựng: phân tích tự động và dự đoán kết quả. Giữ nguyên mã khi thử lại, để mất phản hồi không tạo thêm một bản nữa. */
export function useGenerate<T>(key: readonly [id: string, part: string], send: (request: F1ReportRequest) => Promise<T>) {
  const { profile } = useMember();
  const cache = useQueryClient();
  const requestId = useRef(randomUUID());
  const active = useRef(false);
  const create = useMutation({
    networkMode: "always",
    mutationFn: (regenerate: boolean) => send({ requestId: requestId.current, regenerate }),
    onSuccess: (state: T) => {
      requestId.current = randomUUID();
      cache.setQueryData(["f1-customers", profile.id, ...key], state);
    },
    onSettled: () => { active.current = false; },
  });
  useMealAccessError(create.error);
  function run(regenerate: boolean) {
    if (active.current) return;
    active.current = true;
    create.mutate(regenerate);
  }
  return { busy: create.isPending, error: create.error, run };
}
