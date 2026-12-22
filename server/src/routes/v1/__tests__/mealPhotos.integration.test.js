import { randomUUID } from "node:crypto";
import request from "supertest";
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { mealPhotoResponse, mealPhotoUrlResponse } from "@htcoaching/contracts";
import { clearCollections, createTestApp, createTestUser, setupTestDB, teardownTestDB, withAuth } from "../../../__tests__/setup.js";
import Order from "../../../models/Order.js";
import AuditLog from "../../../models/AuditLog.js";
import DailyJournalRevision from "../../../models/DailyJournalRevision.js";
import MealPhoto from "../../../models/MealPhoto.js";
import MediaJob from "../../../models/AccountDeletionMediaJob.js";
import { getVietnamDateKey } from "../../../utils/dateKey.js";
import { createAppSession } from "../../../services/authSessionApp.service.js";
import { deleteAccountData } from "../../../services/accountDeletion.service.js";
import { processAccountDeletionMediaJobs, cleanupPendingMealPhotos } from "../../../services/accountDeletionMedia.service.js";
import { setImageMediaAdapterForTests } from "../../../services/imageMedia.service.js";
import { deleteDailyJournalData } from "../../../services/dailyJournalPrivacy.service.js";
import { saveDailyJournal } from "../../../services/dailyJournal.service.js";
import journals from "../../dailyJournal.routes.js";
import { v1Router, v1ErrorHandler } from "../index.js";

const app = createTestApp();
app.use("/api/daily-journals", journals);
app.use("/api/v1", v1Router, v1ErrorHandler);
const root = "/api/v1/meal-photos";
const dateKey = getVietnamDateKey();
const image = () => sharp({ create: { width: 1800, height: 900, channels: 3, background: "#163844" } });
const uploaded = vi.fn(async () => {});
const destroy = vi.fn(async () => ({ result: "ok" }));
const sign = vi.fn(async () => "https://media.invalid/photo");
let owner;
let trainer;
let access;
let jpeg;
const authorized = (call, token = access) => call.set("Authorization", "Bearer " + token);
const upload = (key = randomUUID(), file = jpeg) =>
  authorized(request(app).post(root)).set("Idempotency-Key", key).attach("photo", file, "meal.jpg");
const photo = async () => mealPhotoResponse.parse((await upload()).body).data.photoId;
const web = (id, user) => withAuth(request(app).get("/api/daily-journals/meal-photos/" + id + "/url"), user.accessToken);
const usePhoto = (photoId, entryId = randomUUID(), token = access) =>
  authorized(request(app).put("/api/v1/daily-journals/" + dateKey + "/meals/" + entryId), token)
    .send({ mode: "manual", status: "eaten", description: "Bánh mì", photoId });

beforeAll(async () => {
  await setupTestDB();
  await MealPhoto.init();
  jpeg = await image().withExif({ IFD0: { Make: "Test" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "10/1 8/1 1/1" } })
    .jpeg().toBuffer();
});
beforeEach(async () => {
  vi.stubEnv("TODAY_JOURNAL_WRITES_ENABLED", "true");
  setImageMediaAdapterForTests({ upload: uploaded, destroy, sign });
  owner = await createTestUser();
  trainer = await createTestUser({ role: "trainer", email: "pt-photo@example.com" });
  const { user } = owner;
  await Order.create({
    userId: user.id, trainerId: trainer.user.id, name: user.name, email: user.email,
    package: "PT", sessions: 5, totalSessions: 5, status: "approved",
  });
  access = (await createAppSession(user, { clientType: "ios" })).data.accessToken;
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  setImageMediaAdapterForTests(null);
  await clearCollections();
});
afterAll(teardownTestDB);

it("kiểm tra xác thực, mã tải lại, số lượng, dung lượng và định dạng thật", async () => {
  for (const call of [() => request(app).post(root), () => request(app).get(root + "/" + owner.user.id + "/url")]) {
    expect((await call()).status).toBe(401);
    expect((await withAuth(call(), owner.accessToken)).status).toBe(401);
  }
  expect((await authorized(request(app).post(root)).attach("photo", jpeg, "a.jpg")).status).toBe(400);
  expect((await upload("bad")).status).toBe(400);
  expect((await upload().attach("photo", jpeg, "b.jpg")).status).toBe(400);
  for (const file of [Buffer.from("not-a-photo"), Buffer.alloc(5 * 1024 * 1024 + 1), await image().gif().toBuffer()]) {
    const invalid = await upload(randomUUID(), file);
    expect(invalid.status).toBe(400);
    expect(invalid.body.code).toBe("INVALID_MEAL_PHOTO");
  }
  expect((await authorized(request(app).get(root + "/bad/url"))).status).toBe(400);
  expect(uploaded).not.toHaveBeenCalled();
});

