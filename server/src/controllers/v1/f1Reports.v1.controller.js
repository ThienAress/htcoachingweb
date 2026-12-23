import { f1ReportResponse } from "@htcoaching/contracts";
import { auditContext, ownedF1Customer } from "../../services/f1Customers.service.js";
import { createF1Report, f1AnalysisAllowed, readF1ReportSources } from "../../services/f1Report.service.js";
import {
  translateCardioFlags, translateCompensationFlags, translateCorrectiveFocus, translateEnduranceFlags, translateLifestyleFlags,
  translateRiskFlags, translateStrengthFlags, translateTrainingFocus,
} from "../../services/f1ReportEngine.service.js";
import { respond } from "./respond.js";

const texts = items => (items ?? []).map(item => String(item).replaceAll(" · ", ", ").trim()).filter(Boolean);
const text = value => texts([value ?? ""])[0] ?? "";
/** Mã chưa có tên tiếng Việt thì bỏ, không để lộ ra màn hình. */
const labels = items => [...new Set(items.filter(item => !/^[a-z0-9_]+$/.test(item)))].map(item => item[0].toUpperCase() + item.slice(1));
/** Chỉ tính lần hoàn tất khảo sát, quyết định của HLV và lần lưu đánh giá. Thêm ảnh tư thế cũng đổi `updatedAt` của khảo sát nhưng bộ luật không dùng ảnh. */
const lastChanges = (intake, assessment) => [
  intake?.submittedAt ?? intake?.updatedAt, intake?.systemFlags?.reviewedAt, assessment?.updatedAt,
];
const score = value => value === "" || value == null || !Number.isFinite(Number(value)) ? null : Math.min(Math.max(Number(value), 0), 10);

function reportDto({ intake, assessment, report }) {
  if (!report) return null;
  const { inputSummary, findings, recommendations, reportSummary, createdAt } = report.toObject();
  const { quickOverview, generalReview, physicalChart, startupPlan } = reportSummary ?? {};
  const rows = findings?.testedExerciseRows ?? [];
  return {
    id: String(report._id), createdAt: createdAt.toISOString(),
    outdated: Boolean(intake?.isDraft) || lastChanges(intake, assessment).some(at => at > createdAt),
    readiness: inputSummary?.readinessStatus ?? "pending", pain: inputSummary?.painFlag ?? "none",
    goal: inputSummary?.primaryGoal || null, level: inputSummary?.overallPhysicalLevel || null,
    phase: startupPlan?.startPhase || recommendations?.recommendedStartPhase || null,
    headline: text(quickOverview?.headline), conclusion: text(quickOverview?.coachConclusion),
    reasons: texts(recommendations?.reasons), plan: texts(startupPlan?.combinedPlan), cautions: texts(startupPlan?.cautions),
    chart: Object.fromEntries(["posture", "strength", "endurance", "cardio"].map(key => [key, score(physicalChart?.[key])])),
    highlights: labels([
      ...translateRiskFlags(findings?.riskFlags), ...translateCompensationFlags(findings?.compensationFlags),
      ...translateStrengthFlags(findings?.strengthFlags), ...translateEnduranceFlags(findings?.enduranceFlags),
      ...translateCardioFlags(findings?.cardioFlags), ...translateLifestyleFlags(findings?.lifestyleFlags),
    ]),
    priorities: labels([
      ...translateCorrectiveFocus(recommendations?.correctiveFocus), ...translateTrainingFocus(recommendations?.trainingFocus),
    ]),
    review: {
      health: texts(generalReview?.health), physical: texts(generalReview?.physical), lifestyle: texts(generalReview?.lifestyle),
      nutrition: texts(generalReview?.nutrition), risks: texts(generalReview?.riskFactors),
    },
    evidence: rows.length ? rows.map(({ label, entries }) => ({
      label, entries: entries.map(entry => ({ name: entry.name, note: entry.note, result: entry.result, score: score(entry.score) })),
    })) : findings?.testedExercises?.length ? [{
      label: "Bài test đã làm", entries: texts(findings.testedExercises).map(name => ({ name, note: "", result: "", score: null })),
    }] : [],
  };
}
const state = sources => ({ consented: f1AnalysisAllowed(sources.intake), report: reportDto(sources) });

export const readReport = respond(f1ReportResponse, async req => {
  const customer = await ownedF1Customer(req.params.id, req.coach.id);
  return state(await readF1ReportSources(customer._id));
});

export const createReport = respond(f1ReportResponse, async req => {
  const customer = await ownedF1Customer(req.params.id, req.coach.id);
  return state(await createF1Report({ customer, actor: req.coach, context: auditContext(req), ...req.body }));
});
