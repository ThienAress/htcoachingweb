import rateLimit from "express-rate-limit";

const limitMessage = (message, v1Message = message) => (req) =>
  /^\/api\/v1(?:\/|$)/i.test(req.originalUrl)
    ? { success: false, code: "RATE_LIMITED", message: v1Message }
    : { success: false, message };

export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: limitMessage("Quá nhiều yêu cầu, vui lòng thử lại sau 15 phút"),
  standardHeaders: true,
  legacyHeaders: false,
});

// An anonymous visitor has no refresh cookie, so a refresh attempt without one
// cannot be guessed against and must not use up the login attempt budget.
export const isAnonymousRefreshAttempt = (req) =>
  (!req.baseUrl || req.baseUrl.toLowerCase() === "/api/auth") &&
  req.path === "/refresh" && !req.cookies?.refreshToken;

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  skipSuccessfulRequests: true,
  skip: isAnonymousRefreshAttempt,
  message: limitMessage("Quá nhiều lần thử, vui lòng thử lại sau 15 phút"),
});

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  message: limitMessage("Quá nhiều yêu cầu, vui lòng thử lại sau"),
});

export const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  skipSuccessfulRequests: false,
  message: {
    success: false,
    message: "Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau 15 phút.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

export const bookingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 phút
  max: 5, // tối đa 5 lần đăng ký / IP
  message: {
    success: false,
    message: "Bạn đã gửi quá nhiều đăng ký. Vui lòng thử lại sau 15 phút.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

export const exerciseSuggestionLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 giờ
  max: 5, // tối đa 5 góp ý
  message: limitMessage("Bạn đã gửi quá nhiều góp ý. Vui lòng thử lại sau 1 giờ."),
  standardHeaders: true,
  legacyHeaders: false,
});

export const f1GenerationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Đã đạt giới hạn tạo artifact F1. Vui lòng thử lại sau.",
  },
});

export const scheduleMutationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: limitMessage(
    "Quá nhiều thay đổi lịch tập. Vui lòng thử lại sau.",
    "Bạn đã thay đổi lịch tập nhiều lần. Vui lòng thử lại sau.",
  ),
});

export const todayDashboardReadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: limitMessage(
    "Quá nhiều yêu cầu tải Today Dashboard. Vui lòng thử lại sau.",
    "Bạn đã tải kế hoạch nhiều lần. Vui lòng thử lại sau.",
  ),
});

export const createV1UserLimiter = (max, windowMs, message) => rateLimit({
  windowMs, max, standardHeaders: true, legacyHeaders: false,
  keyGenerator: req => String(req.user.id),
  message: { success: false, code: "RATE_LIMITED", message },
});

const v1WindowMs = 15 * 60 * 1000;

export const v1IpLimiter = rateLimit({
  windowMs: v1WindowMs,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: limitMessage("Bạn đã gửi nhiều yêu cầu. Vui lòng thử lại sau 15 phút."),
});

export const v1ReadLimiter = createV1UserLimiter(
  120, v1WindowMs, "Bạn đã tải dữ liệu nhiều lần. Vui lòng thử lại sau 15 phút.",
);

export const v1WriteLimiter = createV1UserLimiter(
  50, v1WindowMs, "Bạn đã gửi nhiều thay đổi. Vui lòng thử lại sau 15 phút.",
);

export const orderMutationLimiter = createV1UserLimiter(
  30, 60 * 60 * 1000, "Bạn đã thêm hoặc sửa gói tập nhiều lần. Vui lòng thử lại sau một giờ.",
);

/** Soạn xong một hợp đồng cần khoảng 6 lần gửi, nên 60 lần đủ cho cả buổi làm việc. */
export const contractMutationLimiter = createV1UserLimiter(
  60, 60 * 60 * 1000, "Bạn đã thao tác hợp đồng nhiều lần. Vui lòng thử lại sau một giờ.",
);

export const deletionPreviewLimiter = createV1UserLimiter(
  20, 15 * 60 * 1000, "Bạn đã xem trước nhiều lần. Vui lòng thử lại sau 15 phút.",
);

export const selfDeletionLimiter = createV1UserLimiter(
  5, 60 * 60 * 1000, "Bạn đã yêu cầu xóa tài khoản nhiều lần. Vui lòng thử lại sau một giờ.",
);

export const pushDeviceMutationLimiter = createV1UserLimiter(
  60, 15 * 60 * 1000, "Bạn đã thay đổi thiết bị nhiều lần. Vui lòng thử lại sau.",
);

export const mealPhotoUploadLimiter = createV1UserLimiter(
  30, 60 * 60 * 1000, "Bạn đã tải lên nhiều ảnh. Vui lòng thử lại sau.",
);

export const avatarUploadLimiter = createV1UserLimiter(
  10, 60 * 60 * 1000, "Bạn đã đổi ảnh nhiều lần. Vui lòng thử lại sau một giờ.",
);

