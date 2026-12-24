import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { f1StagePhotosResponse, mealPhotoUrlResponse } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import AuditLog from "../../../models/AuditLog.js";
import F1AiReport from "../../../models/F1AiReport.js";
import F1Assessment from "../../../models/F1Assessment.js";
import F1Customer from "../../../models/F1Customer.js";
import F1Intake from "../../../models/F1Intake.js";
import F1Media from "../../../models/F1Media.js";
import F1MediaDeletionJob from "../../../models/F1MediaDeletionJob.js";
import F1PhaseReview from "../../../models/F1PhaseReview.js";
import F1ResultPrediction from "../../../models/F1ResultPrediction.js";
import TrainerSubscription from "../../../models/TrainerSubscription.js";
import { resetF1MediaStorageAdapterForTests, setF1MediaStorageAdapterForTests } from "../../../services/f1MediaStorage.service.js";
import { customerFixture } from "./customerFixture.js";
import { customerOf, subscribe } from "./f1CustomerFixture.js";

const ai = vi.hoisted(() => ({ draw: vi.fn() }));
vi.mock("../../../services/aiImageGenerator.service.js", () => ({ generateStageImagesWithAI: ai.draw }));

const f = customerFixture();
const code = response => [response.status, response.body.code];
const read = (response, schema = f1StagePhotosResponse) => {
  expect(response.status, JSON.stringify(response.body).slice(0, 300)).toBe(200);
  expect(schema.safeParse(response.body).error).toBeUndefined();
  expect(response.headers["cache-control"]).toBe("private, no-store");
  expect(JSON.stringify(response.body)).not.toMatch(/storageKey|publicId|checksum|reservationId|AI_IMAGE/);
  return response.body.data;
};
const picture = tone => sharp({ create: { width: 60, height: 80, channels: 3, background: { r: tone, g: 80, b: 60 } } }).jpeg().toBuffer();
const count = type => F1Media.countDocuments({ status: "ready", type });
let coach, asOther, mine, root, red, blue, drawn;
const put = (stage, view, buffer, as = coach) =>
  as("put", root + "/" + stage + "/" + view).attach("photo", buffer, { filename: "a.jpg", contentType: "image/jpeg" });
const draw = (stage, body, as = coach) => as("post", root + "/" + stage + "/projections").send({ requestId: randomUUID(), again: false, ...body });
const settled = stage => vi.waitFor(async () => {
  const data = read(await coach("get", root + "/" + stage));
  expect(data.projection.state).not.toBe("working");
  return data;
}, { timeout: 5_000 });

beforeAll(async () => {
  [red, blue] = [await picture(200), await picture(20)];
  drawn = async tone => ({ frontUrl: "data:image/jpeg;base64," + (await picture(tone)).toString("base64"), sideUrl: "data:image/jpeg;base64," + (await picture(tone + 1)).toString("base64"), provider: "mock", model: "mock" });
  setF1MediaStorageAdapterForTests({
    putProcessedImage: async (_buffer, { mediaId }) => ({ provider: "mock", storageKey: "mock/" + mediaId }),
    getSignedReadUrl: async media => "https://media.example.com/" + media._id + "?signature=x",
  });
});
afterAll(resetF1MediaStorageAdapterForTests);
beforeEach(async () => {
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  ai.draw.mockReset().mockResolvedValue(await drawn(120));
  await Promise.all([F1Customer, F1Intake, F1Assessment, F1AiReport, F1Media, F1ResultPrediction, F1PhaseReview].map(Model => Model.init()));
  const other = (await createTestUser({ email: "other-f1@example.com", role: "trainer" })).user;
  await Promise.all([subscribe(f.trainer), subscribe(other)]);
  [coach, asOther] = [await f.signIn(f.trainer), await f.signIn(other)];
  mine = await customerOf(f.trainer, 1);
  await F1Intake.updateOne({ _id: mine.intake._id }, { $set: {
    "healthScreening.warningSigns": [], "healthScreening.injuries": "", bodyMetrics: { heightCm: 164, weightKg: 70, waistCm: 84 }, "consent.allowMediaStorage": true,
  } });
  root = "/f1-customers/" + mine.customer.id + "/stage-photos";
});
const analyse = async () => {
  for (const url of [mine.report, mine.prediction]) {
    expect((await coach("post", url).send({ requestId: randomUUID(), regenerate: false })).status).toBe(200);
  }
  return F1ResultPrediction.findOne({ customerId: mine.customer._id }).lean();
};
/** Lần đánh giá đã mở giai đoạn 2. */
const openSecond = async (part = {}) => {
  const prediction = await analyse();
  return F1PhaseReview.create({
    customerId: mine.customer._id, predictionId: prediction._id, stageOrder: 1, phaseKey: "phase_1", trainerId: f.trainer.id, measuredAt: new Date(),
    actual: { weightKg: 65, waistCm: 81 }, adherence: { plannedSessions: 24, completedSessions: 22 }, profileConfirmedAt: new Date(),
    nextPhasePlan: { stageOrder: 2, phaseKey: "phase_2", phaseTitle: "Strength Endurance", durationWeeks: 8 },
    nextOutcome: { baseline: { weightKg: 65, waistCm: 81 }, checkpoint: { projected: { weightKg: 63.5, waistCm: 79 } } }, ...part,
  });
};

