import { randomUUID } from "node:crypto";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { bodyAssessmentsResponse, coachAssessmentReadResponse, coachAssessmentResponse } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import AuditLog from "../../../models/AuditLog.js";
import BodyAssessment from "../../../models/BodyAssessment.js";
import BodyAssessmentCommand from "../../../models/BodyAssessmentCommand.js";
import BodyAssessmentRevision from "../../../models/BodyAssessmentRevision.js";
import InAppNotification from "../../../models/InAppNotification.js";
import Order from "../../../models/Order.js";
import { addDaysToDateKey, getMonthWeekPeriod, getPreviousMonthWeekPeriod, getVietnamDateKey } from "../../../utils/dateKey.js";
import { customerFixture, data } from "./customerFixture.js";

const f = customerFixture();
const today = getVietnamDateKey();
const week = getMonthWeekPeriod(today).startDateKey;
const lastWeek = getPreviousMonthWeekPeriod(today).startDateKey;
const readPath = (key, clientId = f.user.id) => "/coach-body-assessments/" + clientId + (key ? "?weekStartDateKey=" + key : "");
const savePath = (key = week, clientId = f.user.id) => "/coach-body-assessments/" + clientId + "/" + key;
const publishPath = (key, clientId) => savePath(key, clientId) + "/publish";
const empty = { leanKg: null, leanReferencePercent: null, fatKg: null, fatReferencePercent: null };
const full = { leanKg: 3.1, leanReferencePercent: 104.5, fatKg: 1.2, fatReferencePercent: 98 };
const segments = (part, trunk = part) => ({ leftArm: part, rightArm: part, trunk, leftLeg: part, rightLeg: part });
const sheet = change => ({
  measuredDateKey: today, deviceLabel: "InBody 270", referenceBasis: "current_weight", note: "Đo buổi sáng",
  segments: segments(full), ...change,
});
const input = (expectedRevision, change, reason = "") =>
  ({ requestId: randomUUID(), expectedRevision, reason, draft: sheet(change) });
const sending = (expectedRevision, confirmPartial = false) => ({ requestId: randomUUID(), expectedRevision, confirmPartial });
let coach, asOther;
const read = async key => data(await coach("get", readPath(key)), coachAssessmentReadResponse);
const save = async (...values) => data(await coach("put", savePath()).send(input(...values)), coachAssessmentResponse);
const mine = async () => data(await f.send("get", "/body-assessments"), bodyAssessmentsResponse).items;

beforeAll(() => Promise.all([BodyAssessment.init(), BodyAssessmentCommand.init(), BodyAssessmentRevision.init()]));
beforeEach(async () => {
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  vi.stubEnv("BODY_ASSESSMENT_WRITES_ENABLED", "true");
  coach = await f.signIn(f.trainer);
  asOther = await f.signIn((await createTestUser({ email: "other-coach@example.com", role: "trainer" })).user);
});

it("mọi thao tác đòi Bearer, quyền HLV, cờ bật và từ chối trường thừa", async () => {
  const routes = [["get", readPath()], ["put", savePath()], ["post", publishPath()]];
  for (const [method, path] of routes) {
    expect((await f.cookie(method, path)).status, path).toBe(401);
    expect((await f.send(method, path).send(method === "get" ? undefined : {})).status, path).toBe(403);
  }
  expect((await coach("get", readPath(week) + "&trainerId=" + f.trainer.id)).status).toBe(400);
  for (const change of [{ segments: { trunk: full } }, { segments: segments({ ...full, leanKg: -1 }) }, { publishedAt: today }]) {
    expect((await coach("put", savePath()).send(input(0, change))).status).toBe(400);
  }
  expect((await coach("post", publishPath()).send({ ...sending(1), draft: sheet() })).status).toBe(400);
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "false");
  for (const [method, path] of routes) expect((await coach(method, path)).body.code, path).toBe("APP_COACH_CLIENTS_DISABLED");
  expect(await BodyAssessment.countDocuments()).toBe(0);
});

it("mở kỳ hiện tại, lưu nháp rồi gửi. Khách chỉ thấy sau khi gửi và nhận một thông báo", async () => {
  const opened = await read();
  expect(opened).toMatchObject({ today, weekStartDateKey: week, revision: 0, draft: null, published: null });
  expect(opened.periods.at(-1).startDateKey).toBe(week);
  expect(new Set(opened.periods.map(period => period.startDateKey.slice(0, 7))).size).toBe(12);

  const command = input(0);
  const saved = data(await coach("put", savePath()).send(command), coachAssessmentResponse);
  expect(saved).toEqual({ weekStartDateKey: week, revision: 1, draft: sheet(), published: null });
  // Bấm lại sau khi mất mạng không tạo thêm bản.
  expect(data(await coach("put", savePath()).send({ ...command, requestId: command.requestId.toUpperCase() }), coachAssessmentResponse))
    .toEqual(saved);
  expect((await coach("put", savePath()).send({ ...command, reason: "Khác" })).body.code).toBe("BODY_ASSESSMENT_REQUEST_ID_REUSED");
  expect(await mine()).toEqual([]);

  const sent = data(await coach("post", publishPath()).send(sending(1)), coachAssessmentResponse);
  expect(sent).toEqual({ weekStartDateKey: week, revision: 2, draft: null, published: sheet() });
  expect(await mine()).toMatchObject([{ weekStartDateKey: week, measuredDateKey: today, deviceLabel: "InBody 270" }]);
  expect(await InAppNotification.countDocuments({ recipientId: f.user.id, type: "body_assessment_published" })).toBe(1);
  expect((await read(week)).published).toEqual(sheet());
  expect(await AuditLog.countDocuments({ actorId: f.trainer.id, action: "read_body_assessment" })).toBeGreaterThan(0);
});

