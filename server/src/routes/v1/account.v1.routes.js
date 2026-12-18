import { deleteAccountRequest } from "@htcoaching/contracts";
import { createDeleteAccount, getDeletionPreview } from "../../controllers/v1/account.v1.controller.js";
import { defineRoute } from "./defineRoute.js";
import { validateV1 } from "./validate.js";

export const registerAccountRoutes = (router, { env, fetchImpl } = {}) => {
  defineRoute(router, {
    method: "get", path: "/me/deletion-preview", auth: "cookie|bearer",
    operation: "me.deletion_preview", validate: validateV1(), handler: getDeletionPreview,
  });
  defineRoute(router, {
    method: "delete", path: "/me", auth: "cookie|bearer", operation: "me.delete",
    validate: validateV1({ body: deleteAccountRequest }), handler: createDeleteAccount({ env, fetchImpl }),
  });
};
