import { sanitizeF1IntakeDraftData } from "../../constants/f1IntakeDraft.js";
import {
  completeF1Intake,
  findLatestF1Intake,
  storeF1IntakeDraft,
} from "../../services/f1Intake.service.js";
import { F1Customer, assertCustomerAccess } from "./shared.js";

export const getLatestIntake = async (req, res, next) => {
  try {
    const customer = await F1Customer.findById(req.params.id);
    assertCustomerAccess(customer, req);

    return res.json({
      success: true,
      data: await findLatestF1Intake(customer._id),
    });
  } catch (error) {
    return next(error);
  }
};

export const saveIntakeDraft = async (req, res, next) => {
  try {
    const customer = await F1Customer.findById(req.params.id);
    assertCustomerAccess(customer, req);

    const step = Number(req.body.step);
    const incoming = req.body.data || {};
    const sanitizedDraft = sanitizeF1IntakeDraftData({ step, data: incoming });
    if (!sanitizedDraft) {
      return res.status(400).json({
        success: false,
        message: "Dữ liệu bản nháp không đúng với bước khảo sát hiện tại",
      });
    }

    return res.json({
      success: true,
      data: await storeF1IntakeDraft({ customer, actorId: req.user.id, step, ...sanitizedDraft }),
      message: "Đã lưu nháp khảo sát",
    });
  } catch (error) {
    return next(error);
  }
};

export const submitIntake = async (req, res, next) => {
  try {
    const customer = await F1Customer.findById(req.params.id);
    assertCustomerAccess(customer, req);

    return res.json({
      success: true,
      data: await completeF1Intake({ customer, actorId: req.user.id, input: req.body }),
      message: "Hoàn tất khảo sát thành công",
    });
  } catch (error) {
    return next(error);
  }
};
