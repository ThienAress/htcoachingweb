import type {
  DeletionPreview, NotificationPreferences, Notifications, Packages, Today, Training,
} from "@htcoaching/contracts";
import { createClient } from "../src/api/client";
import { Session } from "../src/auth/session";
import { ok, profile, settings, tokens } from "./fixtures";

export const today: Today = {
  dateKey: "2026-12-18",
  timeZone: "Asia/Ho_Chi_Minh",
  eligibility: { status: "active" },
  accessMode: "coaching",
  capabilities: { canViewSources: true },
  summary: {
    completionPercent: 75, dayStatus: "in_progress",
    moduleProgress: { training: { percent: 50 }, nutrition: { percent: null }, journal: { percent: 100 } },
  },
  nextSchedule: { exerciseType: "Deadlift", startTime: "09:00", endTime: "10:00", notes: "Tại phòng tập" },
  partialErrors: [],
};

export const training: Training = {
  packages: [{ package: "Cơ bản", totalSessions: 12, sessions: 8 }],
  checkins: [{
    package: "Cơ bản", time: "2026-12-17T18:30:00.000Z", note: "Khởi động",
    muscle: "Vai", remainingSessions: 8,
  }],
  total: 1,
};

const plan = { billingCycle: "month", state: "active", endAt: "2027-01-18T03:00:00.000Z" } as const;
export const packages: Packages = {
  training: [
    { id: "1".repeat(24), name: "Online 3 tháng", coachName: null, state: "pending", sessions: null, totalSessions: null,
      createdAt: "2026-12-23T18:00:00.000Z", endAt: null },
    { id: "2".repeat(24), name: "Cá nhân 12 buổi", coachName: "Hoàng Nam", state: "active", sessions: 8, totalSessions: 12,
      createdAt: "2026-11-02T03:00:00.000Z", endAt: null },
    { id: "3".repeat(24), name: "Cá nhân 8 buổi", coachName: "Hoàng Nam", state: "finished", sessions: 0, totalSessions: 8,
      createdAt: "2026-08-02T03:00:00.000Z", endAt: "2026-10-02T11:00:00.000Z" },
  ],
  fitness: [
    { ...plan, id: "4".repeat(24), name: "Tăng tốc" },
    { ...plan, id: "5".repeat(24), name: "Nền tảng", state: "expired", endAt: "2026-12-18T03:00:00.000Z" },
  ],
  coach: [
    { ...plan, id: "6".repeat(24), name: "Chuyên nghiệp", billingCycle: "year", endAt: "2027-08-20T03:00:00.000Z", maxClients: 20, f1: true },
    { ...plan, id: "7".repeat(24), name: "Tiêu chuẩn", state: "replaced", endAt: "2026-08-20T03:00:00.000Z", maxClients: 5, f1: false },
  ],
};

export const item = {
  id: "d".repeat(24), title: "Nhật ký ngày", missingFields: ["stress", "unknown"],
  readAt: null, createdAt: "2026-12-18T07:00:00.000Z",
};
export const inbox: Notifications = {
  items: [item], unreadCount: 1, pagination: { total: 1, page: 1, limit: 20 },
};
export const preferences: NotificationPreferences = {
  inAppEnabled: true, journal: true, weekly: true, comments: false,
  checkinEmail: false, morningHealthEmail: false, customerEmailConfigured: false,
  emailEligible: true, revision: 3,
};
export const preview: DeletionPreview = {
  walletBalance: 75000,
  packages: [{ package: "Nâng cao", sessions: 6 }],
  fitnessPlus: { planTitle: "Gói năm", endDate: "2027-04-12T18:00:00.000Z" },
  deletedGroups: ["Hồ sơ cá nhân"],
  retainedGroups: ["Chứng từ thanh toán"],
  requiresRecentLogin: false,
};

export function member(device?: import("../src/device").MobileDevice) {
  const fetchImpl = jest.fn().mockResolvedValueOnce(ok(tokens(1))).mockResolvedValueOnce(ok(profile));
  const store = {
    read: jest.fn(async () => "r0"),
    save: jest.fn(async (): Promise<void> => undefined),
    clear: jest.fn(async (): Promise<void> => undefined),
  };
  const session = new Session(createClient({ ...settings, fetchImpl }), store, () => "foreground", device);
  jest.spyOn(session.checkins, "capabilities").mockResolvedValue({
    coachMode: false, customerMode: true, canDelete: false, checkinEnabled: false,
  });
  jest.spyOn(session.contracts, "list").mockResolvedValue([]);
  return { fetchImpl, session, store };
}