it("trùng mã kể cả đồng thời chỉ tải một lần, mã hoá lại và bỏ EXIF/GPS", async () => {
  const key = randomUUID();
  const responses = await Promise.all([upload(key), upload(key)]);
  responses.push(await upload(key));
  const ids = responses.map(r => mealPhotoResponse.parse(r.body).data.photoId);
  expect(new Set(ids).size).toBe(1);
  expect(uploaded).toHaveBeenCalledTimes(1);
  const [buffer, options] = uploaded.mock.calls[0];
  expect(options).toMatchObject({ type: "authenticated", resource_type: "image", backup: false });
  expect(options.folder).toMatch(/^htcoaching\/(staging\/)?meal-photos-private$/);
  expect(options.public_id).not.toContain(owner.user.id);
  expect((await sharp(jpeg).metadata()).exif).toBeDefined();
  const metadata = await sharp(buffer).metadata();
  expect(metadata).toMatchObject({ format: "jpeg", width: 1600, height: 800 });
  expect(metadata.exif).toBeUndefined();
  expect(metadata.xmp).toBeUndefined();
  const doc = await MealPhoto.findById(ids[0]).lean();
  expect(doc.storageKey).toBeUndefined();
  expect(doc).toMatchObject({ status: "pending", bytes: buffer.length, width: 1600, height: 800 });
  for (const file of [await image().png().toBuffer(), await image().webp().toBuffer()]) {
    expect((await upload(randomUUID(), file)).status).toBe(200);
  }
});

it("chủ ảnh và HLV hiện tại xem được đúng route web, app chỉ cho chủ ảnh", async () => {
  const id = await photo();
  const path = root + "/" + id + "/url";
  const other = await createTestUser({ email: "other-photo@example.com" });
  const admin = await createTestUser({ role: "admin", email: "admin-photo@example.com" });
  await Order.create({
    userId: other.user.id, trainerId: trainer.user.id, name: other.user.name, email: other.user.email,
    package: "PT", sessions: 5, totalSessions: 5, status: "approved",
  });
  const otherAccess = (await createAppSession(other.user, { clientType: "android" })).data.accessToken;
  expect((await web(id, trainer)).status).toBe(404);
  expect((await usePhoto(id, randomUUID(), otherAccess)).status).toBe(404);
  const entry = randomUUID();
  const attached = await usePhoto(id, entry);
  expect(attached.body.data.entries[0].photoId).toBe(id);
  expect((await usePhoto(id, entry)).body.data.revision).toBe(1);
  expect((await usePhoto(id)).status).toBe(409);
  expect(JSON.stringify((await DailyJournalRevision.findOne()).changes)).toContain(id);
  for (const r of [await web(id, owner), await web(id, trainer), await web(id, admin), await authorized(request(app).get(path))]) {
    expect(r.status).toBe(200);
    expect(r.headers["cache-control"]).toBe("private, no-store");
    expect(mealPhotoUrlResponse.safeParse(r.body).success).toBe(true);
    expect(r.body.data).not.toHaveProperty("storageKey");
  }
  expect(await AuditLog.countDocuments({ actorId: admin.user.id, action: "read_daily_journal" })).toBe(1);
  expect(sign.mock.calls[0][1]).toBe(300);
  expect((await authorized(request(app).get(path), otherAccess)).status).toBe(404);
  expect((await web(id, other)).status).toBe(404);
  await Order.updateMany({ userId: owner.user.id }, { $set: { trainerId: other.user.id } });
  expect((await web(id, trainer)).status).toBe(404);
  const newCoach = await createTestUser({ role: "trainer", email: "new-pt-photo@example.com" });
  await Order.updateMany({ userId: owner.user.id }, { $set: { trainerId: newCoach.user.id } });
  expect((await web(id, trainer)).status).toBe(404);
  expect((await web(id, newCoach)).status).toBe(200);
  const paths = journals.stack.map(layer => layer.route?.path);
  expect(paths.indexOf("/meal-photos/:photoId/url")).toBeLessThan(paths.indexOf("/:dateKey"));
});

