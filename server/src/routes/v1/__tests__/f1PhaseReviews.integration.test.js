import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { f1PhaseReviewsResponse } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import F1AiReport from "../../../models/F1AiReport.js";
import F1Assessment from "../../../models/F1Assessment.js";
import F1Customer from "../../../models/F1Customer.js";
import F1Intake from "../../../models/F1Intake.js";
import F1PhaseReview from "../../../models/F1PhaseReview.js";
import F1ResultPrediction from "../../../models/F1ResultPrediction.js";
import TrainerSubscription from "../../../models/TrainerSubscription.js";
import { getVietnamDateKey } from "../../../utils/dateKey.js";
import { customerFixture } from "./customerFixture.js";
import { customerOf, subscribe } from "./f1CustomerFixture.js";

const f = customerFixture();
const code = response => [response.status, response.body.code];
const read = response => {
  expect(response.status, JSON.stringify(response.body).slice(0, 300)).toBe(200);
  expect(f1PhaseReviewsResponse.safeParse(response.body).error).toBeUndefined();
  expect(response.headers["cache-control"]).toBe("private, no-store");
  const { reviews, next } = response.body.data;
  const shown = reviews.map(({ warnings, gaps, next: later }) => [warnings, gaps, later?.carry, later?.stage.objective, later?.stage.reason, later?.stage.focus, later?.stage.summary]);
  expect(JSON.stringify([shown, next?.checks])).not.toMatch(/[a-z]_[a-z]| · /);
  return response.body.data;
};
let coach, asOther, mine, path;
const put = (stage, body, tail = "") => coach("put", path + "/" + stage + tail).send(body);
const remove = stage => coach("delete", path + "/" + stage);
/** Phiếu ghi đủ cho giai đoạn đang mở, khách làm tốt mọi mục. */
const sheet = ({ revision, checks, retests, squat }, part = {}) => ({
  revision, measuredOn: getVietnamDateKey(), actual: { weightKg: 67.5, waistCm: 80, hipCm: null, bodyFatPercent: 30, restingHeartRate: 72 },
  adherence: { planned: 16, completed: 15, nutrition: "good", sleep: "fair" }, checks: checks.map(({ text }) => ({ text, status: "met" })),
  retests: retests.map(({ metric, name }) => ({ metric, name, sets: 3, value: 12, level: null })),
  squat: squat.map(({ view, key, label }) => ({ view, key, label: label || "Gối chụm vào trong", status: "resolved" })),
  safety: { newPain: false, newInjury: false, warningSigns: false, note: "" }, ...part,
});
const goalsOf = ({ order: _order, confirmed: _confirmed, ...goals }, part = {}) =>
  ({ ...goals, trainingProfileGoal: { ...goals.trainingProfileGoal, ...part } });

beforeEach(async () => {
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  await Promise.all([F1Customer, F1Intake, F1Assessment, F1AiReport, F1ResultPrediction, F1PhaseReview].map(Model => Model.init()));
  const other = (await createTestUser({ email: "other-f1@example.com", role: "trainer" })).user;
  await Promise.all([subscribe(f.trainer), subscribe(other)]);
  [coach, asOther] = [await f.signIn(f.trainer), await f.signIn(other)];
  mine = await customerOf(f.trainer, 1);
  path = "/f1-customers/" + mine.customer.id + "/phase-reviews";
  await F1Intake.updateOne({ _id: mine.intake._id }, { $set: {
    "healthScreening.warningSigns": [], "healthScreening.injuries": "", bodyMetrics: { heightCm: 164, weightKg: 70, bodyFatPercent: 32, waistCm: 84, restingHeartRate: 78 },
    "trainingProfileGoal.targetWeightKg": 62, "trainingProfileGoal.sportsHistory": ["Bơi"], "trainingProfileGoal.breakDuration": "6 tháng",
  } });
});
const predict = async () => {
  for (const step of [mine.report, mine.prediction]) expect((await coach("post", step).send({ requestId: randomUUID(), regenerate: true })).status).toBe(200);
};

