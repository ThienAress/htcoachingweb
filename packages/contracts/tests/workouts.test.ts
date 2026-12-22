import { describe, expect, it } from "vitest";
import {
  bookingCancelRequest, bookingEditRequest, bookingRequest, exerciseQuery, trainingWeekQuery,
  workoutPlanListResponse, workoutPlanResponse, workoutParams,
  catalogReviewRequest, catalogReviewResponse, exerciseSuggestionRequest, recipeDetailQuery, recipeSourceUrl,
} from "../src/index.js";

const booking = {
  clientRequestId: "7e44c73e-ce45-4455-8320-1b999019fe64", occurrenceDateKey: "2026-12-20",
  startTime: "23:45", endTime: "00:00",
};
describe("Giáo án, thư viện và lịch khách", () => {
  it("kiểm tra đánh giá, lời góp ý và đường dẫn nguồn công thức", () => {
    expect(catalogReviewRequest.parse({ rating: 5, comment: "Hay" })).toEqual({ rating: 5, comment: "Hay" });
    for (const patch of [{ rating: 0 }, { rating: 1.5 }, { rating: 6 }, { comment: "x".repeat(1001) }, { userId: "x" }]) {
      expect(catalogReviewRequest.safeParse({ rating: 3, ...patch }).success).toBe(false);
    }
    expect(catalogReviewResponse.safeParse({ success: true, data: { rating: 3 } }).success).toBe(false);
    expect(exerciseSuggestionRequest.parse({ name: "  Squat " })).toEqual({ name: "Squat" });
    for (const name of [" ", " a ", "x".repeat(161)]) {
      expect(exerciseSuggestionRequest.safeParse({ name }).success).toBe(false);
    }
    expect(recipeDetailQuery.safeParse({ view: "member" }).success).toBe(true);
    expect(recipeSourceUrl.safeParse("https://example.org/pho").success).toBe(true);
    for (const url of ["http://example.org/a", "https://example.org@host.invalid/a", "file:///a"]) {
      expect(recipeSourceUrl.safeParse(url).success).toBe(false);
    }
  });

  it("nhận khung giờ 15 phút và kiểm phiên bản lệnh", () => {
    expect(bookingRequest.safeParse(booking).success).toBe(true);
    for (const extra of [
      { startTime: "09:05" }, { endTime: "24:00" }, { occurrenceDateKey: "2026-02-29" },
      { notes: "a".repeat(201) }, { clientId: "x" }, { clientRequestId: "a" },
    ]) expect(bookingRequest.safeParse({ ...booking, ...extra }).success).toBe(false);
    expect(bookingEditRequest.safeParse(booking).success).toBe(false);
    expect(bookingEditRequest.safeParse({ ...booking, revision: 0 }).success).toBe(true);
    expect(bookingCancelRequest.safeParse({ clientRequestId: booking.clientRequestId, revision: -1 }).success).toBe(false);
    expect(trainingWeekQuery.safeParse({ dateKey: "2028-02-29" }).success).toBe(true);
  });

  it("giới hạn bộ lọc và mã bản ghi", () => {
    expect(exerciseQuery.safeParse({ equipment: "band", limit: "50", technicalDifficultyRating: "unrated" }).success).toBe(true);
    for (const invalid of [{ equipment: "x" }, { muscleGroup: {} }, { limit: "51" }, { page: "0" }]) {
      expect(exerciseQuery.safeParse(invalid).success).toBe(false);
    }
    expect(workoutParams.safeParse({ id: "../" }).success).toBe(false);
  });

  it("chặn nháp và trường nội bộ trong DTO", () => {
    const item = {
      id: "1".repeat(24), title: "Vai", dateKey: "2026-12-20", status: "published",
      trainerName: "HLV", exerciseCount: 0,
    };
    const valid = (row: object) => workoutPlanListResponse.safeParse({
      success: true, data: { items: [row], page: 1, limit: 20, total: 1 },
    }).success;
    expect(valid(item)).toBe(true);
    expect(valid({ ...item, status: "draft" })).toBe(false);
    expect(valid({ ...item, clientEmail: "private" })).toBe(false);
    expect(workoutPlanResponse.safeParse({ success: true, data: {
      ...item, trainerNote: "", overallAssessment: "", sections: [{ name: "Vai", exercises: [], internal: true }],
    } }).success).toBe(false);
  });
});
