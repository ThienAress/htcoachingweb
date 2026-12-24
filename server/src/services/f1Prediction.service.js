import {
  buildFramework, buildOutcomeTable, buildPersonalizedPath, buildPhaseRoadmap, buildVisualStages, determinePhaseCeiling,
} from "../controllers/f1Customer/resultPrediction.helpers.js";
import { describePlanMode } from "../controllers/f1Customer/planMode.helpers.js";
import { buildTrainerStageOne } from "../controllers/f1Customer/stageDesign.helpers.js";
import F1Media from "../models/F1Media.js";
import F1PhaseReview from "../models/F1PhaseReview.js";
import F1ResultPrediction from "../models/F1ResultPrediction.js";
import { createIdempotentF1Artifact } from "./f1ArtifactIntegrity.service.js";
import { f1AnalysisAllowed, f1SourcesChangedAfter, readF1ReportSources } from "./f1Report.service.js";

export const PREDICTION_ENGINE = "result-prediction-v2";

const problem = (status, code, message) => Object.assign(new Error(message), { status, code, expose: true });
export const startPhase = report => report?.recommendations?.recommendedStartPhase || "phase_1";

function buildSystemPlan({ intake, assessment, aiReport }) {
  const recommendedStartPhase = startPhase(aiReport);
  const phaseCeiling = determinePhaseCeiling({ intake, assessment, aiReport });
  const personalizedPath = buildPersonalizedPath(recommendedStartPhase, phaseCeiling);
  const phaseRoadmap = buildPhaseRoadmap({ personalizedPath, intake, assessment, aiReport });
  return {
    recommendedStartPhase, phaseCeiling, phaseRoadmap,
    framework: buildFramework({ recommendedStartPhase, phaseCeiling, personalizedPath }),
    outcomeTable: buildOutcomeTable({ intake, assessment, personalizedPath, phaseRoadmap }),
    visualStages: buildVisualStages({ personalizedPath, intake, assessment }),
  };
}

/** Nội dung một bản dự đoán, dùng chung cho web và app. `custom` là giai đoạn 1 do HLV tự thiết kế trên web. */
export function buildPredictionPayload({ intake, assessment, aiReport, frontMedia, sideMedia, custom = null, trainerId = null }) {
  const built = custom
    ? { ...buildTrainerStageOne({ intake, assessment, aiReport, custom, trainerId }), recommendedStartPhase: custom.phaseKey, phaseCeiling: custom.phaseKey }
    : buildSystemPlan({ intake, assessment, aiReport });
  const { framework, phaseRoadmap, outcomeTable, visualStages, recommendedStartPhase, phaseCeiling } = built;
  return {
    planSource: custom ? "trainer" : "system", framework, phaseRoadmap, outcomeTable, visualStages,
    beforeImages: { frontMediaId: frontMedia?._id || null, sideMediaId: sideMedia?._id || null, frontUrl: "", sideUrl: "" },
    sourceSummary: {
      primaryGoal: intake?.trainingProfileGoal?.primaryGoal || "",
      currentWeightKg: Number(intake?.bodyMetrics?.weightKg || 0) || null,
      targetWeightKg: Number(intake?.trainingProfileGoal?.targetWeightKg || 0) || null,
      bodyFatPercent: Number(intake?.bodyMetrics?.bodyFatPercent || 0) || null,
      restingHeartRate: Number(intake?.bodyMetrics?.restingHeartRate || 0) || null,
      overallPhysicalLevel: assessment?.overallPhysicalLevel || "",
      readinessStatus: aiReport?.inputSummary?.readinessStatus || "",
      startPhase: recommendedStartPhase, phaseCeiling, hasBeforeFront: Boolean(frontMedia), hasBeforeSide: Boolean(sideMedia),
    },
  };
}

function blockerOf({ intake, assessment, report }) {
  if (!intake || intake.isDraft) return "intake";
  if (!f1AnalysisAllowed(intake)) return "consent";
  if (!assessment) return "assessment";
  if (!report) return "report";
  return startPhase(report) === "pending_review" ? "review" : null;
}

/** Bản dự đoán mới nhất cùng những gì quyết định có tạo lại được trên app hay không. */
export async function readF1Prediction(customer) {
  const [sources, prediction] = await Promise.all([
    readF1ReportSources(customer._id), F1ResultPrediction.findOne({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
  ]);
  const reviews = prediction
    ? await F1PhaseReview.find({ customerId: customer._id, predictionId: prediction._id }).select("profileConfirmedAt").limit(20).lean() : [];
  const { report } = sources;
  return {
    ...sources, prediction, blocker: blockerOf(sources),
    reportOutdated: Boolean(report) && f1SourcesChangedAfter(sources, report.createdAt),
    outdated: Boolean(prediction) && (f1SourcesChangedAfter(sources, prediction.createdAt) || report?.createdAt > prediction.createdAt),
    locked: Boolean(prediction) && (prediction.planSource === "trainer" || describePlanMode({ customer, prediction }).locked || reviews.length > 0),
    laterStages: reviews.filter(review => review.profileConfirmedAt).length,
  };
}

const blocked = {
  intake: [400, "F1_INTAKE_REQUIRED"], consent: [403, "F1_ANALYSIS_CONSENT_REQUIRED"], assessment: [400, "F1_ASSESSMENT_REQUIRED"],
  report: [400, "F1_REPORT_REQUIRED"], review: [409, "F1_REPORT_NEEDS_REVIEW"],
};
const latestBefore = (customerId, type) => F1Media.findOne({ customerId, type, status: "ready" }).sort({ createdAt: -1 }).select("_id").lean();

export function assertF1Predictable(blocker) {
  if (blocker) throw problem(...blocked[blocker], "F1 prediction is not available yet");
}
export const f1PredictionLocked = () => problem(409, "F1_PREDICTION_LOCKED", "F1 prediction can no longer be replaced");

export async function createF1Prediction({ customer, requestId, regenerate, ...rest }) {
  const { blocker, locked, ...sources } = await readF1Prediction(customer);
  assertF1Predictable(blocker);
  if (locked) throw f1PredictionLocked();
  await storeF1Prediction({ customer, sources, requestId, regenerate, ...rest });
}

/** Lưu một bản dự đoán mới. `custom` là giai đoạn 1 do HLV tự thiết kế. Điều kiện do nơi gọi kiểm trước. */
export async function storeF1Prediction({ customer, sources: { intake, assessment, report }, actor, context, requestId, regenerate, custom = null }) {
  const [frontMedia, sideMedia] = await Promise.all([latestBefore(customer._id, "before_front"), latestBefore(customer._id, "before_side")]);
  await createIdempotentF1Artifact({
    Model: F1ResultPrediction, customerId: customer._id, requestId, regenerate, engineVersion: PREDICTION_ENGINE,
    sourceFields: { customerId: customer._id, intakeId: intake._id, assessmentId: assessment._id, aiReportId: report._id },
    sourceDocuments: [intake, assessment, report],
    payload: buildPredictionPayload({ intake, assessment, aiReport: report, frontMedia, sideMedia, custom, trainerId: actor.id }),
    customerUpdate: prediction => ({ lastResultPredictionId: prediction._id }),
    audit: { ...context, actorId: actor.id, actorRole: actor.role, action: "generate_f1_prediction", targetType: "f1_result_prediction" },
  });
}