it("đòi Bearer, gói có khu F1 và đúng HLV phụ trách ở cả bốn thao tác", async () => {
  await predict();
  const { next } = read(await coach("get", path));
  const calls = [["get", path], ["delete", path + "/1"], ["put", path + "/1", sheet(next)], ["put", path + "/1/goals", {
    revision: new Date().toISOString(), healthScreening: {}, lifestyleNutrition: {}, trainingProfileGoal: {},
  }]];
  for (const [method, url, body] of calls) {
    expect((await f.cookie(method, url).send(body)).status).toBe(401);
    expect(code(await f.send(method, url).send(body))[0]).toBe(403);
    expect([400, 404]).toContain((await asOther(method, url).send(body)).status);
  }
  expect(code(await asOther("put", path + "/1").send(sheet(next)))).toEqual([404, "F1_CUSTOMER_NOT_FOUND"]);
  await TrainerSubscription.updateMany({ userId: f.trainer.id }, { isActive: false, status: "expired", endDate: new Date(0) });
  expect(code(await put(1, sheet(next)))).toEqual([403, "TRAINER_ENTITLEMENT_REQUIRED"]);
  expect(await F1PhaseReview.countDocuments()).toBe(0);
});

it("chưa có dự đoán hoặc mất dữ liệu gốc thì nói rõ", async () => {
  expect(read(await coach("get", path))).toEqual({ blocker: "prediction", designOnWeb: false, reviews: [], edit: null, next: null, goals: null });
  const empty = sheet({ revision: null, checks: [], retests: [], squat: [] });
  expect(code(await put(1, empty))).toEqual([400, "F1_PREDICTION_REQUIRED"]);
  await predict();
  await F1AiReport.deleteMany({});
  expect(read(await coach("get", path))).toMatchObject({ blocker: "sources", next: null });
  expect(code(await put(1, empty))).toEqual([409, "F1_ROADMAP_INCOMPLETE"]);
});

it("ghi kết quả, cập nhật mục tiêu rồi mở giai đoạn kế tiếp", async () => {
  await predict();
  const { next, reviews, edit, goals } = read(await coach("get", path));
  expect([reviews, edit, goals]).toEqual([[], null, null]);
  expect(next).toMatchObject({ order: 1, revision: null, heightCm: 164, saved: null, start: { weightKg: 70, waistCm: 84, hipCm: null, restingHeartRate: 78 } });
  expect(next.retests[0]).toMatchObject({ metric: "upperBodyPush", name: "Wall Push-Up", kind: "reps", before: { sets: 3, value: 10, level: "below_average" }, saved: null });
  expect(next.squat).toEqual([{ view: "anterior", key: "knees_move_inward", label: "", status: "persists" }]);

  const first = read(await put(1, sheet(next)));
  expect(first).toMatchObject({ next: null, goals: { order: 2, confirmed: false, trainingProfileGoal: { primaryGoal: "fat_loss", targetWeightKg: 62 } } });
  expect(first.goals.trainingProfileGoal).not.toHaveProperty("sportsHistory");
  const [review] = first.reviews;
  expect(review).toMatchObject({ order: 1, decision: "advance", next: null, warnings: expect.any(Array) });
  expect(review.score).toBeGreaterThan(80);
  expect(review.measures.find(({ key }) => key === "weightKg")).toEqual({ key: "weightKg", start: 70, expected: expect.any(Number), actual: 67.5 });
  expect(review.parts.map(({ key }) => key)).toEqual(["sessions", "advice", "retest", "ohsa", "body"]);
  // Mức của bài test lại do máy chủ chấm từ kết quả, mức trước lấy từ lần đánh giá ban đầu.
  expect(await F1PhaseReview.findOne().lean()).toMatchObject({
    trainerId: f.trainer._id, actual: { bmi: 25.1 }, retests: expect.arrayContaining([expect.objectContaining({ tier: "easy", level: "good", previousLevel: "below_average", reps: 12, durationSec: null })]),
    ohsa: { anteriorIssue: false, items: [{ view: "anterior", key: "knees_move_inward", label: "Gối chụm vào trong", status: "resolved" }] },
  });
  // Chưa cập nhật mục tiêu thì chưa đánh giá được giai đoạn 2.
  expect(code(await put(2, sheet({ ...next, squat: [] })))).toEqual([409, "F1_PHASE_REVIEW_CHANGED"]);

  const second = read(await put(1, goalsOf(first.goals, { targetWeightKg: 60, currentlyTraining: true, trainingDaysPerWeek: 5, sessionDurationMinutes: 60 }), "/goals"));
  expect(second.reviews[0].next).toMatchObject({ designed: false, stage: { order: 2, reason: expect.stringMatching(/đủ điều kiện chuyển/) } });
  expect(second.next).toMatchObject({ order: 2, revision: null, squat: [], planned: second.next.weeks * 5, start: { weightKg: 67.5, waistCm: 80 } });
  expect((await F1PhaseReview.findOne().lean()).profile.trainingProfileGoal).toMatchObject({
    targetWeightKg: 60, sportsHistory: ["Bơi"], breakDuration: "6 tháng", trainingExperience: "beginner",
  });
  const third = read(await put(2, sheet(second.next, {
    adherence: { planned: 20, completed: 4, nutrition: "poor", sleep: "poor" }, retests: [],
    squat: [{ view: "lateral", key: "", label: "Tay rớt về trước", status: "new" }], safety: { newPain: true, newInjury: false, warningSigns: false, note: "Đau gối" },
  })));
  expect(third.reviews[1]).toMatchObject({ order: 2, decision: "coach_review", safetyNote: "Đau gối" });
  expect(third.reviews[1].parts.find(({ key }) => key === "retest")).toEqual({ key: "retest", points: null, max: null });
  expect(third.edit).toMatchObject({ order: 2, squat: [{ view: "lateral", key: "", label: "Tay rớt về trước", status: "new" }], saved: { safety: { note: "Đau gối" } } });
  // Giai đoạn 1 đã qua thì không sửa được nữa.
  expect(code(await put(1, sheet(next)))).toEqual([409, "F1_PHASE_REVIEW_CHANGED"]);
  expect((await coach("get", mine.prediction)).body.data.prediction).toMatchObject({ locked: true, laterStages: 1 });
});

