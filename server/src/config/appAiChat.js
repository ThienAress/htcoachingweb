export const canUseAppAssistant = (user, env = process.env) =>
  user?.role === "user" && env.APP_AI_CHAT_ENABLED === "true";
