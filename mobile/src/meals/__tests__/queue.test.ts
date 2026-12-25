import { randomUUID } from "node:crypto";
import type { MealDay, MealRequest } from "@htcoaching/contracts";
import { logged, manual, mealDay } from "../../../tests/mealFixtures";
import { pending, profile } from "../../../tests/fixtures";
import { ApiError } from "../../api/client";
import { MealQueue } from "../queue";
import { createStorage, type Job } from "../storage";

// Chạy cùng câu SQL với điện thoại, mỗi ca dùng cơ sở dữ liệu riêng trong bộ nhớ.
const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
const date = mealDay.dateKey;
const owner = profile.id;
const source = "file:///picked.jpg";
const draft = { dateKey: date, label: "Bữa trưa", body: manual, source };
const id = logged.photoId!;
const photo = { photoId: id };
const saved = (entryId: string, body: MealRequest): MealDay => ({
  ...mealDay, entries: [{ ...logged, entryId, photoId: body.photoId ?? undefined }],
});
const resources: (() => void)[] = [];
afterEach(() => {
  for (const close of resources.splice(0)) close();
  jest.useRealTimers();
});

function setup() {
  const db = new DatabaseSync(":memory:");
  const files = new Set<string>();
  const events: string[] = [];
  const api = {
    day: jest.fn(async () => mealDay),
    upload: jest.fn(async (_uri: string, _key: string) => {
      events.push("upload");
      return photo;
    }),
    save: jest.fn(async (_date: string, entryId: string, body: MealRequest) => {
      events.push("save");
      return saved(entryId, body);
    }),
    submit: jest.fn(async () => {
      events.push("submit");
      return { ...mealDay, submittedAt: "2026-12-18T09:00:00.000Z" };
    }),
  };
  const store = createStorage({
    execSync: sql => db.exec(sql),
    getAllSync: sql => db.prepare(sql).all() as { payload: string }[],
    runSync: (sql, ...params) => db.prepare(sql).run(...params),
  }, {
    copy: (uri, key) => {
      expect(uri).toBe(source);
      files.add(key);
    },
    uri: key => "file:///documents/" + key + ".jpg",
    prune: keys => { for (const key of files) if (!keys.has(key)) files.delete(key); },
  });
  const restart = (as = owner) => {
    const queue = new MealQueue(store, randomUUID);
    queue.connect(as, api);
    resources.push(() => queue.pause());
    return queue;
  };
  const queue = restart();
  resources.push(() => db.close());
  return { files, api, events, restart, queue, store };
}

it("xếp hàng bền vững trước khi gửi, không gửi song song và chờ đủ ảnh trước khi nộp", async () => {
  const { queue, api, files, events } = setup();
  const first = queue.enqueue(draft);
  const second = queue.enqueue({ ...draft, source: undefined });
  queue.submit(date);
  expect(first.id).not.toBe(second.id);
  expect(first.ownerUserId).toBe(owner);
  expect(files.has(first.clientKey!)).toBe(true);
  expect(api.save).not.toHaveBeenCalled();
  await Promise.all([queue.online(true), queue.flush(), queue.flush()]);
  expect(events).toEqual(["upload", "save", "save", "submit"]);
  expect(api.save).toHaveBeenNthCalledWith(1, date, first.id, { ...manual, photoId: id });
  expect(api.submit).toHaveBeenCalledWith(date, { requestId: expect.any(String), expectedRevision: 4 });
  expect(files.size).toBe(0);
  expect(queue.snapshot()).toHaveLength(0);
});

it("mất phản hồi lúc tải và lúc lưu, dùng lại đúng hai UUID qua khởi động lại", async () => {
  const { queue, api, files, restart } = setup();
  const job = queue.enqueue(draft);
  api.upload.mockRejectedValueOnce(new ApiError());
  await queue.online(true);
  expect(queue.snapshot()[0]?.attempts).toBe(1);
  queue.pause();
  const resumed = restart();
  api.save.mockRejectedValueOnce(new ApiError());
  await resumed.online(true);
  expect(files.size).toBe(1);
  expect(api.upload.mock.calls.map(([, key]) => key)).toEqual([job.clientKey, job.clientKey]);
  resumed.pause();
  await restart().online(true);
  expect(api.save.mock.calls.map(([, entry]) => entry)).toEqual([job.id, job.id]);
  expect(api.upload).toHaveBeenCalledTimes(2);
  expect(files.size).toBe(0);
});

it("mở lại sau khi tắt giữa chừng, gửi lại yêu cầu nộp cùng phiên bản", async () => {
  const { queue, api, store, restart } = setup();
  const job = queue.enqueue(draft);
  store.put({ ...job, state: "sending" });
  queue.submit(date);
  queue.pause();
  api.submit.mockRejectedValueOnce(new ApiError());
  const resumed = restart();
  await resumed.online(true);
  resumed.pause();
  await restart().online(true);
  expect(api.save).toHaveBeenCalledTimes(1);
  expect(api.submit).toHaveBeenCalledTimes(2);
  expect(api.submit.mock.calls[0]).toEqual(api.submit.mock.calls[1]);
  expect(api.day).toHaveBeenCalledTimes(1);
});

