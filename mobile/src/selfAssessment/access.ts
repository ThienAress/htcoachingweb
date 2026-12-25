import { useQuery } from "@tanstack/react-query";
import { useMember } from "../auth/AuthGate";
import { readable, sessionRead } from "../ui/Catalog";
import { vietnamDateKey } from "../ui/dates";

export const stateKey = (userId: string) => ["self-assessment", userId, "me"];
export const accessKey = (userId: string) => ["prompt-eligibility", userId];

/**
 * Như web: đang có HT Fitness+, hoặc đã hết gói nhưng còn kết quả cũ để xem. Quyền lấy từ màn Hôm nay đã tải sẵn;
 * chưa mở Hôm nay thì `noSessions` (không còn buổi tập với HLV) cho biết có cần hỏi máy chủ không.
 */
export function useAssessmentVisible(noSessions: boolean) {
  const { profile, session } = useMember();
  const key = vietnamDateKey();
  const mode = useQuery({
    ...sessionRead, queryKey: ["today", profile.id, key], queryFn: () => session.customer.today(key), enabled: false,
  }).data?.accessMode;
  const asking = mode ? mode === "blocked" : noSessions;
  const access = readable(useQuery({
    ...sessionRead, queryKey: accessKey(profile.id), queryFn: () => session.customer.promptEligibility(), enabled: asking,
  }));
  if (mode === "self_managed") return true;
  if (!asking || !access) return false;
  return access.accessMode === "self_managed" || (access.accessMode === "blocked" && access.hasSelfAssessmentHistory);
}
