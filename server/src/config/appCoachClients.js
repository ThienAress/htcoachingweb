import { includesCoach, readCoachRollout } from "./appCoachRollout.js";
import { isTodayPlatformEnabled } from "./todayPlatform.js";

export const readAppCoachClientsConfig = (env = process.env) =>
  readCoachRollout(env.APP_COACH_CLIENTS_ENABLED, env.APP_COACH_CLIENTS_TRAINER_IDS);

// Lối vào khu HLV. Quản trị viên vào như một HLV: `coachInput` luôn chuyển vai trò "trainer" cho các dịch vụ phía sau,
// nên trên app họ chỉ thấy khách được giao cho chính tài khoản đó, không thấy tất cả như trên web.
export const isAppCoachClientsEnabled = (user, access, env = process.env) =>
  Boolean(access) && isTodayPlatformEnabled(env) && includesCoach(readAppCoachClientsConfig(env), user);
