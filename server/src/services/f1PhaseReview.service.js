import { isDeepStrictEqual } from "node:util";
import mongoose from "mongoose";
import { f1DefaultTargets, f1Rating, scoreF1Result, scoreF1Volume } from "@htcoaching/contracts";
import { buildStageContext } from "../controllers/f1Customer/phaseReview.context.js";
import { normalizePhaseReviewInput } from "../controllers/f1Customer/phaseReview.input.js";
import { applyProfile, normalizeProfile } from "../controllers/f1Customer/phaseReview.profile.js";
import { buildNextStage } from "../controllers/f1Customer/phaseReview.projection.js";
import { evaluatePhaseReview } from "../controllers/f1Customer/phaseReview.scoring.js";
import F1AiReport from "../models/F1AiReport.js";
import F1Assessment from "../models/F1Assessment.js";
import F1Intake from "../models/F1Intake.js";
import F1Media from "../models/F1Media.js";
import F1PhaseReview from "../models/F1PhaseReview.js";
import F1ResultPrediction from "../models/F1ResultPrediction.js";
import { getVietnamDateKey } from "../utils/dateKey.js";
import { f1TargetOf } from "./f1Assessment.service.js";
import { queueF1MediaDeletion } from "./f1MediaLifecycle.service.js";

export const MAX_F1_STAGES = 20;

/** Bản dự đoán mới nhất và đúng bộ nguồn (khảo sát, đánh giá, phân tích) đã tạo ra nó. Dùng chung cho web và app. */
export async function readPhaseChain(customer) {
  const customerId = customer._id;
  const prediction = await F1ResultPrediction.findOne({ customerId }).sort({ createdAt: -1 })
    .select("phaseRoadmap outcomeTable intakeId assessmentId aiReportId customerId planSource").lean();
  if (!prediction) return { customer, prediction: null };
  const [intake, assessment, aiReport, reviews] = await Promise.all([
    F1Intake.findOne({ _id: prediction.intakeId, customerId })
      .select("bodyMetrics trainingProfileGoal healthScreening lifestyleNutrition").lean(),
    F1Assessment.findOne({ _id: prediction.assessmentId, customerId })
      .select("strengthAssessment enduranceAssessment cardioAssessment movementAssessment overallPhysicalLevel").lean(),
    F1AiReport.findOne({ _id: prediction.aiReportId, customerId }).select("recommendations").lean(),
    F1PhaseReview.find({ customerId, predictionId: prediction._id }).sort({ stageOrder: 1 }).limit(MAX_F1_STAGES).lean(),
  ]);
  return { customer, prediction, intake, assessment, aiReport, reviews };
}

/** Khảo sát gốc cộng hồ sơ đã cập nhật ở các lần đánh giá trước giai đoạn này. */
export function phaseIntake(chain, stageOrder, ownProfile = null) {
  const earlier = (chain.reviews || []).filter(item => item.stageOrder < stageOrder && item.profile && item.profileConfirmedAt)
    .sort((a, b) => b.stageOrder - a.stageOrder)[0];
  return applyProfile(applyProfile(chain.intake, earlier?.profile), ownProfile);
}

export const phaseContext = (chain, stageOrder, ownProfile = null) => buildStageContext({
  stageOrder, prediction: chain.prediction, intake: phaseIntake(chain, stageOrder, ownProfile),
  assessment: chain.assessment, aiReport: chain.aiReport, reviews: chain.reviews,
});

const itemKey = item => item.metricKey + "|" + item.name;

