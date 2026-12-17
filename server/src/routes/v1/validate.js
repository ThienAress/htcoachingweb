import Ajv from "ajv";

// TODO(ADR 0006): thay adapter Ajv bằng schema Zod từ packages/contracts.
const ajv = new Ajv({ ownProperties: true, strict: true });

const objectSchema = (properties, required) => ({
  type: "object", properties, required, additionalProperties: false,
});

export const validateV1 = ({ body = {}, required = [], params = {} } = {}) => {
  const validBody = ajv.compile(objectSchema(body, required));
  const validParams = ajv.compile(objectSchema(params, Object.keys(params)));
  return (req, res, next) => {
    const input = req.body === undefined ? {} : req.body;
    if (!validParams(req.params)) {
      return res.status(400).json({
        success: false, code: "SESSION_ID_INVALID",
        message: "Mã phiên đăng nhập không hợp lệ. Vui lòng tải lại danh sách.",
      });
    }
    if (!validBody(input) || Object.keys(req.query).length !== 0) {
      return res.status(400).json({
        success: false, code: "VALIDATION_FAILED",
        message: "Thông tin chưa hợp lệ. Vui lòng kiểm tra lại rồi thử lại.",
      });
    }
    return next();
  };
};
