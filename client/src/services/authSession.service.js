import {
  deviceSession, revokeOthersResponse, revokeSessionResponse, successEnvelope,
} from "@htcoaching/contracts";
import { z } from "zod";
import api from "../utils/api";

const sessionsPath = "/auth/sessions";

// Web coi mã phiên là chuỗi và có nhãn dự phòng cho nền tảng chưa biết.
const webSession = deviceSession.extend({ id: z.string().min(1), clientType: z.string() });
const webSessionsResponse = successEnvelope(z.strictObject({ sessions: z.array(webSession) }));

export const getMySessions = async ({ signal } = {}) => {
  const { data } = await api.get(sessionsPath, { signal });
  return webSessionsResponse.parse(data).data.sessions;
};

export const revokeSession = async (id) => {
  if (!id) throw new TypeError("SESSION_ID_INVALID");
  const { data } = await api.delete(sessionsPath + "/" + encodeURIComponent(id));
  return revokeSessionResponse.parse(data).data;
};

export const revokeOtherSessions = async () => {
  const { data } = await api.delete(sessionsPath);
  return revokeOthersResponse.parse(data).data;
};
