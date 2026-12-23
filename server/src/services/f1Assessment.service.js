import { isDeepStrictEqual } from "node:util";
import mongoose from "mongoose";
import {
  f1DefaultTargets, f1Metrics, f1Rating, f1ResultMetrics, f1VolumeMetrics, gradeF1Metric, scoreF1Result, scoreF1Volume,
} from "@htcoaching/contracts";
import F1Assessment from "../models/F1Assessment.js";
import F1Customer from "../models/F1Customer.js";
import F1Intake from "../models/F1Intake.js";
import { computeOverallPhysicalLevel } from "./f1AssessmentLevel.service.js";

const problem = (status, code, message) => Object.assign(new Error(message), { status, code, expose: true });
const changed = () => problem(409, "F1_ASSESSMENT_CHANGED", "F1 assessment changed");
const groupOf = {
  upperBodyPush: "strengthAssessment", upperBodyPull: "strengthAssessment", lowerBody: "strengthAssessment", coreStrength: "strengthAssessment",
  muscularEndurance: "enduranceAssessment", coreEndurance: "enduranceAssessment",
  cardioCapacity: "cardioAssessment", recoveryHeartRate: "cardioAssessment",
};
const levels = ["low", "below_average", "average", "good"];
const views = ["anterior", "lateral", "posterior"];
const postureParts = ["feetAnkles", "knees", "lphc", "shouldersThoracic", "headNeck"];
const finite = value => Number.isFinite(value) ? value : null;

const range = (min, max) => min === max ? String(min) : min + "–" + max;
const protocol = (mode, target) => ({
  ...target, mode, unit: mode === "time" ? "seconds" : "reps",
  label: range(target.setsMin, target.setsMax) + " hiệp × " + range(target.valueMin, target.valueMax) + (mode === "time" ? " giây" : " reps"),
});
export const f1TargetOf = saved => {
  const { setsMin, setsMax, valueMin, valueMax } = saved ?? {};
  return [setsMin, setsMax, valueMin, valueMax].every(Number.isFinite) ? { setsMin, setsMax, valueMin, valueMax } : null;
};

/** Kết quả thô đúng như app gửi lên, để đối chiếu và để mở lại phiếu. */
export function f1AssessmentTests(metric, item) {
  return (item?.exercises ?? []).map(({ name, tier, notes, inputMode, sets, reps, durationSec, result, selectedProtocol }) => {
    const base = { name: name || "Bài test", tier: tier || null, notes: notes ?? "" };
    if (f1ResultMetrics.includes(metric)) return { ...base, result: finite(result) };
    const mode = inputMode || null;
    return {
      ...base, mode, sets: finite(sets), value: finite(mode === "time" ? durationSec : mode ? reps : null), target: mode ? f1TargetOf(selectedProtocol) : null,
    };
  });
}
export const f1AssessmentGrade = item => ({
  score: finite(item?.score), level: levels.includes(item?.level) ? item.level : Number.isFinite(item?.score) ? f1Rating(item.score) : null,
});
export const f1AssessmentMetric = (assessment, metric) => assessment?.[groupOf[metric]]?.[metric];

function gradedMetric(metric, tests, known) {
  // Mục web đã lưu mức từ trước khi có danh sách bài thì giữ nguyên khi HLV không thêm bài mới.
  if (!tests.length && f1AssessmentGrade(known).level) return known.toObject?.() ?? known;
  const exercises = tests.map(({ name, tier, notes, mode = null, sets = null, value = null, target = null, result = null }) => {
    const used = mode ? target ?? f1DefaultTargets[mode] : null;
    const score = f1VolumeMetrics.includes(metric) ? scoreF1Volume({ mode, sets, value, target: used }) : scoreF1Result(metric, result);
    return {
      name, tier: tier ?? "", source: tier ? "system" : "custom", notes, inputMode: mode ?? "", sets, result, score,
      reps: mode === "reps" ? value : null, durationSec: mode === "time" ? value : null,
      level: score === null ? "" : f1Rating(score), selectedProtocol: used && protocol(mode, used),
    };
  });
  const { score, level } = gradeF1Metric(exercises.map(item => ({ score: item.score, tier: item.tier || null })));
  if (!level) throw problem(400, "F1_ASSESSMENT_INCOMPLETE", "F1 assessment is incomplete");
  return { score, level, notes: known?.notes ?? "", exercises };
}

