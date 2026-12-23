import F1AiReport from "../models/F1AiReport.js";
import { findLatestF1Assessment } from "./f1Assessment.service.js";
import { createIdempotentF1Artifact } from "./f1ArtifactIntegrity.service.js";
import { findLatestF1Intake } from "./f1Intake.service.js";
import { buildAiReport } from "./f1ReportEngine.service.js";

const problem = (status, code, message) => Object.assign(new Error(message), { status, code, expose: true });

export const f1AnalysisAllowed = intake => Boolean(intake?.consent?.allowAiAnalysis && intake.consent.version);

/**
 * Chỉ tính lần hoàn tất khảo sát, quyết định của HLV và lần lưu đánh giá. Thêm ảnh tư thế cũng đổi `updatedAt` của khảo sát nhưng bộ luật
 * không dùng ảnh.
 */
export const f1SourcesChangedAfter = ({ intake, assessment }, at) => Boolean(intake?.isDraft) || [
  intake?.submittedAt ?? intake?.updatedAt, intake?.systemFlags?.reviewedAt, assessment?.updatedAt,
].some(changed => changed > at);

export async function readF1ReportSources(customerId) {
  const [intake, assessment, report] = await Promise.all([
    findLatestF1Intake(customerId), findLatestF1Assessment(customerId), F1AiReport.findOne({ customerId }).sort({ createdAt: -1 }),
  ]);
  return { intake, assessment, report };
}

export async function createF1Report({ customer, actor, context, requestId, regenerate }) {
  const { intake, assessment } = await readF1ReportSources(customer._id);
  if (!intake || intake.isDraft) throw problem(400, "F1_INTAKE_REQUIRED", "F1 intake is required");
  if (!assessment) throw problem(400, "F1_ASSESSMENT_REQUIRED", "F1 assessment is required");
  if (!f1AnalysisAllowed(intake)) throw problem(403, "F1_ANALYSIS_CONSENT_REQUIRED", "F1 analysis consent is required");
  const payload = await buildAiReport({ customer, intake, assessment });
  const { artifact } = await createIdempotentF1Artifact({
    Model: F1AiReport, customerId: customer._id, requestId, regenerate, payload, engineVersion: payload.engineVersion,
    sourceFields: { customerId: customer._id, intakeId: intake._id, assessmentId: assessment._id }, sourceDocuments: [intake, assessment],
    // Phân tích lại không kéo lùi khách đã vào lộ trình hoặc đã lưu trữ.
    customerUpdate: report => ({
      lastAiReportId: report._id, ...["program_started", "archived"].includes(customer.status) ? {} : { status: "ai_report_generated" },
    }),
    audit: { ...context, actorId: actor.id, actorRole: actor.role, action: "generate_f1_ai_report", targetType: "f1_ai_report" },
  });
  // Mã yêu cầu trùng với phân tích của khách khác thì không được trả bản đó.
  if (String(artifact.customerId) !== String(customer._id)) throw problem(409, "REQUEST_ID_REUSED", "Request ID was reused");
  return { intake, assessment, report: artifact };
}
