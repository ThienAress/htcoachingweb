import {
  appleLinkRequest, appleLoginRequest, browserLoginRequest, googleLoginRequest, reauthenticationRequest, refreshRequest, sessionParams,
} from "@htcoaching/contracts";
import { isAppBrowserLoginEnabled } from "../../config/appBrowserLogin.js";
import { readProviderConfig } from "../../config/providerAuth.js";
import {
  getMySessions, revokeOtherSessions, revokeSession,
} from "../../controllers/authSessions.controller.js";
import { createAppAuthController, loginBrowser, logout, refresh } from "../../controllers/v1/authApp.controller.js";
import { defineRoute } from "./defineRoute.js";
import { validateV1 } from "./validate.js";

const noInput = validateV1();
const revokeOne = validateV1({ params: sessionParams });
const googleLogin = validateV1({ body: googleLoginRequest });
const appleLogin = validateV1({ body: appleLoginRequest });
const appleLink = validateV1({ body: appleLinkRequest });
const appRefresh = validateV1({ body: refreshRequest });
const validateBrowserLogin = validateV1({ body: browserLoginRequest });
const browserLogin = (req, res, next) => {
  if (isAppBrowserLoginEnabled()) return validateBrowserLogin(req, res, next);
  return res.status(404).json({
    success: false, code: "NOT_FOUND", message: "Không tìm thấy nội dung bạn cần.",
  });
};
const appleDisabled = (_req, res) => res.status(503).json({
  success: false, code: "APPLE_SIGN_IN_DISABLED",
  message: "Đăng nhập bằng Apple chưa sẵn sàng. Vui lòng dùng cách đăng nhập khác.",
});

export const registerAuthRoutes = (router, { env, fetchImpl } = {}) => {
  const config = readProviderConfig(env);
  const { loginGoogle, loginApple, linkApple, reauthenticate } = createAppAuthController({ config, fetchImpl });
  defineRoute(router, {
    method: "post", path: "/auth/google", auth: "public",
    operation: "auth.google", validate: googleLogin, handler: loginGoogle,
  });
  defineRoute(router, {
    method: "post", path: "/auth/apple", auth: "public",
    operation: "auth.apple", validate: config.apple ? appleLogin : appleDisabled, handler: loginApple,
  });
  defineRoute(router, {
    method: "post", path: "/auth/browser", auth: "public",
    operation: "auth.browser", validate: browserLogin, handler: loginBrowser,
  });
  defineRoute(router, {
    method: "post", path: "/auth/identities/apple", auth: "bearer",
    operation: "auth.apple.link", validate: config.apple ? appleLink : appleDisabled, handler: linkApple,
  });
  defineRoute(router, {
    method: "post", path: "/auth/reauthentications", auth: "bearer",
    operation: "auth.reauthenticate", validate: validateV1({ body: reauthenticationRequest }), handler: reauthenticate,
  });
  defineRoute(router, {
    method: "post", path: "/auth/refresh", auth: "public",
    operation: "auth.refresh", validate: appRefresh, handler: refresh,
  });
  defineRoute(router, {
    method: "post", path: "/auth/logout", auth: "bearer",
    operation: "auth.logout", validate: noInput, handler: logout,
  });
  defineRoute(router, {
    method: "get", path: "/auth/sessions", auth: "cookie|bearer",
    operation: "auth.sessions.list", validate: noInput, handler: getMySessions,
  });
  defineRoute(router, {
    method: "delete", path: "/auth/sessions/:id", auth: "cookie|bearer",
    operation: "auth.sessions.revoke", validate: revokeOne, handler: revokeSession,
  });
  defineRoute(router, {
    method: "delete", path: "/auth/sessions", auth: "cookie|bearer",
    operation: "auth.sessions.revoke_others", validate: noInput, handler: revokeOtherSessions,
  });
};
