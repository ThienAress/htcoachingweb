import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { f1OverrideRanges, f1StageDesignResponse, f1StageLimits, f1StageSplits, f1StageSuggestionResponse } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import { MAX_WEEKS, MIN_WEEKS, OVERRIDE_RANGES, SPLITS } from "../../../controllers/f1Customer/stageDesign.helpers.js";
import AuditLog from "../../../models/AuditLog.js";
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
const parsed = schema => response => {
  expect(response.status, JSON.stringify(response.body).slice(0, 300)).toBe(200);
  expect(schema.safeParse(response.body).error).toBeUndefined();
  expect(response.headers["cache-control"]).toBe("private, no-store");
  return response.body.data;
};
const read = parsed(f1StageDesignResponse);
const suggestion = parsed(f1StageSuggestionResponse);
let coach, asOther, mine, root, path;
const ask = query => coach("get", path + "/suggestion").query({ stage: 1, phase: "phase_1", weeks: 6, sessions: 3, ...query });
const analyse = async () => expect((await coach("post", mine.report).send({ requestId: randomUUID(), regenerate: true })).status).toBe(200);
const requestOf = ({ order, revision, design }, part = {}) =>
  ({ requestId: randomUUID(), stage: order, revision, design: { ...design, ...part } });
const save = body => coach("put", path).send(body);
const swap = mode => coach("put", root + "/plan-mode").send({ mode });

/** Đánh giá xong giai đoạn đang mở và cập nhật mục tiêu, để mở giai đoạn kế tiếp. */
async function finishStage(stage) {
  const url = root + "/phase-reviews";
  const { next } = (await coach("get", url)).body.data;
  const done = await coach("put", url + "/" + stage).send({
    revision: null, measuredOn: getVietnamDateKey(), actual: { weightKg: 67.5, waistCm: 80, hipCm: null, bodyFatPercent: 30, restingHeartRate: 72 },
    adherence: { planned: 16, completed: 15, nutrition: "good", sleep: "fair" }, checks: next.checks.map(({ text }) => ({ text, status: "met" })),
    retests: [], squat: next.squat.map(item => ({ ...item, label: item.label || "Gối chụm vào trong", status: "resolved" })),
    safety: { newPain: false, newInjury: false, warningSigns: false, note: "" },
  });
  expect(done.status, JSON.stringify(done.body).slice(0, 300)).toBe(200);
  return async () => {
    const { order: _order, confirmed: _confirmed, ...goals } = done.body.data.goals;
    expect((await coach("put", url + "/" + stage + "/goals").send(goals)).status).toBe(200);
  };
}

beforeEach(async () => {
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  await Promise.all([F1Customer, F1Intake, F1Assessment, F1AiReport, F1ResultPrediction, F1PhaseReview].map(Model => Model.init()));
  const other = (await createTestUser({ email: "other-f1@example.com", role: "trainer" })).user;
  await Promise.all([subscribe(f.trainer), subscribe(other)]);
  [coach, asOther] = [await f.signIn(f.trainer), await f.signIn(other)];
  mine = await customerOf(f.trainer, 1);
  root = "/f1-customers/" + mine.customer.id;
  path = root + "/stage-design";
  await F1Intake.updateOne({ _id: mine.intake._id }, { $set: {
    "healthScreening.warningSigns": [], "healthScreening.injuries": "", bodyMetrics: { heightCm: 164, weightKg: 70, bodyFatPercent: 32, waistCm: 84, restingHeartRate: 78 },
    "trainingProfileGoal.targetWeightKg": 62, "trainingProfileGoal.trainingDaysPerWeek": 4, "trainingProfileGoal.sessionDurationMinutes": 75,
  } });
});

it("giới hạn trên app đúng bằng giới hạn của web", () => {
  expect(f1OverrideRanges).toEqual(OVERRIDE_RANGES);
  expect(f1StageLimits.weeks).toEqual([MIN_WEEKS, MAX_WEEKS]);
  expect(f1StageSplits).toEqual(SPLITS);
});

it("đòi Bearer, gói có khu F1 và đúng HLV phụ trách ở cả bốn thao tác", async () => {
  await analyse();
  const { open } = read(await coach("get", path));
  const calls = [
    ["get", path], ["get", path + "/suggestion?stage=1&phase=phase_1&weeks=6&sessions=3"], ["put", path, requestOf(open)],
    ["put", root + "/plan-mode", { mode: "trainer" }],
  ];
  for (const [method, url, body] of calls) {
    expect((await f.cookie(method, url).send(body)).status).toBe(401);
    expect(code(await f.send(method, url).send(body))).toEqual([403, "APP_COACH_CLIENTS_DISABLED"]);
    expect(code(await asOther(method, url).send(body))).toEqual([404, "F1_CUSTOMER_NOT_FOUND"]);
  }
  await TrainerSubscription.updateMany({ userId: f.trainer.id }, { isActive: false, status: "expired", endDate: new Date(0) });
  for (const [method, url, body] of calls) expect(code(await coach(method, url).send(body))).toEqual([403, "TRAINER_ENTITLEMENT_REQUIRED"]);
  expect(await F1ResultPrediction.countDocuments()).toBe(0);
});

