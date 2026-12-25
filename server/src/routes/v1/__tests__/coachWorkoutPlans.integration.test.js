import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import {
  coachPlanRemovedResponse, coachPlanResponse, coachPlansResponse, commentResponse, commentThreadResponse,
  workoutPlanListResponse, workoutPlanResponse,
} from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import CoachingComment from "../../../models/CoachingComment.js";
import Order from "../../../models/Order.js";
import WorkoutPlan from "../../../models/WorkoutPlan.js";
import { addDaysToDateKey, getVietnamDateKey } from "../../../utils/dateKey.js";
import { customerFixture, data } from "./customerFixture.js";

const f = customerFixture();
const path = "/coach-workout-plans";
const today = getVietnamDateKey();
const exercise = change => ({ name: "Goblet Squat", sets: "4", reps: "10-12", tempo: "2-0-2", duration: "", coachingTips: "Hạ chậm", ...change });
const content = change => ({
  clientId: f.user.id, title: "Chân", dateKey: today, trainerNote: "Mang giày bệt", status: "draft",
  sections: [
    { name: "WARM UP", icon: "🔥", exercises: [exercise({ name: "Jumping Jack", sets: "", reps: "", tempo: "", duration: "5 phút" })] },
    { name: "Phần của tôi", icon: "", exercises: [exercise()] },
  ], ...change,
});
const result = change => ({ setsAssessment: "", repsAssessment: "", tempoAssessment: "", maxWeight: "", failReason: "", ...change });
const assign = (client, trainer) => Order.create({
  userId: client.id, trainerId: trainer.id, name: client.name, email: client.email,
  package: "PT", sessions: 5, totalSessions: 5, status: "approved",
});
let coach, other, asOther;
const create = async change => data(await coach("post", path).send({ clientRequestId: randomUUID(), ...content(change) }), coachPlanResponse, 201);
const listing = async (query = "") => data(await coach("get", path + query), coachPlansResponse);
const code = response => [response.status, response.body.code];

beforeEach(async () => {
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  coach = await f.signIn(f.trainer);
  other = (await createTestUser({ email: "other-coach@example.com", role: "trainer" })).user;
  asOther = await f.signIn(other);
});

it("mọi thao tác đòi Bearer, quyền HLV, cờ bật và từ chối trường thừa", async () => {
  const url = path + "/" + f.user.id;
  const routes = [
    ["get", path], ["post", path], ["get", url], ["put", url], ["delete", url], ["put", url + "/assessment"],
    ["post", url + "/duplicate"], ["get", url + "/comments"], ["post", url + "/comments"],
  ];
  for (const [method, target] of routes) {
    expect((await f.cookie(method, target)).status, target).toBe(401);
    expect(code(await f.send(method, target).send(method === "get" ? undefined : {})), target).toEqual([403, "APP_COACH_CLIENTS_DISABLED"]);
  }
  for (const change of [{ trainerId: other.id }, { status: "completed" }, { sections: [] }, { overallAssessment: "XUẤT SẮC" }]) {
    expect((await coach("post", path).send({ clientRequestId: randomUUID(), ...content(change) })).status).toBe(400);
  }
  expect((await coach("get", path + "/abc")).status).toBe(400);
  expect((await coach("get", path + "?status=draft")).status).toBe(400);
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "false");
  for (const [method, target] of routes) expect((await coach(method, target)).body.code).toBe("APP_COACH_CLIENTS_DISABLED");
  expect(await WorkoutPlan.countDocuments()).toBe(0);
});

