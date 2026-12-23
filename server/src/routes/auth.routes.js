import express from "express";
import { safeLog } from "../utils/safeLogger.js";
import passport from "passport";
import { GOOGLE_CONFLICT_MESSAGE } from "../services/authIdentity.service.js";
import { sendApiError } from "../utils/sendApiError.js";

import {
  refreshTokenController,
  logout,
} from "../controllers/auth.controller.js";
import {
  getMySessions,
  revokeOtherSessions,
  revokeSession,
} from "../controllers/authSessions.controller.js";
import { protect } from "../middlewares/auth.middleware.js";
import { validateSessionId } from "../middlewares/validation.js";
import { csrfProtection, issueCsrfToken } from "../middlewares/csrf.js";
import { requireAuthCutoverOpen } from "../middlewares/authCutover.middleware.js";
import {
  ACCESS_TOKEN_MAX_AGE_MS,
  createAuthSession,
  REFRESH_TOKEN_MAX_AGE_MS,
} from "../services/authSession.service.js";
import { isAppBrowserLoginEnabled, readBrowserLogin } from "../config/appBrowserLogin.js";
import { issueBrowserCode, sendBackToApp } from "../services/appBrowserLogin.service.js";
import { setCsrfCookie } from "../utils/csrfCookie.js";
import {
  createOAuthState,
  generateOAuthNonce,
  isDevLoginEnabled,
  isLoopbackAddress,
  OAUTH_STATE_MAX_AGE_MS,
  verifyOAuthState,
} from "../utils/oauthState.js";

const router = express.Router();
const isProd = process.env.NODE_ENV === "production";

router.use(requireAuthCutoverOpen);

// ===== COOKIE HELPERS =====
const getAuthCookieOptions = (maxAge = null) => {
  const options = {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "lax",
    path: "/",
  };

  if (maxAge !== null) {
    options.maxAge = maxAge;
  }

  return options;
};

const setAuthCookies = (
  res,
  accessToken,
  refreshToken,
  refreshTokenMaxAgeMs = REFRESH_TOKEN_MAX_AGE_MS,
) => {
  // Xóa cookie cũ (không có domain) để tránh trùng lặp trên production
  if (isProd) {
    res.clearCookie("csrfToken", { path: "/", httpOnly: false, secure: true, sameSite: "none" });
    res.clearCookie("accessToken", { path: "/", httpOnly: true, secure: true, sameSite: "none" });
    res.clearCookie("refreshToken", { path: "/", httpOnly: true, secure: true, sameSite: "none" });
  }

  res.cookie("accessToken", accessToken, getAuthCookieOptions(ACCESS_TOKEN_MAX_AGE_MS));
  res.cookie(
    "refreshToken",
    refreshToken,
    getAuthCookieOptions(refreshTokenMaxAgeMs),
  );

  setCsrfCookie(res, issueCsrfToken(refreshToken));
};

// ===== OAUTH STATE HELPERS (HMAC signed) =====
const OAUTH_STATE_COOKIE = "googleOAuthState";
const OAUTH_CALLBACK_PATH = "/api/auth/google/callback";
const getOAuthStateCookieOptions = (includeMaxAge = true) => ({
  httpOnly: true,
  secure: isProd,
  sameSite: "lax",
  path: OAUTH_CALLBACK_PATH,
  ...(includeMaxAge ? { maxAge: OAUTH_STATE_MAX_AGE_MS } : {}),
});

// Redirect allowlist: production + localhost + explicit previews
const getRedirectAllowlist = () => {
  const list = [process.env.CLIENT_URL];
  if (!isProd) list.push("http://localhost:5173");
  const previews = process.env.PREVIEW_ORIGINS
    ? process.env.PREVIEW_ORIGINS.split(",").map((o) => o.trim())
    : [];
  return [...list, ...previews].filter(Boolean);
};

const rejectInvalidOAuthState = (req, res, next) => {
  const decoded = verifyOAuthState({
    state: req.query.state,
    secret: process.env.JWT_SECRET,
    expectedNonce: req.cookies[OAUTH_STATE_COOKIE],
  });
  res.clearCookie(
    OAUTH_STATE_COOKIE,
    getOAuthStateCookieOptions(false),
  );
  if (!decoded) {
    const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";
    return res.redirect(`${clientUrl}/login?error=invalid_oauth_state`);
  }
  req.googleOAuthState = decoded;
  return next();
};

// ===== GOOGLE OAUTH =====
const redirectToGoogle = (req, res, next) => {
  const clientUrl = req.query.client_url || process.env.CLIENT_URL;
  const nonce = generateOAuthNonce();
  const state = createOAuthState({
    secret: process.env.JWT_SECRET,
    clientUrl,
    nonce,
    app: req.appLogin,
  });
  res.cookie(
    OAUTH_STATE_COOKIE,
    nonce,
    getOAuthStateCookieOptions(),
  );

  passport.authenticate("google", {
    scope: ["profile", "email"],
    prompt: "select_account",
    state: state,
  })(req, res, next);
};

