import { decideF1TestPermission } from "../../services/f1Intake.service.js";
import { F1Customer, assertCustomerAccess } from "./shared.js";

export const reviewTestPermission = async (req, res, next) => {
  try {
    const customer = await F1Customer.findById(req.params.id);
    assertCustomerAccess(customer, req);

    const { message, ...data } = await decideF1TestPermission({
      customer,
      actorId: req.user.id,
      decision: req.body?.decision,
      note: (req.body?.reviewNote || "").trim(),
    });
    return res.json({ success: true, message, data });
  } catch (error) {
    return next(error);
  }
};
