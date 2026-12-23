import F1AiRule from "../models/F1AiRule.js";
import get from "lodash/get.js";
import { safeLog } from "../utils/safeLogger.js";
import { WARNING_SIGN_LABELS } from "./f1IntakeRules.service.js";

const PHASE_LABELS = {
  pending_review: "Chờ xem xét thêm trước khi vào giai đoạn huấn luyện",
  phase_1: "Cấp độ 1 · Giai đoạn 1 - Ổn định và sức bền nền (Stabilization Endurance)",
  phase_2: "Cấp độ 2 · Giai đoạn 2 - Sức mạnh bền (Strength Endurance)",
  phase_3: "Cấp độ 2 · Giai đoạn 3 - Phát triển cơ bắp (Muscular Development)",
  phase_4: "Cấp độ 2 · Giai đoạn 4 - Sức mạnh tối đa (Maximal Strength)",
  phase_5: "Cấp độ 3 · Giai đoạn 5 - Sức bật (Power)",
};

const round1 = (num) => Number(Number(num || 0).toFixed(1));

const collectCompensations = (assessment) => {
  const posture = assessment?.postureAssessment || {};
  const ohsa = assessment?.movementAssessment?.overheadSquat || {};

  const postureFlags = [
    posture.feetAnkles,
    posture.knees,
    posture.lphc,
    posture.shouldersThoracic,
    posture.headNeck,
  ].filter((item) => item && item !== "normal");

  const movementFlags = [
    ...(ohsa.anterior || []),
    ...(ohsa.lateral || []),
    ...(ohsa.posterior || []),
  ];

  return [...new Set([...postureFlags, ...movementFlags])];
};

const hasText = (value) => Boolean(String(value || "").trim());

const buildRiskFlags = (intake) => {
  const flags = [];

  if (intake?.systemFlags?.medicalReviewFlag) {
    flags.push("medical_review_needed");
  }

  if (intake?.systemFlags?.testPermission === "hold_test") {
    flags.push("hold_test");
  }

  if (["moderate", "severe"].includes(intake?.systemFlags?.painFlag)) {
    flags.push("pain_alert");
  }

  const health = intake?.healthScreening || {};
  if (hasText(health.injuries)) flags.push("injury_history");
  if (hasText(health.surgeries)) flags.push("surgery_history");
  if (hasText(health.medications)) flags.push("medication_use");

  return flags;
};

const buildLifestyleFlags = (intake) => {
  const flags = [];
  const lifestyle = intake?.lifestyleNutrition || {};

  if (Number(lifestyle.sleepHours) > 0 && Number(lifestyle.sleepHours) < 6) {
    flags.push("sleep_low");
  }

  if (lifestyle.stressLevel === "high") {
    flags.push("stress_high");
  }

  if (Number(lifestyle.mealsPerDay) > 0 && Number(lifestyle.mealsPerDay) <= 2) {
    flags.push("meals_low");
  }

  if (lifestyle.drinkEnoughWater === false) {
    flags.push("hydration_low");
  }

  if (lifestyle.usuallyEatOut === true) {
    flags.push("eat_out_often");
  }

  return flags;
};

const MAX_CORRECTIVE_FOCUS = 3;
const MAX_TRAINING_FOCUS = 4;

// Đếm số lần mỗi ưu tiên được nhiều lỗi vận động cùng chỉ tới; ưu tiên nào được chỉ
// nhiều nhất xếp trước, hoà thì giữ thứ tự xuất hiện.
const createFocusCounter = () => {
  const counts = new Map();
  return {
    add(item) {
      counts.set(item, (counts.get(item) || 0) + 1);
    },
    get size() {
      return counts.size;
    },
    ranked(limit) {
      return [...counts.entries()]
        .map(([item, count], index) => ({ item, count, index }))
        .sort((a, b) => b.count - a.count || a.index - b.index)
        .slice(0, limit)
        .map((entry) => entry.item);
    },
  };
};

const buildCorrectiveFocus = (compensationFlags = []) => {
  const focus = createFocusCounter();

  if (
    compensationFlags.includes("feet_turn_out") ||
    compensationFlags.includes("pes_planus") ||
    compensationFlags.includes("knee_valgus") ||
    compensationFlags.includes("knees_move_inward")
  ) {
    focus.add("glute_activation");
    focus.add("ankle_mobility");
    focus.add("single_leg_stability");
  }

  if (
    compensationFlags.includes("knee_varus") ||
    compensationFlags.includes("knees_move_outward")
  ) {
    focus.add("lower_body_alignment");
    focus.add("stability_training");
    focus.add("movement_foundation");
  }

  if (compensationFlags.includes("knee_hyperextension")) {
    focus.add("lower_body_alignment");
    focus.add("stability_training");
    focus.add("movement_foundation");
  }

  if (
    compensationFlags.includes("heel_rise") ||
    compensationFlags.includes("mild_heel_rise") ||
    compensationFlags.includes("excessive_forward_lean")
  ) {
    focus.add("ankle_mobility");
    focus.add("core_control");
    focus.add("squat_pattern_retraining");
  }

  if (
    compensationFlags.includes("anterior_pelvic_tilt") ||
    compensationFlags.includes("low_back_arch")
  ) {
    focus.add("lumbopelvic_control");
    focus.add("core_bracing");
    focus.add("hip_mobility");
  }

  if (
    compensationFlags.includes("posterior_pelvic_tilt") ||
    compensationFlags.includes("low_back_round")
  ) {
    focus.add("hip_mobility");
    focus.add("core_control");
    focus.add("movement_foundation");
  }

  if (
    compensationFlags.includes("pelvic_tilt_rotation") ||
    compensationFlags.includes("pelvic_shift")
  ) {
    focus.add("single_leg_stability");
    focus.add("lumbopelvic_control");
    focus.add("movement_foundation");
  }

  if (
    compensationFlags.includes("rounded_shoulders") ||
    compensationFlags.includes("arms_fall_forward")
  ) {
    focus.add("thoracic_mobility");
    focus.add("scapular_control");
  }

  if (
    compensationFlags.includes("elevated_shoulders") ||
    compensationFlags.includes("asymmetrical_shoulders")
  ) {
    focus.add("scapular_control");
    focus.add("posture_awareness");
  }

  if (compensationFlags.includes("thoracic_kyphosis")) {
    focus.add("thoracic_mobility");
    focus.add("thoracic_extension");
    focus.add("posture_awareness");
  }

  if (
    compensationFlags.includes("forward_head_posture") ||
    compensationFlags.includes("head_tilt_rotation")
  ) {
    focus.add("thoracic_extension");
    focus.add("posture_awareness");
    focus.add("cervical_alignment");
  }

  // Không có lỗi cần hiệu chỉnh thì chỉ giữ form khi tăng tải, không ép khách quay lại bài ổn định nền.
  if (focus.size === 0) {
    focus.add("form_maintenance");
  }

  return focus.ranked(MAX_CORRECTIVE_FOCUS);
};

const TIER_LABELS = {
  easy: "mức dễ",
  standard: "mức tiêu chuẩn",
  advanced: "mức nâng cao",
};
const LEVEL_LABELS = {
  low: "Yếu",
  below_average: "Dưới trung bình",
  average: "Trung bình",
  good: "Tốt",
};
const TESTED_METRICS = [
  ["Sức mạnh đẩy thân trên (Upper Push)", "strengthAssessment", "upperBodyPush"],
  ["Sức mạnh kéo thân trên (Upper Pull)", "strengthAssessment", "upperBodyPull"],
  ["Sức mạnh thân dưới (Lower Body)", "strengthAssessment", "lowerBody"],
  ["Sức mạnh cơ lõi (Core)", "strengthAssessment", "coreStrength"],
  ["Sức bền cơ bắp (Muscular Endurance)", "enduranceAssessment", "muscularEndurance"],
  ["Sức bền cơ lõi (Core Endurance)", "enduranceAssessment", "coreEndurance"],
  ["Năng lực tim mạch (Cardio Capacity)", "cardioAssessment", "cardioCapacity"],
  ["Hồi phục nhịp tim (Heart Rate Recovery)", "cardioAssessment", "recoveryHeartRate"],
];

