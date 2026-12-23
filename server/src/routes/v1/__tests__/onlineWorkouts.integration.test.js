import { Writable } from "node:stream";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { onlineWorkoutResponse, onlineWorkoutSavedResponse, onlineWorkoutsResponse } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import { installPrivateMediaAdapter } from "../../../controllers/__tests__/coachingSecurity.testSupport.js";
import AccountDeletionMediaJob from "../../../models/AccountDeletionMediaJob.js";
import CoachingDay from "../../../models/CoachingDay.js";
import {
  resetCoachingPrivateMediaAdapterForTests, setCoachingPrivateMediaAdapterForTests,
} from "../../../services/coachingPrivateMedia.service.js";
import { customerFixture, data } from "./customerFixture.js";

const f = customerFixture();
const dateKey = "2026-12-24";
const root = "/online-workouts/" + dateKey;
const missing = "507f1f77bcf86cd799439011";
const clip = { filename: "tap.mov", contentType: "video/quicktime" };
let media, plan, squat, thrust;
const path = (action, exerciseId = squat) => root + "/exercises/" + exerciseId + "/" + action;
const upload = (exerciseId, file = clip, send = f.send) =>
  send("put", path("video", exerciseId)).attach("video", Buffer.from("video-cua-khach"), file);
const stored = () => CoachingDay.findById(plan.id).lean();
const createDay = (dateString, change) => CoachingDay.create({
  userId: f.user.id, trainerId: f.trainer.id, dateString, date: new Date(dateString + "T00:00:00.000Z"), title: "Thân dưới",
  exercises: [{ name: "Goblet Squat", weight: "Tạ vừa sức", videoUrl: "https://youtu.be/abcdefghijk" }, { name: "Hip Thrust" }], ...change,
});

beforeAll(() => CoachingDay.init());
beforeEach(async () => {
  media = installPrivateMediaAdapter();
  plan = await createDay(dateKey, { note: "Khởi động kỹ", videoUrl: "https://youtu.be/tong-quan" });
  [squat, thrust] = plan.exercises.map(item => item.id);
});
afterEach(resetCoachingPrivateMediaAdapterForTests);

it("chỉ nhận Bearer và từ chối đầu vào sai", async () => {
  for (const [method, url] of [["get", "/online-workouts"], ["get", root], ["put", path("note")], ["put", path("video")], ["delete", path("video")]]) {
    expect((await f.cookie(method, url)).status, url).toBe(401);
  }
  expect((await f.send("get", "/online-workouts?userId=" + f.trainer.id)).status).toBe(400);
  expect((await f.send("get", "/online-workouts/2026-02-30")).body.code).toBe("INVALID_ONLINE_WORKOUT_LINK");
  expect((await f.send("put", path("note", "x")).send({ note: "Tốt" })).status).toBe(400);
  for (const body of [{}, { note: "a".repeat(2001) }, { note: "Tốt", completed: true }]) {
    expect((await f.send("put", path("note")).send(body)).status).toBe(400);
  }
});

it("liệt kê ngày mới nhất trước và đọc chi tiết như trang web", async () => {
  await createDay("2026-12-25", { title: "Thân trên", clientStatus: "completed", exercises: [{ name: "Row", completed: true }] });
  const list = data(await f.send("get", "/online-workouts?limit=1"), onlineWorkoutsResponse);
  expect(list).toEqual({ page: 1, limit: 1, total: 2, items: [
    { dateKey: "2026-12-25", title: "Thân trên", completed: true, exerciseCount: 1, completedCount: 1 },
  ] });
  const day = data(await f.send("get", root), onlineWorkoutResponse);
  expect(day).toMatchObject({ id: plan.id, note: "Khởi động kỹ", coachName: f.trainer.name, completed: false, exercises: [
    { id: squat, rest: "60s", videoUrl: "https://youtu.be/abcdefghijk", feedbackVideoUrl: null },
    { id: thrust, videoUrl: "https://youtu.be/tong-quan" },
  ] });
  expect(data(await f.send("get", "/online-workouts/2026-01-01"), onlineWorkoutResponse)).toBeNull();
});

it("khách khác không thấy, không ghi và không tải tệp lên cho bài của mình", async () => {
  const { user } = await createTestUser({ email: "khach-khac@example.com" });
  const stranger = await f.signIn(user);
  expect(data(await stranger("get", "/online-workouts"), onlineWorkoutsResponse).total).toBe(0);
  expect(data(await stranger("get", root), onlineWorkoutResponse)).toBeNull();
  for (const response of [
    await stranger("put", path("note")).send({ note: "Ghi hộ" }), await upload(squat, clip, stranger), await stranger("delete", path("video")),
    await f.send("put", path("note", missing)).send({ note: "Bài đã bỏ" }), await upload(missing),
  ]) expect(response).toMatchObject({ status: 404, body: { code: "ONLINE_WORKOUT_EXERCISE_GONE" } });
  expect(media.uploadStreamSpy).not.toHaveBeenCalled();
  expect((await stored()).exercises[0]).toMatchObject({ clientFeedbackNote: "", completed: false });
});

