import { includesCoach, readCoachRollout } from "./appCoachRollout.js";

export const readAppCoachMealFeedConfig = (env = process.env) =>
  readCoachRollout(env.APP_COACH_MEAL_FEED_ENABLED, env.APP_COACH_MEAL_FEED_TRAINER_IDS);

export const isAppCoachMealFeedEnabled = (user, env) =>
  includesCoach(readAppCoachMealFeedConfig(env), user);