// Mỗi dòng: hạng mục + các bài đã test (tên, cấp độ, mức) để HLV thấy báo cáo dựa trên gì.
const buildTestedExerciseFindings = (assessment) => {
  const lines = [];
  const rows = [];
  for (const [label, group, key] of TESTED_METRICS) {
    const exercises = assessment?.[group]?.[key]?.exercises || [];
    if (!exercises.length) continue;
    const detail = exercises
      .map((item) => {
        const tier = TIER_LABELS[item.tier] || "bài riêng của HLV";
        const level = LEVEL_LABELS[item.level] || "chưa chấm";
        return `${item.name} (${tier}, ${level})`;
      })
      .join("; ");
    lines.push(`${label}: ${detail}`);
    rows.push({
      label,
      entries: exercises.map((item) => ({
        name: item.name,
        note: TIER_LABELS[item.tier] || "bài riêng của HLV",
        score:
          item.score === "" || item.score == null ? "" : String(item.score),
        result: LEVEL_LABELS[item.level] || "Chưa chấm",
      })),
    });
  }

  const ohsa = assessment?.movementAssessment?.overheadSquat || {};
  const views = [
    ["mặt trước", "anterior"],
    ["mặt bên", "lateral"],
    ["mặt sau", "posterior"],
  ].map(([label, view]) => {
    if ((ohsa[view] || []).length) return `${label}: có biểu hiện sai`;
    return ohsa[`${view}Normal`]
      ? `${label}: không có biểu hiện sai`
      : `${label}: chưa đánh giá`;
  });
  lines.push(`Squat tay qua đầu (Overhead Squat) - ${views.join("; ")}`);
  rows.push({
    label: "Squat tay qua đầu (Overhead Squat)",
    entries: [
      ["Góc nhìn mặt trước", "anterior"],
      ["Góc nhìn mặt bên", "lateral"],
      ["Góc nhìn mặt sau", "posterior"],
    ].map(([name, view]) => ({
      name,
      note: "",
      result: (ohsa[view] || []).length
        ? "Có biểu hiện sai"
        : ohsa[`${view}Normal`]
          ? "Không có biểu hiện sai"
          : "Chưa đánh giá",
    })),
  });
  return { lines, rows };
};

// Hạng mục chỉ test ở mức dễ mà vẫn dưới trung bình: tín hiệu nền yếu rõ hơn mức tổng.
const countEasyTierStruggles = (assessment) =>
  TESTED_METRICS.filter(([, group, key]) => {
    const metric = assessment?.[group]?.[key] || {};
    const exercises = metric.exercises || [];
    return (
      exercises.length > 0 &&
      exercises.every((item) => item.tier === "easy") &&
      ["low", "below_average"].includes(metric.level)
    );
  }).length;

const normalizeLevel = (value = "") =>
  String(value || "")
    .trim()
    .toLowerCase();

const isLowLevel = (value = "") => {
  const level = normalizeLevel(value);
  return level === "low" || level === "below_average";
};

const pushUnique = (arr, value) => {
  if (value && !arr.includes(value)) arr.push(value);
};

const collectPhysicalFlags = (assessment) => {
  const strengthFlags = [];
  const enduranceFlags = [];
  const cardioFlags = [];

  const strength = assessment?.strengthAssessment || {};
  const endurance = assessment?.enduranceAssessment || {};
  const cardio = assessment?.cardioAssessment || {};

  if (isLowLevel(strength?.upperBodyPush?.level)) {
    pushUnique(strengthFlags, "upper_body_push_low");
  }
  if (isLowLevel(strength?.upperBodyPull?.level)) {
    pushUnique(strengthFlags, "upper_body_pull_low");
  }
  if (isLowLevel(strength?.lowerBody?.level)) {
    pushUnique(strengthFlags, "lower_body_strength_low");
  }
  if (isLowLevel(strength?.coreStrength?.level)) {
    pushUnique(strengthFlags, "core_strength_low");
  }

  if (isLowLevel(endurance?.muscularEndurance?.level)) {
    pushUnique(enduranceFlags, "muscular_endurance_low");
  }
  if (isLowLevel(endurance?.coreEndurance?.level)) {
    pushUnique(enduranceFlags, "core_endurance_low");
  }

  const restingHeartRate = Number(cardio?.restingHeartRate || 0);

  if (restingHeartRate > 85) {
    pushUnique(cardioFlags, "resting_hr_elevated");
  }
  if (isLowLevel(cardio?.cardioCapacity?.level)) {
    pushUnique(cardioFlags, "cardio_capacity_low");
  }
  if (isLowLevel(cardio?.recoveryHeartRate?.level)) {
    pushUnique(cardioFlags, "recovery_heart_rate_low");
  }

  return {
    strengthFlags,
    enduranceFlags,
    cardioFlags,
  };
};

const determineRecommendedStartPhase = ({
  customer,
  intake,
  assessment,
  riskFlags,
  compensationFlags,
  strengthFlags,
  enduranceFlags,
  cardioFlags,
}) => {
  const readiness = customer?.readinessStatus || "pending";
  const overall = assessment?.overallPhysicalLevel || "average";
  const training = intake?.trainingProfileGoal || {};
  const health = intake?.healthScreening || {};
  const goal = training.primaryGoal || "";

  const compensationCount = compensationFlags.length;
  const lowPhysicalFlagCount =
    strengthFlags.length + enduranceFlags.length + cardioFlags.length;

  const experience = training.trainingExperience || "";
  const currentlyTraining = Boolean(training.currentlyTraining);
  const trainingDays = Number(training.trainingDaysPerWeek || 0);

  const hasCurrentConditions = Boolean((health.currentConditions || "").trim());
  const hasDoctorRestrictions = Boolean(
    (health.doctorRestrictions || "").trim(),
  );
  const hasWarningSigns =
    Array.isArray(health.warningSigns) && health.warningSigns.length > 0;
  const painFlag = intake?.systemFlags?.painFlag || "none";
  const hasInjuryHistory = riskFlags.includes("injury_history");
  const hasSurgeryHistory = riskFlags.includes("surgery_history");
  const usesMedication = riskFlags.includes("medication_use");
  const easyTierStruggles = countEasyTierStruggles(assessment);
  const reasons = [];
  const decide = (phase) => ({ phase, reasons });

  // HLV đã xem xét và cho phép đánh giá thì không giữ khách ở "chờ xem xét" nữa.
  const trainerCleared = ["approve_modified_test", "approve_full_test"].includes(
    intake?.systemFlags?.reviewDecision,
  );
  const needsReview =
    readiness === "hold" ||
    hasWarningSigns ||
    hasDoctorRestrictions ||
    painFlag === "severe";

  if (needsReview) {
    if (readiness === "hold") reasons.push("Khách đang ở trạng thái hoãn đánh giá.");
    if (hasWarningSigns) reasons.push("Có dấu hiệu cảnh báo sức khỏe cần làm rõ.");
    if (hasDoctorRestrictions) reasons.push("Có hạn chế vận động do bác sĩ.");
    if (painFlag === "severe") reasons.push("Mức đau hiện tại ở mức nặng.");
    if (!trainerCleared) return decide("pending_review");
    reasons.push(
      "HLV đã xem xét và cho phép đánh giá, nên bắt đầu ở Giai đoạn 1 để thận trọng và theo dõi sát.",
    );
    return decide("phase_1");
  }

  // Chỉ ép Phase 1 khi khách thực sự cần khởi đầu bảo thủ
  if (
    (readiness === "caution" &&
      (hasCurrentConditions ||
        painFlag === "moderate" ||
        compensationCount >= 4 ||
        lowPhysicalFlagCount >= 2)) ||
    overall === "low" ||
    overall === "below_average" ||
    easyTierStruggles >= 2
  ) {
    if (overall === "low" || overall === "below_average") {
      reasons.push(`Mức thể chất tổng thể ở mức ${LEVEL_LABELS[overall].toLowerCase()}.`);
    }
    if (easyTierStruggles >= 2) {
      reasons.push(
        `Có ${easyTierStruggles} hạng mục chỉ test ở mức dễ mà vẫn chưa đạt mức trung bình.`,
      );
    }
    if (readiness === "caution") {
      if (hasCurrentConditions) reasons.push("Có bệnh lý hiện tại cần lưu ý.");
      if (painFlag === "moderate") reasons.push("Có đau ở mức vừa.");
      if (compensationCount >= 4) {
        reasons.push(`Có ${compensationCount} biểu hiện vận động sai cần hiệu chỉnh.`);
      }
      if (lowPhysicalFlagCount >= 2) {
        reasons.push(`Có ${lowPhysicalFlagCount} chỉ số thể lực còn thấp.`);
      }
    }
    return decide("phase_1");
  }

  // Khách có nền tốt, tập đều, goal tăng cơ / tăng cân -> Phase 3
  if (
    readiness === "ready" &&
    overall === "good" &&
    compensationCount <= 2 &&
    lowPhysicalFlagCount <= 1 &&
    (goal === "muscle_gain" || goal === "weight_gain") &&
    (experience === "intermediate" || experience === "advanced") &&
    currentlyTraining &&
    trainingDays >= 3
  ) {
    // Có tiền sử chấn thương / phẫu thuật / dùng thuốc thì chưa vào Giai đoạn 3.
    if (hasInjuryHistory || hasSurgeryHistory || usesMedication) {
      reasons.push(
        "Nền thể chất đủ tốt cho Giai đoạn 3, nhưng có tiền sử chấn thương, phẫu thuật hoặc dùng thuốc nên bắt đầu ở Giai đoạn 2 để theo dõi.",
      );
      return decide("phase_2");
    }
    reasons.push(
      "Mức sẵn sàng tốt, thể lực tốt, đang tập đều và mục tiêu phát triển cơ bắp.",
    );
    return decide("phase_3");
  }

  // Còn lại: khách ổn, không quá yếu, không có risk mạnh -> Phase 2
  reasons.push("Không có yếu tố nguy cơ lớn và nền thể chất ở mức ổn.");
  return decide("phase_2");
};

