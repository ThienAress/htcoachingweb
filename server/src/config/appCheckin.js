import { includesCoach, readCoachRollout } from "./appCoachRollout.js";

export const readAppCheckinConfig = (env = process.env) =>
  readCoachRollout(env.APP_CHECKIN_ENABLED, env.APP_CHECKIN_TRAINER_IDS);

export const isAppCheckinEnabled = (user, env) => includesCoach(readAppCheckinConfig(env), user);