it("lưu nháp, sửa rồi gửi: khách chỉ thấy sau khi gửi, bấm lại không tạo thêm hay báo lỗi", async () => {
  const input = { clientRequestId: randomUUID(), ...content() };
  const both = await Promise.all([coach("post", path).send(input), coach("post", path).send(input)]);
  expect(both.map(item => item.status).sort()).toEqual([200, 201]);
  const draft = both[0].body.data;
  expect(draft).toMatchObject({
    client: { id: f.user.id, name: f.user.name }, title: "Chân", dateKey: today, status: "draft", exerciseCount: 2,
    sections: [{ name: "WARM UP", icon: "🔥" }, { name: "Phần của tôi", icon: "" }],
  });
  expect(await WorkoutPlan.countDocuments()).toBe(1);
  expect(await WorkoutPlan.findById(draft.id)).toMatchObject({ clientEmail: f.user.email, clientName: f.user.name });
  expect(data(await f.send("get", "/workout-plans/me"), workoutPlanListResponse).items).toEqual([]);
  expect((await f.send("get", "/workout-plans/" + draft.id)).status).toBe(404);

  const url = path + "/" + draft.id;
  const edit = content({ title: "Chân và mông", dateKey: addDaysToDateKey(today, 1), updatedAt: draft.updatedAt });
  const saved = data(await coach("put", url).send(edit), coachPlanResponse);
  expect(data(await coach("put", url).send(edit), coachPlanResponse).updatedAt).toBe(saved.updatedAt);
  expect(code(await coach("put", url).send({ ...edit, title: "Bản cũ" }))).toEqual([409, "WORKOUT_PLAN_CHANGED"]);

  const send = { ...edit, status: "published", updatedAt: saved.updatedAt };
  expect(code(await coach("put", url).send({ ...send, sections: [{ name: "WARM UP", icon: "", exercises: [] }] }))[0]).toBe(400);
  expect(data(await coach("put", url).send(send), coachPlanResponse).status).toBe("published");
  expect(data(await coach("put", url).send(send), coachPlanResponse).status).toBe("published");
  const seen = data(await f.send("get", "/workout-plans/" + draft.id), workoutPlanResponse);
  expect(seen).toMatchObject({ title: "Chân và mông", trainerNote: "Mang giày bệt", dateKey: addDaysToDateKey(today, 1) });
  const locked = await coach("put", url).send({ ...send, title: "Sửa sau khi gửi" });
  expect(code(locked)).toEqual([409, "WORKOUT_PLAN_LOCKED"]);
  expect(locked.body.message).toContain("đổi trạng thái");
});

it("đánh giá sau tập theo từng bài, hoàn thành thì khóa hẳn", async () => {
  const draft = await create();
  const early = { updatedAt: draft.updatedAt, status: "published", overallAssessment: "", results: [result({ maxWeight: "5" }), result()] };
  expect(code(await coach("put", path + "/" + draft.id + "/assessment").send(early))).toEqual([409, "WORKOUT_PLAN_LOCKED"]);
  const plan = await create({ status: "published" });
  const url = path + "/" + plan.id + "/assessment";
  const input = {
    updatedAt: plan.updatedAt, status: "published", overallAssessment: "CẦN CẢI THIỆN",
    results: [result(), result({ setsAssessment: "pass", repsAssessment: "fail", maxWeight: "24" })],
  };
  expect(code(await coach("put", url).send({ ...input, results: [result()] }))).toEqual([409, "WORKOUT_PLAN_CHANGED"]);
  const saved = data(await coach("put", url).send(input), coachPlanResponse);
  expect(saved.sections[1].exercises[0]).toMatchObject({ name: "Goblet Squat", sets: "4", repsAssessment: "fail", maxWeight: "24" });
  expect(code(await coach("put", url).send({ ...input, overallAssessment: "" }))).toEqual([409, "WORKOUT_PLAN_CHANGED"]);
  const finish = { ...input, status: "completed", updatedAt: saved.updatedAt };
  expect((await coach("put", url).send(finish)).status).toBe(400);
  finish.results = [result(), result({ setsAssessment: "pass", repsAssessment: "fail", maxWeight: "24", failReason: "Mỏi lưng" })];
  expect(data(await coach("put", url).send(finish), coachPlanResponse)).toMatchObject({ status: "completed", overallAssessment: "CẦN CẢI THIỆN" });
  expect(data(await coach("put", url).send(finish), coachPlanResponse).status).toBe("completed");
  expect(code(await coach("put", url).send({ ...finish, overallAssessment: "XUẤT SẮC" }))).toEqual([409, "WORKOUT_PLAN_LOCKED"]);
  const seen = data(await f.send("get", "/workout-plans/" + plan.id), workoutPlanResponse);
  expect(seen).toMatchObject({ status: "completed", overallAssessment: "CẦN CẢI THIỆN" });
  expect(seen.sections[1].exercises[0].failReason).toBe("Mỏi lưng");
});