const buildTrainingFocus = ({
  phase,
  primaryGoal,
  strengthFlags = [],
  enduranceFlags = [],
  cardioFlags = [],
  compensationFlags = [],
}) => {
  const focus = new Set();

  if (phase === "phase_1") {
    focus.add("movement_foundation");
    focus.add("stability_training");
    focus.add("core_control");
  }

  if (phase === "phase_2") {
    focus.add("strength_progression");
    focus.add("movement_quality_under_load");
    focus.add("muscular_endurance");
  }

  if (phase === "phase_3") {
    focus.add("strength_progression");
    focus.add("movement_quality_under_load");
  }

  if (primaryGoal === "fat_loss") {
    focus.add("energy_expenditure");
    focus.add("cardio_base_building");
  }

  if (primaryGoal === "muscle_gain" || primaryGoal === "weight_gain") {
    focus.add("strength_progression");
    focus.add("movement_quality_under_load");
  }

  if (strengthFlags.includes("lower_body_strength_low")) {
    focus.add("lower_body_strength");
  }
  if (strengthFlags.includes("core_strength_low")) {
    focus.add("core_strength");
  }
  if (enduranceFlags.includes("muscular_endurance_low")) {
    focus.add("muscular_endurance");
  }
  if (
    cardioFlags.includes("cardio_capacity_low") ||
    cardioFlags.includes("resting_hr_elevated")
  ) {
    focus.add("cardio_base_building");
  }

  if (
    compensationFlags.includes("knees_move_inward") ||
    compensationFlags.includes("excessive_forward_lean")
  ) {
    focus.add("pattern_retraining");
  }

  if (!focus.size) {
    focus.add("general_foundation");
  }

  const weaknessDriven = [
    "lower_body_strength",
    "core_strength",
    "muscular_endurance",
    "pattern_retraining",
    "cardio_base_building",
  ];
  const ordered = [
    ...weaknessDriven.filter((item) => focus.has(item)),
    ...Array.from(focus).filter((item) => !weaknessDriven.includes(item)),
  ];

  return ordered.slice(0, MAX_TRAINING_FOCUS);
};

const evaluateCondition = (condition, context) => {
  const { field, operator, value } = condition;
  const contextValue = get(context, field);

  switch (operator) {
    case "EQUals":
      return String(contextValue) === String(value);
    case "NOT_EQUals":
      return String(contextValue) !== String(value);
    case "GREATER_THAN":
      return Number(contextValue) > Number(value);
    case "LESS_THAN":
      return Number(contextValue) < Number(value);
    case "INCLUDES":
      if (Array.isArray(contextValue)) return contextValue.includes(value);
      if (typeof contextValue === "string") return contextValue.includes(String(value));
      return false;
    case "NOT_INCLUDES":
      if (Array.isArray(contextValue)) return !contextValue.includes(value);
      if (typeof contextValue === "string") return !contextValue.includes(String(value));
      return true;
    case "EXISTS":
      return contextValue !== undefined && contextValue !== null;
    case "NOT_EXISTS":
      return contextValue === undefined || contextValue === null;
    case "TRUE":
      return Boolean(contextValue) === true;
    case "FALSE":
      return Boolean(contextValue) === false;
    default:
      return false;
  }
};

const evaluateRule = (rule, context) => {
  if (!rule.conditions || rule.conditions.length === 0) return true;
  // All conditions must be met (AND)
  return rule.conditions.every((cond) => evaluateCondition(cond, context));
};

