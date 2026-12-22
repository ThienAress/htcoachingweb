import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  bookingResponse, busyTimesResponse, exerciseDetailResponse, exerciseListResponse,
  trainingWeekResponse, workoutPlanListResponse, workoutPlanResponse,
} from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import Exercise from "../../../models/Exercise.js";
import TrainingSchedule from "../../../models/TrainingSchedule.js";
import WorkoutPlan from "../../../models/WorkoutPlan.js";
import { addDaysToDateKey, getVietnamDateKey } from "../../../utils/dateKey.js";
import { customerFixture, data } from "./customerFixture.js";

describe("Tập luyện của khách", () => {
  const f = customerFixture();
  const date = () => addDaysToDateKey(getVietnamDateKey(), 2);
  const booking = () => ({
    clientRequestId: randomUUID(), occurrenceDateKey: date(), startTime: "17:15", endTime: "18:00", notes: "Tại phòng",
  });
  const path = "/training-bookings";

  it("cả 9 thao tác đòi Bearer và từ chối truy vấn thừa", async () => {
    const id = f.user.id;
    await f.checkRoutes([
      ["get", "/exercises"], ["get", "/exercises/" + id], ["get", "/workout-plans/me"],
      ["get", "/workout-plans/" + id], ["get", path + "/me?dateKey=" + date()],
      ["get", path + "/busy-times?occurrenceDateKey=" + date()],
      ["post", path], ["put", path + "/" + id], ["delete", path + "/" + id],
    ]);
    expect((await f.send("get", "/workout-plans/abc")).status).toBe(400);
    const asTrainer = await f.signIn(f.trainer);
    expect((await asTrainer("get", "/workout-plans/me")).status).toBe(403);
    expect((await asTrainer("get", "/exercises")).status).toBe(200);
  });

  it("danh sách và chi tiết cùng kiểm chủ, nháp, email cũ và tham chiếu bài", async () => {
    const { user: other } = await createTestUser({ email: "other-workout@example.com" });
    const exercise = await Exercise.create({ name: "Goblet Squat", muscleGroup: "Chân" });
    const create = overrides => WorkoutPlan.create({
      clientId: f.user.id, clientName: "Khách", clientEmail: f.user.email, trainerId: f.trainer.id,
      title: "Chân", planDate: new Date("2026-12-31T17:00:00Z"), status: "published",
      sections: [{ name: "Chân", exercises: [{ name: "Goblet Squat", sets: "3", reps: "8", coachingTips: "Thở đều" }] }],
      trainerNote: "Chú ý kỹ thuật", ...overrides,
    });
    const owned = await create({ clientEmail: other.email });
    const old = await create({ clientId: null, status: "completed" });
    const draft = await create({ status: "draft" });
    const foreign = await create({ clientId: other.id });
    const listing = data(await f.send("get", "/workout-plans/me"), workoutPlanListResponse);
    expect(listing.items.map(row => row.id).sort()).toEqual([owned.id, old.id].sort());
    expect(JSON.stringify(listing)).not.toContain("@");
    for (const item of [owned, old]) {
      const detail = data(await f.send("get", "/workout-plans/" + item.id), workoutPlanResponse);
      expect(detail).toMatchObject({ dateKey: "2027-01-01", trainerNote: "Chú ý kỹ thuật", exerciseCount: 1 });
      expect(detail.sections[0].exercises[0]).toMatchObject({ exerciseId: exercise.id, sets: "3", reps: "8" });
    }
    for (const item of [draft, foreign]) expect((await f.send("get", "/workout-plans/" + item.id)).status).toBe(404);
    const asOther = await f.signIn(other);
    expect((await asOther("get", "/workout-plans/" + owned.id)).status).toBe(404);
  });

  it("lọc nhóm cơ, dụng cụ, từ khóa tiếng Việt và chỉ trả media công khai", async () => {
    const item = await Exercise.create({
      name: "Dumbbell Press", muscleGroup: "Cơ ngực", description: "Tạ đơn", videoPublicId: "private",
      videoUrl: "https://res.cloudinary.com/sample/video/upload/demo.mp4", imageUrl: "file:///invalid",
      instructions: [{ title: "Chuẩn bị", description: "Nằm trên ghế" }],
    });
    await Exercise.create({ name: "Cable Press", muscleGroup: "Cơ ngực" });
    const list = data(await f.send("get", "/exercises").query({
      muscleGroup: "Cơ ngực", search: "nguc", equipment: "dumbbell", technicalDifficultyRating: "unrated",
    }), exerciseListResponse);
    expect(list.total).toBe(1);
    expect(list.items[0]).toMatchObject({ name: item.name, imageUrl: null });
    expect(list.muscleGroups).toEqual(["Cơ ngực"]);
    const detail = data(await f.send("get", "/exercises/" + item.id), exerciseDetailResponse);
    expect(detail.videoUrl).toBe(item.videoUrl);
    expect(detail.instructions[0].title).toBe("Chuẩn bị");
    expect(detail).not.toHaveProperty("videoPublicId");
    expect((await f.send("get", "/exercises/" + f.user.id)).status).toBe(404);
  });

  it("đặt, xem lịch tuần và giờ bận, đổi một lần trong 24 giờ, hủy và phát lại", async () => {
    const input = booking();
    const created = data(await f.send("post", path).send(input), bookingResponse, 201);
    const replay = data(await f.send("post", path).send(input), bookingResponse);
    expect(replay).toMatchObject({ id: created.id, idempotentReplay: true });
    expect((await f.send("post", path).send({ ...input, notes: "Mới" })).status).toBe(409);
    expect(await TrainingSchedule.countDocuments()).toBe(1);
    const week = async () => data(await f.send("get", path + "/me?dateKey=" + date()), trainingWeekResponse);
    expect((await week()).items[0]).toMatchObject({ canEdit: true, canCancel: true, revision: 0, notes: "Tại phòng" });
    const slots = data(await f.send("get", path + "/busy-times?occurrenceDateKey=" + date()), busyTimesResponse);
    expect(slots).toEqual([{ startTime: "17:15", endTime: "18:00" }]);
    const url = path + "/" + created.id;
    const edit = { ...input, startTime: "17:00", revision: 0, clientRequestId: randomUUID() };
    expect(data(await f.send("put", url).send(edit), bookingResponse).idempotentReplay).toBe(false);
    expect(data(await f.send("put", url).send(edit), bookingResponse).idempotentReplay).toBe(true);
    expect((await week()).items[0]).toMatchObject({ canEdit: false, revision: 1 });
    expect((await f.send("put", url).send({ ...edit, revision: 1, clientRequestId: randomUUID() })).status).toBe(429);
    const cancel = { clientRequestId: randomUUID(), revision: 1 };
    expect(data(await f.send("delete", url).send(cancel), bookingResponse).idempotentReplay).toBe(false);
    expect(data(await f.send("delete", url).send(cancel), bookingResponse).idempotentReplay).toBe(true);
    expect((await week()).items).toEqual([]);
  });

  it("hai lần bấm cùng lúc chỉ tạo một lịch và một xác nhận mới", async () => {
    const input = booking();
    const submit = () => f.send("post", path).send(input);
    const results = await Promise.all([submit(), submit()]);
    expect(results.map(result => result.status).sort()).toEqual([200, 201]);
    expect(results[0].body.data.id).toBe(results[1].body.data.id);
    expect(await TrainingSchedule.countDocuments()).toBe(1);
  });

  it("từ chối đổi và hủy lịch người khác, từ chối đặt khi hết buổi", async () => {
    const { user } = await createTestUser({ email: "booking-other@example.com" });
    const other = await f.signIn(user);
    const input = booking();
    const created = data(await f.send("post", path).send(input), bookingResponse, 201);
    const url = path + "/" + created.id;
    const change = { clientRequestId: randomUUID(), revision: 0 };
    expect((await other("put", url).send({ ...input, ...change })).status).toBe(403);
    expect((await other("delete", url).send(change)).status).toBe(403);
    expect(data(await other("get", path + "/me?dateKey=" + date()), trainingWeekResponse).items).toEqual([]);
    await TrainingSchedule.updateOne({ _id: created.id }, { exerciseType: "Gym", createdByType: "trainer" });
    expect((await f.send("put", url).send({ ...input, ...change })).status).toBe(409);
    await f.endCoaching();
    expect((await f.send("post", path).send(booking())).status).toBe(403);
    expect((await f.send("get", path + "/busy-times?occurrenceDateKey=" + date())).status).toBe(403);
  });
});
