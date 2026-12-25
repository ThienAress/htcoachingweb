import { deleteAccountResponse, deletionPreviewResponse } from "@htcoaching/contracts";
import { deleteOwnAccount, previewAccountDeletion } from "../../services/selfAccountDeletion.service.js";
import { sendApiError } from "../../utils/sendApiError.js";
import { clearAuthCookies } from "../auth.controller.js";

const failure = (res, error) => {
  const safe = error.status >= 400 && error.status < 500
    ? error : new Error("Account operation failed");
  return sendApiError(res, safe, "me.deletion_failed");
};

export const getDeletionPreview = async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  try {
    const data = await previewAccountDeletion({ user: req.user, sessionId: req.authSessionId });
    return res.json(deletionPreviewResponse.parse({ success: true, data }));
  } catch (error) {
    return failure(res, error);
  }
};

export const createDeleteAccount = options => async (req, res) => {
  try {
    const data = await deleteOwnAccount({
      user: req.user, sessionId: req.authSessionId, acknowledgedLosses: req.body.acknowledgedLosses,
      seenLosses: req.body.seenLosses,
    }, options);
    if (req.authKind === "cookie") {
      res.removeHeader("X-CSRF-Token");
      clearAuthCookies(res);
    }
    return res.json(deleteAccountResponse.parse({ success: true, data }));
  } catch (error) {
    return failure(res, error);
  }
};