it("nhân bản bỏ hết kết quả cũ; danh sách tìm theo tên, theo khách và chỉ gồm giáo án của mình", async () => {
  const { user: second } = await createTestUser({ email: "second-client@example.com", name: "Trần Bình" });
  const { user: foreign } = await createTestUser({ email: "foreign-client@example.com" });
  await Promise.all([assign(second, f.trainer), assign(foreign, other)]);
  const plan = await create({ status: "published", title: "Lưng (A+B)" });
  const results = [result(), result({ setsAssessment: "fail", failReason: "Đau vai", maxWeight: "30" })];
  data(await coach("put", path + "/" + plan.id + "/assessment").send({
    updatedAt: plan.updatedAt, status: "completed", overallAssessment: "XUẤT SẮC", results,
  }), coachPlanResponse);
  const copy = { clientRequestId: randomUUID(), dateKey: addDaysToDateKey(today, 7) };
  const copied = data(await coach("post", path + "/" + plan.id + "/duplicate").send(copy), coachPlanResponse, 201);
  expect(copied).toMatchObject({ title: "Lưng (A+B) (Bản sao)", status: "draft", dateKey: copy.dateKey, overallAssessment: "", exerciseCount: 2 });
  expect(copied.sections[1].exercises[0]).toMatchObject({ sets: "4", setsAssessment: "", failReason: "", maxWeight: "" });
  expect(data(await coach("post", path + "/" + plan.id + "/duplicate").send(copy), coachPlanResponse).id).toBe(copied.id);

  await create({ clientId: second.id, title: "Ngực" });
  await WorkoutPlan.create({
    trainerId: f.trainer.id, clientName: f.user.name, clientEmail: f.user.email, title: "Bản cũ", planDate: new Date("2026-01-05"),
  });
  data(await asOther("post", path).send({ clientRequestId: randomUUID(), ...content({ clientId: foreign.id }) }), coachPlanResponse, 201);
  expect((await listing()).total).toBe(4);
  expect((await listing("?limit=1&page=2"))).toMatchObject({ page: 2, limit: 1, total: 4, items: [expect.anything()] });
  const titles = async query => (await listing(query)).items.map(item => item.title);
  expect(await titles("?search=" + encodeURIComponent("(a+b)"))).toEqual(["Lưng (A+B) (Bản sao)", "Lưng (A+B)"]);
  expect(await titles("?search=" + encodeURIComponent("ngực"))).toEqual(["Ngực"]);
  expect(await titles("?search=" + encodeURIComponent("trần"))).toEqual([]);
  expect(await titles("?clientId=" + f.user.id)).toEqual(["Lưng (A+B) (Bản sao)", "Lưng (A+B)", "Bản cũ"]);
  expect(await titles("?search=.*")).toEqual([]);
});

it("không đụng được giáo án và khách của HLV khác, chính mình hoặc khách đã hết buổi", async () => {
  const { user: foreign } = await createTestUser({ email: "foreign-client@example.com" });
  await assign(foreign, other);
  const plan = data(await asOther("post", path).send({
    clientRequestId: randomUUID(), ...content({ clientId: foreign.id, status: "published" }),
  }), coachPlanResponse, 201);
  for (const id of [plan.id, f.user.id]) {
    const url = path + "/" + id;
    const calls = [
      ["get", url], ["delete", url], ["put", url, { ...content(), updatedAt: plan.updatedAt }],
      ["put", url + "/assessment", { updatedAt: plan.updatedAt, status: "published", overallAssessment: "", results: [result(), result()] }],
      ["post", url + "/duplicate", { clientRequestId: randomUUID(), dateKey: today }],
      ["get", url + "/comments"], ["post", url + "/comments", { requestId: randomUUID(), body: "Chào" }],
    ];
    for (const [method, target, body] of calls) {
      expect(code(await coach(method, target).send(body)), method + target).toEqual([404, "WORKOUT_PLAN_NOT_FOUND"]);
    }
  }
  const mine = await create({ status: "published" });
  const draft = await create();
  for (const clientId of [foreign.id, f.trainer.id, f.trainer.id.toUpperCase(), "f".repeat(24)]) {
    expect(code(await coach("post", path).send({ clientRequestId: randomUUID(), ...content({ clientId }) }))).toEqual([404, "COACH_CLIENT_UNAVAILABLE"]);
    const move = { ...content({ clientId }), updatedAt: draft.updatedAt };
    expect(code(await coach("put", path + "/" + draft.id).send(move))).toEqual([404, "COACH_CLIENT_UNAVAILABLE"]);
  }
  await f.endCoaching();
  const publish = { ...content({ status: "published" }), updatedAt: draft.updatedAt };
  expect(code(await coach("put", path + "/" + draft.id).send(publish))).toEqual([404, "COACH_CLIENT_UNAVAILABLE"]);
  expect(code(await coach("post", path + "/" + mine.id + "/duplicate").send({ clientRequestId: randomUUID(), dateKey: today })))
    .toEqual([404, "COACH_CLIENT_UNAVAILABLE"]);
  // Như web: khách hết buổi thì HLV vẫn xem và chấm được giáo án mình đã gửi.
  expect(data(await coach("get", path + "/" + mine.id), coachPlanResponse).status).toBe("published");
});