it("lưu cảm nhận cho đúng bài và làm HLV đang sửa phải tải bản mới", async () => {
  const day = data(await f.send("put", path("note", thrust)).send({ note: "  Hơi nặng  " }), onlineWorkoutSavedResponse);
  expect(day.exercises.map(item => item.feedback)).toEqual(["", "Hơi nặng"]);
  expect(await stored()).toMatchObject({ __v: 1, clientStatus: "pending" });
  plan.title = "Bản cũ";
  await expect(plan.save()).rejects.toThrow();
});

it("tải video là xong bài, đủ mọi bài thì xong buổi, thay video thì hẹn xóa tệp cũ", async () => {
  const first = data(await upload(squat), onlineWorkoutSavedResponse);
  expect(first).toMatchObject({ completed: false, exercises: [{ completed: true }, { completed: false }] });
  expect(first.exercises[0].feedbackVideoUrl).toContain("https://signed.example.test/");
  expect(media.uploadOptions).toMatchObject({ type: "authenticated", access_mode: "authenticated" });
  expect(media.uploadOptions.public_id).toContain(f.user.id + "-" + dateKey + "-" + squat);
  expect((await stored()).exercises[0].clientFeedbackVideo).toMatchObject({ deliveryType: "authenticated" });
  expect(await AccountDeletionMediaJob.countDocuments()).toBe(0);

  expect(data(await upload(thrust, { filename: "tap.mp4", contentType: "video/mp4" }), onlineWorkoutSavedResponse).completed).toBe(true);
  data(await upload(squat), onlineWorkoutSavedResponse);
  expect(await AccountDeletionMediaJob.countDocuments()).toBe(1);

  const removed = data(await f.send("delete", path("video")), onlineWorkoutSavedResponse);
  expect(removed).toMatchObject({ completed: false, exercises: [{ completed: false, feedbackVideoUrl: null }, { completed: true }] });
  data(await f.send("delete", path("video")), onlineWorkoutSavedResponse);
});

it("tệp không phải video hoặc bị kho từ chối thì báo chọn lại, bài giữ nguyên", async () => {
  const send = () => f.send("put", path("video"));
  const text = await upload(squat, { filename: "ghi-chu.txt", contentType: "text/plain" });
  const renamed = await send().attach("clip", Buffer.from("video"), clip);
  const extra = await send().field("trainerId", f.trainer.id).attach("video", Buffer.from("video"), clip);
  expect(media.uploadStreamSpy).not.toHaveBeenCalled();
  setCoachingPrivateMediaAdapterForTests({ uploadStream: (_options, done) => new Writable({
    write: (_chunk, _encoding, next) => next(), final: next => { done({ http_code: 400, message: "Unsupported video format" }); next(); },
  }) });
  for (const response of [text, renamed, extra, await send(), await upload(squat)]) {
    expect(response).toMatchObject({ status: 400, body: { code: "INVALID_ONLINE_WORKOUT_VIDEO" } });
  }
  expect((await stored()).exercises[0]).toMatchObject({ clientFeedbackVideo: "", completed: false });
});

it("HLV bỏ bài trong lúc khách đang tải thì xóa luôn tệp vừa tải lên", async () => {
  const start = media.uploadStreamSpy.getMockImplementation();
  media.uploadStreamSpy.mockImplementation((options, done) => start(options, async (...result) => {
    await CoachingDay.updateOne({ _id: plan.id }, { $pull: { exercises: { _id: squat } } });
    done(...result);
  }));
  expect((await upload(squat)).body.code).toBe("ONLINE_WORKOUT_EXERCISE_GONE");
  expect(media.destroySpy).toHaveBeenCalledTimes(1);
  expect((await stored()).exercises).toHaveLength(1);
});

it("kho lưu video hỏng thì báo lỗi chung, không lộ chi tiết", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  setCoachingPrivateMediaAdapterForTests({ uploadStream: (_options, done) => new Writable({
    write: (_chunk, _encoding, next) => next(), final: next => { done(new Error("cloudinary secret detail")); next(); },
  }) });
  const response = await upload(squat);
  expect(response.status).toBe(500);
  expect(JSON.stringify(response.body)).not.toContain("cloudinary");
});
