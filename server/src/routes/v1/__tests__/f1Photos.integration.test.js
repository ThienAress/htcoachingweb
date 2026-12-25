import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { f1PhotosResponse, f1ReportResponse, mealPhotoUrlResponse } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import AuditLog from "../../../models/AuditLog.js";
import F1AiReport from "../../../models/F1AiReport.js";
import F1Customer from "../../../models/F1Customer.js";
import F1Intake from "../../../models/F1Intake.js";
import F1Media from "../../../models/F1Media.js";
import F1MediaDeletionJob from "../../../models/F1MediaDeletionJob.js";
import TrainerSubscription from "../../../models/TrainerSubscription.js";
import { resetF1MediaStorageAdapterForTests, setF1MediaStorageAdapterForTests } from "../../../services/f1MediaStorage.service.js";
import { customerFixture } from "./customerFixture.js";

const f = customerFixture();
const code = response => [response.status, response.body.code];
const read = (response, schema = f1PhotosResponse) => {
  expect(response.status, JSON.stringify(response.body).slice(0, 300)).toBe(200);
  expect(schema.safeParse(response.body).error).toBeUndefined();
  expect(response.headers["cache-control"]).toBe("private, no-store");
  expect(JSON.stringify(response.body)).not.toMatch(/storageKey|publicId|checksum|uploadedBy/);
  return response.body.data;
};
const picture = tone => sharp({ create: { width: 60, height: 80, channels: 3, background: { r: tone, g: 80, b: 60 } } }).jpeg().toBuffer();
const subscribe = user => TrainerSubscription.create({
  userId: user.id, planCode: "professional", planTitle: "Chuyên nghiệp", billingCycle: "month", source: "admin_grant", amount: 0,
  startDate: new Date(Date.now() - 60_000), endDate: new Date(Date.now() + 86_400_000), status: "active", isActive: true,
});
const active = type => F1Media.countDocuments({ status: "ready", ...(type && { type }) });
let coach, asOther, customer, intake, url, red, blue, fail;
const put = (view, buffer, as = coach) => as("put", url + "/" + view).attach("photo", buffer, { filename: "a.jpg", contentType: "image/jpeg" });

beforeAll(async () => {
  [red, blue] = [await picture(200), await picture(20)];
  setF1MediaStorageAdapterForTests({
    async putProcessedImage(_buffer, { mediaId }) {
      if (fail) throw new Error("storage down");
      return { provider: "mock", storageKey: "mock/" + mediaId };
    },
    getSignedReadUrl: async media => "https://media.example.com/" + media._id + "?signature=x",
  });
});
afterAll(resetF1MediaStorageAdapterForTests);
beforeEach(async () => {
  fail = false;
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  await Promise.all([F1Customer.init(), F1Intake.init(), F1Media.init()]);
  const other = (await createTestUser({ email: "other-f1@example.com", role: "trainer" })).user;
  await Promise.all([subscribe(f.trainer), subscribe(other)]);
  [coach, asOther] = [await f.signIn(f.trainer), await f.signIn(other)];
  customer = await F1Customer.create({
    code: "F1-0001", fullName: "Trần Bảo Anh", age: 30, gender: "female", status: "intake_completed", readinessStatus: "ready",
    assignedTrainerId: f.trainer.id, createdBy: f.trainer.id,
  });
  intake = await F1Intake.create({
    customerId: customer._id, version: 1, isLatest: true, isDraft: false, createdBy: f.trainer.id, submittedAt: new Date(),
    customerInfo: { fullName: "Trần Bảo Anh", age: 30, gender: "female" },
    consent: { allowDataStorage: true, allowMediaStorage: true, allowAiAnalysis: true, version: "f1-v1" },
  });
  url = "/f1-customers/" + customer.id + "/photos";
});

