import type { JournalDay, JournalSaveRequest } from "@htcoaching/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useMember } from "../auth/AuthGate";
import { useReportWrite } from "./useReportWrite";

type Write = {
  action: "save" | "submit" | "correct";
  expectedRevision: number;
  patch: JournalSaveRequest["patch"];
  reason?: string;
};

export function useDayWrite(dateKey: string, resetForm: () => void) {
  const { session: { journal }, profile } = useMember();
  const cache = useQueryClient();
  const key = ["journal", profile.id, dateKey];
  return useReportWrite<Write, JournalDay>(key, ({ input, requestId }) => {
    const { action, expectedRevision, patch, reason } = input;
    const command = { requestId, expectedRevision, patch };
    if (action === "correct") return journal.correct(dateKey, { ...command, reason });
    if (action === "submit") return journal.submit(dateKey, command);
    return journal.save(dateKey, command);
  }, async day => {
    const queryKey = [...key, "day"];
    await cache.cancelQueries({ queryKey });
    cache.setQueryData(queryKey, day);
    resetForm();
    await Promise.all([
      cache.invalidateQueries({ queryKey: [...key, "habits"] }),
      cache.invalidateQueries({ queryKey: [...key, "timeline"] }),
      cache.invalidateQueries({ queryKey: ["today", profile.id, dateKey] }),
      cache.invalidateQueries({ queryKey: ["progress", profile.id] }),
    ]);
  });
}
