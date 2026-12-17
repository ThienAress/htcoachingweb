import {
  listSessions,
  revokeDevice,
  revokeOtherDevices,
} from "../services/authSessionDevices.service.js";
import { sendApiError } from "../utils/sendApiError.js";

export const getMySessions = async (req, res) => {
  try {
    const sessions = await listSessions(req.user.id, req.authSessionId);
    return res.json({ success: true, data: { sessions } });
  } catch (error) {
    return sendApiError(res, error, "auth.sessions_list_failed");
  }
};

export const revokeSession = async (req, res) => {
  try {
    await revokeDevice(req.user.id, req.authSessionId, req.params.id);
    return res.json({ success: true, data: { revoked: true } });
  } catch (error) {
    return sendApiError(res, error, "auth.session_revoke_failed");
  }
};

export const revokeOtherSessions = async (req, res) => {
  try {
    const revokedCount = await revokeOtherDevices(req.user.id, req.authSessionId);
    return res.json({ success: true, data: { revokedCount } });
  } catch (error) {
    return sendApiError(res, error, "auth.sessions_revoke_failed");
  }
};
