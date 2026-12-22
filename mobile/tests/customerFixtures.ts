import type {
  DeletionPreview, NotificationPreferences, Notifications, Today, Training,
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
  return { fetchImpl, session, store };
}