const buildTrainingNotesAsync = async ({
  context
}) => {
  const notes = [];
  let hasActiveRules = false;

  try {
    const rules = await F1AiRule.find({ isActive: true }).sort({ priority: -1 });
    hasActiveRules = rules.length > 0;

    for (const rule of rules) {
      if (evaluateRule(rule, context)) {
        notes.push(rule.recommendation.content);
      }
    }
  } catch (err) {
    safeLog.error("f1.ai_rules_load_failed", err);
  }

  // Chỉ dùng luật dự phòng khi chưa có luật nào đang bật hoặc không tải được;
  // có luật đang bật mà không khớp điều kiện nào thì giữ nguyên "không có ghi chú".
  if (!hasActiveRules) {
    const { phase, flags: { lifestyleFlags, compensationFlags, riskFlags, strengthFlags, enduranceFlags, cardioFlags } } = context;
    if (phase === "pending_review") {
      notes.push("Chưa nên đẩy khách vào giáo án chính thức cho đến khi làm rõ thêm yếu tố sức khỏe.");
      notes.push("Ưu tiên theo dõi triệu chứng, mức an toàn vận động và phản ứng cơ thể ở buổi đầu.");
    }

    if (phase === "phase_1") {
      notes.push("Ưu tiên các bài giúp khách cảm nhận cơ thể tốt hơn và kiểm soát chuyển động rõ hơn.");
      notes.push("Nhịp thực hiện nên chậm, tải vừa phải và độ khó bài tập nên tăng từ từ.");
      notes.push("Mục tiêu chính là xây lại nền ổn định, cảm nhận cơ thể và khả năng chịu vận động cơ bản.");
    }

    if (phase === "phase_2") {
      notes.push("Có thể bắt đầu tăng dần sức mạnh bền, nhưng vẫn cần giữ kỹ thuật ổn định ở từng bài.");
      notes.push("Nên ưu tiên các bài cơ bản, bài tập một bên (unilateral) và khối lượng vừa phải để khách thích nghi tốt.");
      notes.push("Khối lượng tập có thể tăng dần nếu khách đáp ứng tốt và hồi phục ổn định.");
    }

    if (phase === "phase_3") {
      notes.push("Có thể đi theo hướng phát triển cơ bắp rõ ràng hơn với cấu trúc bài tập mạch lạc hơn.");
      notes.push("Ưu tiên tăng tải tiến triển (progressive overload), khối lượng tập đủ tốt và theo dõi hồi phục sát để tránh quá tải.");
      notes.push("Bài hiệu chỉnh (corrective) lúc này chỉ cần giữ ở mức duy trì nếu khách không còn lỗi nổi bật.");
    }

    if (lifestyleFlags.includes("sleep_low")) notes.push("Nên để ý hồi phục vì thời lượng ngủ hiện tại còn thấp.");
    if (lifestyleFlags.includes("stress_high")) notes.push("Nếu căng thẳng cao, nên giữ khối lượng tập đầu vào vừa phải thay vì tăng nhanh.");
    if (compensationFlags.includes("knees_move_inward") || compensationFlags.includes("excessive_forward_lean")) {
      notes.push("Chưa nên tăng nhanh các bài squat nặng khi kiểu vận động vẫn chưa thật sự ổn.");
    }
    if (riskFlags.includes("medical_review_needed")) notes.push("Cần giữ sự thận trọng với yếu tố sức khỏe trước khi tăng cường độ tập.");
    if (strengthFlags.includes("core_strength_low")) notes.push("Nên nâng nền cơ lõi trước khi đẩy nhanh các bài đa khớp.");
    if (strengthFlags.includes("lower_body_strength_low")) notes.push("Sức mạnh thân dưới nên được tăng dần bằng các bài cơ bản, dễ kiểm soát form.");
    if (enduranceFlags.includes("muscular_endurance_low")) notes.push("Nên tăng khối lượng tập từ từ, tránh dồn mật độ bài tập quá sớm ngay giai đoạn đầu.");
    if (cardioFlags.includes("cardio_capacity_low")) notes.push("Nên bổ sung cardio nền cường độ vừa để cải thiện khả năng chịu vận động tổng thể.");
    if (cardioFlags.includes("resting_hr_elevated")) notes.push("Nên theo dõi nhịp tim nghỉ và mức hồi phục trước khi tăng khối lượng tập thêm.");
  }

  return [...new Set(notes)];
};


const mapReadinessLabel = (value = "pending") => {
  const map = {
    pending: "chờ đánh giá",
    ready: "sẵn sàng tập luyện",
    caution: "cần điều chỉnh",
    hold: "tạm hoãn tập luyện",
  };
  return map[value] || value;
};

const mapPainLabel = (value = "none") => {
  const map = {
    none: "không có đau nổi bật",
    mild: "đau mức nhẹ",
    moderate: "đau mức trung bình",
    severe: "đau mức nghiêm trọng",
  };
  return map[value] || value;
};

const mapGoalLabel = (value = "") => {
  const map = {
    fat_loss: "giảm mỡ",
    weight_gain: "tăng cân",
    muscle_gain: "tăng cơ",
    maintenance: "duy trì thể trạng",
  };
  return map[value] || value || "chưa xác định mục tiêu";
};

const mapPhysicalLevelLabel = (value = "average") => {
  const map = {
    low: "thấp",
    below_average: "dưới trung bình",
    average: "trung bình",
    good: "tốt",
  };
  return map[value] || value;
};

const mapPhaseLabel = (value = "phase_1") =>
  PHASE_LABELS[value] || value || PHASE_LABELS.phase_1;

export const translateLifestyleFlags = (flags = []) => {
  const map = {
    sleep_low: "ngủ chưa đủ",
    stress_high: "căng thẳng cao",
    meals_low: "số bữa ăn còn ít",
    hydration_low: "uống nước chưa đủ",
    eat_out_often: "ăn ngoài thường xuyên",
  };
  return flags.map((item) => map[item] || item);
};

export const translateRiskFlags = (flags = []) => {
  const map = {
    medical_review_needed: "cần rà soát y tế",
    hold_test: "tạm hoãn đánh giá",
    pain_alert: "có cảnh báo đau",
    injury_history: "có tiền sử chấn thương",
    surgery_history: "từng phẫu thuật",
    medication_use: "đang dùng thuốc",
  };
  return flags.map((item) => map[item] || item);
};

export const translateStrengthFlags = (flags = []) => {
  const map = {
    upper_body_push_low: "sức mạnh đẩy thân trên còn thấp",
    upper_body_pull_low: "sức mạnh kéo thân trên còn thấp",
    lower_body_strength_low: "sức mạnh thân dưới còn thấp",
    core_strength_low: "sức mạnh cơ lõi còn thấp",
  };
  return flags.map((item) => map[item] || item);
};

export const translateEnduranceFlags = (flags = []) => {
  const map = {
    muscular_endurance_low: "sức bền cơ còn thấp",
    core_endurance_low: "sức bền cơ lõi còn thấp",
  };
  return flags.map((item) => map[item] || item);
};

export const translateCardioFlags = (flags = []) => {
  const map = {
    resting_hr_elevated: "nhịp tim nghỉ cao",
    cardio_capacity_low: "năng lực tim mạch còn thấp",
    recovery_heart_rate_low: "khả năng hồi phục tim mạch còn thấp",
  };
  return flags.map((item) => map[item] || item);
};

export const translateCompensationFlags = (flags = []) => {
  const map = {
    feet_turn_out: "bàn chân xoay ra ngoài",
    pes_planus: "bàn chân bẹt / sập vòm",
    knee_valgus: "gối xoay vào trong",
    knees_move_inward: "gối chụm vào trong",
    knee_varus: "gối đẩy ra ngoài",
    knees_move_outward: "gối đẩy ra ngoài",
    knee_hyperextension: "ưỡn gối quá mức",
    heel_rise: "gót chân nhấc lên",
    mild_heel_rise: "gót chân nhấc lên nhẹ",
    excessive_forward_lean: "đổ người về trước quá mức",
    anterior_pelvic_tilt: "nghiêng khung chậu ra trước",
    low_back_arch: "võng thắt lưng",
    posterior_pelvic_tilt: "nghiêng khung chậu ra sau",
    low_back_round: "tròn / cụp lưng dưới",
    pelvic_tilt_rotation: "hông không cân bằng",
    pelvic_shift: "hông lệch bấp bênh",
    rounded_shoulders: "vai tròn / cuộn vai ra trước",
    arms_fall_forward: "tay rớt về phía trước",
    elevated_shoulders: "vai nhô cao",
    asymmetrical_shoulders: "vai lệch không đều",
    thoracic_kyphosis: "lưng gù",
    forward_head_posture: "đầu đưa ra trước",
    head_tilt_rotation: "đầu nghiêng hoặc xoay",
  };
  return flags.map((item) => map[item] || item);
};

export const translateCorrectiveFocus = (items = []) => {
  const map = {
    glute_activation: "kích hoạt cơ mông",
    ankle_mobility: "cải thiện linh hoạt cổ chân",
    single_leg_stability: "tăng ổn định một chân",
    lower_body_alignment: "chỉnh trục thân dưới",
    stability_training: "tăng ổn định nền tảng",
    movement_foundation: "xây nền chuyển động",
    core_control: "tăng kiểm soát cơ lõi",
    squat_pattern_retraining: "học lại kiểu squat",
    lumbopelvic_control: "kiểm soát lưng - chậu",
    core_bracing: "học siết cơ lõi",
    hip_mobility: "cải thiện linh hoạt hông",
    thoracic_mobility: "cải thiện linh hoạt lưng ngực",
    scapular_control: "kiểm soát xương bả vai",
    posture_awareness: "nhận thức tư thế",
    thoracic_extension: "cải thiện ưỡn lưng ngực",
    cervical_alignment: "căn chỉnh cổ",
    form_maintenance: "duy trì kiểm soát form khi tăng tải",
  };
  return items.map((item) => map[item] || item);
};

