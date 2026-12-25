import { authResponse } from "@htcoaching/contracts";
import { isAppCheckinEnabled } from "../../config/appCheckin.js";
import { incrementMetric } from "../../observability/metrics.js";
import { exchangeAppleToken } from "../../services/appleToken.service.js";
import { redeemBrowserCode } from "../../services/appBrowserLogin.service.js";
import { linkAppleIdentity, resolveProviderLogin } from "../../services/authIdentity.service.js";
import {
  createAppSession, logoutAppSession, refreshAppSession, replaceAdminSession,
} from "../../services/authSessionApp.service.js";
import { loginWithGoogleProfile } from "../../services/googleLogin.service.js";
import { createProviderIdVerifier } from "../../services/providerIdToken.service.js";
import { safeLog } from "../../utils/safeLogger.js";
import { sendApiError } from "../../utils/sendApiError.js";

const sendSession = (req, res, { clientType, data }) => {
  req.authPlatform = clientType;
  return res.json({ success: true, data });
};

const reportRejection = (provider, reason) => {
  safeLog.security("auth.reauth_rejected", { provider, reason });
  incrementMetric("auth.reauth_rejected");
};

export const createAppAuthController = ({ config, fetchImpl }) => {
  const { verifyGoogleIdToken, verifyAppleIdToken, verifyReauthentication } =
    createProviderIdVerifier({ config, fetchImpl });
  const saveAppleCredential = (identity, { authorizationCode, rawNonce }) =>
    exchangeAppleToken(identity, authorizationCode, { config, fetchImpl, verifyAppleIdToken, rawNonce });

  const loginGoogle = async (req, res) => {
    const { idToken, nonce, clientType, deviceLabel } = req.body;
    req.authPlatform = clientType;
    const profile = await verifyGoogleIdToken(idToken, nonce);
    const user = await loginWithGoogleProfile(profile);
    return sendSession(req, res, await createAppSession(user, { clientType, deviceLabel }));
  };

  const loginApple = async (req, res) => {
    const { identityToken, rawNonce, fullName, clientType, deviceLabel } = req.body;
    req.authPlatform = clientType;
    const profile = await verifyAppleIdToken(identityToken, rawNonce);
    const { identity, user } = await resolveProviderLogin({ ...profile, name: fullName });
    await saveAppleCredential(identity, req.body);
    return sendSession(req, res, await createAppSession(user, { clientType, deviceLabel }));
  };

  const linkApple = async (req, res) => {
    const { identityToken, rawNonce } = req.body;
    const profile = await verifyAppleIdToken(identityToken, rawNonce);
    const identity = await linkAppleIdentity(req.user.id, profile);
    await saveAppleCredential(identity, req.body);
    return res.json({ success: true, data: { linked: true } });
  };

  const reauthenticate = async (req, res) => {
    const deny = (code, message) => sendApiError(res, { status: 403, code }, req.v1Operation, {
      fallbackMessage: message,
    });
    if (req.user.role !== "admin") return deny("FORBIDDEN", "Chỉ quản trị viên được xóa check-in.");
    if (!isAppCheckinEnabled(req.user)) {
      return deny("APP_CHECKIN_DISABLED", "Check-in trên app chưa bật cho tài khoản của bạn. Hãy tiếp tục dùng bản web.");
    }
    const { provider } = req.body;
    if (provider === "apple" && (req.authPlatform !== "ios" || !config.apple)) {
      return deny("APPLE_SIGN_IN_DISABLED", "Đăng nhập bằng Apple chưa sẵn sàng. Vui lòng dùng cách đăng nhập khác.");
    }
    let profile;
    try {
      profile = await verifyReauthentication(req.body, req.authSessionId, req.authTime);
    } catch {
      reportRejection(provider, "REAUTH_INVALID");
      return deny("REAUTH_INVALID", "Chưa xác thực được tài khoản. Hãy đăng nhập lại rồi thử lại.");
    }
    try {
      const { data } = await replaceAdminSession({
        userId: req.user.id, sessionId: req.authSessionId, profile,
      });
      return res.json(authResponse.parse({ success: true, data }));
    } catch (error) {
      if (error.code === "REAUTH_ACCOUNT_MISMATCH") reportRejection(provider, error.code);
      throw error;
    }
  };

  return { loginGoogle, loginApple, linkApple, reauthenticate };
};

export const loginBrowser = async (req, res) => {
  const { code, codeVerifier, clientType, deviceLabel } = req.body;
  req.authPlatform = clientType;
  const userId = redeemBrowserCode(code, codeVerifier);
  return sendSession(req, res, await createAppSession({ _id: userId }, { clientType, deviceLabel }));
};

export const refresh = async (req, res) => {
  const { refreshToken, reason } = req.body;
  return sendSession(req, res, await refreshAppSession(refreshToken, reason));
};

export const logout = async (req, res) => {
  await logoutAppSession(req.user.id, req.authSessionId);
  return res.json({ success: true, data: { loggedOut: true } });
};
