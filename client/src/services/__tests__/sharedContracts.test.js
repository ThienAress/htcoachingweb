import { afterEach, describe, expect, it, vi } from "vitest";
import api from "../../utils/api";
import { deleteMyAccount } from "../account.service";
import { getMySessions } from "../authSession.service";
import { updateCoachingHabitDefinition } from "../coachingHabit.service";
import { saveDailyJournal } from "../dailyJournal.service";
import {
  getNotificationPreferences, listNotifications, updateNotificationPreferences,
} from "../notification.service";
import { getTodayProgressPromptEligibility } from "../todayDashboard.service";
import { updateMyMealPlanPreferences } from "../user.service";
import { saveWeeklyCheckin } from "../weeklyCheckin.service";
import { weeklyFormSchema } from "../../pages/progress/weeklyCheckinForm";

vi.mock("../../utils/api", () => ({
  default: { get: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

const command = { requestId: "8f530b79-6cb6-48cb-a0fb-4ff8d1864972", expectedRevision: 0 };
const dateKey = "2026-12-14";
const response = (data) => ({ status: 200, headers: {}, data: { success: true, data } });

afterEach(() => vi.resetAllMocks());

describe("Hợp đồng dùng chung trên web", () => {
  it("kiểm tra xác nhận xóa trước khi gửi", async () => {
    await expect(deleteMyAccount("false")).rejects.toThrow();
    expect(api.delete).not.toHaveBeenCalled();
  });

  it("từ chối dữ liệu phiên sai kiểu", async () => {
    api.get.mockResolvedValue(response({ sessions: "invalid" }));
    await expect(getMySessions()).rejects.toThrow();
  });

  it("giữ nguyên phản hồi Axios và lỗi xung đột khi lưu thông báo", async () => {
    const settings = { inAppEnabled: true, comments: true, journal: true, weekly: false };
    const saved = response({
      ...settings, morningHealthEmail: false, checkinEmail: false,
      customerEmailConfigured: false, emailEligible: true, revision: 2,
    });
    api.get.mockResolvedValue(saved);
    expect(await getNotificationPreferences()).toBe(saved);
    const conflict = { response: { status: 409 } };
    api.put.mockRejectedValue(conflict);
    const payload = { ...settings, expectedRevision: 1 };
    await expect(updateNotificationPreferences(payload)).rejects.toBe(conflict);
    expect(api.put).toHaveBeenCalledWith("/notifications/preferences", payload);
    const params = { page: 2, limit: 20, status: "unread" };
    await listNotifications(params);
    expect(api.get).toHaveBeenCalledWith("/notifications", { params });
  });

  it("kiểm tra quyền hiển thị lời nhắc và giữ phản hồi nguyên vẹn", async () => {
    const prompt = response({
      eligible: true, accessMode: "coaching", hasActiveCustomerPlan: true,
      hasCoaching: true, hasSelfAssessmentHistory: false,
    });
    api.get.mockResolvedValueOnce(prompt).mockResolvedValueOnce(response({ eligible: "true" }));
    expect(await getTodayProgressPromptEligibility()).toBe(prompt);
    await expect(getTodayProgressPromptEligibility()).rejects.toThrow();
  });

  it.each([
    { assignment: null },
    { assignment: { savedMealPlanId: "0123456789abcdef01234567" } },
    { entries: [{ entryId: command.requestId, status: "eaten", description: "Bữa sáng" }] },
  ])("giữ định dạng dinh dưỡng riêng của web khi lưu nhật ký", async (nutrition) => {
    const payload = { ...command, patch: { nutrition } };
    await saveDailyJournal(dateKey, payload);
    expect(api.put).toHaveBeenCalledWith("/daily-journals/" + dateKey, payload);
  });

  it("giữ mục tiêu và đơn vị khi HLV sửa thói quen", async () => {
    const payload = {
      requestId: command.requestId, expectedVersion: 1, title: "Đi bộ", category: "movement",
      target: 1000, unit: "bước", schedule: { startDateKey: dateKey, daysOfWeek: [0, 1] },
    };
    await updateCoachingHabitDefinition("abc", payload);
    expect(api.put).toHaveBeenCalledWith("/coaching-habits/abc", payload);
  });

  it("giữ thông báo giới hạn và số đo rỗng khi gửi báo cáo tuần", async () => {
    const invalid = weeklyFormSchema.safeParse({ weightKg: "351" });
    expect(invalid.error.issues[0].message).toBe("Nhập số đo từ 30 đến 350.");
    const body = weeklyFormSchema.parse({ weightKg: "60.5", waistCm: "" });
    expect(body).toMatchObject({ weightKg: 60.5, waistCm: null });
    const payload = { ...command, patch: { body } };
    await saveWeeklyCheckin(dateKey, payload);
    expect(api.put).toHaveBeenCalledWith("/weekly-checkins/" + dateKey, payload);
  });

  it("đọc riêng điều kiện thực đơn từ phản hồi có thêm thông báo", async () => {
    const preferences = {
      allergyStatus: "declared", allergens: ["milk"], otherAllergenText: "", budgetVndPerDay: null,
    };
    const saved = { ...preferences, reviewedAt: "2026-12-15T07:00:00.000Z" };
    api.put.mockResolvedValue({ data: { success: true, data: saved, message: "Đã lưu" } });
    expect(await updateMyMealPlanPreferences(preferences)).toEqual(saved);
    expect(api.put).toHaveBeenCalledWith("/users/me/meal-plan-preferences", preferences);
  });
});
