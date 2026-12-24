import { f1AssessmentRequest, f1AssessmentResponse, f1Metrics } from "@htcoaching/contracts";
import { ownedF1Customer } from "../../services/f1Customers.service.js";
import { f1AssessmentGrade, f1AssessmentMetric, f1AssessmentTests, findLatestF1Assessment, saveF1Assessment } from "../../services/f1Assessment.service.js";
import { buildAssessmentStarterSuggestions } from "../../services/f1AssessmentSuggestions.service.js";
import { findLatestF1Intake } from "../../services/f1Intake.service.js";
import { respond } from "./respond.js";

const signs = {
  anterior: ["feet_turn_out", "knees_move_inward", "knees_move_outward"],
  lateral: ["excessive_forward_lean", "low_back_arch", "low_back_round", "arms_fall_forward"],
  posterior: ["heel_rise", "pes_planus", "pelvic_shift"],
};
const postureParts = Object.entries(f1AssessmentRequest.shape.posture.shape);

export function savedForm(assessment) {
  if (!assessment) return null;
  const { postureAssessment: posture, movementAssessment, overallPhysicalLevel, assessorNotes, updatedAt } = assessment;
  const squat = movementAssessment?.overheadSquat;
  return {
    revision: updatedAt.toISOString(), level: overallPhysicalLevel, notes: assessorNotes ?? "",
    // Giá trị lạ từ bản ghi cũ coi như chưa chọn, để HLV chọn lại.
    posture: Object.fromEntries(postureParts.map(([part, schema]) => [part, schema.safeParse(posture?.[part]).data ?? null])),
    overheadSquat: Object.fromEntries(Object.entries(signs).map(([view, known]) => {
      const found = known.filter(sign => squat?.[view]?.includes(sign));
      return [view, { signs: found, normal: !found.length && squat?.[view + "Normal"] === true }];
    })),
    metrics: Object.fromEntries(f1Metrics.map(metric => {
      const item = f1AssessmentMetric(assessment, metric);
      return [metric, { ...f1AssessmentGrade(item), tests: f1AssessmentTests(metric, item) }];
    })),
  };
}

async function sheet(customer, assessment) {
  const intake = await findLatestF1Intake(customer._id).lean();
  if (!intake || intake.isDraft) throw Object.assign(new Error("F1 intake is required"), { status: 400, code: "F1_INTAKE_REQUIRED" });
  const { warnings, rationale, sections } = await buildAssessmentStarterSuggestions({ intake, customer });
  const guides = Object.values(sections).flat().map(({ key, reason, dosage, tiers }) => [key, { reason, dosage, ...tiers }]);
  return {
    permission: intake.systemFlags?.testPermission ?? null, restingHeartRate: intake.bodyMetrics?.restingHeartRate ?? null,
    warnings, rationale, guides: Object.fromEntries(guides), saved: savedForm(assessment),
  };
}

export const readAssessment = respond(f1AssessmentResponse, async req => {
  const customer = await ownedF1Customer(req.params.id, req.coach.id);
  return sheet(customer, await findLatestF1Assessment(customer._id));
});

export const writeAssessment = respond(f1AssessmentResponse, async req => {
  const customer = await ownedF1Customer(req.params.id, req.coach.id);
  return sheet(customer, await saveF1Assessment({ customer, actorId: req.coach.id, input: req.body }));
});