function sections({ posture, overheadSquat, metrics, notes }, intake, known) {
  const result = {
    postureAssessment: posture, assessorNotes: notes, strengthAssessment: {}, enduranceAssessment: {},
    movementAssessment: { overheadSquat: Object.fromEntries(views.flatMap(view => [
      [view, overheadSquat[view].signs], [view + "Normal", overheadSquat[view].normal],
    ])) },
    cardioAssessment: { restingHeartRate: finite(intake.bodyMetrics?.restingHeartRate) },
  };
  for (const metric of f1Metrics) result[groupOf[metric]][metric] = gradedMetric(metric, metrics[metric], f1AssessmentMetric(known, metric));
  return { ...result, overallPhysicalLevel: computeOverallPhysicalLevel(result) };
}

/** Đưa bài app gửi lên về đúng dạng lúc đọc lại: thiếu chuẩn thì điền chuẩn mặc định, chưa chọn cách ghi thì không có kết quả. */
function settled(test) {
  if (!("mode" in test)) return test;
  return { ...test, ...(test.mode ? { target: test.target ?? f1DefaultTargets[test.mode] } : { value: null, target: null }) };
}

/** Bấm lưu lại sau khi mất phản hồi thì nội dung đã nằm sẵn trong bản vừa lưu. */
function same(saved, { posture, overheadSquat, metrics, notes }) {
  const squat = saved.movementAssessment?.overheadSquat;
  return saved.assessorNotes === notes && postureParts.every(part => saved.postureAssessment?.[part] === posture[part])
    && views.every(view => squat?.[view + "Normal"] === overheadSquat[view].normal && isDeepStrictEqual([...squat?.[view] ?? []], overheadSquat[view].signs))
    && f1Metrics.every(metric => isDeepStrictEqual(f1AssessmentTests(metric, f1AssessmentMetric(saved, metric)), metrics[metric].map(settled)));
}

export const findLatestF1Assessment = customerId => F1Assessment.findOne({ customerId }).sort({ createdAt: -1 });

export async function saveF1Assessment({ customer, actorId, input: { revision, ...input } }) {
  const session = await mongoose.startSession();
  try {
    let saved;
    await session.withTransaction(async () => {
      const intake = await F1Intake.findOne({ customerId: customer._id, isLatest: true }).session(session);
      if (!intake || intake.isDraft) throw problem(400, "F1_INTAKE_REQUIRED", "F1 intake is required");
      if (intake.systemFlags?.testPermission === "hold_test") throw problem(409, "F1_ASSESSMENT_ON_HOLD", "F1 assessment is on hold");
      saved = await findLatestF1Assessment(customer._id).session(session);
      if ((saved?.updatedAt.toISOString() ?? null) !== revision) {
        if (saved && same(saved, input)) return;
        throw changed();
      }
      if (saved) {
        saved.set({ ...sections(input, intake, saved), updatedBy: actorId });
        await saved.save({ session });
      } else {
        [saved] = await F1Assessment.create([{
          ...sections(input, intake), customerId: customer._id, intakeId: intake._id, createdBy: actorId, updatedBy: actorId,
        }], { session });
      }
      // Làm lại khảo sát kéo khách về bước này, nên lưu lại đánh giá phải đưa khách đi tiếp. Khách đã qua bước sau thì giữ nguyên.
      await F1Customer.updateOne(
        { _id: customer._id, status: { $in: ["new", "intake_in_progress", "intake_completed", "assessment_completed"] } },
        { $set: { status: "assessment_completed", lastAssessmentId: saved._id } }, { session },
      );
    });
    return saved;
  } catch (error) {
    if (error?.code !== 11000) throw error;
    // Hai máy cùng lưu lần đầu: chỉ một bản được tạo.
    const saved = await findLatestF1Assessment(customer._id);
    if (saved && same(saved, input)) return saved;
    throw changed();
  } finally {
    await session.endSession();
  }
}