it("gửi lại sau khi mất phản hồi thì không báo lỗi, sửa trên bản cũ thì báo tải lại", async () => {
  await predict();
  const { next } = read(await coach("get", path));
  const body = sheet(next);
  const { edit, goals } = read(await put(1, body));
  expect(read(await put(1, body)).edit.revision).toBe(edit.revision);
  expect(code(await put(1, { ...body, actual: { ...body.actual, weightKg: 69 } }))).toEqual([409, "F1_PHASE_REVIEW_CHANGED"]);
  const saved = read(await put(1, goalsOf(goals), "/goals"));
  expect(read(await put(1, goalsOf(goals), "/goals")).goals.revision).toBe(saved.goals.revision);
  expect(code(await put(1, goalsOf(goals, { targetWeightKg: 55 }), "/goals"))).toEqual([409, "F1_PHASE_REVIEW_CHANGED"]);
  // Sửa kết quả đo sau khi đã cập nhật mục tiêu thì giữ nguyên mục tiêu.
  const fixed = read(await put(1, { ...sheet(saved.edit), actual: { ...body.actual, weightKg: 69 } }));
  expect(fixed.goals.confirmed).toBe(true);
  expect(fixed.next.start.weightKg).toBe(69);
  expect(await F1PhaseReview.countDocuments()).toBe(1);
});

it("phiếu lệch với lộ trình, ngày tương lai hoặc bài thiếu kết quả thì không lưu", async () => {
  await predict();
  const { next } = read(await coach("get", path));
  const body = sheet(next);
  const [test, ...others] = body.retests;
  for (const part of [{ checks: body.checks.slice(1) }, { squat: [] }, { retests: [{ ...test, name: "Bài lạ" }] }, { retests: [test, test, ...others] },
    { squat: [{ ...body.squat[0], key: "heel_rise" }] }]) {
    expect(code(await put(1, { ...body, ...part }))).toEqual([409, "F1_PHASE_REVIEW_CHANGED"]);
  }
  expect(code(await put(1, { ...body, retests: [{ ...test, value: null }] }))).toEqual([400, "F1_RETEST_INCOMPLETE"]);
  expect(code(await put(1, { ...body, measuredOn: getVietnamDateKey(new Date(Date.now() + 86_400_000)) }))).toEqual([400, "F1_PHASE_REVIEW_DATE"]);
  for (const part of [{ actual: { ...body.actual, weightKg: 5 } }, { adherence: { ...body.adherence, completed: 33 } }, { score: 100 }]) {
    expect((await put(1, { ...body, ...part })).status).toBe(400);
  }
  expect((await put(0, body)).status).toBe(400);
  expect((await put(21, body)).status).toBe(400);
  expect(await F1PhaseReview.countDocuments()).toBe(0);
});

