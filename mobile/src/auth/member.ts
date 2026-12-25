import type { Me } from "@htcoaching/contracts";
import { createContext, useContext } from "react";
import type { Session } from "./session";

export type SignedIn = { profile: Me; session: Session };
type Member = SignedIn & {
  mode: "customer" | "coach";
  canDelete: boolean;
  checkinEnabled: boolean;
  mealFeedEnabled: boolean;
  clientsEnabled: boolean;
  f1Enabled: boolean;
  mealScanEnabled: boolean;
  assistantEnabled: boolean;
  switchMode?: () => void;
};

// Màn dùng chung có thể đọc phiên mà không nạp SDK đăng nhập native trong Expo Go.
export const MemberContext = createContext<Member | null>(null);

export function useMember() {
  const member = useContext(MemberContext);
  if (!member) throw new Error("Cần đăng nhập để xem tài khoản.");
  return member;
}
