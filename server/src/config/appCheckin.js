export const readAppCheckinConfig = (env = process.env) => {
  const flag = String(env.APP_CHECKIN_ENABLED ?? "").trim().toLowerCase();
  const list = String(env.APP_CHECKIN_TRAINER_IDS ?? "").trim().toLowerCase();
  const allTrainers = list === "*";
  const trainerIds = list && !allTrainers ? list.split(",").map(id => id.trim()) : [];
  const validIds = trainerIds.every(id => /^[a-f0-9]{24}$/.test(id));
  return { enabled: flag === "true" && validIds, allTrainers, trainerIds, validIds };
};

export const isAppCheckinEnabled = ({ id, role }, env) => {
  const config = readAppCheckinConfig(env);
  return config.enabled && (
    role === "admin" || config.allTrainers || config.trainerIds.includes(String(id).toLowerCase())
  );
};
