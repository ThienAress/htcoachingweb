import { APP_CLIENT_TYPES } from "../../config/authAudiences.js";
import { readProviderConfig } from "../../config/providerAuth.js";
import {
  getMySessions, revokeOtherSessions, revokeSession,
} from "../../controllers/authSessions.controller.js";
import { createAppAuthController, logout, refresh } from "../../controllers/v1/authApp.controller.js";
import { defineRoute } from "./defineRoute.js";
import { validateV1 } from "./validate.js";

const noInput = validateV1();
const sessionParams = validateV1({ params: { id: { type: "string", pattern: "^[a-fA-F0-9]{24}$" } } });

const text = (maxLength) => ({ type: "string", minLength: 1, maxLength });
const deviceLabel = text(80);
const googleLogin = validateV1({
  body: { idToken: text(16384), nonce: text(512), clientType: { enum: APP_CLIENT_TYPES }, deviceLabel },
  required: ["idToken", "clientType"],
});
const appleFields = {
  identityToken: text(16384), authorizationCode: text(4096), rawNonce: text(512),
  clientType: { const: "ios" }, fullName: text(150), deviceLabel,
};
const appleLogin = validateV1({ body: appleFields, required: ["identityToken", "rawNonce", "clientType"] });
const appleLink = validateV1({ body: appleFields, required: ["identityToken", "rawNonce"] });
const appRefresh = validateV1({
  body: { refreshToken: text(4096), reason: { enum: ["foreground", "background"] } },
  required: ["refreshToken"],
});
const appleDisabled = (_req, res) => res.status(503).json({
  success: false, code: "APPLE_SIGN_IN_DISABLED",
  message: "Đăng nhập bằng Apple chưa sẵn sàng. Vui lòng dùng cách đăng nhập khác.",
});

export const registerAuthRoutes = (router, { env, fetchImpl } = {}) => {
  const config = readProviderConfig(env);
  const { loginGoogle, loginApple, linkApple } = createAppAuthController({ config, fetchImpl });
  defineRoute(router, {
    method: "post", path: "/auth/google", auth: "public",
    operation: "auth.google", validate: googleLogin, handler: loginGoogle,
  });
  defineRoute(router, {
    method: "post", path: "/auth/apple", auth: "public",
    operation: "auth.apple", validate: config.apple ? appleLogin : appleDisabled, handler: loginApple,
  });
  defineRoute(router, {
    method: "post", path: "/auth/identities/apple", auth: "bearer",
    operation: "auth.apple.link", validate: config.apple ? appleLink : appleDisabled, handler: linkApple,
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
    operation: "auth.sessions.revoke", validate: sessionParams, handler: revokeSession,
  });
  defineRoute(router, {
    method: "delete", path: "/auth/sessions", auth: "cookie|bearer",
    operation: "auth.sessions.revoke_others", validate: noInput, handler: revokeOtherSessions,
  });
};