it.each([400, 404, 409])("lỗi %i giữ tệp, chặn nộp và cho sửa ngay tại mục cũ", async status => {
  const { queue, api, files, events } = setup();
  const job = queue.enqueue(draft);
  queue.submit(date);
  api.save.mockRejectedValueOnce(new ApiError("Vui lòng kiểm tra bữa.", status));
  await queue.online(true);
  expect(queue.snapshot()[0]).toMatchObject({ state: "failed", message: "Vui lòng kiểm tra bữa." });
  expect(api.submit).not.toHaveBeenCalled();
  expect(files.size).toBe(1);
  queue.enqueue({ ...draft, source: undefined, entryId: job.id, keepPhoto: true, body: { ...manual, note: "Đã sửa" } });
  await queue.flush();
  expect(events).toEqual(["upload", "save", "submit"]);
  expect(api.save.mock.calls[1]?.[1]).toBe(job.id);
  expect(files.size).toBe(0);
});

it("chỉ xóa sau khi máy chủ xác nhận đúng ảnh, bỏ bữa cũng huỷ nộp đang chờ", async () => {
  const { queue, api, files } = setup();
  const job = queue.enqueue(draft);
  queue.submit(date);
  api.save.mockResolvedValueOnce({ ...mealDay, entries: [{ ...logged, entryId: job.id, photoId: undefined }] });
  await queue.online(true);
  expect(files.size).toBe(1);
  queue.discard(job.id);
  expect(queue.snapshot()).toHaveLength(0);
  expect(files.size).toBe(0);
  expect(api.submit).not.toHaveBeenCalled();
});

it("401 đợi đăng nhập lại đúng tài khoản và giữ dữ liệu", async () => {
  const { queue, api, files } = setup();
  queue.enqueue(draft);
  queue.enqueue({ ...draft, source: undefined });
  api.upload.mockRejectedValueOnce(new ApiError("Đăng nhập lại", 401));
  await queue.online(true);
  await queue.flush();
  expect(queue.snapshot()).toHaveLength(2);
  expect(api.save).not.toHaveBeenCalled();
  expect(files.size).toBe(1);
  queue.connect(owner, api);
  await queue.online(true);
  expect(api.save).toHaveBeenCalledTimes(2);
  expect(files.size).toBe(0);
});

it("đổi chủ trong lúc tải ảnh ngăn PUT bằng phiên mới, đăng xuất xóa sạch cả kho", async () => {
  const { queue, api, files, restart } = setup();
  const upload = pending<typeof photo>();
  api.upload.mockImplementationOnce(() => upload.promise);
  queue.enqueue(draft);
  const sending = queue.online(true);
  expect(queue.snapshot()[0]?.state).toBe("sending");
  queue.connect("b".repeat(24), api);
  upload.resolve(photo);
  await sending;
  expect(api.save).not.toHaveBeenCalled();
  expect(files.size).toBe(0);
  expect(queue.snapshot()).toEqual([]);
  queue.enqueue(draft);
  queue.erase();
  expect(files.size).toBe(0);
  expect(restart("b".repeat(24)).snapshot()).toHaveLength(0);
});

it("thử lại theo thời gian tăng dần, dừng khi đủ lượt và cho thử lại thủ công", async () => {
  jest.useFakeTimers();
  const { queue, api } = setup();
  const job = queue.enqueue(draft);
  api.upload.mockRejectedValue(new ApiError());
  await queue.online(true);
  const delay = () => (queue.snapshot()[0] as Job).nextAt - Date.now();
  const first = delay();
  expect(first).toBeGreaterThan(0);
  await jest.advanceTimersByTimeAsync(first);
  expect(delay()).toBeGreaterThan(first);
  await jest.advanceTimersByTimeAsync(900000);
  expect(queue.snapshot()[0]).toMatchObject({ state: "failed", message: "Chưa gửi được, thử lại" });
  api.upload.mockResolvedValue(photo);
  await queue.retry(job.id);
  expect(queue.snapshot()).toHaveLength(0);
});

it("ảnh chờ đã được dọn trên máy chủ được tải lại từ cùng tệp và khoá khi thử lại", async () => {
  const { queue, api, files } = setup();
  const job = queue.enqueue(draft);
  api.save.mockRejectedValueOnce(new ApiError("Ảnh đã bị xóa", 404, "MEAL_PHOTO_NOT_FOUND"));
  await queue.online(true);
  expect(files.size).toBe(1);
  const newer = "e".repeat(24);
  api.upload.mockResolvedValueOnce({ photoId: newer });
  await queue.retry(job.id);
  expect(api.upload.mock.calls[0]).toEqual(api.upload.mock.calls[1]);
  expect(api.save.mock.calls[1]?.[2]?.photoId).toBe(newer);
  expect(files.size).toBe(0);
});

it("cập nhật phiên bản trước khi khách chủ động thử nộp lại sau xung đột", async () => {
  const { queue, api } = setup();
  queue.submit(date);
  api.submit.mockRejectedValueOnce(new ApiError("Cần tải lại.", 409, "STALE_REVISION"));
  await queue.online(true);
  const job = queue.snapshot()[0]!;
  expect(job.state).toBe("failed");
  api.day.mockResolvedValueOnce({ ...mealDay, revision: 8 });
  await queue.retry(job.id);
  expect(api.submit).toHaveBeenLastCalledWith(date, { requestId: job.id, expectedRevision: 8 });
  expect(queue.snapshot()).toHaveLength(0);
});