export const f1PhotoUploadLimiter = createV1UserLimiter(
  60, 60 * 60 * 1000, "Bạn đã tải lên nhiều ảnh. Vui lòng thử lại sau một giờ.",
);

/** Cùng mức 20 lần mỗi giờ như f1GenerationLimiter của web, đếm theo tài khoản HLV thay cho địa chỉ mạng. */
export const f1PlanGenerationLimiter = createV1UserLimiter(
  20, 60 * 60 * 1000, "Bạn đã tạo hoặc tính lại kế hoạch F1 nhiều lần. Vui lòng thử lại sau một giờ.",
);

export const f1StageProjectionLimiter = createV1UserLimiter(
  20, 60 * 60 * 1000, "Bạn đã tạo nhiều ảnh dự đoán. Vui lòng thử lại sau một giờ.",
);

export const dailyJournalMutationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: limitMessage("Quá nhiều thay đổi nhật ký. Vui lòng thử lại sau."),
});

export const wellnessTargetMutationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: limitMessage("Quá nhiều thay đổi mục tiêu sức khỏe. Vui lòng thử lại sau."),
});
export const fitnessSelfAssessmentMutationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 90,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: "RATE_LIMITED",
    message: "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.",
  },
});
export const savedMealPlanMutationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: limitMessage(
    "Quá nhiều thay đổi meal plan. Vui lòng thử lại sau.",
    "Bạn đã thay đổi thực đơn nhiều lần. Vui lòng thử lại sau.",
  ),
});

export const coachingHabitMutationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: limitMessage(
    "Quá nhiều thay đổi Coaching Habit. Vui lòng thử lại sau.",
    "Bạn đã thay đổi thói quen nhiều lần. Vui lòng thử lại sau.",
  ),
});

export const weeklyCheckinMutationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: limitMessage(
    "Quá nhiều thay đổi Weekly Check-in. Vui lòng thử lại sau.",
    "Bạn đã thay đổi số đo nhiều lần. Vui lòng thử lại sau.",
  ),
});

export const progressReadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: limitMessage("Quá nhiều yêu cầu tải tiến trình. Vui lòng thử lại sau."),
});

export const coachingCommentMutationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: limitMessage(
    "Quá nhiều thao tác comment. Vui lòng thử lại sau.",
    "Bạn gửi nhận xét quá nhanh. Vui lòng thử lại sau.",
  ),
});

export const notificationMutationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: limitMessage(
    "Quá nhiều thao tác notification. Vui lòng thử lại sau.",
    "Bạn đã cập nhật thông báo nhiều lần. Vui lòng thử lại sau.",
  ),
});

export const aiConfirmationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyGenerator: (req) => req.user?.id?.toString() ?? "anonymous",
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: "AI_CONFIRMATION_RATE_LIMITED",
    message: "Quá nhiều yêu cầu xác nhận. Vui lòng thử lại sau.",
  },
});

export const financialCommandLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Quá nhiều lệnh tài chính. Vui lòng thử lại sau.",
  },
});

export const rumLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Rate limit exceeded" },
});

export const cspReportLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: false,
  legacyHeaders: false,
});

export const foodReferenceLookupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Math.min(
    Math.max(1, Number(process.env.FOOD_REFERENCE_RATE_LIMIT_MAX) || 30),
    100,
  ),
  keyGenerator: (req) => req.user?.id?.toString() ?? "anonymous",
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: "FOOD_REFERENCE_RATE_LIMITED",
    message: "Bạn đã tra cứu quá nhiều sản phẩm. Vui lòng thử lại sau.",
  },
});

export const analyticsSyncLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyGenerator: (req) => req.user?.id?.toString() ?? "anonymous",
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: "ANALYTICS_SYNC_RATE_LIMITED",
    message: "Bạn đã yêu cầu đồng bộ quá nhiều lần. Vui lòng thử lại sau.",
  },
});

export const sepayWebhookLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: "SEPAY_WEBHOOK_RATE_LIMITED",
    message: "Webhook rate limit exceeded",
  },
});

export const skillRadarMutationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: (req) => req.user?.id?.toString() ?? "anonymous",
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: "SKILL_RADAR_MUTATION_RATE_LIMITED",
    message: "Bạn đã phân tích quá nhiều nguồn. Vui lòng thử lại sau.",
  },
});

export const recipeReviewMutationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  keyGenerator: (req) => req.user?.id?.toString() ?? "anonymous",
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: "RECIPE_REVIEW_RATE_LIMITED",
    message: "Bạn đã thao tác đánh giá quá nhiều lần. Vui lòng thử lại sau.",
  },
});

export const exerciseReviewMutationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  keyGenerator: (req) => req.user?.id?.toString() ?? "anonymous",
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: "EXERCISE_REVIEW_RATE_LIMITED",
    message: "Bạn đã thao tác đánh giá quá nhiều lần. Vui lòng thử lại sau.",
  },
});