it("giai đoạn kế tiếp HLV đã thiết kế trên web thì app chỉ xem, không đè", async () => {
  await predict();
  const { next } = read(await coach("get", path));
  const { goals } = read(await put(1, sheet(next)));
  const { edit, goals: confirmed } = read(await put(1, goalsOf(goals), "/goals"));
  await F1Customer.updateOne({ _id: mine.customer._id }, { $set: { planModeLockedAt: new Date(), planModeSwitchTo: "trainer", planModeSwitchedAtStage: 2 } });
  expect(read(await coach("get", path)).designOnWeb).toBe(true);
  await F1PhaseReview.updateOne({}, { $set: { nextPlanSource: "trainer", "nextPhasePlan.objective": "Theo ý HLV" } }, { timestamps: false });
  const state = read(await coach("get", path));
  expect(state).toMatchObject({ designOnWeb: false, edit: null, goals: null, reviews: [{ next: { designed: true, stage: { objective: "Theo ý HLV" } } }], next: { order: 2 } });
  expect(code(await put(1, { ...sheet(edit), safety: { newPain: true, newInjury: false, warningSigns: false, note: "" } }))).toEqual([409, "F1_STAGE_DESIGNED"]);
  const locked = await put(1, goalsOf(confirmed, { targetWeightKg: 50 }), "/goals");
  expect(code(locked)).toEqual([409, "F1_STAGE_DESIGNED"]);
  expect(locked.body.message).not.toMatch(/web/);
  // Xóa giai đoạn tự thiết kế thì đánh giá lại được từ đầu.
  expect(read(await remove(1))).toMatchObject({ reviews: [], next: { order: 1, revision: null, saved: null } });
});

it("chỉ xóa giai đoạn mới nhất, gửi lại sau khi mất phản hồi thì không xóa thêm", async () => {
  await predict();
  expect(read(await remove(1)).reviews).toEqual([]);
  const { next } = read(await coach("get", path));
  const { goals } = read(await put(1, sheet(next)));
  const opened = read(await put(1, goalsOf(goals), "/goals"));
  const { goals: second } = read(await put(2, sheet(opened.next, { squat: [] })));
  expect(read(await put(2, goalsOf(second), "/goals")).next.order).toBe(3);
  expect(code(await remove(1))).toEqual([409, "F1_PHASE_REVIEW_CHANGED"]);
  expect(code(await asOther("delete", path + "/2"))).toEqual([404, "F1_CUSTOMER_NOT_FOUND"]);
  for (const stage of [0, 21, "a"]) expect((await remove(stage)).status).toBe(400);
  expect(await F1PhaseReview.countDocuments()).toBe(2);

  const left = read(await remove(2));
  expect(left).toMatchObject({ reviews: [{ order: 1, next: { stage: { order: 2 } } }], edit: { order: 1 }, next: { order: 2, revision: null, saved: null } });
  expect(read(await remove(2))).toEqual(left);
  expect(await F1PhaseReview.countDocuments()).toBe(1);
  expect((await coach("get", mine.prediction)).body.data.prediction).toMatchObject({ laterStages: 1 });
  expect(read(await remove(1)).reviews).toEqual([]);
  expect((await coach("get", mine.prediction)).body.data.prediction).toMatchObject({ locked: false, laterStages: 0 });
});

it("chưa có dự đoán thì không có gì để xóa, đánh giá vừa đổi thì không xóa nhầm", async () => {
  expect(code(await remove(1))).toEqual([400, "F1_PREDICTION_REQUIRED"]);
  await predict();
  const { next } = read(await coach("get", path));
  read(await put(1, sheet(next)));
  const original = F1PhaseReview.findOneAndDelete.bind(F1PhaseReview);
  const spy = vi.spyOn(F1PhaseReview, "findOneAndDelete").mockImplementationOnce((filter, options) => original({ ...filter, updatedAt: new Date(0) }, options));
  expect(code(await remove(1))).toEqual([409, "F1_PHASE_REVIEW_CHANGED"]);
  spy.mockRestore();
  expect(await F1PhaseReview.countDocuments()).toBe(1);
});
