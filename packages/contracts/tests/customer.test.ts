import { describe, expect, it } from "vitest";
import {
  deleteAccountRequest, deletionPreview, notificationParams, notificationQuery,
  notificationPreferencesRequest, todayParams, training, trainingQuery,
} from "../src/index.js";

describe("Đầu vào của khách hàng", () => {
  it("chỉ nhận ngày có thật và mã thông báo hợp lệ", () => {
    expect(todayParams.safeParse({ dateKey: "2028-02-29" }).success).toBe(true);
    for (const dateKey of ["2026-02-29", "2026-2-1", "2026-04-31", "today"]) {
      expect(todayParams.safeParse({ dateKey }).success).toBe(false);
    }
    expect(notificationParams.safeParse({ notificationId: "f".repeat(24) }).success).toBe(true);
    expect(notificationParams.safeParse({ notificationId: "g".repeat(24) }).success).toBe(false);
  });

  it("giới hạn truy vấn, từ chối lọc theo người khác và tham số lặp", () => {
    expect(notificationQuery.safeParse({ status: "unread", limit: "50", page: "1" }).success).toBe(true);
    expect(trainingQuery.safeParse({ limit: "100" }).success).toBe(true);
    for (const invalid of [{ limit: "51" }, { page: "-1" }, { status: "read" }, { page: "1e2" }]) {
      expect(notificationQuery.safeParse(invalid).success).toBe(false);
    }
    for (const invalid of [{ limit: "101" }, { limit: "0" }, { limit: ["2"] }, { userId: "a" }]) {
      expect(trainingQuery.safeParse(invalid).success).toBe(false);
    }
  });

  it("chỉ cho phép cài đặt công khai của khách và bắt buộc phiên bản", () => {
    const flags = { inAppEnabled: true, comments: false, journal: true, weekly: false };
    expect(notificationPreferencesRequest.safeParse(flags).success).toBe(false);
    const input = { ...flags, expectedRevision: 0, checkinEmail: true };
    expect(notificationPreferencesRequest.safeParse(input).success).toBe(true);
    for (const extra of [{ expectedRevision: -1 }, { weekly: "true" }, { emailEligible: true }]) {
      expect(notificationPreferencesRequest.safeParse({ ...input, ...extra }).success).toBe(false);
    }
  });

  it("phải xác nhận rõ cả quyết định xoá và lựa chọn về quyền lợi", () => {
    const body = { confirm: true, acknowledgedLosses: false };
    expect(deleteAccountRequest.safeParse(body).success).toBe(true);
    for (const extra of [{ confirm: false }, { acknowledgedLosses: "false" }, { actorRole: "user" }]) {
      expect(deleteAccountRequest.safeParse({ ...body, ...extra }).success).toBe(false);
    }
    expect(deleteAccountRequest.safeParse({ confirm: true }).success).toBe(false);
  });

  it("không nhận trường nội bộ trong gói tập, lịch sử hoặc bản xem trước", () => {
    const item = { package: "Cơ bản", totalSessions: 12, sessions: 8 };
    const history = { package: "Cơ bản", time: "2026-12-18T01:20:00.000Z", muscle: "Vai", note: "", remainingSessions: 8 };
    const dto = { packages: [item], checkins: [history], total: 1 };
    expect(training.safeParse(dto).success).toBe(true);
    expect(training.safeParse({ ...dto, packages: [{ ...item, price: 100 }] }).success).toBe(false);
    expect(training.safeParse({ ...dto, checkins: [{ ...history, _id: "abc" }] }).success).toBe(false);
    const preview = {
      walletBalance: 0, packages: [{ package: "Cơ bản", sessions: 8 }], fitnessPlus: null,
      deletedGroups: ["Hồ sơ"], retainedGroups: ["Đơn hàng"], requiresRecentLogin: true,
    };
    expect(deletionPreview.safeParse(preview).success).toBe(true);
    expect(deletionPreview.safeParse({ ...preview, packages: [{ ...item, orderId: "abc" }] }).success).toBe(false);
  });
});
