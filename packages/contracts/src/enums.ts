import { z } from "zod";

export const role = z.enum(["user", "trainer", "admin"]);
export const clientType = z.enum(["ios", "android"]);
export const refreshReason = z.enum(["foreground", "background"]);

export type Role = z.infer<typeof role>;
export type ClientType = z.infer<typeof clientType>;
export type RefreshReason = z.infer<typeof refreshReason>;

export const roleLabels: Record<Role, string> = {
  user: "Khách hàng",
  trainer: "Huấn luyện viên",
  admin: "Quản trị viên",
};