router.get("/google", redirectToGoogle);

// Expo Go không có SDK Google, nên bản thử trên staging đăng nhập qua trình duyệt.
router.get("/google/app", (req, res, next) => {
  req.appLogin = isAppBrowserLoginEnabled() ? readBrowserLogin(req.query) : null;
  if (req.appLogin) return next();
  return sendApiError(res, { status: 404, code: "NOT_FOUND" }, "auth.app_browser_rejected", {
    fallbackMessage: "Không tìm thấy nội dung bạn cần.",
  });
}, redirectToGoogle);

// Passport mặc định bỏ thông báo khi từ chối đăng nhập. Chỉ trả câu do hệ
// thống kiểm soát, vì info và error cũng có thể đến từ nhà cung cấp.
const authenticateGoogle = (req, res, next) => {
  return passport.authenticate("google", { session: false }, (error, user, info) => {
    const appLogin = req.googleOAuthState?.app;
    if (error) {
      const failure = new Error("Google sign-in failed");
      if (!appLogin) return sendApiError(res, failure, "auth.google_callback_failed");
      safeLog.error("auth.google_callback_failed", failure);
    }
    if (!user && appLogin) return sendBackToApp(res, appLogin);
    if (!user) {
      if (info?.code === "IDENTITY_ALREADY_LINKED") {
        return res.status(409).json({
          success: false, code: "IDENTITY_ALREADY_LINKED", message: GOOGLE_CONFLICT_MESSAGE,
        });
      }
      return res.status(401).json({
        success: false, code: "IDENTITY_INVALID",
        message: "Không thể xác minh tài khoản Google. Vui lòng đăng nhập lại.",
      });
    }
    req.user = user;
    return next();
  })(req, res, next);
};

router.get(
  "/google/callback",
  rejectInvalidOAuthState,
  authenticateGoogle,
  async (req, res) => {
    try {
      const user = req.user;

      // App chỉ nhận mã đổi một lần. Trình duyệt không được cấp cookie đăng nhập.
      const appLogin = req.googleOAuthState?.app;
      if (appLogin) {
        return sendBackToApp(res, appLogin, isAppBrowserLoginEnabled() && issueBrowserCode(user._id, appLogin.challenge));
      }
      
      // Mặc định là CLIENT_URL trong env
      let clientUrl = process.env.CLIENT_URL;

      const stateClientUrl = req.googleOAuthState?.clientUrl;
      if (stateClientUrl) {
        const allowlist = getRedirectAllowlist();
        if (allowlist.includes(stateClientUrl)) {
          clientUrl = stateClientUrl;
        }
      }

      if (!user) {
        return res.redirect(
          `${clientUrl}/login?error=google_auth`,
        );
      }

      const session = await createAuthSession(user, { userAgent: req.get("user-agent"), interactive: true });

      setAuthCookies(
        res,
        session.accessToken,
        session.refreshToken,
        session.refreshTokenMaxAgeMs,
      );

      return res.redirect(`${clientUrl}/login-success`);
    } catch {
      safeLog.error("auth.google_callback_failed", new Error("Web session creation failed"));
      // Fallback url nếu lỗi ko lấy được state
      return res.redirect(`${process.env.CLIENT_URL}/login?error=server`);
    }
  },
);

// ===== DEV BYPASS LOGIN =====
if (isDevLoginEnabled(process.env)) {
  router.get("/dev-login", async (req, res) => {
    try {
      if (!isLoopbackAddress(req.socket?.remoteAddress || req.ip)) {
        return res.status(404).json({
          success: false,
          message: "Not found",
        });
      }
      const { email } = req.query;
      const User = (await import("../models/User.js")).default;
      const user = await User.findOne({ email });
      if (!user) {
        return res.status(404).json({ success: false, message: "User not found" });
      }

      const session = await createAuthSession(user, { userAgent: req.get("user-agent") });

      setAuthCookies(
        res,
        session.accessToken,
        session.refreshToken,
        session.refreshTokenMaxAgeMs,
      );
      return res.redirect(`${process.env.CLIENT_URL || "http://localhost:5173"}/login-success`);
    } catch (err) {
      safeLog.error("auth.google_callback_unhandled", err);
      return res.status(500).json({ success: false, message: "Dev login failed" });
    }
  });
}

router.get("/sessions", protect, getMySessions);
router.delete("/sessions/:id", protect, csrfProtection, validateSessionId, revokeSession);
router.delete("/sessions", protect, csrfProtection, revokeOtherSessions);

// ===== REFRESH / LOGOUT =====
router.post("/refresh", csrfProtection, refreshTokenController);
router.post("/logout", csrfProtection, logout);

export default router;
