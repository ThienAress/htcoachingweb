import { randomUUID } from "node:crypto";
import { member } from "../../../tests/customerFixtures";
import { ok, profile, settings, tokens } from "../../../tests/fixtures";
import { comment, logged, manual, mealDay, thread } from "../../../tests/mealFixtures";
import { ApiError } from "../client";
import type { MealsApi } from "../meals";

const date = mealDay.dateKey;
const id = profile.id;
const root = "/daily-journals/" + date;
const submit = { requestId: randomUUID(), expectedRevision: 2 };
const assignment = { ...submit, savedMealPlanId: id };
const target = { targetType: "daily_journal", targetId: id } as const;
const create = { ...target, requestId: randomUUID(), body: "Cảm ơn ạ!" };
const remove = { requestId: randomUUID(), editKey: "a".repeat(64) };
const edit = { ...remove, body: "Em cảm ơn ạ!" };
const list = { items: [], total: 0, page: 1, limit: 20 };
const device = { platform: "ios", expoPushToken: "ExpoPushToken[" + randomUUID() + "]" } as const;

const cases: [string, string, (api: MealsApi) => Promise<unknown>, object, object?][] = [
  ["GET", root + "/nutrition", api => api.day(date), mealDay],
  ["PUT", root + "/meals/" + logged.entryId, api => api.save(date, logged.entryId, manual), mealDay, manual],
  ["POST", root + "/nutrition/submit", api => api.submit(date, submit), mealDay, submit],
  ["PUT", root + "/nutrition/assignment", api => api.assign(date, assignment), mealDay, assignment],
  ["GET", "/saved-meal-plans?page=1&limit=20", api => api.plans(1), list],
  ["GET", "/foods?page=2&limit=20&search=c%C3%A1", api => api.foods("cá", 2), list],
  ["GET", "/recipes?page=1&limit=20&search=tr%E1%BB%A9ng", api => api.recipes("trứng"), list],
  ["GET", "/coaching-comments/daily_journal/" + id + "?page=1&limit=20", api => api.comments(target), thread],
  ["POST", "/coaching-comments", api => api.comment(create), comment, create],
  ["PATCH", "/coaching-comments/" + id, api => api.editComment(id, edit), comment, edit],
  ["DELETE", "/coaching-comments/" + id, api => api.removeComment(id, remove), comment, remove],
  ["GET", "/meal-photos/" + id + "/url", api => api.link(id), { url: "https://image.invalid", expiresInSeconds: 300 }],
  ["PUT", "/push-devices/current", api => api.register(device), { enabled: true }, device],
  ["DELETE", "/push-devices/current", api => api.unregister(), { enabled: false }],
];

const tests = cases.map(([method, path, run, data, body]) => ({ method, path, run, data, body }));
afterEach(() => jest.restoreAllMocks());

it.each(tests)("$method $path kiểm tra DTO và dùng phiên app", async ({ method, path, run, data, body }) => {
  const { session, fetchImpl } = member();
  await session.restore();
  fetchImpl.mockResolvedValueOnce(ok({ ...data, _id: id })).mockResolvedValueOnce(ok(data));
  await expect(run(session.meals)).rejects.toThrow(ApiError);
  await expect(run(session.meals)).resolves.toEqual(data);
  const [url, options] = fetchImpl.mock.calls.at(-1);
  expect(url).toBe(settings.baseUrl + "/api/v1" + path);
  expect(options.method).toBe(method);
  expect(options.credentials).toBe("omit");
  expect(options.headers.Authorization === "Bearer " + tokens(1).accessToken).toBe(true);
  expect(options.body && JSON.parse(options.body)).toEqual(body);
});

it("gửi multipart đúng khoá và trường photo, từ chối phản hồi thừa dữ liệu", async () => {
  const { session, fetchImpl } = member();
  await session.restore();
  const append = jest.spyOn(FormData.prototype, "append");
  const key = randomUUID();
  fetchImpl.mockResolvedValueOnce(ok({ photoId: id, extra: 1 })).mockResolvedValueOnce(ok({ photoId: id }));
  await expect(session.meals.upload("file:///photo.jpg", key)).rejects.toThrow(ApiError);
  await expect(session.meals.upload("file:///photo.jpg", key)).resolves.toEqual({ photoId: id });
  const [url, options] = fetchImpl.mock.calls.at(-1);
  expect(url).toBe(settings.baseUrl + "/api/v1/meal-photos");
  expect(options.method).toBe("POST");
  expect(options.headers["Idempotency-Key"]).toBe(key);
  expect(options.headers["Content-Type"]).toBeUndefined();
  expect(options.body).toBeInstanceOf(FormData);
  expect(append).toHaveBeenLastCalledWith("photo", { name: "meal.jpg", type: "image/jpeg", uri: "file:///photo.jpg" });
});

it("chặn tham số và dữ liệu sai trước khi gửi", async () => {
  const { session, fetchImpl } = member();
  await session.restore();
  await expect(session.meals.day("2026-02-30")).rejects.toThrow(ApiError);
  await expect(session.meals.save(date, "bad", manual)).rejects.toThrow(ApiError);
  await expect(session.meals.upload("file:///test.jpg", "x")).rejects.toThrow(ApiError);
  await expect(session.meals.link("../x")).rejects.toThrow(ApiError);
  await expect(session.meals.recipes("a".repeat(101))).rejects.toThrow(ApiError);
  await expect(session.meals.editComment(id, { ...edit, body: "" })).rejects.toThrow(ApiError);
  expect(fetchImpl).toHaveBeenCalledTimes(2);
});
