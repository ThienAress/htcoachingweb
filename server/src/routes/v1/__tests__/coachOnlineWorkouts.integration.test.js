import { randomUUID } from "node:crypto";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import {
  coachDemoVideoResponse, coachOnlineWorkoutRemovedResponse, coachOnlineWorkoutResponse, coachOnlineWorkoutsResponse, commentResponse, commentThreadResponse,
} from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import { installPrivateMediaAdapter } from "../../../controllers/__tests__/coachingSecurity.testSupport.js";
import AccountDeletionMediaJob from "../../../models/AccountDeletionMediaJob.js";
import AuditLog from "../../../models/AuditLog.js";
import CoachingComment from "../../../models/CoachingComment.js";
import CoachingDay from "../../../models/CoachingDay.js";
import Order from "../../../models/Order.js";
import { resetCoachingPrivateMediaAdapterForTests } from "../../../services/coachingPrivateMedia.service.js";
import { customerFixture, data } from "./customerFixture.js";

const f = customerFixture();
const day = "2026-12-24";
const path = (dateKey = day, clientId = f.user.id) => "/coach-online-workouts/" + clientId + "/" + dateKey;
const list = (query = "", clientId = f.user.id) => "/coach-online-workouts?clientId=" + clientId + query;
const exercise = change => ({ id: null, name: "Goblet Squat", sets: 4, reps: "10-12", rest: "60s", videoUrl: "", videoUrl2: "", ...change });
const input = (revision, change) => ({ revision, title: "Thân dưới", note: "Khởi động kỹ", exercises: [exercise()], ...change });
const video = {
  provider: "cloudinary", storageKey: "htcoaching/coaching-feedback-private/review", resourceType: "video",
  deliveryType: "authenticated", format: "mp4",
};
/** Bài đã lưu, bỏ phần của khách, để gửi lại như app làm. */
const keep = ({ completed: _done, feedback: _note, feedbackVideoUrl: _video, ...item }) => item;
let coach, other, asOther, media;
const save = async (...values) => data(await coach("put", path()).send(input(...values)), coachOnlineWorkoutResponse);
const create = async (...values) => data(await coach("put", path()).send(input(null, ...values)), coachOnlineWorkoutResponse, 201);
const read = async () => data(await coach("get", path()), coachOnlineWorkoutResponse);
const stored = () => CoachingDay.findOne({ userId: f.user.id, dateString: day });

beforeAll(() => CoachingDay.init());
beforeEach(async () => {
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  media = installPrivateMediaAdapter();
  other = (await createTestUser({ email: "other-coach@example.com", role: "trainer" })).user;
  coach = await f.signIn(f.trainer);
  asOther = await f.signIn(other);
});
afterEach(resetCoachingPrivateMediaAdapterForTests);

it("HLV tải video mẫu lên kho công khai như web rồi gắn vào bài, khách và tệp sai thì bị từ chối", async () => {
  const upload = (send = coach, file = { filename: "mau.mov", contentType: "video/quicktime" }, name = "video") =>
    send("post", "/coach-demo-videos").attach(name, Buffer.from("video-mau"), file);
  expect((await f.cookie("post", "/coach-demo-videos")).status).toBe(401);
  expect((await upload(f.send)).status).toBe(403);
  for (const response of [
    await coach("post", "/coach-demo-videos"), await upload(coach, { filename: "a.txt", contentType: "text/plain" }), await upload(coach, undefined, "clip"),
  ]) expect(response).toMatchObject({ status: 400, body: { code: "INVALID_COACH_DEMO_VIDEO", message: expect.stringContaining("25 MB") } });
  expect(media.uploadStreamSpy).not.toHaveBeenCalled();

  const { url } = data(await upload(), coachDemoVideoResponse, 201);
  expect(media.uploadOptions).toMatchObject({ type: "upload", resource_type: "video" });
  expect(media.uploadOptions).not.toHaveProperty("access_mode");
  expect(media.uploadOptions.folder).toContain("coaching-videos");
  expect((await create({ exercises: [exercise({ videoUrl: url })] })).exercises[0].videoUrl).toBe(url);
});