it("đòi Bearer, gói có khu F1 và đúng HLV phụ trách ở cả bốn thao tác", async () => {
  await analyse();
  const calls = [["get", "/1"], ["put", "/1/front"], ["get", "/1/front/url"], ["post", "/1/projections"]];
  const send = (as, [method, path]) => as(method, root + path).send(method === "post" ? { requestId: randomUUID(), again: false } : undefined);
  for (const call of calls) {
    expect((await send(f.cookie, call)).status, call[1]).toBe(401);
    expect(code(await send(f.send, call)), call[1]).toEqual([403, "APP_COACH_CLIENTS_DISABLED"]);
    expect(code(await send(asOther, call)), call[1]).toEqual([404, "F1_CUSTOMER_NOT_FOUND"]);
  }
  await TrainerSubscription.updateMany({ userId: f.trainer.id }, { isActive: false, status: "expired", endDate: new Date(0) });
  for (const call of calls) expect(code(await send(coach, call)), call[1]).toEqual([403, "TRAINER_ENTITLEMENT_REQUIRED"]);
  expect(ai.draw).not.toHaveBeenCalled();
});

it("chỉ mở ảnh cho giai đoạn đã có kế hoạch, sai góc hoặc sai giai đoạn thì chặn", async () => {
  expect(code(await coach("get", root + "/1"))).toEqual([409, "F1_STAGE_NOT_OPEN"]);
  const review = await openSecond({ profileConfirmedAt: null });
  expect(code(await coach("get", root + "/2"))).toEqual([409, "F1_STAGE_NOT_OPEN"]);
  await F1PhaseReview.updateOne({ _id: review._id }, { profileConfirmedAt: new Date() });
  expect(code(await coach("get", root + "/3"))).toEqual([409, "F1_STAGE_NOT_OPEN"]);
  for (const path of ["/0", "/21", "/2/back/url"]) expect((await coach("get", root + path)).status, path).toBe(400);
  expect((await put(2, "back", red)).status).toBe(400);
  expect((await coach("post", root + "/2/projections").send({ requestId: "x", again: false })).status).toBe(400);
});

