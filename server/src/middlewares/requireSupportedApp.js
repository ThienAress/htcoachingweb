import { isAppOutdated } from "../config/appVersions.js";
import { sendApiError } from "../utils/sendApiError.js";

// Bản cũ vẫn làm mới và kết thúc được phiên, để đăng xuất thu hồi phiên thật trên máy chủ.
const always = new Set(["auth.refresh", "auth.logout"]);

/** Bản app thấp hơn mức tối thiểu chỉ nhận lời nhắc cập nhật (ADR 0007). Web không gửi hai header này. */
export const requireSupportedApp = (req, res, next) => {
  if (always.has(req.v1Operation) || !isAppOutdated(req.get("X-App-Platform"), req.get("X-App-Version"))) return next();
  return sendApiError(res, { status: 426, code: "APP_UPDATE_REQUIRED" }, req.v1Operation, {
    fallbackMessage: "Bản app đang dùng đã cũ. Hãy cập nhật app để dùng tiếp.",
  });
};
