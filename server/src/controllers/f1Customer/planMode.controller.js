import { auditContext } from "../../services/f1Customers.service.js";
import { switchF1PlanMode } from "../../services/f1PlanMode.service.js";
import { F1Customer, assertCustomerAccess } from "./shared.js";

// HLV đổi cách dựng giai đoạn: chỉ một lần, áp dụng từ giai đoạn kế tiếp, không đụng các giai đoạn đã tạo.
export const switchPlanMode = async (req, res, next) => {
  try {
    const customer = await F1Customer.findById(req.params.id);
    assertCustomerAccess(customer, req);
    const data = await switchF1PlanMode({ customer, target: req.body.mode, actor: req.user, context: auditContext(req) });
    return res.json({
      success: true,
      data,
      message: `Đã thay đổi cách dự đoán, áp dụng từ giai đoạn ${data.switchedAtStage}.`,
    });
  } catch (error) {
    return next(error);
  }
};
