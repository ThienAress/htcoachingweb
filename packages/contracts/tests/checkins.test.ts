import { expect, it } from "vitest";

import {
  checkinCreateRequest, checkinCreateResponse, checkinHistoryQuery, checkinOptionsQuery,
  checkinOptionsResponse, checkinUpdateRequest, coachCapabilitiesResponse,
} from "../src/index.js";

const id = "1234567890ab1234567890ab";
const request = {
  orderId: id, clientRequestId: "f8b1e415-6c4d-4552-82a3-0535d5323a3f",
  time: "2026-12-19T12:00:00+07:00", muscle: "Ngực, Vai", note: "Tập nhẹ",
};

it("tạo cần đúng mã yêu cầu UUID v4 và không nhận danh tính, số buổi từ app", () => {
  expect(checkinCreateRequest.parse(request)).toEqual(request);
  for (const fields of [
    { clientRequestId: undefined }, { clientRequestId: id }, { orderId: "abc" },
    { muscle: " " }, { muscle: "a".repeat(201) }, { note: "x".repeat(2001) },
    { time: "2026-02-30T00:00Z" }, { role: "admin" }, { remainingSessions: 20 },
  ]) {
    expect(checkinCreateRequest.safeParse({ ...request, ...fields }).success).toBe(false);
  }
});

it("sửa cho phép xóa ghi chú, cấm chuyển gói, thay khóa chống trùng và dữ liệu rỗng", () => {
  expect(checkinUpdateRequest.parse({ note: "" })).toEqual({ note: "" });
  expect(checkinUpdateRequest.parse({ muscle: "Boxing" })).toEqual({ muscle: "Boxing" });
  for (const fields of [{}, request, { orderId: id }, { muscle: " " }, { time: "khác" }]) {
    expect(checkinUpdateRequest.safeParse(fields).success).toBe(false);
  }
});

it("giới hạn danh sách, lọc theo cặp tháng và năm, từ chối truy vấn ngoài hợp đồng", () => {
  expect(checkinOptionsQuery.safeParse({ limit: "50", search: "An" }).success).toBe(true);
  expect(checkinOptionsQuery.safeParse({ limit: "51" }).success).toBe(false);
  expect(checkinHistoryQuery.safeParse({ limit: "100", page: "1", month: "12", year: "2026" }).success).toBe(true);
  for (const query of [
    { limit: "101" }, { page: "0" }, { search: "x".repeat(51) }, { month: "2" }, { year: "2026" },
    { month: "13", year: "2026" }, { trainerId: id }, { search: { $ne: "" } },
  ]) {
    expect(checkinHistoryQuery.safeParse(query).success).toBe(false);
  }
});

it("chỉ chấp nhận đúng các trường công khai của gói, quyền và buổi tập", () => {
  const envelope = (data: unknown) => ({ success: true, data });
  const options = { id, name: "An", package: "PT", sessions: 1 };
  expect(checkinOptionsResponse.safeParse(envelope([options])).success).toBe(true);
  for (const field of ["email", "phone", "trainerId", "userId", "_id", "__v"]) {
    expect(checkinOptionsResponse.safeParse(envelope([{ ...options, [field]: id }])).success).toBe(false);
  }
  const checkin = { id, name: "An", package: "PT", time: "2026-12-19T05:00:00Z",
    muscle: "Ngực", note: "", remainingSessions: 0 };
  expect(checkinCreateResponse.safeParse(envelope({ checkin, idempotentReplay: false })).success).toBe(true);
  expect(checkinCreateResponse.safeParse(envelope({
    checkin: { ...checkin, clientRequestId: request.clientRequestId }, idempotentReplay: true,
  })).success).toBe(false);
  const rights = { coachMode: true, checkinEnabled: true, canDelete: false, customerMode: true };
  expect(coachCapabilitiesResponse.safeParse(envelope(rights)).success).toBe(true);
  expect(coachCapabilitiesResponse.safeParse(envelope({ ...rights, role: "trainer" })).success).toBe(false);
});