it("chưa phân tích thì chưa thiết kế được, có phân tích thì điền sẵn theo hồ sơ của khách", async () => {
  expect(read(await coach("get", path))).toEqual({ customer: { name: "Trần Bảo Anh", code: "F1-0001" }, blocker: "report", mode: null, open: null, adjusted: [] });
  expect(code(await ask())).toEqual([400, "F1_REPORT_REQUIRED"]);
  await analyse();
  const { blocker, mode, open } = read(await coach("get", path));
  expect([blocker, mode]).toEqual([null, null]);
  expect(open).toMatchObject({
    order: 1, revision: null, saved: false, systemWeeks: null, suggested: open.design.phase,
    design: { days: [true, true, false, true, true, false, false], minutes: 75, split: "full_body", method: "", note: "", overrides: { weightKg: null, bmi: null } },
  });
  expect(open.design.objective).not.toBe("");
  expect(open.design.focus.length).toBeGreaterThan(0);
  expect(JSON.stringify(open.design.focus)).not.toMatch(/[a-z]_[a-z]/);
  const system = suggestion(await ask({ phase: open.design.phase, weeks: open.design.weeks }));
  expect(system).toMatchObject({ phase: open.design.phase, weeks: open.design.weeks, objective: open.design.objective, focus: open.design.focus });
  const weight = system.metrics.find(({ key }) => key === "weightKg");
  expect(weight.now).toBe(70);
  expect(weight.expected).toBeLessThan(70);
  expect(system.metrics.find(({ key }) => key === "hipCm")).toEqual({ key: "hipCm", now: null, expected: null });
  // Tập lâu hơn thì số dự kiến đổi theo.
  expect(suggestion(await ask({ weeks: 24 })).metrics).not.toEqual(suggestion(await ask({ weeks: 4 })).metrics);
  for (const bad of [{ phase: "phase_9" }, { weeks: 3 }, { weeks: 25 }, { sessions: 0 }, { sessions: 8 }, { stage: 0 }, { extra: 1 }]) expect((await ask(bad)).status).toBe(400);
});

it("lưu giai đoạn 1, gửi lại không tạo thêm bản, sửa được khi chưa đánh giá", async () => {
  await analyse();
  const { open } = read(await coach("get", path));
  const body = requestOf(open, {
    phase: "phase_2", weeks: 7, objective: "  Theo ý HLV  ", focus: ["Giữ lưng thẳng khi squat"], changes: [], exit: ["Squat đúng 3 tuần liền"], reason: "",
    days: [true, false, true, false, false, false, true], split: "custom", method: "Upper / Lower / Cardio", note: "Ngày nghỉ đi bộ", overrides: { ...open.design.overrides, weightKg: 66.04 },
  });
  const saved = read(await save(body));
  expect(saved).toMatchObject({
    blocker: null, mode: { current: "trainer", locked: false, switchFrom: 2 },
    open: { order: 1, saved: true, design: {
      phase: "phase_2", weeks: 7, objective: "Theo ý HLV", focus: ["Giữ lưng thẳng khi squat"], changes: [], split: "custom", method: "Upper / Lower / Cardio",
      minutes: 75, overrides: { weightKg: 66, bmi: null },
    } },
    adjusted: [{ order: 1, key: "weightKg", system: expect.any(Number) }],
  });
  // Lý do để trống thì hệ thống viết thay.
  expect(saved.open.design.reason).not.toBe("");
  expect(read(await save(body))).toEqual(saved);
  expect(await F1ResultPrediction.countDocuments()).toBe(1);
  expect(await AuditLog.countDocuments({ action: "generate_f1_prediction", actorId: f.trainer.id })).toBe(1);
  expect((await coach("get", root + "/prediction")).body.data.prediction).toMatchObject({
    designed: true, stages: [{ weeks: 7, objective: "Theo ý HLV", schedule: { sessions: 3, minutes: 75, method: "Upper / Lower / Cardio" }, metrics: expect.arrayContaining([
      expect.objectContaining({ key: "weightKg", expected: 66, change: -4, range: { min: 66, max: 66 } }),
    ]) }],
  });
  expect(code(await save({ ...body, requestId: randomUUID() }))).toEqual([409, "F1_PHASE_REVIEW_CHANGED"]);
  const edited = read(await save(requestOf(saved.open, { weeks: 8 })));
  expect(edited.open.revision).not.toBe(saved.open.revision);
  expect(edited.open.design).toMatchObject({ weeks: 8, objective: "Theo ý HLV", overrides: { weightKg: 66 } });
});