/** Chấm điểm một giai đoạn và dựng đề xuất cho giai đoạn kế tiếp. `input` đã qua `normalizePhaseReviewInput`. Chưa có kế hoạch thì trả null. */
export function buildPhaseReview({ chain, stageOrder, input }) {
  const ownProfile = chain.reviews.find(item => item.stageOrder === stageOrder)?.profile || null;
  const context = phaseContext(chain, stageOrder, ownProfile);
  if (!context) return null;
  // Mức trước của bài test lại lấy từ server, bỏ các bài không thuộc lộ trình.
  const known = new Map(context.retests.map(item => [itemKey(item), item]));
  const measured = {
    ...input,
    retests: input.retests.filter(item => known.has(itemKey(item))).map(item => ({
      ...item, tier: known.get(itemKey(item)).tier, previousLevel: known.get(itemKey(item)).previousLevel,
    })),
  };
  if (context.heightCm) {
    const meters = context.heightCm / 100;
    measured.actual = { ...input.actual, bmi: Math.round((input.actual.weightKg / (meters * meters)) * 10) / 10 };
  }
  const evaluation = {
    ...evaluatePhaseReview({ input: measured, context }), stageWeeks: context.durationWeeks,
    // Mốc đầu và dự kiến cuối giai đoạn để so với kết quả thực tế.
    start: context.start, projected: context.projected,
  };
  return {
    phaseKey: context.phaseKey, ...measured, evaluation, engineVersion: "phase-review-v1",
    ...buildNextStage({
      input: measured, context, evaluation, intake: phaseIntake(chain, stageOrder, ownProfile),
      assessment: chain.assessment, aiReport: chain.aiReport,
    }),
  };
}

/** Phần kết quả HLV đã ghi, đưa lại vào cách dựng giai đoạn kế tiếp. */
export const phaseReviewInput = ({ actual, adherence, recommendationChecks, retests, ohsa, safety }) =>
  ({ actual, adherence, recommendationChecks, retests, ohsa, safety });

/** Dựng lại giai đoạn kế tiếp theo mục tiêu, sức khỏe và lối sống vừa cập nhật. */
export const buildStageGoals = ({ chain, review, profile }) => buildNextStage({
  input: phaseReviewInput(review), context: phaseContext(chain, review.stageOrder, profile), evaluation: review.evaluation,
  intake: phaseIntake(chain, review.stageOrder, profile), assessment: chain.assessment, aiReport: chain.aiReport,
});

const problem = (status, code, message) => Object.assign(new Error(message), { status, code, expose: true });
export const phaseReviewChanged = () => problem(409, "F1_PHASE_REVIEW_CHANGED", "F1 phase review changed");

/** Cách nhập lại đúng như lúc đánh giá ban đầu. */
export const retestKind = item => item.resultKind === "hr_drop" ? "drop"
  : item.resultKind || item.selectedProtocol?.mode || item.inputMode || "manual";
/** Câu chưa có tên tiếng Việt (còn nguyên mã) thì không đưa lên app và cũng không bắt HLV chấm. */
export const phaseChecks = context => context.recommendations.filter(text => !/^[a-z0-9_]+$/i.test(text));

function retestLevel(kind, item, { metric, sets, value, level }) {
  if (kind === "manual") return level;
  const score = kind === "minutes" || kind === "drop" ? scoreF1Result(metric, value)
    : scoreF1Volume({ mode: kind, sets, value, target: f1TargetOf(item.selectedProtocol) ?? f1DefaultTargets[kind] });
  return score === null ? null : f1Rating(score);
}

