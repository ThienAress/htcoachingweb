import multer from "multer";
import { mealPhotoKey, mealPhotoParams, mealPhotoResponse, mealPhotoUrlResponse } from "@htcoaching/contracts";
import { respond } from "../../controllers/v1/respond.js";
import { mealPhotoUploadLimiter } from "../../middlewares/rateLimit.js";
import { getMealPhotoUrl, MAX_MEAL_PHOTO_BYTES, uploadMealPhoto } from "../../services/mealPhoto.service.js";
import { sendApiError } from "../../utils/sendApiError.js";
import { defineRoute } from "./defineRoute.js";
import { platformInput } from "./validate.js";

const readFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_MEAL_PHOTO_BYTES + 1, files: 1, fields: 0, parts: 2 },
}).single("photo");
const validateRequest = platformInput();

const parseUpload = (req, res, next) => validateRequest(req, res, () => {
  const key = mealPhotoKey.safeParse(req.get("Idempotency-Key"));
  if (!key.success) {
    return sendApiError(res, { status: 400, code: "INVALID_IDEMPOTENCY_KEY" }, req.v1Operation, {
      fallbackMessage: "Mã gửi ảnh chưa hợp lệ. Vui lòng chọn lại ảnh.",
    });
  }
  req.photoClientKey = key.data;
  readFile(req, res, error => {
    if (error || !req.file?.buffer?.length || req.file.size > MAX_MEAL_PHOTO_BYTES) {
      return sendApiError(res, { status: 400, code: "INVALID_MEAL_PHOTO" }, req.v1Operation, {
        fallbackMessage: "Vui lòng chọn một ảnh hợp lệ, tối đa 5 MB.",
      });
    }
    return next();
  });
});

export const registerMealPhotoRoutes = router => {
  defineRoute(router, {
    method: "post", path: "/meal-photos", operation: "meal_photo.upload", auth: "bearer",
    userLimiter: mealPhotoUploadLimiter, validate: parseUpload,
    handler: respond(mealPhotoResponse, req => uploadMealPhoto({
      actor: req.user, authSessionId: req.authSessionId, clientKey: req.photoClientKey, buffer: req.file.buffer,
    })),
  });
  defineRoute(router, {
    method: "get", path: "/meal-photos/:photoId/url", operation: "meal_photo.read", auth: "bearer",
    validate: platformInput({
      params: mealPhotoParams,
      paramsError: { success: false, code: "INVALID_MEAL_PHOTO_ID", message: "Ảnh đã chọn chưa hợp lệ." },
    }),
    handler: respond(mealPhotoUrlResponse, req => getMealPhotoUrl({ actor: req.user, photoId: req.params.photoId })),
  });
};
