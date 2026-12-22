import { includesCoach, readCoachRollout } from "./appCoachRollout.js";
import { isTodayPlatformEnabled } from "./todayPlatform.js";

export const readAppCoachClientsConfig = (env = process.env) =>
  readCoachRollout(env.APP_COACH_CLIENTS_ENABLED, env.APP_COACH_CLIENTS_TRAINER_IDS);

// Lối vào dành riêng cho HLV. Quyền quản trị trên web không cấp quyền xem khách trên app.
export const isAppCoachClientsEnabled = (user, access, env = process.env) =>
  Boolean(access) && !access.isAdmin && user.role !== "admin" && isTodayPlatformEnabled(env) &&
  includesCoach(readAppCoachClientsConfig(env), user);