it("giai đoạn 1 dùng ảnh tư thế, vẽ xong mới có ảnh dự đoán, gửi lại không tính thêm lượt", async () => {
  await analyse();
  expect(read(await coach("get", root + "/1"))).toMatchObject({
    stage: 1, consented: true, photos: { front: null, side: null }, now: { weightKg: 70, waistCm: 84 },
    projection: { state: "none", front: null, side: null, used: 0, limit: 3, problem: null },
  });
  expect(code(await draw(1))).toEqual([400, "F1_BEFORE_MEDIA_REQUIRED"]);
  read(await put(1, "front", red));
  expect(read(await put(1, "side", blue)).photos).toEqual({ front: { id: expect.any(String), createdAt: expect.any(String) }, side: { id: expect.any(String), createdAt: expect.any(String) } });
  expect(await Promise.all(["posture_front", "before_front", "posture_side", "before_side"].map(count))).toEqual([1, 1, 1, 1]);

  let release;
  ai.draw.mockImplementationOnce(() => new Promise(done => { release = async () => done(await drawn(120)); }));
  const requestId = randomUUID();
  expect(read(await draw(1, { requestId })).projection).toMatchObject({ state: "working", used: 1, front: null });
  // Mất phản hồi rồi gửi lại, hoặc bấm từ máy khác trong lúc vẽ, đều không thêm lượt.
  expect(read(await draw(1, { requestId })).projection.used).toBe(1);
  expect(read(await draw(1, { again: true })).projection.used).toBe(1);
  expect(code(await put(1, "front", blue))).toEqual([409, "F1_IMAGE_GENERATION_IN_PROGRESS"]);
  await vi.waitFor(() => expect(release).toBeTypeOf("function"));
  await release();
  const done = await settled(1);
  expect(done.projection).toEqual({ state: "ready", front: expect.any(String), side: expect.any(String), used: 1, limit: 3, problem: null });
  expect(read(await draw(1)).projection).toEqual(done.projection);
  expect(ai.draw).toHaveBeenCalledTimes(1);

  const link = read(await coach("get", root + "/1/projected-front/url"), mealPhotoUrlResponse);
  expect(link.url).toContain(done.projection.front);
  expect(await AuditLog.countDocuments({ action: "read_f1_media", targetId: done.projection.front })).toBe(1);
});

it("giai đoạn 2 giữ ảnh riêng, tạo lại thay ảnh cũ và hết lượt thì dừng", async () => {
  const review = await openSecond();
  read(await put(2, "front", red));
  const before = read(await put(2, "side", red));
  expect(before).toMatchObject({ stage: 2, phase: "phase_2", weeks: 8, now: { weightKg: 65, waistCm: 81 }, expected: { weightKg: 63.5, waistCm: 79 } });
  expect(read(await put(2, "front", blue)).photos.front.id).not.toBe(before.photos.front.id);
  expect(await Promise.all(["stage_front", "stage_side", "posture_front"].map(count))).toEqual([1, 1, 0]);

  read(await draw(2));
  const first = await settled(2);
  expect(first.projection).toMatchObject({ state: "ready", used: 1 });
  ai.draw.mockResolvedValue(await drawn(60));
  read(await draw(2, { again: true }));
  const second = await settled(2);
  expect(second.projection.used).toBe(2);
  expect(second.projection.front).not.toBe(first.projection.front);
  await vi.waitFor(async () => expect(await count("prediction_front")).toBe(1));
  ai.draw.mockResolvedValue(await drawn(30));
  read(await draw(2, { again: true }));
  expect((await settled(2)).projection.used).toBe(3);
  expect(code(await draw(2, { again: true }))).toEqual([400, "F1_IMAGE_ATTEMPTS_EXHAUSTED"]);
  // Phiếu thiết kế và phiếu đánh giá đang nhập dò thay đổi bằng mốc này, ảnh không được làm nó đổi.
  expect((await F1PhaseReview.findById(review._id)).updatedAt).toEqual(review.updatedAt);
});

it("dịch vụ vẽ lỗi thì trả lại lượt, giữ ảnh cũ và nói lý do", async () => {
  await openSecond();
  read(await put(2, "front", red));
  read(await put(2, "side", red));
  read(await draw(2));
  const first = await settled(2);
  for (const [failure, reason, used] of [["AI_IMAGE_PROVIDER_RATE_LIMITED", "busy", 1], ["AI_IMAGE_PROVIDER_REJECTED", "rejected", 1], ["AI_IMAGE_PROVIDER_NOT_CONFIGURED", "unavailable", 1], ["", "other", 2]]) {
    ai.draw.mockRejectedValueOnce(Object.assign(new Error("x"), failure && { code: failure }));
    read(await draw(2, { again: true }));
    expect((await settled(2)).projection, reason).toEqual({ ...first.projection, state: "failed", problem: reason, used });
  }
  // Server tắt giữa lúc vẽ: hết hạn giữ chỗ thì coi như hỏng và tạo lại được.
  await F1PhaseReview.updateOne({ customerId: mine.customer._id }, { $set: { "visual.imageStatus": "generating", "visual.reservedUntil": new Date(0) } });
  expect((await settled(2)).projection.state).toBe("failed");
  read(await draw(2, { again: true }));
  expect((await settled(2)).projection).toMatchObject({ state: "ready", used: 3 });
});