it("thay ảnh, gỡ ảnh, giữ ảnh khi web lưu lại và dọn khi web xoá bữa", async () => {
  const id = await photo();
  const entryId = randomUUID();
  const actor = owner.user;
  await usePhoto(id, entryId);
  const replacement = await photo();
  destroy.mockRejectedValueOnce(new Error("unavailable"));
  expect((await usePhoto(replacement, entryId)).status).toBe(200);
  expect(await MealPhoto.exists({ _id: id })).toBeNull();
  expect(await MediaJob.countDocuments({ status: "failed" })).toBe(1);
  expect((await processAccountDeletionMediaJobs({ now: new Date(Date.now() + 3600_000) })).completed).toBe(1);
  expect((await usePhoto(null, entryId)).body.data.entries[0]).not.toHaveProperty("photoId");
  expect(await MealPhoto.countDocuments()).toBe(0);
  const fresh = await photo();
  await usePhoto(fresh, entryId);
  const write = (expectedRevision, entries) => saveDailyJournal({
    actor, dateKey, expectedRevision, requestId: randomUUID(), patch: { nutrition: { entries } },
  });
  const saved = await write(4, [{ mode: "manual", entryId, status: "eaten", description: "Bánh mì", note: "Sáng" }]);
  expect(saved.data.nutrition.entries[0].photoId).toBe(fresh);
  await write(5, []);
  expect(await MealPhoto.countDocuments()).toBe(0);
  expect(destroy).toHaveBeenCalledTimes(4);
});

it("không để lại giữ chỗ khi nhà cung cấp lỗi và cho phép gửi lại đúng mã", async () => {
  const key = randomUUID();
  uploaded.mockRejectedValueOnce(new Error("provider"));
  expect((await upload(key)).status).toBe(503);
  expect(await MealPhoto.countDocuments()).toBe(0);
  expect(await MediaJob.countDocuments({ status: "pending" })).toBe(1);
  expect((await upload(key)).status).toBe(200);
  expect(await MealPhoto.countDocuments()).toBe(1);
});

it("xoá tài khoản khi đang tải vẫn đợi tệp đến trước khi xác nhận đã dọn", async () => {
  const started = Promise.withResolvers();
  const resume = Promise.withResolvers();
  uploaded.mockImplementationOnce(async () => {
    started.resolve();
    await resume.promise;
  });
  const inFlight = upload().then(response => response.status);
  await started.promise;
  const { id } = owner.user;
  try {
    await deleteAccountData({ userId: id, actorId: id, actorRole: "user" });
    expect((await processAccountDeletionMediaJobs({ targetUserId: id })).completed).toBe(0);
  } finally {
    resume.resolve();
  }
  expect(await inFlight).toBe(404);
  expect(await MealPhoto.countDocuments()).toBe(0);
  const now = new Date(Date.now() + 3 * 60_000);
  expect((await processAccountDeletionMediaJobs({ targetUserId: id, now })).completed).toBe(1);
  expect(destroy).toHaveBeenCalledTimes(1);
});

it("dọn pending quá 24 giờ, xoá nhật ký và xoá tài khoản qua hàng đợi", async () => {
  const attached = await photo();
  await usePhoto(attached);
  const pending = await photo();
  await MealPhoto.updateMany({}, { $set: { createdAt: new Date(Date.now() - 25 * 3600_000) } });
  const recent = await photo();
  expect(await cleanupPendingMealPhotos()).toBe(1);
  expect(await MealPhoto.exists({ _id: pending })).toBeNull();
  expect((await MealPhoto.findById(attached)).status).toBe("attached");
  expect((await MealPhoto.findById(recent)).status).toBe("pending");
  await deleteDailyJournalData({ actor: owner.user });
  expect(await MealPhoto.countDocuments({ status: "attached" })).toBe(0);
  const nextPhoto = await photo();
  await usePhoto(nextPhoto);
  const { id } = owner.user;
  await deleteAccountData({ userId: id, actorId: id, actorRole: "user" });
  expect(await MealPhoto.countDocuments()).toBe(0);
  await processAccountDeletionMediaJobs({ targetUserId: id });
  expect(destroy).toHaveBeenCalledTimes(4);
  expect(await MediaJob.countDocuments({ status: "completed" })).toBe(4);
});
