// Giai đoạn kế tiếp do HLV tự thiết kế: dựng lần đầu và dựng lại khi HLV sửa kết quả hoặc mục tiêu sau đó.
import {
  phaseContext as contextFor,
  phaseIntake as intakeFor,
  phaseReviewInput as reviewInput,
} from "../../services/f1PhaseReview.service.js";
import { buildNextStage } from "./phaseReview.projection.js";
import { PHASE_META, buildGoalProgress } from "./resultPrediction.helpers.js";
import { applyOverrides } from "./stageDesign.helpers.js";

// Dựng giai đoạn kế tiếp theo thiết kế của HLV (giai đoạn NASM, số tuần, số buổi do HLV chọn).
export const buildDesignedNext = ({ chain, review, stageOrder, custom }) => {
  const base = intakeFor(chain, stageOrder, review.profile);
  const intake = {
    ...base,
    trainingProfileGoal: {
      ...(base?.trainingProfileGoal || {}),
      trainingDaysPerWeek: custom.weeklySchedule.sessionsPerWeek,
    },
  };
  const context = contextFor(chain, stageOrder, review.profile);
  const evaluation = {
    ...review.evaluation,
    decision: "advance",
    nextPhaseKey: custom.phaseKey,
    nextPhaseTitle: PHASE_META[custom.phaseKey]?.phaseTitle || "",
    blockedReason: "",
  };
  const built = buildNextStage({
    input: reviewInput(review),
    context,
    evaluation,
    intake,
    assessment: chain.assessment,
    aiReport: chain.aiReport,
    durationOverride: custom.durationWeeks,
  });
  return { built, intake };
};

// Kế hoạch và dự đoán để lưu: phần HLV chọn thắng, phần để trống lấy theo hệ thống.
export const buildDesignedStage = ({ chain, review, stageOrder, custom, designedBy }) => {
  const { built, intake } = buildDesignedNext({ chain, review, stageOrder, custom });
  const { baseline } = built.nextOutcome;
  const checkpoint = applyOverrides({
    checkpoint: built.nextOutcome.checkpoint,
    baseline,
    overrides: custom.overrides,
    stageIndex: stageOrder,
  });
  return {
    nextPhasePlan: {
      ...built.nextPhasePlan,
      durationWeeks: custom.durationWeeks,
      objective: custom.objective || built.nextPhasePlan.objective,
      entryReason: custom.entryReason || built.nextPhasePlan.entryReason,
      keyFocus: custom.keyFocus,
      expectedChanges: custom.expectedChanges,
      exitCriteria: custom.exitCriteria,
      weeklySchedule: custom.weeklySchedule,
      designedBy,
    },
    nextOutcome: {
      ...built.nextOutcome,
      checkpoint,
      // Tóm tắt mục tiêu phải tính theo con số HLV đã chỉnh, để khớp với bảng dự đoán.
      goalProgress: buildGoalProgress({ intake, baseline, phaseCheckpoints: [checkpoint] }),
    },
  };
};

// HLV sửa kết quả hoặc mục tiêu sau khi đã tự thiết kế giai đoạn kế tiếp: tính lại dự đoán theo số liệu mới và giữ
// nguyên thiết kế. Trả null khi giai đoạn do hệ thống dựng, kể cả bản từng bị ghi đè (không còn lịch tập của HLV).
export const keepDesignedStage = ({ chain, saved, review, stageOrder }) => {
  const plan = saved?.nextPhasePlan;
  if (saved?.nextPlanSource !== "trainer" || !plan?.weeklySchedule) return null;
  const { phaseKey, durationWeeks, objective, entryReason, keyFocus, expectedChanges, exitCriteria, weeklySchedule, designedBy } = plan;
  const custom = {
    phaseKey, durationWeeks, objective, entryReason, keyFocus, expectedChanges, exitCriteria, weeklySchedule,
    overrides: saved.nextOutcome?.checkpoint?.overrides || {},
  };
  // Câu HLV để trống đang là câu hệ thống viết từ số liệu cũ, nên để trống lại cho hệ thống viết theo số liệu mới.
  const { nextPhasePlan: written } = buildDesignedNext({ chain, review: saved, stageOrder, custom }).built;
  for (const key of ["objective", "entryReason"]) if (custom[key] === written[key]) custom[key] = "";
  return buildDesignedStage({ chain, review, stageOrder, custom, designedBy });
};