it("trao đổi với khách trên giáo án rồi xóa cả giáo án lẫn trao đổi; sửa nháp giữ kết quả đã chấm trên web", async () => {
  const plan = await create({ status: "published" });
  const url = path + "/" + plan.id;
  const message = { requestId: randomUUID(), body: "Nhớ khởi động kỹ" };
  data(await coach("post", url + "/comments").send(message), commentResponse, 201);
  data(await coach("post", url + "/comments").send(message), commentResponse);
  const thread = data(await coach("get", url + "/comments"), commentThreadResponse);
  expect(thread).toMatchObject({ canComment: true, items: [{ body: message.body, isMine: true, actorRole: "trainer" }] });
  const seen = data(await f.send("get", "/coaching-comments/workout_plan/" + plan.id), commentThreadResponse);
  expect(seen.items).toMatchObject([{ body: message.body, isMine: false }]);
  expect(data(await coach("delete", url), coachPlanRemovedResponse)).toEqual({ id: plan.id });
  expect(code(await coach("delete", url))).toEqual([404, "WORKOUT_PLAN_NOT_FOUND"]);
  expect(await CoachingComment.countDocuments()).toBe(0);
  expect((await f.send("get", "/workout-plans/" + plan.id)).status).toBe(404);

  const draft = await create();
  await WorkoutPlan.updateOne({ _id: draft.id }, { $set: { "sections.1.exercises.0.maxWeight": "40" } }, { timestamps: false });
  const [warmUp, main] = content().sections;
  const sections = [warmUp, { ...main, exercises: [exercise({ name: "Leg Press" }), exercise({ sets: "5" })] }];
  const saved = data(await coach("put", path + "/" + draft.id).send({ ...content({ sections }), updatedAt: draft.updatedAt }), coachPlanResponse);
  expect(saved.sections[1].exercises.map(item => [item.name, item.sets, item.maxWeight])).toEqual([["Leg Press", "4", ""], ["Goblet Squat", "5", "40"]]);
});

it("giữ đúng kết quả khi xóa bài khởi động cùng tên với bài chính", async () => {
  const warmUp = { name: "Khởi động", icon: "", exercises: [exercise({ sets: "1", reps: "15" })] };
  const main = { name: "Bài chính", icon: "", exercises: [exercise({ sets: "4", reps: "6" })] };
  const original = await create({ sections: [warmUp, main] });
  await WorkoutPlan.updateOne({ _id: original.id }, { $set: {
    "sections.0.exercises.0.maxWeight": "5", "sections.1.exercises.0.maxWeight": "40",
  } });
  const url = path + "/" + original.id;
  const loaded = data(await coach("get", url), coachPlanResponse);
  const before = loaded.sections.map(section => section.exercises[0].maxWeight);
  expect(before).toEqual(["5", "40"]);
  const edit = content({ sections: [main], updatedAt: loaded.updatedAt });
  const saved = data(await coach("put", url).send(edit), coachPlanResponse);
  const final = await WorkoutPlan.findById(original.id).lean();
  expect(saved.sections[0].exercises[0].maxWeight).toBe("40");
});

it("bài trùng tên: đổi thứ tự hoặc sửa một bài thì mỗi bài vẫn giữ đúng kết quả của mình, không rõ thì không đoán", async () => {
  const light = exercise({ sets: "1", reps: "15" });
  const heavy = exercise({ sets: "4", reps: "6" });
  const section = exercises => ({ name: "Bài chính", icon: "", exercises });
  const original = await create({ sections: [section([light, heavy])] });
  await WorkoutPlan.updateOne({ _id: original.id }, { $set: {
    "sections.0.exercises.0.maxWeight": "5", "sections.0.exercises.1.maxWeight": "40",
  } });
  const url = path + "/" + original.id;
  let { updatedAt } = data(await coach("get", url), coachPlanResponse);
  const save = async exercises => coach("put", url).send(content({ sections: [section(exercises)], updatedAt }));
  const weights = plan => plan.sections[0].exercises.map(item => item.maxWeight);

  const unclear = await save([exercise({ sets: "2", reps: "12" }), exercise({ sets: "5", reps: "5" })]);
  expect(code(unclear)).toEqual([409, "WORKOUT_PLAN_RESULT_UNCLEAR"]);
  expect(unclear.body.message).toContain("sửa từng bài một");
  expect((await WorkoutPlan.findById(original.id).lean()).sections[0].exercises.map(item => item.maxWeight)).toEqual(["5", "40"]);

  let saved = data(await save([heavy, light]), coachPlanResponse);
  expect(weights(saved)).toEqual(["40", "5"]);
  ({ updatedAt } = saved);
  saved = data(await save([exercise({ sets: "5", reps: "5" }), light]), coachPlanResponse);
  expect(weights(saved)).toEqual(["40", "5"]);
});