it("thiếu số đo phải xác nhận, thiếu ngày hoặc thiết bị thì không gửi được", async () => {
  await save(0, { measuredDateKey: null, segments: segments(empty, full) });
  expect((await read()).draft.measuredDateKey).toBeNull();
  const missing = (await coach("post", publishPath()).send(sending(1, true))).body;
  expect(missing).toMatchObject({ code: "BODY_ASSESSMENT_INVALID", message: expect.stringContaining("số đo chưa hợp lệ") });

  await save(1, { segments: segments(empty, full) });
  expect((await coach("post", publishPath()).send(sending(2))).body.code).toBe("BODY_ASSESSMENT_PARTIAL_CONFIRMATION_REQUIRED");
  data(await coach("post", publishPath()).send(sending(2, true)), coachAssessmentResponse);
  expect((await coach("post", publishPath()).send(sending(3, true))).body.code).toBe("BODY_ASSESSMENT_NO_DRAFT");
});

it("sửa kết quả đã gửi cần lý do, khách vẫn thấy bản cũ đến khi gửi lại", async () => {
  await save(0);
  data(await coach("post", publishPath()).send(sending(1)), coachAssessmentResponse);
  expect((await coach("put", savePath()).send(input(2, { note: "Sửa" }))).body.code).toBe("BODY_ASSESSMENT_REASON_REQUIRED");
  const changed = await save(2, { note: "Sửa" }, "Nhập nhầm ghi chú");
  expect(changed).toMatchObject({ revision: 3, draft: { note: "Sửa" }, published: { note: "Đo buổi sáng" } });
  expect((await mine())[0].note).toBe("Đo buổi sáng");
  expect((await coach("put", savePath()).send(input(2, {}, "Bản cũ"))).body.code).toBe("BODY_ASSESSMENT_STALE");
  data(await coach("post", publishPath()).send(sending(3)), coachAssessmentResponse);
  expect((await mine())[0].note).toBe("Sửa");
  expect(await BodyAssessmentRevision.countDocuments({ clientId: f.user.id })).toBe(4);
});

it("chỉ nhận kỳ có thật và đã bắt đầu", async () => {
  data(await coach("put", savePath(lastWeek)).send(input(0)), coachAssessmentResponse);
  expect((await read(lastWeek)).revision).toBe(1);
  expect((await read()).revision).toBe(0);
  const future = getMonthWeekPeriod(addDaysToDateKey(today, 14)).startDateKey;
  for (const key of [future, "2026-12-08"]) {
    expect((await coach("get", readPath(key))).body.code).toBe("BODY_ASSESSMENT_INVALID");
    expect((await coach("put", savePath(key)).send(input(0))).body.code).toBe("BODY_ASSESSMENT_INVALID");
  }
  expect((await coach("put", savePath()).send(input(0, { measuredDateKey: addDaysToDateKey(today, 1) }))).status).toBe(400);
});

it("HLV khác, khách hết buổi và chính HLV đều nhận một lỗi, không ghi gì", async () => {
  await save(0);
  const denied = async (call, clientId = f.user.id) => {
    for (const response of [
      await call("get", readPath(week, clientId)), await call("put", savePath(week, clientId)).send(input(1)),
      await call("post", publishPath(week, clientId)).send(sending(1)),
    ]) expect([response.status, response.body.code]).toEqual([404, "COACH_CLIENT_UNAVAILABLE"]);
  };
  await denied(asOther);
  await denied(coach, f.trainer.id);
  await Order.updateOne({ _id: f.order.id }, { sessions: 0 });
  await denied(coach);
  expect((await BodyAssessment.findOne({ clientId: f.user.id })).revision).toBe(1);
});

it("khi máy chủ tạm dừng ghi thì không lưu gì, vẫn đọc được", async () => {
  vi.stubEnv("BODY_ASSESSMENT_WRITES_ENABLED", "false");
  expect((await coach("put", savePath()).send(input(0))).status).toBe(503);
  expect((await coach("post", publishPath()).send(sending(0))).status).toBe(503);
  expect((await read()).revision).toBe(0);
  expect(await BodyAssessment.countDocuments()).toBe(0);
});