export const translateTrainingFocus = (items = []) => {
  const map = {
    energy_expenditure: "tăng tiêu hao năng lượng",
    cardio_base_building: "xây nền tim mạch",
    strength_progression: "tăng tiến sức mạnh",
    movement_quality_under_load: "cải thiện chất lượng chuyển động khi có tải",
    lower_body_strength: "ưu tiên sức mạnh thân dưới",
    core_strength: "ưu tiên sức mạnh cơ lõi",
    muscular_endurance: "ưu tiên sức bền cơ",
    pattern_retraining: "học lại kiểu vận động",
    general_foundation: "xây nền tổng quát",
    movement_foundation: "xây nền chuyển động",
    stability_training: "tăng ổn định nền tảng",
    core_control: "tăng kiểm soát cơ lõi",
    form_maintenance: "duy trì kiểm soát form khi tăng tải",
  };
  return items.map((item) => map[item] || item);
};

const averageNumbers = (items = []) => {
  const valid = items
    .map((item) => {
      const parsed = Number(item);
      return Number.isFinite(parsed) ? parsed : null;
    })
    .filter((item) => item !== null);

  if (!valid.length) return null;
  return round1(valid.reduce((sum, item) => sum + item, 0) / valid.length);
};

const computeStaticPostureScore = (assessment = {}) => {
  const posture = assessment?.postureAssessment || {};
  const issues = [
    posture.feetAnkles,
    posture.knees,
    posture.lphc,
    posture.shouldersThoracic,
    posture.headNeck,
  ].filter((item) => item && item !== "normal");

  return round1(Math.max(10 - issues.length * 1.5, 0));
};

const computeOhsaScore = (assessment = {}) => {
  const ohsa = assessment?.movementAssessment?.overheadSquat || {};
  const totalCompensations = [
    ...(ohsa.anterior || []),
    ...(ohsa.lateral || []),
    ...(ohsa.posterior || []),
  ].length;

  return round1(Math.max(10 - totalCompensations * 1.25, 0));
};

const computePostureChartScore = (assessment = {}) => {
  return (
    averageNumbers([
      computeStaticPostureScore(assessment),
      computeOhsaScore(assessment),
    ]) || 0
  );
};

const computeStrengthChartScore = (assessment = {}) =>
  averageNumbers([
    assessment?.strengthAssessment?.upperBodyPush?.score,
    assessment?.strengthAssessment?.upperBodyPull?.score,
    assessment?.strengthAssessment?.lowerBody?.score,
    assessment?.strengthAssessment?.coreStrength?.score,
  ]) || 0;

const computeEnduranceChartScore = (assessment = {}) =>
  averageNumbers([
    assessment?.enduranceAssessment?.muscularEndurance?.score,
    assessment?.enduranceAssessment?.coreEndurance?.score,
  ]) || 0;

const computeRestingHrChartScore = (restingHeartRate) => {
  const hr = Number(restingHeartRate || 0);
  if (!Number.isFinite(hr) || hr <= 0) return null;
  if (hr <= 60) return 10;
  if (hr <= 70) return 8.5;
  if (hr <= 80) return 7;
  if (hr <= 90) return 5;
  if (hr <= 100) return 3.5;
  return 2;
};

const computeCardioChartScore = (assessment = {}) =>
  averageNumbers([
    assessment?.cardioAssessment?.cardioCapacity?.score,
    assessment?.cardioAssessment?.recoveryHeartRate?.score,
    computeRestingHrChartScore(assessment?.cardioAssessment?.restingHeartRate),
  ]) || 0;

const mapWorkActivityLabel = (value = "") => {
  const map = {
    sedentary: "thiên về ngồi nhiều",
    standing: "đứng nhiều",
    active: "vận động mức khá",
    heavy_labor: "lao động nặng",
  };
  return map[value] || value || "chưa có dữ liệu";
};

const getGenderLabel = (value = "") => {
  const map = {
    male: "nam",
    female: "nữ",
    other: "người tập",
  };
  return map[value] || "người tập";
};

const buildBodyFatComment = (gender = "", bodyFat = 0) => {
  const value = Number(bodyFat || 0);
  if (!Number.isFinite(value) || value <= 0) return null;

  const isMale = gender === "male";
  const fitThreshold = isMale ? 15 : 24;
  const elevatedThreshold = isMale ? 20 : 30;
  const highThreshold = isMale ? 25 : 35;

  if (value >= highThreshold) {
    return `Với tỷ lệ mỡ khoảng ${value}%, đây là mức cao đối với ${getGenderLabel(gender)}. Nếu không cải thiện vận động và dinh dưỡng, nguy cơ tích lũy mỡ nội tạng, rối loạn chuyển hóa và các vấn đề sức khỏe liên quan sẽ tăng dần theo thời gian.`;
  }

  if (value >= elevatedThreshold) {
    return `Tỷ lệ mỡ hiện tại khoảng ${value}% đang cao hơn vùng nên hướng tới đối với ${getGenderLabel(gender)}. Khách nên ưu tiên cải thiện vận động, hồi phục và kiểm soát dinh dưỡng để kéo tỷ lệ mỡ về vùng an toàn hơn.`;
  }

  if (value > fitThreshold) {
    return `Tỷ lệ mỡ khoảng ${value}% đang ở vùng có thể cải thiện thêm. Nếu mục tiêu là tối ưu hình thể, khách nên tiếp tục giảm dần về vùng gọn gàng hơn.`;
  }

  return `Tỷ lệ mỡ hiện tại khoảng ${value}% đang ở mức tương đối ổn để xây nền và tối ưu dần chất lượng hình thể.`;
};

const buildBmiComment = (bmi = 0) => {
  const value = Number(bmi || 0);
  if (!Number.isFinite(value) || value <= 0) return null;

  if (value >= 30) {
    return `BMI khoảng ${value} cho thấy thể trạng đang ở mức béo phì. Điều này cần được lưu ý khi thiết kế khối lượng tập, cardio và tốc độ tăng tiến ban đầu.`;
  }

  if (value >= 25) {
    return `BMI khoảng ${value} đang ở vùng thừa cân. Khách nên ưu tiên tăng vận động, cải thiện chất lượng ăn uống và kiểm soát thành phần cơ thể trong giai đoạn đầu.`;
  }

  if (value < 18.5) {
    return `BMI khoảng ${value} đang ở vùng khá thấp. Nếu mục tiêu là tăng cân hoặc tăng cơ, cần chú ý nền dinh dưỡng và khả năng hồi phục.`;
  }

  return `BMI khoảng ${value} đang ở vùng tương đối ổn để bắt đầu lộ trình tập luyện bài bản.`;
};

