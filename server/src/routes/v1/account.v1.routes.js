import multer from "multer";
import { avatarResponse, contactRequest, contactResponse, deleteAccountRequest } from "@htcoaching/contracts";
import { createDeleteAccount, getDeletionPreview } from "../../controllers/v1/account.v1.controller.js";
import { respond } from "../../controllers/v1/respond.js";
import {
  avatarUploadLimiter, deletionPreviewLimiter, selfDeletionLimiter, v1IpLimiter, v1ReadLimiter, v1WriteLimiter,
} from "../../middlewares/rateLimit.js";
import { changeContact, readContact } from "../../services/authUser.service.js";
import { replaceAvatar } from "../../services/avatarUpload.service.js";
import { MAX_MEAL_PHOTO_BYTES } from "../../services/mealPhoto.service.js";
import { defineRoute } from "./defineRoute.js";
import { validateV1 } from "./validate.js";

const readFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_MEAL_PHOTO_BYTES, files: 1, fields: 0, parts: 2 },
}).single("photo");
const validateEmpty = validateV1();

// Tệp quá lớn hoặc sai cách gửi để trống buffer, dịch vụ trả cùng một lỗi ảnh chưa hợp lệ.
const readAvatar = (req, res, next) => validateEmpty(req, res, () =>
  readFile(req, res, error => {
    req.avatar = error ? undefined : req.file?.buffer;
    next();
  }));

export const registerAccountRoutes = (router, { env, fetchImpl } = {}) => {
  defineRoute(router, {
    method: "get", path: "/me/deletion-preview", auth: "cookie|bearer",
    operation: "me.deletion_preview", userLimiter: deletionPreviewLimiter,
    validate: validateV1(), handler: getDeletionPreview,
  });
  defineRoute(router, {
    method: "get", path: "/me/profile", auth: "bearer", operation: "me.contact",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: validateV1(), handler: respond(contactResponse, req => readContact(req.user.id)),
  });
  defineRoute(router, {
    method: "patch", path: "/me/profile", auth: "bearer", operation: "me.change_contact",
    limiter: v1IpLimiter, userLimiter: v1WriteLimiter,
    validate: validateV1({ body: contactRequest }), handler: respond(contactResponse, req => changeContact(req.user.id, req.body)),
  });
  defineRoute(router, {
    method: "put", path: "/me/avatar", auth: "bearer", operation: "me.avatar",
    limiter: v1IpLimiter, userLimiter: [v1WriteLimiter, avatarUploadLimiter],
    validate: readAvatar, handler: respond(avatarResponse, req => replaceAvatar(req.user.id, req.avatar)),
  });
  defineRoute(router, {
    method: "delete", path: "/me", auth: "cookie|bearer", operation: "me.delete",
    userLimiter: selfDeletionLimiter,
    validate: validateV1({ body: deleteAccountRequest }), handler: createDeleteAccount({ env, fetchImpl }),
  });
};