/** Đưa phiếu app gửi lên về đúng dạng web gửi, rồi kiểm bằng cùng một bộ luật. */
function enteredReview(context, { measuredOn, actual, adherence, checks, retests, squat, safety }) {
  if (measuredOn > getVietnamDateKey()) throw problem(400, "F1_PHASE_REVIEW_DATE", "F1 review date is in the future");
  const statuses = new Map(checks.map(({ text, status }) => [text, status]));
  const known = new Map(context.retests.map(item => [itemKey(item), item]));
  const found = new Map(context.ohsaItems.map(item => [item.view + "|" + item.key, item]));
  const asked = phaseChecks(context);
  // Phiếu phải khớp với lộ trình đang có: đủ lời khuyên, đủ biểu hiện cũ, không có bài lạ hay bài lặp.
  const old = squat.filter(({ status }) => status !== "new");
  if (asked.some(text => !statuses.has(text)) || statuses.size !== asked.length || old.length !== found.size
    || new Set(old.map(item => item.view + "|" + item.key)).size !== found.size || old.some(item => !found.has(item.view + "|" + item.key))
    || new Set(retests.map(item => item.metric + "|" + item.name)).size !== retests.length
    || retests.some(item => !known.has(item.metric + "|" + item.name))) throw phaseReviewChanged();
  return normalizePhaseReviewInput({
    measuredAt: measuredOn + "T12:00:00+07:00", actual, safety,
    adherence: { plannedSessions: adherence.planned, completedSessions: adherence.completed, nutrition: adherence.nutrition, sleep: adherence.sleep },
    recommendationChecks: asked.map(text => ({ text, status: statuses.get(text) })),
    retests: retests.map(item => {
      const source = known.get(item.metric + "|" + item.name);
      const kind = retestKind(source);
      const level = retestLevel(kind, source, item);
      if (!level) throw problem(400, "F1_RETEST_INCOMPLETE", "F1 retest is incomplete");
      return {
        metricKey: item.metric, name: item.name, tier: source.tier, level, sets: kind === "reps" || kind === "time" ? item.sets : null,
        reps: kind === "reps" ? item.value : null, durationSec: kind === "time" ? item.value : null,
        result: kind === "minutes" || kind === "drop" ? item.value : null,
      };
    }),
    ohsa: { items: squat.map(({ view, key, label, status }) => ({ view, key: status === "new" ? "" : key, label: found.get(view + "|" + key)?.label || label, status })) },
  });
}

const measures = ["weightKg", "waistCm", "hipCm", "bodyFatPercent", "restingHeartRate"];
/** Bấm lưu lại sau khi mất phản hồi thì nội dung đã nằm sẵn trong bản vừa lưu. */
const written = ({ measuredAt, actual, adherence, recommendationChecks, retests, ohsa, safety }) => [
  new Date(measuredAt).getTime(), measures.map(key => actual[key] ?? null),
  [adherence.plannedSessions, adherence.completedSessions, adherence.nutrition, adherence.sleep],
  recommendationChecks.map(({ text, status }) => [text, status]),
  retests.map(({ metricKey, name, sets, reps, durationSec, result, level }) => [metricKey, name, sets ?? null, reps ?? null, durationSec ?? null, result ?? null, level]),
  ohsa.items.map(({ view, key, label, status }) => [view, key, label, status]),
  [safety.newPain, safety.newInjury, safety.warningSigns, safety.note],
];

export async function openPhaseChain(customer) {
  const chain = await readPhaseChain(customer);
  if (!chain.prediction) throw problem(400, "F1_PREDICTION_REQUIRED", "F1 prediction is required");
  if (!chain.intake || !chain.assessment || !chain.aiReport) throw problem(409, "F1_ROADMAP_INCOMPLETE", "F1 roadmap sources are missing");
  return chain;
}
/** Giai đoạn kế tiếp đã được HLV tự thiết kế trên web thì ghi lại ở đây sẽ đè mất thiết kế đó. */
function assertNotDesigned(review) {
  if (review?.nextPlanSource === "trainer") throw problem(409, "F1_STAGE_DESIGNED", "F1 stage was designed on the web");
}
export async function replacePhaseReview(review, fields) {
  const saved = await F1PhaseReview.findOneAndUpdate({ _id: review._id, updatedAt: review.updatedAt }, { $set: fields }, { runValidators: true });
  if (!saved) throw phaseReviewChanged();
}

