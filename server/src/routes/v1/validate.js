import { emptyInput } from "@htcoaching/contracts";
import { requireTodayPlatform } from "../../middlewares/todayPlatform.middleware.js";

export const platformInput = options => {
  const validate = validateV1(options);
  return (req, res, next) => requireTodayPlatform(req, res, () => validate(req, res, next));
};

export const validateV1 = ({ body = emptyInput, params = emptyInput, query = emptyInput, paramsError } = {}) => {
  return (req, res, next) => {
    const input = req.body === undefined ? {} : req.body;
    if (!params.safeParse(req.params).success) {
      return res.status(400).json(paramsError ?? {
        success: false, code: "SESSION_ID_INVALID",
        message: "Mã phiên đăng nhập không hợp lệ. Vui lòng tải lại danh sách.",
      });
    }
    if (!body.safeParse(input).success || !query.safeParse(req.query).success) {
      return res.status(400).json({
        success: false, code: "VALIDATION_FAILED",
        message: "Thông tin chưa hợp lệ. Vui lòng kiểm tra lại rồi thử lại.",
      });
    }
    return next();
  };
};