const buildWeaknessSummary = ({
  strengthFlags = [],
  enduranceFlags = [],
  cardioFlags = [],
  compensationFlags = [],
}) => {
  const parts = [];
  const translatedStrength = translateStrengthFlags(strengthFlags);
  const translatedEndurance = translateEnduranceFlags(enduranceFlags);
  const translatedCardio = translateCardioFlags(cardioFlags);
  const translatedComp = translateCompensationFlags(compensationFlags);

  if (translatedComp.length) {
    parts.push(
      `Ở phần vận động, khách đang có một vài lỗi đáng chú ý như ${translatedComp
        .slice(0, 2)
        .join(", ")}.`,
    );
  }

  const physicalWeakness = [
    ...translatedStrength,
    ...translatedEndurance,
  ].slice(0, 3);

  if (physicalWeakness.length) {
    parts.push(
      `Về thể lực nền, những điểm còn yếu rõ nhất hiện tại là ${physicalWeakness.join(", ")}.`,
    );
  }

  if (translatedCardio.length) {
    parts.push(
      `Ở phần tim mạch, điểm cần lưu ý lúc này là ${translatedCardio
        .slice(0, 2)
        .join(
          ", ",
        )}, nên HLV vẫn cần xây nền khả năng làm việc (work capacity) trước khi tăng mật độ bài tập.`,
    );
  }

  if (!parts.length) {
    parts.push(
      "Từ kết quả đánh giá thể chất hiện tại chưa thấy điểm yếu nào quá nổi bật, tuy vậy HLV vẫn nên ưu tiên chất lượng chuyển động và tăng tải theo hướng từ tốn.",
    );
  }

  return parts;
};

// === ĐÃ CẬP NHẬT ===
const buildPositiveHealthSummary = (readinessLabel) =>
  `Hiện tại chưa thấy yếu tố sức khỏe nào nổi bật đến mức cản trở việc bắt đầu tập luyện. Với mức sẵn sàng ${readinessLabel}, khách có thể vào lộ trình cơ bản và theo dõi phản ứng cơ thể kỹ hơn trong 2 tuần đầu.`;

// === ĐÃ CẬP NHẬT ===
const buildQuickOverviewByPhase = ({
  phase,
  readinessLabel,
  goalLabel,
  overallLabel,
  keyIssues = [],
}) => {
  const issueText = keyIssues.length
    ? ` Điểm HLV nên lưu ý trước tiên là ${keyIssues.slice(0, 2).join(", ")}.`
    : "";

  if (phase === "pending_review") {
    return {
      headline:
        "Hiện tại khách chưa phù hợp để vào giai đoạn tập chính thức. Nên xem xét thêm về sức khỏe và mức an toàn vận động trước khi chốt hướng triển khai.",
      coachConclusion: `Mức sẵn sàng hiện tại là ${readinessLabel}. Mục tiêu chính là ${goalLabel}, nhưng ở thời điểm này HLV nên ưu tiên an toàn, xác nhận thêm yếu tố sức khỏe và tránh tăng tiến quá sớm.${issueText}`,
    };
  }

  if (phase === "phase_1") {
    return {
      headline:
        "Khách phù hợp bắt đầu từ Cấp độ 1 · Giai đoạn 1 - Ổn định và sức bền nền (Stabilization Endurance) để xây nền ổn định, cải thiện kiểm soát chuyển động và vào lộ trình một cách an toàn.",
      coachConclusion: `Khách đang ở mức ${overallLabel}, mục tiêu chính là ${goalLabel}. Giai đoạn đầu nên đi theo hướng chỉnh chuyển động, tăng ổn định và làm quen lại với nhịp tập trước khi tăng tải mạnh hơn.${issueText}`,
    };
  }

  if (phase === "phase_2") {
    return {
      headline:
        "Khách có thể bắt đầu ở Cấp độ 2 · Giai đoạn 2 - Sức mạnh bền (Strength Endurance). Đây là giai đoạn phù hợp để vừa xây sức mạnh bền, vừa tiếp tục giữ chất lượng chuyển động.",
      coachConclusion: `Khách đang ở mức ${overallLabel}, mục tiêu chính là ${goalLabel}. Có thể triển khai giai đoạn sức mạnh bền (strength endurance) với khối lượng tập vừa phải, vẫn giữ corrective ở phần khởi động nếu cần.${issueText}`,
    };
  }

  return {
    headline:
      "Khách có thể vào Cấp độ 2 · Giai đoạn 3 - Phát triển cơ bắp (Muscular Development) vì nền vận động, thể lực và mức sẵn sàng hiện tại đã phù hợp hơn với giai đoạn phát triển cơ bắp.",
    coachConclusion: `Khách đang ở mức ${overallLabel}, mục tiêu chính là ${goalLabel}. HLV có thể ưu tiên tăng tải tiến triển (progressive overload), khối lượng tập, phát triển cơ bắp (hypertrophy) và theo dõi hồi phục sát để giữ chất lượng buổi tập.${issueText}`,
  };
};

// === ĐÃ CẬP NHẬT ===
const buildStartupPlanByPhase = ({
  phase,
  correctiveFocus,
  trainingFocus,
  trainingNotes,
}) => {
  const translatedCorrective = translateCorrectiveFocus(correctiveFocus);
  const translatedTraining = translateTrainingFocus(trainingFocus);

  if (phase === "pending_review") {
    return {
      startPhase: phase,
      combinedPlan: [
        "Tạm thời chưa nên vào giai đoạn tập chính thức.",
        "Ưu tiên làm rõ thêm triệu chứng, bệnh lý, thuốc đang dùng và giới hạn vận động nếu có.",
        "Buổi đầu nên xem như buổi rà soát lại thể trạng, kiểm tra chuyển động nhẹ và quan sát phản ứng cơ thể.",
        "Chỉ nên chuyển sang phase huấn luyện khi mức độ an toàn đã rõ ràng hơn.",
      ],
      cautions: Array.from(trainingNotes),
    };
  }

  if (phase === "phase_1") {
    return {
      startPhase: phase,
      combinedPlan: [
        "Mỗi buổi nên bắt đầu bằng phần khởi động hiệu chỉnh (corrective) rõ ràng, dễ theo dõi và dễ kiểm soát.",
        `Ưu tiên trước mắt: ${
          translatedCorrective.slice(0, 2).join(", ") ||
          "xây nền chuyển động, tăng ổn định nền tảng"
        }.`,
        "Bài tập nên giữ ở mức đơn giản, nhịp thực hiện chậm, tải vừa phải và chưa cần độ phức tạp cao.",
        "Trọng tâm giai đoạn này là căn chỉnh tư thế, kiểm soát cơ lõi, nhịp thở và nền khả năng làm việc (work capacity).",
        `Hướng huấn luyện chính: ${
          translatedTraining.slice(0, 2).join(", ") || "xây nền tổng quát"
        }.`,
      ],
      cautions: Array.from(trainingNotes),
    };
  }

  if (phase === "phase_2") {
    return {
      startPhase: phase,
      combinedPlan: [
        "Có thể bắt đầu giai đoạn sức mạnh bền (strength endurance) thay vì chỉ dừng ở giai đoạn ổn định nền.",
        "Nên ưu tiên các cặp bài kiểu sức mạnh + ổn định để vừa tăng sức mạnh, vừa giữ chất lượng chuyển động.",
        "Tập trung vào bài tập một bên cơ bản, bài đa khớp cơ bản và khối lượng vừa phải để khách thích nghi tốt.",
        `Hướng huấn luyện chính: ${
          translatedTraining.slice(0, 3).join(", ") ||
          "tăng tiến sức mạnh, cải thiện chất lượng chuyển động khi có tải"
        }.`,
        "Bài hiệu chỉnh (corrective) vẫn nên giữ ở phần khởi động hoặc đoạn ngắn nếu khách còn lỗi cần duy trì.",
      ],
      cautions: Array.from(trainingNotes),
    };
  }

  return {
    startPhase: phase,
    combinedPlan: [
      "Có thể vào giai đoạn phát triển cơ bắp (hypertrophy) rõ ràng hơn thay vì tiếp tục đi theo hướng nền tảng.",
      "Nên tổ chức buổi tập theo hướng bài đa khớp + bài bổ trợ, khối lượng tập đủ tốt và tăng tải tiến triển (progressive overload) có kiểm soát.",
      "HLV cần theo dõi hồi phục, đau nhức cơ và mức bám dinh dưỡng sát hơn so với phase 1-2.",
      `Hướng huấn luyện chính: ${
        translatedTraining.slice(0, 3).join(", ") ||
        "tăng tiến sức mạnh, cải thiện chất lượng chuyển động khi có tải"
      }.`,
      "Bài hiệu chỉnh (corrective) lúc này chỉ nên giữ vai trò duy trì ở phần khởi động nếu khách không còn lỗi nổi bật.",
    ],
    cautions: Array.from(trainingNotes),
  };
};