export async function saveF1PhaseReview({ customer, actorId, stage, input: { revision, ...input } }) {
  const chain = await openPhaseChain(customer);
  const { reviews } = chain;
  const existing = reviews.find(item => item.stageOrder === stage);
  const previous = reviews.find(item => item.stageOrder === stage - 1);
  // Chỉ sửa được lần gần nhất, và phải xong mục tiêu của giai đoạn này rồi mới đánh giá.
  if (stage < reviews.length || stage > reviews.length + 1 || (previous && !previous.profileConfirmedAt)) throw phaseReviewChanged();
  const context = phaseContext(chain, stage, existing?.profile);
  if (!context) throw problem(409, "F1_ROADMAP_INCOMPLETE", "F1 stage has no plan");
  const entered = enteredReview(context, input);
  if ((existing?.updatedAt.toISOString() ?? null) !== revision) {
    if (existing && isDeepStrictEqual(written(existing), written(entered))) return;
    throw phaseReviewChanged();
  }
  assertNotDesigned(existing);
  const fields = { ...buildPhaseReview({ chain, stageOrder: stage, input: entered }), trainerId: actorId };
  if (existing) return replacePhaseReview(existing, fields);
  try {
    await F1PhaseReview.create({ ...fields, customerId: customer._id, predictionId: chain.prediction._id, stageOrder: stage });
  } catch (error) {
    throw error?.code === 11000 ? phaseReviewChanged() : error;
  }
}

/** Mục tiêu, sức khỏe và lối sống cho giai đoạn sau `stage`. Lịch sử tập cũ giữ nguyên vì không hỏi lại. */
export async function saveF1StageGoals({ customer, actorId, stage, input: { revision, ...input } }) {
  const chain = await openPhaseChain(customer);
  const review = chain.reviews.find(item => item.stageOrder === stage);
  if (!review || stage < chain.reviews.length) throw phaseReviewChanged();
  const { sportsHistory = [], trainingExperience = "", breakDuration = "" } = stageProfile(chain, review).trainingProfileGoal ?? {};
  const profile = normalizeProfile(input);
  Object.assign(profile.trainingProfileGoal, { sportsHistory, trainingExperience, breakDuration });
  if (review.updatedAt.toISOString() !== revision) {
    if (review.profileConfirmedAt && isDeepStrictEqual(review.profile, profile)) return;
    throw phaseReviewChanged();
  }
  assertNotDesigned(review);
  await replacePhaseReview(review, { ...buildStageGoals({ chain, review, profile }), profile, profileConfirmedAt: new Date(), trainerId: actorId });
}

/**
 * Xóa lần đánh giá gần nhất, cùng mục tiêu, kế hoạch và ảnh của giai đoạn nó đã mở ra. Lần đánh giá đã xóa rồi thì coi như xong,
 * để app gửi lại được khi mất phản hồi.
 */
export async function deleteF1PhaseReview({ customer, actor, context, stage }) {
  const { prediction, reviews } = await readPhaseChain(customer);
  if (!prediction) throw problem(400, "F1_PREDICTION_REQUIRED", "F1 prediction is required");
  if (stage === reviews.length + 1) return;
  if (stage !== reviews.length) throw phaseReviewChanged();
  const { _id, updatedAt } = reviews.at(-1);
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const removed = await F1PhaseReview.findOneAndDelete({ _id, customerId: customer._id, updatedAt }, { session });
      if (!removed) throw phaseReviewChanged();
      const { beforeFrontMediaId, beforeSideMediaId, frontMediaId, sideMediaId } = removed.visual ?? {};
      const ids = [beforeFrontMediaId, beforeSideMediaId, frontMediaId, sideMediaId].filter(Boolean);
      for (const media of await F1Media.find({ _id: { $in: ids }, customerId: customer._id }).session(session)) {
        await queueF1MediaDeletion({ media, actorId: actor.id, actorRole: actor.role, requestContext: context, session });
      }
    });
  } finally {
    await session.endSession();
  }
}

/** Giá trị gợi ý sẵn khi cập nhật mục tiêu: bản đã lưu, chưa có thì lấy khảo sát và các lần cập nhật trước. */
export const stageProfile = (chain, review) => review.profile || phaseIntake(chain, review.stageOrder);
