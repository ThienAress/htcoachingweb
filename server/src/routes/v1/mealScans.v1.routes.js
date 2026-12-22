import multer from "multer";
import sharp from "sharp";
import { mealScanKey, mealScanRequest } from "@htcoaching/contracts";
import { canScanMeals } from "../../config/appMealScan.js";
import { analyze, readQuota } from "../../controllers/v1/mealScans.v1.controller.js";
import { enforceAiCredits, enforceMealScanTrial } from "../../middlewares/aiCredits.js";
import { mealScanLimiter } from "../../middlewares/aiRateLimit.js";
import { meterAiUsage } from "../../middlewares/aiUsageMeter.js";
import { MAX_MEAL_SCAN_IMAGE_BYTES, validateMealScanImage } from "../../middlewares/mealScanImage.js";
import { v1IpLimiter, v1ReadLimiter, v1WriteLimiter } from "../../middlewares/rateLimit.js";
import { resolveServiceAccessTierMiddleware } from "../../middlewares/resolveServiceAccessTier.js";
import { sendApiError } from "../../utils/sendApiError.js";
import { defineRoute } from "./defineRoute.js";
import { validateV1 } from "./validate.js";

const readFile = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fields: 2, parts: 4, fileSize: MAX_MEAL_SCAN_IMAGE_BYTES + 1, fieldSize: 8192 },
}).single("photo");
const validateEmpty = validateV1();

const checkAccess = (req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  if (!canScanMeals(req.user)) {
    return sendApiError(res, { status: 403, code: "APP_MEAL_SCAN_DISABLED" }, req.v1Operation, {
      fallbackMessage: "Quét món ăn chưa bật cho tài khoản của bạn.",
    });
  }
  req.mealScanActor = { kind: "user", userId: req.user.id };
  return validateEmpty(req, res, next);
};

const parseFields = (fields = {}) => {
  if (fields.declaredIngredients !== undefined && typeof fields.declaredIngredients !== "string") {
    return { success: false };
  }
  try {
    return mealScanRequest.safeParse({
      ...fields,
      providerDataUseAccepted: fields.providerDataUseAccepted === "true",
      declaredIngredients: fields.declaredIngredients === undefined
        ? undefined : JSON.parse(fields.declaredIngredients),
    });
  } catch {
    return { success: false };
  }
};

async function validPhoto({ mimetype, buffer }) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(mimetype)) return false;
  try {
    const image = sharp(buffer, { limitInputPixels: 20_000_000, failOn: "warning" });
    const { format, pages } = await image.metadata();
    if ("image/" + format !== mimetype || (pages ?? 1) !== 1) return false;
    // Đọc cả ảnh để từ chối tệp bị cắt dở trước khi giữ lượt.
    await image.resize(1, 1).raw().toBuffer();
    return true;
  } catch {
    return false;
  }
}

const parseScan = (req, res, next) => checkAccess(req, res, () => {
  const reject = (code, fallbackMessage, status = 400) =>
    sendApiError(res, { status, code }, req.v1Operation, { fallbackMessage });
  const key = mealScanKey.safeParse(req.get("Idempotency-Key"));
  if (!key.success) return reject("INVALID_IDEMPOTENCY_KEY", "Vui lòng chọn lại ảnh để quét.");
  readFile(req, res, async error => {
    if (error?.code === "LIMIT_FILE_SIZE" || req.file?.size > MAX_MEAL_SCAN_IMAGE_BYTES) {
      return reject("MEAL_SCAN_IMAGE_TOO_LARGE", "Ảnh sau khi nén không được vượt quá 300 KB.", 413);
    }
    if (error || !req.file?.buffer?.length || !await validPhoto(req.file)) {
      return reject("MEAL_SCAN_IMAGE_TYPE_INVALID", "Vui lòng chọn một ảnh JPEG, PNG hoặc WebP hợp lệ.");
    }
    if (req.body.providerDataUseAccepted !== "true") {
      return reject("MEAL_SCAN_DATA_USE_CONSENT_REQUIRED", "Hãy xác nhận đồng ý xử lý ảnh trước khi phân tích.");
    }
    const fields = parseFields(req.body);
    if (!fields.success) {
      return reject("MEAL_SCAN_DECLARED_INGREDIENTS_INVALID", "Hãy kiểm tra lại thành phần và khối lượng.");
    }
    req.mealScanOperationKey = "meal_scan/" + key.data.toLowerCase();
    req.body = {
      ...fields.data, locale: "vi",
      image: "data:" + req.file.mimetype + ";base64," + req.file.buffer.toString("base64"),
    };
    delete req.file;
    return validateMealScanImage(req, res, next);
  });
});

export const registerMealScanRoutes = router => {
  defineRoute(router, {
    method: "get", path: "/meal-scan-quotas/me", operation: "meal_scan.quota", auth: "bearer",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: checkAccess, handler: readQuota,
  });
  defineRoute(router, {
    method: "post", path: "/meal-scans", operation: "meal_scan", auth: "bearer",
    limiter: v1IpLimiter, userLimiter: v1WriteLimiter,
    validate: parseScan,
    afterValidate: [
      resolveServiceAccessTierMiddleware, mealScanLimiter, enforceMealScanTrial,
      enforceAiCredits("meal_scan"), meterAiUsage("meal_scan"),
    ],
    handler: analyze,
  });
};
