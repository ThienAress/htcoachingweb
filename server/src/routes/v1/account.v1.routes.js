import { deleteAccountRequest } from "@htcoaching/contracts";
import { createDeleteAccount, getDeletionPreview } from "../../controllers/v1/account.v1.controller.js";
import { deletionPreviewLimiter, selfDeletionLimiter } from "../../middlewares/rateLimit.js";
import { defineRoute } from "./defineRoute.js";
import { validateV1 } from "./validate.js";

export const registerAccountRoutes = (router, { env, fetchImpl } = {}) => {
  defineRoute(router, {
    method: "get", path: "/me/deletion-preview", auth: "cookie|bearer",
    operation: "me.deletion_preview", userLimiter: deletionPreviewLimiter,
    validate: validateV1(), handler: getDeletionPreview,
  });
  defineRoute(router, {
    method: "delete", path: "/me", auth: "cookie|bearer", operation: "me.delete",
    userLimiter: selfDeletionLimiter,
    validate: validateV1({ body: deleteAccountRequest }), handler: createDeleteAccount({ env, fetchImpl }),
  });
};
