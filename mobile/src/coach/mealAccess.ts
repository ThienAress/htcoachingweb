import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { ApiError } from "../api/client";
import { useMember } from "../auth/member";

/** HLV không còn được xem khách hoặc báo cáo này, nên phải ẩn cả tên đã tải trước đó. */
export function lostAccess(error: unknown) {
  return error instanceof ApiError && (error.status === 403 || error.status === 404);
}

export function useMealAccessError(error: unknown, reportId?: string, clientId?: string) {
  const cache = useQueryClient();
  const { profile, mode } = useMember();
  useEffect(() => {
    if (mode !== "coach" || !(error instanceof ApiError)) return;
    if (error.status === 403 || error.code === "TODAY_PLATFORM_DISABLED") {
      void cache.invalidateQueries({ queryKey: ["coach-capabilities", profile.id] });
    }
    if (clientId && error.code === "COACH_CLIENT_UNAVAILABLE") {
      void cache.invalidateQueries({ queryKey: ["coach-clients", profile.id, clientId, "overview"] });
    }
    if (reportId && error.code === "COACH_MEAL_NOT_FOUND") {
      void cache.invalidateQueries({ queryKey: ["coach-meals", profile.id, reportId], exact: true });
    }
  }, [error, cache, mode, profile.id, reportId, clientId]);
}
