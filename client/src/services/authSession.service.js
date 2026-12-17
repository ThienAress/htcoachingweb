import api from "../utils/api";

const sessionsPath = "/auth/sessions";

export const getMySessions = async ({ signal } = {}) => {
  const { data } = await api.get(sessionsPath, { signal });
  return data.data.sessions;
};

export const revokeSession = async (id) => {
  if (!id) throw new TypeError("SESSION_ID_INVALID");
  const { data } = await api.delete(sessionsPath + "/" + encodeURIComponent(id));
  return data.data;
};

export const revokeOtherSessions = async () => {
  const { data } = await api.delete(sessionsPath);
  return data.data;
};