const buildAiReportSummary = ({
  customer,
  intake,
  assessment,
  riskFlags,
  lifestyleFlags,
  compensationFlags,
  strengthFlags,
  enduranceFlags,
  cardioFlags,
  correctiveFocus,
  trainingFocus,
  trainingNotes,
  recommendedStartPhase,
}) => {
  const readinessStatus = customer?.readinessStatus || "pending";
  const painFlag = intake?.systemFlags?.painFlag || "none";
  const primaryGoal = intake?.trainingProfileGoal?.primaryGoal || "";
  const overallPhysicalLevel = assessment?.overallPhysicalLevel || "average";

  const readinessLabel = mapReadinessLabel(readinessStatus);
  const goalLabel = mapGoalLabel(primaryGoal);
  const overallLabel = mapPhysicalLevelLabel(overallPhysicalLevel);

  const healthScreening = intake?.healthScreening || {};
  const lifestyle = intake?.lifestyleNutrition || {};
  const bodyMetrics = intake?.bodyMetrics || {};
  const customerInfo = intake?.customerInfo || {};

  const gender = customerInfo.gender || customer?.gender || "";
  const warningSigns = Array.isArray(healthScreening.warningSigns)
    ? healthScreening.warningSigns
    : [];
  const painLevel = Number(healthScreening.painLevel || 0);
  const sleepHours = Number(lifestyle.sleepHours || 0);
  const mealsPerDay = Number(lifestyle.mealsPerDay || 0);
  const stressLevel = lifestyle.stressLevel || "";
  const bodyFat = Number(bodyMetrics.bodyFatPercent || 0);
  const bmi = Number(bodyMetrics.bmi || 0);
  const restingHr = Number(bodyMetrics.restingHeartRate || 0);

  const translatedRisk = translateRiskFlags(riskFlags);
  const translatedComp = translateCompensationFlags(compensationFlags);
  const translatedStrength = translateStrengthFlags(strengthFlags);
  const translatedEndurance = translateEnduranceFlags(enduranceFlags);
  const translatedCardio = translateCardioFlags(cardioFlags);

  const keyIssues = [
    ...translatedRisk,
    ...translatedComp,
    ...translatedStrength,
    ...translatedEndurance,
    ...translatedCardio,
  ];

  const quickOverview = buildQuickOverviewByPhase({
    phase: recommendedStartPhase,
    readinessLabel,
    goalLabel,
    overallLabel,
    keyIssues,
  });

  const health = [];

  if (
    healthScreening.currentConditions ||
    healthScreening.doctorRestrictions ||
    warningSigns.length
  ) {
    let sentence = "Kết quả khảo sát đang ghi nhận một vài yếu tố sức khỏe cần lưu ý";
    const details = [];

    if (healthScreening.currentConditions) {
      details.push(`bệnh lý hiện tại: ${healthScreening.currentConditions}`);
    }

    if (healthScreening.doctorRestrictions) {
      details.push(`giới hạn từ bác sĩ: ${healthScreening.doctorRestrictions}`);
    }

    if (warningSigns.length) {
      details.push(`dấu hiệu cảnh báo: ${warningSigns.map((sign) => WARNING_SIGN_LABELS[sign] || "khác").join(", ").toLowerCase()}`);
    }

    if (details.length) {
      sentence += ` (${details.join(" | ")})`;
    }

    sentence +=
      ". Vì vậy giai đoạn đầu nên đi theo hướng thận trọng và theo dõi phản ứng cơ thể kỹ hơn.";

    health.push(sentence);
  } else {
    health.push(buildPositiveHealthSummary(readinessLabel));
  }

  if (painFlag === "none" || painLevel <= 0) {
    health.push(
      "Hiện tại khách không có dấu hiệu đau rõ rệt, đây là lợi thế để bắt đầu tập và theo dõi khả năng thích nghi trong những buổi đầu.",
    );
  } else if (painLevel >= 5) {
    health.push(
      `Mức đau hiện tại khoảng ${painLevel}/10 cho thấy cơ thể chưa thật sự ổn định. HLV nên kiểm soát bài tập và cường độ chặt hơn để tránh quá tải sớm.`,
    );
  } else {
    health.push(
      `Khách đang có cảm giác đau ở mức ${painLevel}/10. Mức này chưa quá nghiêm trọng nhưng vẫn cần được lưu ý khi chọn bài và tăng tải.`,
    );
  }

  const physical = [
    `Mức thể chất tổng thể hiện tại ở mức ${overallLabel}. ${
      overallPhysicalLevel === "good"
        ? "Đây là nền khá tốt để tiến triển bài bản."
        : overallPhysicalLevel === "average"
          ? "Khách đã có nền cơ bản nhưng vẫn cần xây chắc thêm trước khi tăng tải mạnh."
          : "HLV nên ưu tiên xây lại nền thể lực trước khi tăng tiến nhanh."
    }`,
    ...buildWeaknessSummary({
      strengthFlags,
      enduranceFlags,
      cardioFlags,
      compensationFlags,
    }),
  ];

  const bmiComment = buildBmiComment(bmi);
  if (bmiComment) physical.push(bmiComment);

  const lifestyleReview = [];

  if (sleepHours > 0) {
    lifestyleReview.push(
      sleepHours < 6
        ? `Khách hiện ngủ khoảng ${sleepHours} giờ mỗi đêm, đây là mức khá thấp và có thể ảnh hưởng đến hồi phục cũng như tiến độ tập luyện.`
        : `Khách hiện ngủ khoảng ${sleepHours} giờ mỗi đêm, đây là nền tương đối ổn cho giai đoạn bắt đầu nếu duy trì đều.`,
    );
  }

  if (stressLevel) {
    lifestyleReview.push(
      stressLevel === "high"
        ? "Mức căng thẳng hiện tại khá cao, vì vậy HLV nên tăng khối lượng tập từ từ và quan sát phản ứng cơ thể sát hơn."
        : stressLevel === "medium"
          ? "Căng thẳng đang ở mức trung bình, vẫn nên theo dõi cảm giác mệt và khả năng hồi phục trong giai đoạn đầu."
          : "Căng thẳng hiện tương đối thấp, đây là một điểm thuận lợi cho hồi phục và khả năng bám lộ trình.",
    );
  }

  lifestyleReview.push(
    `Tính chất công việc hiện tại ${mapWorkActivityLabel(lifestyle.workActivityLevel)}, nên mức vận động nền hằng ngày cũng sẽ ảnh hưởng trực tiếp đến tốc độ cải thiện thể lực.`,
  );

  if (lifestyle.workActivityLevel === "sedentary") {
    lifestyleReview.push(
      "Khách có xu hướng ngồi nhiều, vì vậy ngoài buổi tập nên tăng thêm vận động nền để hỗ trợ trao đổi chất và cải thiện thể trạng tổng thể.",
    );
  }

  const nutrition = [];

  if (mealsPerDay > 0) {
    nutrition.push(
      mealsPerDay <= 2
        ? `Khách hiện chỉ ăn khoảng ${mealsPerDay} bữa/ngày. Tần suất này khá thấp, nên nếu kéo dài sẽ dễ ảnh hưởng đến năng lượng tập luyện và khả năng hồi phục.`
        : `Khách hiện ăn khoảng ${mealsPerDay} bữa/ngày, đây là một nền tương đối ổn để tiếp tục điều chỉnh theo mục tiêu ${goalLabel}.`,
    );
  }

  nutrition.push(
    lifestyle.usuallyEatOut
      ? "Khách ăn ngoài khá thường xuyên, vì vậy HLV nên theo dõi kỹ hơn độ ổn định của khẩu phần và chất lượng dinh dưỡng thực tế."
      : "Khách không ăn ngoài quá thường xuyên, đây là một lợi thế khi muốn kiểm soát dinh dưỡng sát mục tiêu hơn.",
  );

  nutrition.push(
    lifestyle.drinkEnoughWater
      ? "Chúng ta thấy khách uống nước tương đối đủ, đây là một nền khá tốt cho hiệu suất tập luyện và khả năng hồi phục."
      : "Lượng nước hiện tại của khách vẫn chưa thật sự tốt. Nếu không cải thiện, hiệu suất tập luyện và hồi phục đều có thể bị ảnh hưởng.",
  );

  if (
    lifestyle.foodAllergies &&
    lifestyle.foodAllergies.trim().toLowerCase() !== "không"
  ) {
    nutrition.push(
      `Cần lưu ý thêm về dị ứng hoặc hạn chế thực phẩm: ${lifestyle.foodAllergies}.`,
    );
  } else {
    nutrition.push(
      "Khách hàng hiện không có dị ứng hay hạn chế thực phẩm đáng chú ý, đây là một lợi thế khi xây dựng định hướng dinh dưỡng ban đầu.",
    );
  }
  const riskFactors = [];
  const bodyFatComment = buildBodyFatComment(gender, bodyFat);
  if (bodyFatComment) riskFactors.push(bodyFatComment);

  if (restingHr >= 85) {
    riskFactors.push(
      `Nhịp tim nghỉ khoảng ${restingHr} bpm đang khá cao, cho thấy nền tim mạch hoặc khả năng hồi phục hiện tại chưa thật sự tốt.`,
    );
  }

  if (sleepHours > 0 && sleepHours < 6) {
    riskFactors.push(
      "Ngủ chưa đủ là một yếu tố dễ làm chậm hồi phục và khiến tiến độ tập luyện thiếu ổn định.",
    );
  }

  if (stressLevel === "high") {
    riskFactors.push(
      "Căng thẳng cao có thể làm giảm khả năng hồi phục và mức độ bám giáo án, nên HLV cần kiểm soát nhịp tăng tải hợp lý.",
    );
  }

  if (mealsPerDay > 0 && mealsPerDay <= 2) {
    riskFactors.push(
      "Tần suất ăn thấp có thể khiến khách thiếu năng lượng cho tập luyện và khó duy trì hồi phục tốt, nhất là khi mục tiêu là cải thiện thành phần cơ thể hoặc tăng cơ.",
    );
  }

  if (!lifestyle.drinkEnoughWater) {
    riskFactors.push(
      "Uống nước chưa đủ là một rủi ro nền dễ bị bỏ qua nhưng vẫn ảnh hưởng rõ đến hiệu suất tập và hồi phục.",
    );
  }

  if (
    healthScreening.currentConditions ||
    healthScreening.doctorRestrictions ||
    warningSigns.length
  ) {
    riskFactors.push(
      "Những yếu tố sức khỏe ghi nhận từ kết quả khảo sát khiến HLV cần theo dõi phản ứng buổi đầu kỹ hơn bình thường.",
    );
  }

  if (!riskFactors.length) {
    riskFactors.push(
      "Hiện tại chưa thấy yếu tố rủi ro nổi bật ở mức cần cảnh báo mạnh, nhưng HLV vẫn nên theo dõi phản ứng thực tế của khách trong 2 tuần đầu.",
    );
  }

  const postureScore = computePostureChartScore(assessment);
  const strengthScore = computeStrengthChartScore(assessment);
  const enduranceScore = computeEnduranceChartScore(assessment);
  const cardioScore = computeCardioChartScore(assessment);

  const startupPlan = buildStartupPlanByPhase({
    phase: recommendedStartPhase,
    correctiveFocus,
    trainingFocus,
    trainingNotes,
  });

  return {
    quickOverview,
    generalReview: {
      health,
      physical,
      lifestyle: lifestyleReview,
      nutrition,
      riskFactors,
    },
    physicalChart: {
      posture: postureScore,
      strength: strengthScore,
      endurance: enduranceScore,
      cardio: cardioScore,
    },
    startupPlan,
  };
};

