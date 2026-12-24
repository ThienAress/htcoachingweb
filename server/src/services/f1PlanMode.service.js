import AuditLog from "../models/AuditLog.js";
import F1Customer from "../models/F1Customer.js";
import F1PhaseReview from "../models/F1PhaseReview.js";
import F1ResultPrediction from "../models/F1ResultPrediction.js";
import { PLAN_MODES, describePlanMode, planModeError } from "../controllers/f1Customer/planMode.helpers.js";

const lockedError = () => planModeError(
  "Khách hàng này đã thay đổi cách dự đoán một lần, không thể thay đổi nữa.", "F1_PLAN_MODE_LOCKED",
);

/** HLV đổi cách dựng giai đoạn: chỉ một lần, áp dụng từ giai đoạn kế tiếp, không đụng các giai đoạn đã tạo. Dùng chung cho web và app. */
export async function switchF1PlanMode({ customer, target, actor, context }) {
  if (!PLAN_MODES.includes(target)) throw planModeError("Cách dựng giai đoạn không hợp lệ", "F1_PLAN_MODE_INVALID", 400);
  const prediction = await F1ResultPrediction.findOne({ customerId: customer._id }).sort({ createdAt: -1 }).select("planSource").lean();
  if (!prediction) throw planModeError("Cần tạo dự đoán kết quả trước.", "F1_PREDICTION_REQUIRED", 400);

  const state = describePlanMode({ customer, prediction });
  if (state.locked) throw lockedError();
  if (target === state.current) throw planModeError("Cách dựng này đang được dùng.", "F1_PLAN_MODE_UNCHANGED");

  const reviews = await F1PhaseReview.find({ customerId: customer._id, predictionId: prediction._id }).select("stageOrder profileConfirmedAt").lean();
  if (reviews.some(review => !review.profileConfirmedAt)) {
    throw planModeError("Hãy hoàn tất cập nhật mục tiêu của giai đoạn đang dở trước khi thay đổi.", "F1_PLAN_MODE_STAGE_PENDING");
  }

  // Điều kiện planModeLockedAt: null làm hai yêu cầu song song chỉ có một yêu cầu thành công.
  const switchedAtStage = reviews.length + 2;
  const result = await F1Customer.updateOne(
    { _id: customer._id, planModeLockedAt: null },
    { $set: { planModeSwitchTo: target, planModeSwitchedAtStage: switchedAtStage, planModeLockedAt: new Date() } },
  );
  if (!result.modifiedCount) throw lockedError();
  await AuditLog.create({
    actorId: actor.id, actorRole: actor.role === "admin" ? "admin" : "trainer", action: "switch_f1_plan_mode",
    targetType: "f1_customer", targetId: customer._id,
    metadata: { from: state.current, to: target, switchedAtStage, requestId: context.requestId },
    ipAddress: context.ipAddress, userAgent: context.userAgent,
  });
  return { initial: state.initial, current: target, locked: true, switchedAtStage };
}
