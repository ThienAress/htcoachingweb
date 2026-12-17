import {
  getMySessions, revokeOtherSessions, revokeSession,
} from "../../controllers/authSessions.controller.js";
import { defineRoute } from "./defineRoute.js";
import { validateV1 } from "./validate.js";

const noInput = validateV1();
const sessionParams = validateV1({ params: { id: { type: "string", pattern: "^[a-fA-F0-9]{24}$" } } });

export const registerAuthRoutes = (router) => {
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