it("xóa giai đoạn thì xóa luôn ảnh của giai đoạn đó, ảnh tư thế vẫn còn", async () => {
  const review = await openSecond();
  for (const stage of [1, 2]) for (const [view, tone] of [["front", red], ["side", blue]]) read(await put(stage, view, tone));
  read(await draw(2));
  expect((await settled(2)).projection.state).toBe("ready");
  const ofStage = ["stage_front", "stage_side", "prediction_front", "prediction_side"], posture = ["posture_front", "before_front", "posture_side", "before_side"];
  expect(await Promise.all(ofStage.map(count))).toEqual([1, 1, 1, 1]);
  // Lỗi giữa chừng thì không mất gì, vì đánh giá và ảnh xóa trong cùng một lượt.
  const spy = vi.spyOn(F1MediaDeletionJob, "updateOne").mockRejectedValueOnce(new Error("mất kết nối"));
  expect((await coach("delete", root.replace("stage-photos", "phase-reviews/1"))).status).toBe(500);
  spy.mockRestore();
  expect(await Promise.all([...ofStage.map(count), F1PhaseReview.countDocuments()])).toEqual([1, 1, 1, 1, 1]);

  expect((await coach("delete", root.replace("stage-photos", "phase-reviews/1"))).status).toBe(200);
  expect(await F1PhaseReview.exists({ _id: review._id })).toBeNull();
  expect(await Promise.all([...ofStage, ...posture].map(count))).toEqual([0, 0, 0, 0, 1, 1, 1, 1]);
  expect(await Promise.all([F1MediaDeletionJob.countDocuments({ status: "pending" }), AuditLog.countDocuments({ action: "request_f1_media_deletion" })])).toEqual([4, 4]);
  expect(code(await coach("get", root + "/2"))).toEqual([409, "F1_STAGE_NOT_OPEN"]);
});

it("xóa giai đoạn trong lúc đang vẽ thì ảnh vẽ xong cũng bị bỏ", async () => {
  await openSecond();
  for (const [view, tone] of [["front", red], ["side", blue]]) read(await put(2, view, tone));
  let release;
  ai.draw.mockImplementationOnce(() => new Promise(done => { release = async () => done(await drawn(120)); }));
  expect(read(await draw(2)).projection.state).toBe("working");
  await vi.waitFor(() => expect(release).toBeTypeOf("function"));
  expect((await coach("delete", root.replace("stage-photos", "phase-reviews/1"))).status).toBe(200);
  await release();
  await vi.waitFor(async () => expect(await F1Media.countDocuments({ type: "prediction_side", status: "delete_pending" })).toBe(1), { timeout: 5_000 });
  expect(await F1Media.countDocuments({ status: "ready" })).toBe(0);
});

it("khách chưa đồng ý lưu ảnh thì không tải lên và không gửi đi vẽ", async () => {
  await openSecond();
  await F1Intake.updateOne({ _id: mine.intake._id }, { "consent.allowMediaStorage": false });
  expect(read(await coach("get", root + "/2")).consented).toBe(false);
  expect(code(await put(2, "front", red))).toEqual([403, "F1_MEDIA_CONSENT_REQUIRED"]);
  expect(code(await put(1, "front", red))).toEqual([403, "F1_PHOTO_CONSENT_REQUIRED"]);
  expect(code(await draw(2))).toEqual([403, "F1_MEDIA_CONSENT_REQUIRED"]);
  await F1Intake.updateOne({ _id: mine.intake._id }, { "consent.allowMediaStorage": true });
  expect(code(await put(2, "front", Buffer.from("không phải ảnh")))).toEqual([400, "INVALID_F1_PHOTO"]);
  expect(ai.draw).not.toHaveBeenCalled();
});
