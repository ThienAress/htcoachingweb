import { expect, it } from "vitest";
import { contactRequest, savedPlanReviseRequest } from "../src/index.js";

it("thông tin liên hệ chỉ nhận mục vừa sửa, đúng định dạng và không nhận trường khác", () => {
  for (const value of [
    { name: "Nguyễn Văn A" }, { phone: "" }, { phone: "0912 345 678" }, { phone: "+84912345678" }, { address: "" },
    { address: "12 Lê Lợi, Quận 1", phone: "0912.345.678" },
  ]) expect(contactRequest.safeParse(value).success, JSON.stringify(value)).toBe(true);
  for (const value of [
    {}, { name: "  " }, { name: "a".repeat(81) }, { name: "<b>A</b>" }, { name: "A\nB" }, { phone: "12345" }, { phone: "09123abc45" },
    { phone: "0".repeat(16) }, { address: "a".repeat(201) }, { role: "admin" }, { name: "A", email: "a@b.vn" }, { name: { $ne: "" } },
  ]) expect(contactRequest.safeParse(value).success, JSON.stringify(value)).toBe(false);
});

it("đổi thực đơn giữ luật của lưu mới nhưng không nhận tên", () => {
  const food = { foodId: "a".repeat(24), amountGrams: 100 };
  const meal = { key: "sang", name: "Sáng", type: "breakfast", foods: [food] };
  const value = { requestId: "0b4c1d2e-3f40-4a5b-8c6d-7e8f90a1b2c3", reviewedAt: "2026-12-10T00:00:00.000Z", target: null, meals: [meal] };
  expect(savedPlanReviseRequest.safeParse(value).success).toBe(true);
  expect(savedPlanReviseRequest.safeParse({ ...value, title: "Mới" }).success).toBe(false);
  expect(savedPlanReviseRequest.safeParse({ ...value, meals: [meal, meal] }).success).toBe(false);
});