it("mọi thao tác đòi Bearer, quyền HLV, cờ bật và từ chối trường thừa", async () => {
  const routes = [["get", list()], ["get", path()], ["put", path()], ["delete", path()]];
  for (const [method, url] of routes) {
    expect((await f.cookie(method, url)).status, url).toBe(401);
    expect((await f.send(method, url).send(method === "put" ? input(null) : undefined)).status, url).toBe(403);
  }
  expect((await coach("get", path("2026-02-30"))).status).toBe(400);
  expect((await coach("get", list("&trainerId=" + other.id))).status).toBe(400);
  for (const change of [{ trainerId: other.id }, { clientStatus: "completed" }, { exercises: [exercise({ completed: true })] }]) {
    expect((await coach("put", path()).send(input(null, change))).status).toBe(400);
  }
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "false");
  for (const [method, url] of routes) expect((await coach(method, url)).body.code, url).toBe("APP_COACH_CLIENTS_DISABLED");
  expect(await CoachingDay.countDocuments()).toBe(0);
});

it("tạo, sửa, liệt kê rồi xóa. Dữ liệu lưu đúng dạng web đang đọc", async () => {
  expect(await read()).toBeNull();
  const created = await create();
  expect(created).toMatchObject({ dateKey: day, revision: 0, title: "Thân dưới", completed: false, feedback: "" });
  expect(created.exercises).toEqual([{ ...exercise(), id: expect.any(String), completed: false, feedback: "", feedbackVideoUrl: null }]);
  expect(await stored()).toMatchObject({
    date: new Date(day + "T00:00:00.000Z"), trainerId: f.trainer._id, videoUrl: "", exercises: [{ weight: "60s", sets: 4 }],
  });

  const next = await save(0, { title: "Mông", exercises: [
    { ...keep(created.exercises[0]), rest: "90s", videoUrl: "https://youtu.be/abcdefghijk" }, exercise({ name: "Hip Thrust" }),
  ] });
  expect(next).toMatchObject({ revision: 1, title: "Mông", exercises: [{ id: created.exercises[0].id, rest: "90s" }, { name: "Hip Thrust" }] });
  expect(await read()).toEqual(next);

  await CoachingDay.create({ userId: f.user.id, trainerId: f.trainer.id, dateString: "2026-12-20", date: new Date("2026-12-20"), title: "Cũ" });
  expect(data(await coach("get", list("&limit=1")), coachOnlineWorkoutsResponse)).toEqual({
    page: 1, limit: 1, total: 2, items: [{ dateKey: day, title: "Mông", completed: false, exerciseCount: 2, completedCount: 0 }],
  });
  expect(data(await coach("get", list("&limit=1&page=2")), coachOnlineWorkoutsResponse).items[0]).toMatchObject({ title: "Cũ", exerciseCount: 0 });

  // Xóa lại lần nữa vẫn thành công.
  for (let turn = 0; turn < 2; turn++) {
    expect(data(await coach("delete", path()), coachOnlineWorkoutRemovedResponse)).toEqual({ dateKey: day });
  }
  expect(await stored()).toBeNull();
});

it("bấm lại sau khi mất mạng trả đúng bản đã lưu, bản cũ khác nội dung thì báo xung đột", async () => {
  const created = await create();
  expect(await save(null)).toEqual(created);
  const change = { title: "Mông", exercises: [keep(created.exercises[0]), exercise({ name: "Hip Thrust" })] };
  const next = await save(0, change);
  expect(await save(0, change)).toEqual(next);
  expect((await stored()).exercises).toHaveLength(2);
  for (const revision of [null, 0, 9]) {
    const stale = await coach("put", path()).send(input(revision, { title: "Khác" }));
    expect([stale.status, stale.body.code]).toEqual([409, "ONLINE_WORKOUT_CHANGED"]);
  }
  await CoachingDay.deleteMany({});
  expect((await coach("put", path()).send(input(1, change))).body.code).toBe("ONLINE_WORKOUT_CHANGED");
});

