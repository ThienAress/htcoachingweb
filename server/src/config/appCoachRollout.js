export const readCoachRollout = (enabled, ids) => {
  const flag = String(enabled ?? "").trim().toLowerCase();
  const list = String(ids ?? "").trim().toLowerCase();
  const allTrainers = list === "*";
  const trainerIds = list && !allTrainers ? list.split(",").map(id => id.trim()) : [];
  const validIds = trainerIds.every(id => /^[a-f0-9]{24}$/.test(id));
  return { enabled: flag === "true" && validIds, allTrainers, trainerIds, validIds };
};

export const includesCoach = (config, { id, role }) => config.enabled && (
  role === "admin" || config.allTrainers || config.trainerIds.includes(String(id).toLowerCase())
);
