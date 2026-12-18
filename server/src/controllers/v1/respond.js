import { sendApiError } from "../../utils/sendApiError.js";

const remap = {
  JOURNAL_EDIT_WINDOW_CLOSED: "DAY_LOCKED",
  NUTRITION_ALREADY_SUBMITTED: "DAY_LOCKED",
  MEAL_ENTRY_UPDATE_LIMIT_REACHED: "MEAL_EDIT_LIMIT_REACHED",
  COACHING_COMMENT_FORBIDDEN: "COMMENT_TARGET_NOT_FOUND",
};

const messages = {
  MEAL_EDIT_LIMIT_REACHED: "Bữa ăn này đã dùng hết lượt sửa.",
  DAY_LOCKED: "Ngày này đã gửi báo cáo hoặc đã hết hạn cập nhật.",
  MEAL_LIMIT_REACHED: "Mỗi ngày chỉ ghi được tối đa 10 bữa ăn.",
  NUTRITION_EATEN_MEAL_REQUIRED: "Hãy xác nhận ít nhất một bữa đã ăn trước khi gửi.",
  MEAL_PLAN_FOOD_NOT_FOUND: "Thực phẩm này không thuộc bữa ăn đã chọn.",
  MEAL_PLAN_ASSIGNMENT_REQUIRED: "Hãy chọn thực đơn trước khi ghi bữa ăn.",
  MEAL_PLAN_MEAL_NOT_FOUND: "Bữa ăn này không có trong thực đơn đang áp dụng.",
  RECIPE_NOT_AVAILABLE: "Công thức này không còn khả dụng.",
  COMMENT_TEXT_ONLY: "Vui lòng viết nhận xét bằng văn bản và bỏ các đường liên kết.",
  STALE_COMMENT_REVISION: "Nhận xét đã thay đổi. Vui lòng tải lại.",
  MEAL_PHOTO_NOT_FOUND: "Không tìm thấy ảnh bữa ăn.",
  MEAL_PHOTO_IN_USE: "Ảnh này đã gắn với một bữa ăn khác.",
  INVALID_MEAL_PHOTO: "Ảnh chưa hợp lệ. Vui lòng chọn một ảnh khác, tối đa 5 MB.",
  INVALID_DATE_KEY: "Ngày không hợp lệ. Vui lòng chọn lại ngày.",
  NOTIFICATION_NOT_FOUND: "Không tìm thấy thông báo.",
  STALE_NOTIFICATION_PREFERENCE: "Tuỳ chọn đã thay đổi. Vui lòng tải lại rồi thử lại.",
  EMAIL_NOTIFICATION_NOT_ELIGIBLE: "Bạn cần có gói tập còn hiệu lực và được phân công HLV để chỉnh email thông báo.",
};

export const respond = (schema, load) => async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  try {
    const data = await load(req, res);
    return res.json(schema.parse({ success: true, data }));
  } catch (error) {
    const original = error.codeName ?? error.code;
    const code = Object.hasOwn(remap, original) ? remap[original] : original;
    let status = error.statusCode ?? error.status;
    if (code === "DAY_LOCKED") status = 409;
    if (code === "COMMENT_TARGET_NOT_FOUND") status = 404;
    if (status === 503) {
      return sendApiError(res, { status, code }, req.v1Operation);
    }
    if (status >= 400 && status < 500) {
      return sendApiError(res, { status, code }, req.v1Operation, {
        fallbackMessage: Object.hasOwn(messages, code) ? messages[code] : undefined,
      });
    }
    // Không chuyển lỗi Zod/driver có thể chứa giá trị dữ liệu vào log.
    return sendApiError(res, new Error("Customer request failed"), req.v1Operation);
  }
};