it("giữ phần khách đã làm, video tổng quan cũ và không cho bỏ bài đã tập", async () => {
  const created = await create({ exercises: [exercise(), exercise({ name: "Hip Thrust" })] });
  const plan = await stored();
  plan.videoUrl = "https://youtu.be/overview0001";
  plan.clientFeedbackText = "Hơi mệt";
  plan.exercises[0].set({ completed: true, clientFeedbackNote: "Nặng vừa", clientFeedbackVideo: video });
  await plan.save();

  const seen = await read();
  expect(seen).toMatchObject({ revision: 1, feedback: "Hơi mệt" });
  expect(seen.exercises[0]).toMatchObject({ completed: true, feedback: "Nặng vừa" });
  expect(seen.exercises[0].feedbackVideoUrl).toMatch(/^https:\/\/signed\.example\.test\//);
  expect(data(await coach("get", list()), coachOnlineWorkoutsResponse).items[0]).toMatchObject({ exerciseCount: 2, completedCount: 1 });

  const [first, second] = created.exercises.map(keep);
  const dropped = await coach("put", path()).send(input(1, { exercises: [second] }));
  expect([dropped.status, dropped.body.code, dropped.body.message])
    .toEqual([422, "ONLINE_WORKOUT_EXERCISE_USED", expect.stringContaining("phải giữ lại")]);
  const next = await save(1, { exercises: [{ ...first, sets: 5 }] });
  expect(next.exercises).toMatchObject([{ sets: 5, completed: true, feedback: "Nặng vừa" }]);
  expect(await stored()).toMatchObject({ videoUrl: "https://youtu.be/overview0001", clientFeedbackText: "Hơi mệt" });
  expect((await stored()).exercises[0].clientFeedbackVideo).toMatchObject({ storageKey: video.storageKey });

  // Xóa ngày thì video của khách được xếp lịch xóa, như trên web.
  data(await coach("delete", path()), coachOnlineWorkoutRemovedResponse);
  expect(await AccountDeletionMediaJob.countDocuments()).toBe(1);
});

it("ngày của HLV khác không đọc, không sửa và không xóa được", async () => {
  await CoachingDay.create({
    userId: f.user.id, trainerId: other.id, dateString: day, date: new Date(day), title: "Của người khác", exercises: [{ name: "Squat" }],
  });
  for (const response of [await coach("get", path()), await coach("put", path()).send(input(0))]) {
    expect([response.status, response.body.code]).toEqual([409, "ONLINE_WORKOUT_TAKEN"]);
    expect(JSON.stringify(response.body)).not.toContain("Của người khác");
  }
  expect(data(await coach("get", list()), coachOnlineWorkoutsResponse).total).toBe(0);
  data(await coach("delete", path()), coachOnlineWorkoutRemovedResponse);
  expect((await stored()).title).toBe("Của người khác");
});

it("HLV không phụ trách, khách hết buổi và chính HLV đều nhận một lỗi, không ghi gì", async () => {
  await create();
  const denied = async (call, clientId = f.user.id) => {
    for (const response of [
      await call("get", list("", clientId)), await call("get", path(day, clientId)),
      await call("put", path(day, clientId)).send(input(0, { title: "Đổi" })), await call("delete", path(day, clientId)),
    ]) expect([response.status, response.body.code]).toEqual([404, "COACH_CLIENT_UNAVAILABLE"]);
  };
  await denied(asOther);
  await denied(coach, f.trainer.id);
  await Order.updateOne({ _id: f.order.id }, { sessions: 0 });
  await denied(coach);
  expect((await stored()).title).toBe("Thân dưới");
});

it("trao đổi với khách về buổi trực tuyến, gửi lại không tạo tin trùng, xóa buổi thì xóa luôn trao đổi", async () => {
  await create();
  const thread = path() + "/comments";
  const message = { requestId: randomUUID(), body: "Giữ lưng thẳng nhé" };
  data(await coach("post", thread).send(message), commentResponse, 201);
  data(await coach("post", thread).send(message), commentResponse);
  const { id } = await stored();
  const reply = { targetType: "coaching_day", targetId: id, requestId: randomUUID(), body: "Dạ vâng" };
  data(await f.send("post", "/coaching-comments").send(reply), commentResponse, 201);
  const seen = data(await coach("get", thread), commentThreadResponse);
  expect(seen).toMatchObject({ canComment: true, items: [
    { body: message.body, isMine: true, actorRole: "trainer" }, { body: "Dạ vâng", isMine: false, actorRole: "user" },
  ] });
  expect(JSON.stringify(seen)).not.toContain("editKey");
  expect(data(await f.send("get", "/coaching-comments/coaching_day/" + id), commentThreadResponse).items).toHaveLength(2);
  expect(await AuditLog.countDocuments({ action: "read_coaching_comment_thread", targetId: f.user.id, "metadata.targetType": "coaching_day" })).toBe(1);
  data(await coach("delete", path()), coachOnlineWorkoutRemovedResponse);
  expect(await CoachingComment.countDocuments()).toBe(0);
});

it("trao đổi chỉ mở cho HLV đang phụ trách, trên buổi do chính mình giao", async () => {
  const thread = (dateKey, clientId) => path(dateKey, clientId) + "/comments";
  const message = () => ({ requestId: randomUUID(), body: "Chào" });
  const refused = async (call, target, expected) => {
    for (const response of [await call("get", target), await call("post", target).send(message())]) {
      expect([response.status, response.body.code]).toEqual(expected);
    }
  };
  expect((await f.cookie("get", thread())).status).toBe(401);
  expect((await f.send("get", thread())).status).toBe(403);
  expect((await coach("get", thread() + "?targetId=" + f.user.id)).status).toBe(400);
  expect((await coach("post", thread()).send({ ...message(), targetId: f.user.id })).status).toBe(400);
  await refused(coach, thread(), [404, "ONLINE_WORKOUT_NOT_FOUND"]);
  await create();
  await refused(asOther, thread(), [404, "COACH_CLIENT_UNAVAILABLE"]);
  await refused(coach, thread(day, f.trainer.id), [404, "COACH_CLIENT_UNAVAILABLE"]);
  await CoachingDay.create({ userId: f.user.id, trainerId: other.id, dateString: "2026-12-22", date: new Date("2026-12-22"), title: "Của người khác" });
  await refused(coach, thread("2026-12-22"), [409, "ONLINE_WORKOUT_TAKEN"]);
  await Order.updateOne({ _id: f.order.id }, { sessions: 0 });
  await refused(coach, thread(), [404, "COACH_CLIENT_UNAVAILABLE"]);
  expect(await CoachingComment.countDocuments()).toBe(0);
});

it("hai máy cùng tạo một ngày thì chỉ một bên thành công", async () => {
  const results = await Promise.all(["Mông", "Ngực"].map(title => coach("put", path()).send(input(null, { title }))));
  expect(results.map(item => item.status).sort()).toEqual([201, 409]);
  expect(await CoachingDay.countDocuments()).toBe(1);
});

const submitVideo = (id, label) => f.send("put", "/online-workouts/" + day + "/exercises/" + id + "/video")
  .attach("video", Buffer.from(label), { filename: "mau.mov", contentType: "video/quicktime" });

it("thêm bài vào ngày đã xong phải tính lại trạng thái", async () => {
  const created = await create();
  const first = created.exercises[0];
  expect((await submitVideo(first.id, "clip1")).body.data.completed).toBe(true);
  const current = await read();
  const next = await save(current.revision, { exercises: [keep(first), exercise({ name: "Lunge" })] });
  const summary = data(await coach("get", list()), coachOnlineWorkoutsResponse).items[0];
  expect(next.completed).toBe(false);
  expect(summary.completed).toBe(false);
});
