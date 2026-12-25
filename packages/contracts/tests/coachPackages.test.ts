import { describe, expect, it } from "vitest";
import { coachPackageEditRequest, coachPackageRequest, coachPackageResponse, coachPackagesResponse } from "../src/index.js";

const contact = { name: "Phạm Thu Trang", phone: "0912345678", gym: "Waystation Dân chủ", schedule: "Thứ 2, 4, 6 lúc 18:00", note: "" };
const input = { ...contact, email: " ThuTrang.Mau@Gmail.com ", package: "Nâng Cao(1-1)", sessions: 12 };
const updatedAt = "2026-12-24T10:00:00.000Z";

describe("Gói tập HLV tạo cho khách", () => {
  it("chuẩn hóa email, cho bỏ trống số điện thoại và ghi chú", () => {
    expect(coachPackageRequest.parse({ ...input, phone: "" })).toMatchObject({ email: "thutrang.mau@gmail.com", phone: "", note: "" });
    for (const phone of ["0912345678", "+84912345678", "84912345678"]) expect(coachPackageRequest.safeParse({ ...input, phone }).success).toBe(true);
  });

  it("từ chối giá trị ngoài khoảng và trường HLV không được đặt", () => {
    for (const change of [
      { name: " " }, { email: "trang" }, { phone: "123" }, { phone: "0212345678" }, { package: "Gói lạ" }, { sessions: 0 }, { sessions: 10001 },
      { sessions: 1.5 }, { sessions: "12" }, { gym: "" }, { schedule: "" }, { note: "a".repeat(2001) },
      { status: "approved" }, { trainerId: "a".repeat(24) }, { userId: "a".repeat(24) }, { totalSessions: 12 }, { originBookingId: "a".repeat(24) },
    ]) expect(coachPackageRequest.safeParse({ ...input, ...change }).success, JSON.stringify(change)).toBe(false);
  });

  it("sửa cần bản đang xem, nhận đủ các ô hoặc chỉ phần liên hệ", () => {
    expect(coachPackageEditRequest.safeParse(contact).success).toBe(false);
    expect(coachPackageEditRequest.safeParse({ ...contact, updatedAt }).success).toBe(true);
    expect(coachPackageEditRequest.safeParse({ ...input, updatedAt }).success).toBe(true);
    expect(coachPackageEditRequest.safeParse({ ...contact, sessions: 50, updatedAt }).success).toBe(false);
    expect(coachPackageEditRequest.safeParse({ ...input, status: "approved", updatedAt }).success).toBe(false);
  });

  it("danh sách không mang thông tin liên hệ, chi tiết thì có", () => {
    const item = {
      id: "a".repeat(24), name: "Trang", package: "PT", state: "pending", sessions: 12, totalSessions: 12, createdAt: updatedAt, endAt: null,
    };
    expect(coachPackagesResponse.safeParse({ success: true, data: [item] }).success).toBe(true);
    expect(coachPackagesResponse.safeParse({ success: true, data: [{ ...item, email: "a@b.vn" }] }).success).toBe(false);
    const { name: _name, ...rest } = contact;
    expect(coachPackageResponse.safeParse({ success: true, data: { ...item, ...rest, email: "a@b.vn", client: null, updatedAt } }).success).toBe(true);
  });
});
