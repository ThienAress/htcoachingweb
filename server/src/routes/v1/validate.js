import { emptyInput } from "@htcoaching/contracts";

export const validateV1 = ({ body = emptyInput, params = emptyInput } = {}) => {
  return (req, res, next) => {
    const input = req.body === undefined ? {} : req.body;
    if (!params.safeParse(req.params).success) {
      return res.status(400).json({
        success: false, code: "SESSION_ID_INVALID",
        message: "Mã phiên đăng nhập không hợp lệ. Vui lòng tải lại danh sách.",
      });
    }
    if (!body.safeParse(input).success || Object.keys(req.query).length !== 0) {
      return res.status(400).json({
        success: false, code: "VALIDATION_FAILED",
        message: "Thông tin chưa hợp lệ. Vui lòng kiểm tra lại rồi thử lại.",
      });
    }
    return next();
  };
};