it("đòi Bearer, gói có khu F1 và đúng HLV phụ trách ở mọi thao tác", async () => {
  read(await put("front", red));
  const calls = [["get", ""], ["put", "/front"], ["delete", "/front"], ["get", "/front/url"]];
  for (const [method, path] of calls) {
    expect((await f.cookie(method, url + path)).status, path).toBe(401);
    expect(code(await f.send(method, url + path)), path).toEqual([403, "APP_COACH_CLIENTS_DISABLED"]);
    expect(code(await asOther(method, url + path)), path).toEqual([404, "F1_CUSTOMER_NOT_FOUND"]);
  }
  expect(code(await put("front", blue, asOther))).toEqual([404, "F1_CUSTOMER_NOT_FOUND"]);
  await TrainerSubscription.updateMany({ userId: f.trainer.id }, { isActive: false, status: "expired", endDate: new Date(0) });
  for (const [method, path] of calls) expect(code(await coach(method, url + path)), path).toEqual([403, "TRAINER_ENTITLEMENT_REQUIRED"]);
  expect(await active()).toBe(2);
  expect(await F1MediaDeletionJob.countDocuments()).toBe(0);
});

it("lưu ảnh từng góc như web, xem bằng đường dẫn tạm có nhật ký, đổi và xóa thì dọn ảnh cũ", async () => {
  expect(read(await coach("get", url))).toEqual({ consented: true, photos: [] });
  const first = read(await put("front", red));
  expect(first.photos).toEqual([{ id: expect.any(String), view: "front", createdAt: expect.any(String) }]);
  expect(await Promise.all(["posture_front", "before_front"].map(active))).toEqual([1, 1]);
  // Gửi lại đúng ảnh vì mất phản hồi thì không lưu thêm.
  expect(read(await put("front", red)).photos).toEqual(first.photos);
  expect(await active()).toBe(2);
  read(await put("back", red));
  expect(read(await put("side", red)).photos.map(({ view }) => view)).toEqual(["front", "back", "side"]);
  expect(await active()).toBe(5);

  const link = read(await coach("get", url + "/front/url"), mealPhotoUrlResponse);
  expect(link.url).toMatch(/^https:/);
  expect(await AuditLog.countDocuments({ action: "read_f1_media", actorId: f.trainer.id })).toBe(1);

  const changed = read(await put("front", blue));
  expect(changed.photos[0].id).not.toBe(first.photos[0].id);
  expect(await Promise.all(["posture_front", "before_front"].map(active))).toEqual([1, 1]);
  expect(await F1MediaDeletionJob.countDocuments()).toBe(2);

  expect(read(await coach("delete", url + "/front")).photos.map(({ view }) => view)).toEqual(["back", "side"]);
  expect(code(await coach("get", url + "/front/url"))).toEqual([404, "F1_PHOTO_NOT_FOUND"]);
  expect((await F1Intake.findById(intake.id)).postureMediaSummary).toMatchObject({ frontImageUploaded: false, backImageUploaded: true, sideImageUploaded: true });
  expect(await F1MediaDeletionJob.countDocuments()).toBe(4);
});

it("khách chưa đồng ý, tệp không phải ảnh, quá lớn, sai góc hoặc kho lỗi thì không lưu", async () => {
  expect(code(await put("front", Buffer.from("không phải ảnh")))).toEqual([400, "INVALID_F1_PHOTO"]);
  expect(code(await put("front", Buffer.alloc(5 * 1024 * 1024 + 1)))).toEqual([400, "INVALID_F1_PHOTO"]);
  expect(code(await coach("put", url + "/front"))).toEqual([400, "INVALID_F1_PHOTO"]);
  expect((await put("top", red)).status).toBe(400);
  fail = true;
  expect((await put("front", red)).status).toBe(500);
  fail = false;
  await F1Intake.updateOne({ _id: intake._id }, { $set: { "consent.allowMediaStorage": false } });
  expect(code(await put("front", red))).toEqual([403, "F1_PHOTO_CONSENT_REQUIRED"]);
  expect(read(await coach("get", url))).toEqual({ consented: false, photos: [] });
  expect(await active()).toBe(0);
});

it("thêm ảnh không làm phân tích cũ bị coi là lỗi thời", async () => {
  const report = "/f1-customers/" + customer.id + "/report";
  await F1AiReport.create({ customerId: customer._id, intakeId: intake._id, assessmentId: customer._id, createdBy: f.trainer.id });
  read(await put("front", red));
  expect(read(await coach("get", report), f1ReportResponse).report.outdated).toBe(false);
  await F1Intake.updateOne({ _id: intake._id }, { $set: { submittedAt: new Date() } });
  expect(read(await coach("get", report), f1ReportResponse).report.outdated).toBe(true);
});