export const buildAiReport = async ({ customer, intake, assessment }) => {
  const riskFlags = buildRiskFlags(intake);
  const lifestyleFlags = buildLifestyleFlags(intake);
  const compensationFlags = collectCompensations(assessment);
  const { strengthFlags, enduranceFlags, cardioFlags } =
    collectPhysicalFlags(assessment);

  const { phase: recommendedStartPhase, reasons: phaseReasons } =
    determineRecommendedStartPhase({
    customer,
    intake,
    assessment,
    riskFlags,
    compensationFlags,
    strengthFlags,
    enduranceFlags,
    cardioFlags,
  });

  const correctiveFocus = buildCorrectiveFocus(compensationFlags);

  const trainingFocus = buildTrainingFocus({
    phase: recommendedStartPhase,
    primaryGoal: intake?.trainingProfileGoal?.primaryGoal,
    strengthFlags,
    enduranceFlags,
    cardioFlags,
    compensationFlags,
  });

  const context = {
    phase: recommendedStartPhase,
    intake,
    customer,
    assessment,
    flags: {
      riskFlags,
      lifestyleFlags,
      compensationFlags,
      strengthFlags,
      enduranceFlags,
      cardioFlags,
    }
  };

  const trainingNotes = new Set(
    await buildTrainingNotesAsync({ context })
  );

  // Lưu ý an toàn luôn có, không phụ thuộc luật trong DB.
  const health = intake?.healthScreening || {};
  if (riskFlags.includes("injury_history")) {
    trainingNotes.add(
      `Chọn bài tránh tạo áp lực lên vùng từng chấn thương (${String(health.injuries).trim()}) và tăng tải từ từ.`,
    );
  }
  if (riskFlags.includes("surgery_history")) {
    trainingNotes.add(
      `Khách từng phẫu thuật (${String(health.surgeries).trim()}): xác nhận với bác sĩ về giới hạn vận động trước khi tăng cường độ.`,
    );
  }
  if (riskFlags.includes("medication_use")) {
    trainingNotes.add(
      `Khách đang dùng thuốc (${String(health.medications).trim()}): theo dõi phản ứng của cơ thể và nhịp tim khi tập.`,
    );
  }

  return {
    inputSummary: {
      readinessStatus: customer.readinessStatus,
      painFlag: intake?.systemFlags?.painFlag || "none",
      primaryGoal: intake?.trainingProfileGoal?.primaryGoal || "",
      overallPhysicalLevel: assessment?.overallPhysicalLevel || "average",
    },
    findings: {
      riskFlags,
      compensationFlags,
      lifestyleFlags,
      strengthFlags,
      enduranceFlags,
      cardioFlags,
      ...(() => {
        const tested = buildTestedExerciseFindings(assessment);
        return { testedExercises: tested.lines, testedExerciseRows: tested.rows };
      })(),
    },
    recommendations: {
      correctiveFocus,
      trainingFocus,
      recommendedStartPhase,
      reasons: phaseReasons,
      trainingNotes: Array.from(trainingNotes),
    },
    reportSummary: buildAiReportSummary({
      customer,
      intake,
      assessment,
      riskFlags,
      lifestyleFlags,
      compensationFlags,
      strengthFlags,
      enduranceFlags,
      cardioFlags,
      correctiveFocus,
      trainingFocus,
      trainingNotes,
      recommendedStartPhase,
    }),
    engineVersion: "nasm-rule-engine-v4",
  };
};
