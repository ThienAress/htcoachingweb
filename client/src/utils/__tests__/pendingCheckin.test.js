import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { forgetPendingCheckin, pendingCheckinId } from "../pendingCheckin";

let store;
beforeEach(() => {
  store = new Map();
  vi.useFakeTimers({ now: new Date("2026-12-25T01:00:00.000Z") });
  vi.stubGlobal("localStorage", {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: (key) => store.delete(key),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("tải lại trang sau khi mất trả lời thì gửi lại đúng mã cũ, để máy chủ không trừ thêm buổi", () => {
  const first = pendingCheckinId("goi-1", "2026-12-25");
  expect(pendingCheckinId("goi-1", "2026-12-25")).toBe(first);
  expect(pendingCheckinId("goi-1", "2026-12-26")).not.toBe(first);
  expect(pendingCheckinId("goi-2", "2026-12-25")).not.toBe(first);
});

it("đã biết là lưu xong thì buổi sau trong ngày là buổi mới", () => {
  const first = pendingCheckinId("goi-1", "2026-12-25");
  forgetPendingCheckin(first);
  expect(store.size).toBe(0);
  expect(pendingCheckinId("goi-1", "2026-12-25")).not.toBe(first);
});

it("quá 12 giờ thì bỏ mã cũ, và không lưu gì ngoài mã gói, ngày và mã gửi", () => {
  const first = pendingCheckinId("goi-1", "2026-12-25");
  const [saved] = JSON.parse([...store.values()][0]);
  expect(Object.keys(saved).sort()).toEqual(["at", "day", "id", "orderId"]);
  vi.advanceTimersByTime(12 * 60 * 60 * 1000 + 1);
  expect(pendingCheckinId("goi-1", "2026-12-25")).not.toBe(first);
});

it("trình duyệt chặn lưu trữ hoặc dữ liệu hỏng thì vẫn check-in được", () => {
  store.set("htcoaching.checkin.pending.v1", "{hỏng");
  expect(pendingCheckinId("goi-1", "2026-12-25")).toMatch(/^[0-9a-f-]{36}$/);
  vi.stubGlobal("localStorage", { getItem() { throw new Error("chặn"); }, setItem() { throw new Error("chặn"); } });
  expect(pendingCheckinId("goi-1", "2026-12-25")).toMatch(/^[0-9a-f-]{36}$/);
});
