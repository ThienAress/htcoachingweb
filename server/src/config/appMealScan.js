export const isAppMealScanEnabled = (env = process.env) =>
  String(env.APP_MEAL_SCAN_ENABLED ?? "").trim().toLowerCase() === "true";

export const canScanMeals = (user, env) => user.role === "user" && isAppMealScanEnabled(env);