it("chặn nội dung sai và khách theo lộ trình của hệ thống", async () => {
  await analyse();
  const { open } = read(await coach("get", path));
  const bad = [
    { weeks: 3 }, { weeks: 25 }, { minutes: 10 }, { days: Array(7).fill(false) }, { days: [true] }, { split: "custom", method: " " }, { objective: "a".repeat(501) },
    { focus: Array(7).fill("a") }, { focus: [""] }, { exit: ["a".repeat(201)] }, { overrides: { ...open.design.overrides, weightKg: 5 } }, { overrides: { weightKg: 60 } }, { designedBy: "x" },
  ];
  for (const part of bad) expect((await save(requestOf(open, part))).status, JSON.stringify(part)).toBe(400);
  expect((await coach("post", mine.prediction).send({ requestId: randomUUID(), regenerate: false })).status).toBe(200);
  expect(read(await coach("get", path))).toMatchObject({ mode: { current: "system", locked: false, switchFrom: 2 }, open: null });
  expect(code(await save(requestOf(open)))).toEqual([409, "F1_PLAN_MODE_MISMATCH"]);
  expect(await F1ResultPrediction.countDocuments()).toBe(1);
});

it("giai đoạn 2 trở đi thiết kế sau khi cập nhật mục tiêu, giai đoạn 1 lúc đó không sửa được nữa", async () => {
  await analyse();
  const first = read(await coach("get", path)).open;
  const { open: one } = read(await save(requestOf(first)));
  const confirmGoals = await finishStage(1);
  expect(read(await coach("get", path))).toMatchObject({ mode: { switchFrom: null }, open: null });
  expect(code(await swap("system"))).toEqual([409, "F1_PLAN_MODE_STAGE_PENDING"]);
  await confirmGoals();
  const { open } = read(await coach("get", path));
  expect(open).toMatchObject({ order: 2, saved: false, revision: expect.any(String), design: { days: [true, true, false, true, true, false, false], minutes: 75 } });
  expect(code(await save(requestOf(one)))).toEqual([409, "F1_PREDICTION_LOCKED"]);
  const system = suggestion(await ask({ stage: 2, phase: "phase_3", weeks: 8 }));
  expect(system.metrics.find(({ key }) => key === "weightKg").now).toBe(67.5);
  expect(code(await ask({ stage: 3 }))).toEqual([409, "F1_PHASE_REVIEW_CHANGED"]);

  const body = requestOf(open, { phase: "phase_3", weeks: 8, objective: "", focus: ["Tăng tải mỗi tuần"], overrides: { ...open.design.overrides, waistCm: 78 } });
  const saved = read(await save(body));
  expect(saved).toMatchObject({ open: { order: 2, saved: true, design: { phase: "phase_3", focus: ["Tăng tải mỗi tuần"] } }, adjusted: [{ order: 2, key: "waistCm", system: expect.any(Number) }] });
  expect(saved.open.design.objective).not.toBe("");
  // Mất phản hồi rồi bấm lưu lại đúng nội dung cũ thì vẫn xong, nội dung khác thì phải tải bản mới.
  expect(read(await save(body))).toEqual(saved);
  expect(code(await save({ ...body, design: { ...body.design, weeks: 9 } }))).toEqual([409, "F1_PHASE_REVIEW_CHANGED"]);
  expect((await coach("get", root + "/phase-reviews")).body.data).toMatchObject({
    designOnWeb: false, reviews: [{ next: { designed: true, stage: { order: 2, phase: "phase_3", weeks: 8, focus: ["Tăng tải mỗi tuần"], schedule: { sessions: 4 } } } }],
  });
});

it("đổi cách dựng đúng một lần, bấm lại không báo lỗi, áp dụng từ giai đoạn kế tiếp", async () => {
  expect(code(await swap("trainer"))).toEqual([400, "F1_PREDICTION_REQUIRED"]);
  await analyse();
  await coach("post", mine.prediction).send({ requestId: randomUUID(), regenerate: false });
  expect((await swap("coach")).status).toBe(400);
  expect(code(await swap("system"))).toEqual([409, "F1_PLAN_MODE_UNCHANGED"]);
  const switched = read(await swap("trainer"));
  expect(switched).toMatchObject({ mode: { current: "trainer", locked: true, switchFrom: null }, open: null });
  expect(read(await swap("trainer"))).toEqual(switched);
  expect(code(await swap("system"))).toEqual([409, "F1_PLAN_MODE_LOCKED"]);
  expect(await AuditLog.countDocuments({ action: "switch_f1_plan_mode", actorId: f.trainer.id })).toBe(1);
  await (await finishStage(1))();
  expect(read(await coach("get", path)).open).toMatchObject({ order: 2, saved: false });
});
