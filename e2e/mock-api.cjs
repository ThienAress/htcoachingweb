const http = require("node:http");

const PORT = 5100;
const getVietnamDateKey = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );
  return values.year + "-" + values.month + "-" + values.day;
};
const addDays = (dateKey, amount) => {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + amount));
  return (
    date.getUTCFullYear() +
    "-" +
    String(date.getUTCMonth() + 1).padStart(2, "0") +
    "-" +
    String(date.getUTCDate()).padStart(2, "0")
  );
};
const appDay = (dateKey) => {
  const [year, month, day] = dateKey.split("-").map(Number);
  const jsDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return jsDay === 0 ? 6 : jsDay - 1;
};
const todayKey = getVietnamDateKey();
const daysUntilNextMonday = ((0 - appDay(todayKey) + 7) % 7) || 7;
const TRAINING_DATE_KEY = addDays(todayKey, daysUntilNextMonday);
const ACTORS = {
  admin: {
    _id: "000000000000000000000001",
    id: "000000000000000000000001",
    name: "E2E Admin",
    email: "admin.e2e@example.test",
    role: "admin",
  },
  trainer: {
    _id: "000000000000000000000002",
    id: "000000000000000000000002",
    name: "E2E Trainer",
    email: "trainer.e2e@example.test",
    role: "trainer",
  },
  user: {
    _id: "000000000000000000000003",
    id: "000000000000000000000003",
    name: "E2E Client",
    email: "client.e2e@example.test",
    role: "user",
  },
};
let todayJournal = {
  _id: "200000000000000000000001",
  dateKey: todayKey,
  timeZone: "Asia/Ho_Chi_Minh",
  wellness: {
    sleepHours: null,
    waterMl: null,
    steps: null,
    energy: null,
    hunger: null,
    stress: null,
    soreness: null,
    pain: null,
    painArea: "",
  },
  notes: { private: "", shared: "" },
  nutrition: { assignment: null, entries: [] },
  habitCompletions: [],
  status: "draft",
  submittedAt: null,
  correctionCount: 0,
  revision: 1,
  completion: { filled: 0, total: 8, percent: 0 },
  updatedAt: "2026-07-29T00:00:00.000Z",
};
let savedMealPlans = [];
let aiSwitchStreamCompleted = false;
let pendingStopResponse = null;
const PACED_AI_RESPONSE =
  "HT Assistant đang trả lời theo từng đoạn. " +
  "Tăng tải vừa sức và nghỉ đủ giữa các buổi tập. ".repeat(35) +
  "Kết thúc phản hồi thử nghiệm.";
const F1_CUSTOMER_ID = "100000000000000000000001";
const F1_INTAKE_ID = "100000000000000000000002";
const F1_ASSESSMENT_ID = "100000000000000000000003";
const F1_REPORT_ID = "100000000000000000000004";
let f1Created = false;
let f1Status = "new";
let f1Intake = null;
let f1Assessment = null;
let f1Report = null;
const currentF1Customer = () => ({
  _id: F1_CUSTOMER_ID,
  code: "F1-E2E-001",
  fullName: "Nguyen Minh Khang",
  age: 30,
  gender: "male",
  occupation: "Engineer",
  phone: "0912345678",
  email: "phase9.f1@gmail.com",
  assignedTrainerId: ACTORS.trainer._id,
  status: f1Status,
  readinessStatus: f1Intake ? "ready" : "pending",
  testPermission: f1Intake ? "full_test" : "",
  lastIntakeId: f1Intake?._id || null,
  lastAssessmentId: f1Assessment?._id || null,
  lastAiReportId: f1Report?._id || null,
});

const sendJson = (res, body, status = 200) => {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "X-CSRF-Token": "e2e-csrf-token",
  });
  res.end(JSON.stringify(body));
};

const readJsonBody = (req) =>
  new Promise((resolve, reject) => {
    let rawBody = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => {
      rawBody += chunk;
    });
    req.on("end", () => {
      try {
        resolve(rawBody ? JSON.parse(rawBody) : {});
      } catch {
        reject(new Error("Invalid JSON request body"));
      }
    });
    req.on("error", reject);
  });

// Quà tặng bảng giá do admin chỉnh (giữ trong bộ nhớ của máy chủ giả).
const pricingGiftsStore = {};
const PRICING_GIFT_PATH = /^\/api\/site-settings\/pricing-gifts\/([a-z0-9-]+)$/;
const pricingContentStore = {};
const PRICING_CONTENT_PATH = /^\/api\/site-settings\/pricing-content\/([a-z0-9-]+)$/;
const DEFAULT_LOGIN_PROMO = { enabled: true, percent: 15 };
let loginPromoStore = { ...DEFAULT_LOGIN_PROMO };
const siteSettingsBody = () => ({
  success: true,
  data: { pricingGifts: pricingGiftsStore, pricingContent: pricingContentStore, loginPromo: loginPromoStore },
});

// Đánh giá bản thân HT Fitness+: trạng thái giữ trong bộ nhớ; header x-e2e-access-mode chọn self_managed hoặc expired.
let selfAssessmentDraft = null;
let selfAssessmentLatest = null;
const selfAssessmentResult = () => ({
  version: "e2e",
  scoring: {
    overallLevel: "good",
    overallLevelLabel: "Khá",
    metrics: {
      upperBodyPush: { exercise: "Push-Up", variant: "standard", value: 30, level: "very_good", levelLabel: "Tốt", note: "" },
    },
  },
  recommendation: {
    mode: "plan",
    startPhase: { code: "phase_2", label: "Cấp độ 2 · Giai đoạn 2 - Sức mạnh bền (Strength Endurance)", reasons: ["Bạn có kinh nghiệm tập."] },
    trainingStatus: "intermediate",
    weeklyPlan: { daysPerWeek: 4, recommendedRange: { min: 3, max: 4 }, split: "Thân trên / Thân dưới (Upper/Lower)", sessionTips: ["Khởi động kỹ."] },
    resistance: { setsPerExercise: { min: 2, max: 4 }, repRange: { min: 8, max: 12 }, rir: { min: 2, max: 3 }, restSeconds: { min: 60, max: 90 }, weeklySetsPerMuscle: { min: 8, max: 14 } },
    cardio: { weeklyMinutes: { min: 150, max: 250 }, intensity: "moderate", intensityNote: "Giữ cường độ vừa.", heartRateZones: null },
    nutrition: { proteinGPerKg: { min: 1.6, max: 2.2 }, proteinGramsPerDay: null, energyAdjustment: "Ăn quanh mức TDEE.", cautions: [], tools: { tdee: "/tdee-calculator", mealPlan: "/mealplan" } },
    recovery: { sleepTargetHours: { min: 7, max: 9 }, notes: [] },
    dailyActivity: { stepsTarget: { min: 8000, max: 10000 } },
    focusAreas: [{ metric: "lowerBody", label: "Sức mạnh thân dưới (Lower Body)", level: null, levelLabel: "Chưa xếp mức", exercises: ["Goblet Squat"] }],
    cautions: [],
    insights: [],
    libraryPath: "/exercises",
    references: ["WHO (2020)."],
  },
});
const selfAssessmentState = (mode) => ({
  canWrite: mode !== "expired",
  draft: mode === "expired" ? null : selfAssessmentDraft,
  latestCompleted: selfAssessmentLatest,
  retest: {
    recommendedAfterDays: 28,
    nextEligibleAt: selfAssessmentLatest ? selfAssessmentLatest.nextEligibleAt : null,
    isEarly: Boolean(selfAssessmentLatest),
  },
});

const deviceFixtures = [
  { id: "100000000000000000000011", clientType: "web", deviceLabel: "Chrome · Windows", current: true },
  { id: "100000000000000000000012", clientType: "ios", deviceLabel: "Safari · iPhone", current: false },
  { id: "100000000000000000000013", clientType: "android", deviceLabel: null, current: false },
].map((device, index) => ({
  ...device,
  createdAt: "2026-12-01T06:03:00Z",
  lastUsedAt: new Date(Date.UTC(2026, 11, 17 - index, 8, 15)).toISOString(),
}));

const handleDevices = (req, res, id) => {
  // Mỗi ngữ cảnh trình duyệt giữ trạng thái giả riêng khi chạy song song.
  const hidden = req.headers.cookie?.match(/(?:^|; )e2eHiddenDevices=([\d,]+)/)?.[1].split(",") || [];
  const sessions = deviceFixtures.filter((device) => !hidden.includes(device.id));
  if (req.method === "GET") return sendJson(res, { success: true, data: { sessions } });
  const removed = sessions.filter((device) => !device.current && (!id || id === device.id));
  if (id && !removed.length) return sendJson(res, { success: false, code: "SESSION_NOT_FOUND" }, 404);
  const next = hidden.concat(removed.map((device) => device.id));
  res.setHeader("Set-Cookie", "e2eHiddenDevices=" + next.join(",") + "; Path=/api/auth/sessions; HttpOnly");
  const data = id ? { revoked: true } : { revokedCount: removed.length };
  return sendJson(res, { success: true, data });
};

const handleApi = (req, res, path) => {
  const role = req.headers["x-e2e-role"];
  const aiScenario = req.headers["x-e2e-ai-scenario"];
  const actor = ACTORS[role] || null;
  const isPricingGiftsWrite = PRICING_GIFT_PATH.test(path) && req.method === "PUT";
  const isF1MediaUpload =
    path === "/api/f1-customers/" + F1_CUSTOMER_ID + "/media" &&
    req.method === "POST";
  const isProviderScenarioChat =
    ["provider-failure", "provider-recovery"].includes(aiScenario) &&
    path === "/api/ai/chat" &&
    req.method === "POST";
  const isSelfAssessmentWrite =
    path.startsWith("/api/fitness-self-assessments") && ["PUT", "POST"].includes(req.method);
  if (
    !["GET", "HEAD"].includes(req.method) &&
    !isPricingGiftsWrite &&
    !isSelfAssessmentWrite &&
    !isF1MediaUpload &&
    !isProviderScenarioChat
  ) {
    req.resume();
  }

  const devices = path.match(/^\/api\/auth\/sessions(?:\/([a-f\d]{24}))?$/);
  if (devices && ["GET", "DELETE"].includes(req.method)) {
    if (!actor) return sendJson(res, { success: false, code: "AUTH_REQUIRED" }, 401);
    return handleDevices(req, res, devices[1]);
  }
  if (path === "/api/users/me") {
    return actor
      ? sendJson(res, actor)
      : sendJson(res, null);
  }
  if (path === "/api/trainer-subscriptions/me") {
    return req.headers["x-e2e-trainer-access"] === "true"
      ? sendJson(res, {
          success: true,
          data: {
            _id: "subscription-e2e",
            status: "active",
            planCode: "standard",
            entitlements: { f1CrmAi: true },
          },
          freeTrial: {
            status: "used",
            claimedAt: "2026-07-01T00:00:00.000Z",
          },
        })
      : sendJson(res, {
          success: true,
          data: null,
          freeTrial: { status: "available", claimedAt: null },
        });
  }
  if (path === "/api/site-settings") {
    return sendJson(res, siteSettingsBody());
  }
  if (PRICING_GIFT_PATH.test(path) && actor?.role === "admin") {
    const key = path.match(PRICING_GIFT_PATH)[1];
    if (req.method === "PUT") {
      return readJsonBody(req).then((body) => {
        pricingGiftsStore[key] = Array.isArray(body.gifts) ? body.gifts : [];
        return sendJson(res, siteSettingsBody());
      });
    }
    if (req.method === "DELETE") {
      delete pricingGiftsStore[key];
      return sendJson(res, siteSettingsBody());
    }
  }
  if (PRICING_CONTENT_PATH.test(path) && actor?.role === "admin") {
    const key = path.match(PRICING_CONTENT_PATH)[1];
    if (req.method === "PUT") {
      return readJsonBody(req).then((body) => {
        pricingContentStore[key] = Array.isArray(body.items) ? body.items : [];
        return sendJson(res, siteSettingsBody());
      });
    }
    if (req.method === "DELETE") {
      delete pricingContentStore[key];
      return sendJson(res, siteSettingsBody());
    }
  }
  if (path === "/api/site-settings/login-promo" && actor?.role === "admin") {
    if (req.method === "PUT") {
      return readJsonBody(req).then((body) => {
        loginPromoStore = { enabled: Boolean(body.enabled), percent: Number(body.percent) };
        return sendJson(res, siteSettingsBody());
      });
    }
    if (req.method === "DELETE") {
      loginPromoStore = { ...DEFAULT_LOGIN_PROMO };
      return sendJson(res, siteSettingsBody());
    }
  }
  if (path === "/api/exercises" && req.method === "GET") {
    const muscleGroups = ["Chân", "Ngực", "Lưng"];
    const exercises = Array.from({ length: 30 }, (_, index) => ({
      _id: `exercise-library-e2e-${index + 1}`,
      name: index === 0 ? "Goblet Squat" : `Bài tập mẫu ${index + 1}`,
      imageUrl: "/og-image.png",
      muscleGroup: muscleGroups[index % muscleGroups.length],
      description:
        index === 0
          ? "Giữ ngực thẳng và hạ hông có kiểm soát."
          : "Mô tả kỹ thuật bài tập dùng cho kiểm thử giao diện.",
      technicalDifficultyRating: (index % 5) + 1,
    }));
    return sendJson(res, {
      success: true,
      data: exercises,
      pagination: {
        page: 1,
        limit: 500,
        total: exercises.length,
        totalPages: 1,
      },
    });
  }
  if (
    path === "/api/exercises/exercise-library-e2e-1/reviews" &&
    req.method === "GET"
  ) {
    return sendJson(res, {
      success: true,
      data: {
        items: [
          {
            id: "exercise-review-e2e-1",
            displayName: "Người tập HT",
            rating: 5,
            comment: "Setup rõ ràng, dễ đối chiếu khi tập.",
            isOwner: false,
          },
        ],
        summary: { total: 1, averageRating: 5 },
        myReview: null,
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      },
    });
  }
  if (
    path === "/api/exercises/exercise-library-e2e-1" &&
    req.method === "GET"
  ) {
    return sendJson(res, {
      success: true,
      data: {
        _id: "exercise-library-e2e-1",
        name: "Goblet Squat",
        imageUrl: "/og-image.png",
        muscleGroup: "Chân",
        description: "Giữ ngực thẳng và hạ hông có kiểm soát.",
        technicalDifficultyRating: 3,
        videoUrl: "data:video/mp4;base64,AAAA",
        instructions: [
          {
            title: "Chỉnh vị trí chân",
            description: "Đứng rộng bằng vai và xoay mũi chân nhẹ ra ngoài.",
          },
          {
            title: "Giữ tạ trước ngực",
            description: "Giữ cổ tay trung lập và khuỷu tay hướng xuống.",
          },
        ],
      },
    });
  }
  if (
    path === "/api/today-dashboard/prompt-eligibility" &&
    req.method === "GET"
  ) {
    const accessMode = req.headers["x-e2e-access-mode"];
    if (actor && (accessMode === "self_managed" || accessMode === "expired")) {
      return sendJson(res, { success: true, data: {
        eligible: false,
        accessMode: accessMode === "expired" ? "blocked" : "self_managed",
        hasActiveCustomerPlan: accessMode === "self_managed",
        hasCoaching: false,
        hasSelfAssessmentHistory: Boolean(selfAssessmentLatest),
      } });
    }
    const eligible =
      actor?.role === "user" &&
      req.headers["x-e2e-trainer-access"] !== "true";
    return actor
      ? sendJson(res, { success: true, data: {
          eligible,
          accessMode: eligible ? "coaching" : "blocked",
          hasActiveCustomerPlan: actor.role === "user",
          hasCoaching: actor.role === "user",
          hasSelfAssessmentHistory: Boolean(selfAssessmentLatest),
        } })
      : sendJson(
          res,
          { success: false, message: "Bạn chưa đăng nhập" },
          401,
        );
  }
  if (path === "/api/fitness-self-assessments/me" && req.method === "GET") {
    return actor
      ? sendJson(res, { success: true, data: selfAssessmentState(req.headers["x-e2e-access-mode"]) })
      : sendJson(res, { success: false, message: "Bạn chưa đăng nhập" }, 401);
  }
  if (path === "/api/fitness-self-assessments" && req.method === "GET") {
    return sendJson(res, {
      success: true,
      data: { items: selfAssessmentLatest ? [selfAssessmentLatest] : [], total: selfAssessmentLatest ? 1 : 0, page: 1, limit: 10 },
    });
  }
  if (path === "/api/fitness-self-assessments/me/draft" && req.method === "PUT") {
    return readJsonBody(req).then((body) => {
      const previous = selfAssessmentDraft || { id: "e2e-self-assessment-draft", status: "draft", draftStep: 1 };
      selfAssessmentDraft = {
        ...previous,
        ...Object.fromEntries(["screening", "profile", "training", "tests", "consent"].filter((key) => body[key]).map((key) => [key, { ...(previous[key] || {}), ...body[key] }])),
        draftStep: Math.max(previous.draftStep, body.step || 1),
        systemFlags: { testPermission: "full_test" },
      };
      return sendJson(res, { success: true, data: selfAssessmentDraft });
    });
  }
  if (path.startsWith("/api/fitness-self-assessments/") && path.endsWith("/submit") && req.method === "POST") {
    selfAssessmentLatest = {
      id: "e2e-self-assessment-1",
      status: "completed",
      draftStep: 4,
      completedAt: new Date().toISOString(),
      nextEligibleAt: new Date(Date.now() + 28 * 86400000).toISOString(),
      systemFlags: { testPermission: "full_test" },
      result: selfAssessmentResult(),
    };
    selfAssessmentDraft = null;
    return sendJson(res, { success: true, data: selfAssessmentLatest });
  }
  if (path === "/api/check-ins/me" && req.method === "GET") {
    return sendJson(res, {
      success: true,
      data: {
        orders: [
          {
            _id: "order-today-e2e",
            userId: ACTORS.user._id,
            email: ACTORS.user.email,
            package: "Online Coaching E2E",
            status: "approved",
          },
        ],
        checkins: [],
      },
    });
  }
  const todayDashboardMatch =
    /^\/api\/today-dashboard\/day\/(\d{4}-\d{2}-\d{2})$/.exec(path);
  if (todayDashboardMatch && req.method === "GET") {
    const dashboardDateKey = todayDashboardMatch[1];
    const emptyItems = (source, deepLink) => ({
      status: "empty",
      source,
      items: [],
      deepLink,
      error: null,
    });
    return sendJson(res, {
      success: true,
      data: {
        contractVersion: 2,
        dateKey: dashboardDateKey,
        timeZone: "Asia/Ho_Chi_Minh",
        eligibility: {
          status: "active",
          orderId: "order-today-e2e",
          trainer: {
            _id: ACTORS.trainer._id,
            name: ACTORS.trainer.name,
            avatar: "",
          },
        },
        summary: {
          dayStatus: "not_started",
          completionPercent: 0,
          formulaVersion: "today-v2",
          moduleProgress: {
            training: { completed: 0, total: 1, percent: 0, state: "not_started" },
            nutrition: { completed: 0, total: 0, percent: null, state: "not_applicable" },
            journal: { completed: 0, total: 10, percent: 0, state: "not_started" },
          },
          attentionFlags: [],
        },
        capabilities: {
          canViewSources: true,
          canEditJournal: true,
          canSubmitDay: true,
          canComment: false,
        },
        sections: {
          schedule: {
            status: "ready",
            source: "training_schedule",
            items: [{
              _id: "schedule-today-e2e",
              occurrenceDateKey: dashboardDateKey,
              startTime: "09:00",
              endTime: "10:00",
              exerciseType: "E2E Strength Session",
              notes: "Kiểm tra Today",
              status: "scheduled",
            }],
            deepLink: "/book-training",
            error: null,
          },
          coaching: {
            status: "empty",
            source: "coaching_day",
            day: null,
            deepLink: "/online-coaching",
            error: null,
          },
          workout: emptyItems("workout_plan", "/workout-plans"),
          attendance: emptyItems("checkin", "/my-history"),
          journal: {
            status: "ready",
            source: "daily_journal",
            day: { ...todayJournal, dateKey: dashboardDateKey },
            deepLink: "/today",
            error: null,
          },
        },
        partialErrors: [],
      },
    });
  }
  if (
    path === "/api/daily-journals/" + todayKey + "/submit" &&
    req.method === "POST"
  ) {
    const submittedAt = new Date().toISOString();
    todayJournal = {
      ...todayJournal,
      wellness: { ...todayJournal.wellness, sleepHours: 7.5 },
      status: "submitted",
      submittedAt,
      revision: todayJournal.revision + 1,
      completion: { filled: 1, total: 8, percent: 13 },
      updatedAt: submittedAt,
    };
    return sendJson(res, { success: true, data: todayJournal });
  }
  if (
    path === "/api/daily-journals/" + todayKey &&
    req.method === "PUT"
  ) {
    todayJournal = {
      ...todayJournal,
      wellness: { ...todayJournal.wellness, sleepHours: 7.5 },
      revision: todayJournal.revision + 1,
      completion: { filled: 1, total: 8, percent: 13 },
      updatedAt: new Date().toISOString(),
    };
    return sendJson(res, { success: true, data: todayJournal });
  }
  if (path === "/api/coaching-habits/me" && req.method === "GET") {
    return sendJson(res, {
      success: true,
      data: { items: [], pagination: { page: 1, limit: 50, total: 0 } },
    });
  }
  if (path === "/api/saved-meal-plans" && req.method === "GET") {
    return sendJson(res, {
      success: true,
      data: {
        items: savedMealPlans,
        pagination: {
          page: 1,
          limit: 20,
          total: savedMealPlans.length,
        },
      },
    });
  }
  if (path === "/api/saved-meal-plans" && req.method === "POST") {
    const plan = {
      _id: "200000000000000000000002",
      title: "Thực đơn E2E đã lưu",
      version: 1,
      status: "active",
      totals: { protein: 120, carb: 180, fat: 60, calories: 1740 },
      updatedAt: new Date().toISOString(),
    };
    savedMealPlans = [plan];
    return sendJson(res, { success: true, data: plan }, 201);
  }
  if (
    path === "/api/daily-journals/" + todayKey + "/timeline" &&
    req.method === "GET"
  ) {
    return sendJson(res, { success: true, data: [] });
  }
  if (path === "/api/progress" && req.method === "GET") {
    const unavailable = { numerator: 0, denominator: 0, percent: null };
    return sendJson(res, {
      success: true,
      data: {
        formulaVersion: "progress-v3",
        timeZone: "Asia/Ho_Chi_Minh",
        range: {
          days: 30,
          startDateKey: addDays(todayKey, -29),
          endDateKey: todayKey,
        },
        compliance: {
          scheduleAttendance: {
            numerator: 1,
            denominator: 2,
            percent: 50,
          },
          workoutCompletion: unavailable,
          coachingCompletion: unavailable,
          mealCompliance: unavailable,
          habitCompliance: unavailable,
        },
        wellness: {},
        weightTrend: {
          points: [
            { dateKey: addDays(todayKey, -14), weightKg: 72.5 },
            { dateKey: addDays(todayKey, -7), weightKg: 71.8 },
          ],
          changeKg: -0.7,
        },
        bodyProgress: {
          source: {
            type: "weekly_checkin",
            includedStatuses: ["submitted", "reviewed"],
            dateField: "weekStartDateKey",
          },
          weightKg: {
            unit: "kg",
            current: { dateKey: addDays(todayKey, -7), value: 71.8 },
            delta: -0.7,
            series: [
              { dateKey: addDays(todayKey, -14), value: 72.5 },
              { dateKey: addDays(todayKey, -7), value: 71.8 },
            ],
          },
          waistCm: {
            unit: "cm",
            current: { dateKey: addDays(todayKey, -7), value: 81 },
            delta: -1.5,
            series: [
              { dateKey: addDays(todayKey, -14), value: 82.5 },
              { dateKey: addDays(todayKey, -7), value: 81 },
            ],
          },
        },
      },
    });
  }
  if (
    path.startsWith("/api/weekly-checkins/") &&
    req.method === "GET"
  ) {
    return sendJson(res, { success: true, data: null });
  }
  if (path === "/api/coaching-activity" && req.method === "GET") {
    return sendJson(res, {
      success: true,
      data: {
        formulaVersion: "coaching-activity-v1",
        timeZone: "Asia/Ho_Chi_Minh",
        range: {
          days: 30,
          startDateKey: addDays(todayKey, -29),
          endDateKey: todayKey,
        },
        items: [],
      },
    });
  }
  if (path === "/api/notifications" && req.method === "GET") {
    return sendJson(res, {
      success: true,
      data: {
        items: [{
          _id: "notification-e2e",
          type: "weekly_reviewed",
          category: "weekly",
          targetType: "weekly_checkin",
          targetId: "weekly-e2e",
          title: "HLV đã review Weekly Check-in",
          deepLink: "/progress",
          readAt: null,
          createdAt: "2026-07-29T02:00:00.000Z",
        }],
        unreadCount: 1,
        pagination: { page: 1, limit: 20, total: 1 },
      },
    });
  }
  if (
    path === "/api/notifications/preferences" &&
    req.method === "GET"
  ) {
    return sendJson(res, {
      success: true,
      data: {
        inAppEnabled: true,
        comments: true,
        journal: true,
        weekly: true,
        revision: 0,
      },
    });
  }
  if (
    path === "/api/notifications/notification-e2e/read" &&
    req.method === "POST"
  ) {
    return sendJson(res, {
      success: true,
      data: { _id: "notification-e2e", readAt: new Date().toISOString() },
    });
  }
  if (path === "/api/f1-customers/dashboard/summary") {
    return sendJson(res, {
      success: true,
      data: { total: f1Created ? 1 : 0 },
    });
  }
  if (path === "/api/f1-customers" && req.method === "GET") {
    return sendJson(res, {
      success: true,
      data: f1Created ? [currentF1Customer()] : [],
      pagination: {
        page: 1,
        limit: 10,
        total: f1Created ? 1 : 0,
        totalPages: 1,
      },
    });
  }
  if (path === "/api/f1-customers" && req.method === "POST") {
    f1Created = true;
    f1Status = "new";
    f1Intake = null;
    f1Assessment = null;
    f1Report = null;
    return sendJson(
      res,
      { success: true, data: currentF1Customer() },
      201,
    );
  }
  if (
    path ===
      "/api/f1-customers/" + F1_CUSTOMER_ID + "/intake/latest" &&
    req.method === "GET"
  ) {
    return sendJson(res, { success: true, data: f1Intake });
  }
  if (
    path ===
      "/api/f1-customers/" + F1_CUSTOMER_ID + "/intake/submit" &&
    req.method === "POST"
  ) {
    f1Status = "intake_completed";
    f1Intake = {
      _id: F1_INTAKE_ID,
      customerId: F1_CUSTOMER_ID,
      isDraft: false,
      bodyMetrics: { restingHeartRate: 68 },
      systemFlags: {
        testPermission: "full_test",
        readinessStatus: "ready",
        holdReasons: [],
        cautionReasons: [],
      },
      consent: {
        allowDataStorage: true,
        allowMediaStorage: true,
        allowAiAnalysis: true,
        version: "2026-07",
      },
    };
    return sendJson(res, { success: true, data: f1Intake });
  }
  if (isF1MediaUpload) {
    req.on("end", () => {
      sendJson(
        res,
        {
          success: true,
          data: {
            _id: "100000000000000000000010",
            customerId: F1_CUSTOMER_ID,
            intakeId: F1_INTAKE_ID,
            type: "posture_front",
            status: "ready",
            contentPath:
              "/api/f1-customers/" +
              F1_CUSTOMER_ID +
              "/media/100000000000000000000010/content",
          },
        },
        201,
      );
    });
    req.resume();
    return;
  }
  if (
    path === "/api/f1-customers/" + F1_CUSTOMER_ID + "/media" &&
    req.method === "GET"
  ) {
    return sendJson(res, { success: true, data: [] });
  }
  if (
    path ===
      "/api/f1-customers/" +
        F1_CUSTOMER_ID +
        "/assessment-starter-suggestions" &&
    req.method === "GET"
  ) {
    return sendJson(res, {
      success: true,
      data: {
        sections: {
          strength: [
            {
              key: "upperBodyPush",
              target: "Sức mạnh đẩy thân trên (Upper Push)",
              reason: "Ưu tiên bài đẩy dễ quan sát form.",
              dosage: "2-3 hiệp x 8-10 reps hoặc 2-3 hiệp x 20-30 giây",
              tiers: {
                easy: ["Wall Push-Up"],
                standard: ["Incline Push-Up"],
                advanced: ["Full Push-Up"],
              },
              protocolOptions: [],
            },
          ],
          endurance: [],
          cardio: [],
        },
      },
    });
  }
  if (
    path ===
      "/api/f1-customers/" + F1_CUSTOMER_ID + "/assessments/latest" &&
    req.method === "GET"
  ) {
    return sendJson(res, { success: true, data: f1Assessment });
  }
  if (
    path ===
      "/api/f1-customers/" + F1_CUSTOMER_ID + "/assessments" &&
    req.method === "POST"
  ) {
    f1Status = "assessment_completed";
    f1Assessment = {
      _id: F1_ASSESSMENT_ID,
      customerId: F1_CUSTOMER_ID,
      intakeId: F1_INTAKE_ID,
      overallPhysicalLevel: "average",
    };
    return sendJson(res, { success: true, data: f1Assessment }, 201);
  }
  if (
    path ===
      "/api/f1-customers/" + F1_CUSTOMER_ID + "/ai-reports/latest" &&
    req.method === "GET"
  ) {
    return sendJson(res, { success: true, data: f1Report });
  }
  if (
    path ===
      "/api/f1-customers/" +
        F1_CUSTOMER_ID +
        "/ai-reports/generate" &&
    req.method === "POST"
  ) {
    f1Status = "ai_report_generated";
    f1Report = {
      _id: F1_REPORT_ID,
      customerId: F1_CUSTOMER_ID,
      intakeId: F1_INTAKE_ID,
      assessmentId: F1_ASSESSMENT_ID,
      engineVersion: "e2e-provider-mock",
      version: 1,
      status: "draft",
      inputSummary: {},
      safetyDecision: { status: "ready", reasons: [] },
      phaseRecommendation: {
        startPhase: "phase_1",
        rationale: ["E2E deterministic rationale"],
      },
      executiveSummary: "E2E deterministic F1 report",
      priorityFindings: [],
      trainingFocus: [],
      precautions: [],
      coachNotes: [],
    };
    return sendJson(res, { success: true, data: f1Report }, 201);
  }
  if (path === "/api/training-bookings/me/trainer") {
    return sendJson(res, {
      success: true,
      data: { _id: ACTORS.trainer._id, name: ACTORS.trainer.name },
    });
  }
  if (path === "/api/training-bookings/me") {
    return sendJson(res, {
      success: true,
      data: [
        {
          _id: "schedule-client-e2e",
          trainerId: { _id: ACTORS.trainer._id, name: ACTORS.trainer.name },
          clientId: ACTORS.user._id,
          clientName: ACTORS.user.name,
          occurrenceDateKey: TRAINING_DATE_KEY,
          dayOfWeek: 0,
          startTime: "09:00",
          endTime: "10:00",
          startAt: TRAINING_DATE_KEY + "T02:00:00.000Z",
          endAt: TRAINING_DATE_KEY + "T03:00:00.000Z",
          exerciseType: "Tự do (Khách đăng ký)",
          notes: "E2E concrete occurrence",
          revision: 0,
          status: "scheduled",
        },
      ],
    });
  }
  if (path === "/api/training-bookings/busy-times") {
    return sendJson(res, { success: true, data: [] });
  }
  if (
    path === "/api/training-bookings" &&
    req.method === "POST"
  ) {
    return sendJson(
      res,
      {
        success: true,
        data: { _id: "schedule-created-e2e", revision: 0 },
      },
      201,
    );
  }
  if (
    path.startsWith("/api/training-bookings/") &&
    ["PUT", "DELETE"].includes(req.method)
  ) {
    return sendJson(res, {
      success: true,
      data: { _id: "schedule-client-e2e", revision: 1 },
    });
  }
  if (path === "/api/training-schedules/me/clients") {
    return sendJson(res, {
      success: true,
      data: [
        {
          _id: ACTORS.user._id,
          name: ACTORS.user.name,
          email: ACTORS.user.email,
        },
      ],
    });
  }
  if (
    path === "/api/training-schedules" &&
    req.method === "GET"
  ) {
    return sendJson(res, {
      success: true,
      data: [
        {
          _id: "schedule-trainer-e2e",
          trainerId: ACTORS.trainer._id,
          clientId: { _id: ACTORS.user._id, name: ACTORS.user.name },
          clientName: ACTORS.user.name,
          occurrenceDateKey: TRAINING_DATE_KEY,
          dayOfWeek: 0,
          startTime: "09:00",
          endTime: "10:00",
          exerciseType: "Gym",
          notes: "E2E trainer calendar",
          color: "#3b82f6",
          revision: 0,
          status: "scheduled",
        },
      ],
    });
  }
  if (
    path === "/api/training-schedules" &&
    ["POST", "DELETE"].includes(req.method)
  ) {
    return sendJson(res, {
      success: true,
      data: { _id: "schedule-created-e2e", revision: 0 },
    });
  }
  if (
    path.startsWith("/api/training-schedules/") &&
    ["PUT", "PATCH", "DELETE"].includes(req.method)
  ) {
    return sendJson(res, {
      success: true,
      data: { _id: "schedule-trainer-e2e", revision: 1 },
    });
  }
  if (path === "/api/bookings" && req.method === "GET") {
    return sendJson(res, {
      success: true,
      data: [
        {
          _id: "lead-booking-e2e",
          name: "E2E Lead Client",
          phone: "0912345678",
          email: "lead.e2e@gmail.com",
          package: "PT 10",
          sessions: 10,
          gym: "Waystation",
          schedule: "Monday 09:00",
          status: "pending",
          revision: 0,
          gifts: [],
          createdAt: "2026-07-19T00:00:00.000Z",
        },
      ],
      pagination: { total: 1, page: 1, limit: 9, totalPages: 1 },
    });
  }
  if (
    path === "/api/bookings/lead-booking-e2e/status" &&
    req.method === "PATCH"
  ) {
    return sendJson(res, {
      success: true,
      data: { _id: "lead-booking-e2e", status: "contacted", revision: 1 },
    });
  }
  if (
    path === "/api/bookings/lead-booking-e2e/archive" &&
    req.method === "PATCH"
  ) {
    return sendJson(res, {
      success: true,
      data: { _id: "lead-booking-e2e", isArchived: true, revision: 1 },
    });
  }
  if (path === "/api/orders/checkin-options") {
    return sendJson(res, {
      success: true,
      data: [
        {
          _id: "order-e2e",
          name: "E2E Client",
          email: "client.e2e@example.test",
          phone: "0901234567",
          createdAt: "2026-06-18T03:00:00.000Z",
          trainerId: ACTORS.trainer._id,
          package: "PT 10",
          sessions: 8,
          totalSessions: 10,
        },
      ],
    });
  }
  if (path === "/api/check-ins" && req.method === "GET") {
    return sendJson(res, {
      success: true,
      data: [],
      pagination: { total: 0, page: 1, limit: 5, totalPages: 1 },
    });
  }
  if (path === "/api/check-ins" && req.method === "POST") {
    return sendJson(res, {
      success: true,
      data: { _id: "checkin-e2e", remainingSessions: 7 },
    });
  }
  if (path === "/api/coaching/me/plans") {
    return sendJson(res, {
      success: true,
      data: [
        {
          dateString: "2026-07-19",
          date: "2026-07-19T00:00:00.000Z",
          title: "E2E Strength Day",
          clientStatus: "pending",
          exercises: [{ _id: "exercise-e2e", name: "Squat", completed: false }],
          trainerId: { name: "E2E Trainer" },
        },
      ],
    });
  }
  if (path === "/api/coaching/me/plans/2026-07-19") {
    return sendJson(res, {
      success: true,
      data: {
        _id: "plan-e2e",
        dateString: "2026-07-19",
        date: "2026-07-19T00:00:00.000Z",
        title: "E2E Strength Day",
        clientStatus: "pending",
        clientFeedbackText: "",
        trainerId: { name: "E2E Trainer" },
        exercises: [
          {
            _id: "exercise-e2e",
            name: "Squat",
            sets: 4,
            reps: "10",
            completed: false,
            clientFeedbackNote: "",
          },
        ],
      },
    });
  }
  if (path === "/api/coaching/trainer/clients") {
    return sendJson(res, {
      success: true,
      data: [
        {
          _id: ACTORS.user.id,
          name: ACTORS.user.name,
          email: ACTORS.user.email,
          package: "PT 10",
        },
      ],
    });
  }
  if (path.startsWith("/api/trainer-client-overview/") && req.method === "GET") {
    return sendJson(res, { success: true, data: {
      attention: { items: [] }, today: {}, weeklyCheckin: null,
      progress: {
        range: { startDateKey: addDays(todayKey, -29), endDateKey: todayKey, days: 30 },
        compliance: {}, wellness: {}, bodyProgress: {},
      },
    } });
  }
  if (path.startsWith("/api/coaching/trainer/clients/")) {
    return sendJson(res, { success: true, data: [] });
  }
  if (path === "/api/knowledge-base/stats") {
    return sendJson(res, {
      success: true,
      data: { total: 1, topUsed: [], byCategory: [] },
    });
  }
  if (path === "/api/knowledge-base/categories") {
    return sendJson(res, {
      success: true,
      data: [{ value: "general", label: "Chung" }],
    });
  }
  if (path === "/api/knowledge-base") {
    return sendJson(res, {
      success: true,
      data: [
        {
          _id: "kb-e2e",
          question: "E2E verified question",
          answer: "E2E verified answer",
          category: "general",
          status: "draft",
          embeddingStatus: "failed",
          usageCount: 1,
          variantCount: 0,
        },
      ],
      pagination: { page: 1, limit: 15, total: 1, totalPages: 1 },
    });
  }
  if (path === "/api/recipes/admin/list") {
    return sendJson(res, {
      success: true,
      data: [
        {
          _id: "recipe-e2e",
          name: "E2E Protein Bowl",
          slug: "e2e-protein-bowl",
          source: "manual",
          isPublished: false,
        },
      ],
      pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });
  }
  if (path === "/api/blog/admin") {
    return sendJson(res, {
      success: true,
      data: [],
      pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
    });
  }
  if (path === "/api/contracts") {
    return sendJson(res, {
      success: true,
      data: [
        {
          _id: "contract-e2e",
          status: "draft",
          clientInfo: { name: "E2E Client", email: ACTORS.user.email },
          trainerInfo: { name: "E2E Trainer" },
          packageDetails: { packageName: "PT 10" },
          createdAt: "2026-07-19T00:00:00.000Z",
        },
      ],
    });
  }
  if (path === "/api/admin/deposits") {
    return sendJson(res, {
      success: true,
      data: [
        {
          _id: "deposit-e2e",
          amount: 500000,
          depositCode: "HTC-E2E-0001",
          status: "pending",
          userId: { name: "E2E Client", email: ACTORS.user.email },
          createdAt: "2026-07-19T00:00:00.000Z",
        },
        {
          _id: "deposit-paid-e2e",
          amount: 250000,
          depositCode: "HTC-E2E-PAID",
          status: "success",
          userId: { name: "E2E Paid Client", email: "paid.e2e@example.test" },
          createdAt: "2026-07-19T01:00:00.000Z",
          paidAt: "2026-07-19T01:05:00.000Z",
          approvedBy: { name: "E2E Admin" },
        },
      ],
    });
  }
  if (
    path === "/api/admin/deposits/deposit-paid-e2e/reverse" &&
    req.method === "POST"
  ) {
    return sendJson(res, {
      success: true,
      message: "Đã hoàn tác giao dịch nạp tiền",
    });
  }
  if (path === "/api/trainer-subscriptions/all") {
    return sendJson(res, {
      success: true,
      data: [
        {
          _id: "subscription-admin-e2e",
          planTitle: "Tiêu chuẩn",
          endDate: "2026-12-31T00:00:00.000Z",
          userId: {
            name: "E2E Subscriber",
            email: "subscriber.e2e@example.test",
          },
        },
      ],
      pagination: { total: 1, totalPages: 1, currentPage: 1 },
    });
  }
  if (
    path ===
      "/api/trainer-subscriptions/subscription-admin-e2e/cancel" &&
    req.method === "POST"
  ) {
    return sendJson(res, {
      success: true,
      message: "Đã hủy gói và giữ nguyên ledger",
    });
  }
  if (path === "/api/me/wallet") {
    return sendJson(res, { success: true, data: { balance: 500000 } });
  }
  if (path === "/api/deposits/policy" && req.method === "GET") {
    return sendJson(res, {
      success: true,
      data: {
        currency: "VND",
        minAmount: 10000,
        maxAmount: 1000000000,
        policyVersion: 3,
        tiers: [
          { key: "starter", minAmount: 10000, bonusRate: 10, label: null },
          { key: "growth", minAmount: 100000, bonusRate: 15, label: null },
          { key: "premium", minAmount: 200000, bonusRate: 20, label: null },
        ],
      },
    });
  }
  if (path === "/api/deposits" && req.method === "GET") {
    return sendJson(res, { success: true, data: [] });
  }
  if (
    aiScenario === "confirmation" &&
    path === "/api/ai/tool-confirmations/confirm" &&
    req.method === "POST"
  ) {
    return sendJson(res, { success: true, data: { completed: true } });
  }
  if (
    aiScenario === "confirmation" &&
    (path === "/api/ai/conversations" || path === "/api/ai/history")
  ) {
    return sendJson(res, { success: true, data: [] });
  }
  if (
    aiScenario === "confirmation" &&
    path === "/api/ai/conversations/conversation-confirmation" &&
    req.method === "GET"
  ) {
    return sendJson(res, {
      success: true,
      data: {
        conversationId: "conversation-confirmation",
        messages: [
          { role: "user", content: "Thực hiện hành động đã kiểm tra" },
          { role: "assistant", content: "Vui lòng xác nhận." },
        ],
      },
    });
  }
  if (
    aiScenario === "confirmation" &&
    path === "/api/ai/chat" &&
    req.method === "POST"
  ) {
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.end(
      [
        'data: {"type":"conversation","conversationId":"conversation-confirmation"}',
        "",
        'data: {"type":"ui_card","cardType":"confirmation","data":{"token":"abcdefghijklmnopqrstuvwxyzABCDEFGH123456789","expiresAt":"2099-01-01T00:00:00.000Z","title":"Xác nhận hành động","description":"Thực hiện hành động synthetic đã kiểm tra."}}',
        "",
        'data: {"type":"done","conversationId":"conversation-confirmation"}',
        "",
      ].join("\n"),
    );
    return;
  }
  if (
    ["provider-failure", "provider-recovery"].includes(aiScenario) &&
    path === "/api/ai/conversations/conversation-provider-failure" &&
    req.method === "GET"
  ) {
    return sendJson(res, {
      success: true,
      data: {
        conversationId: "conversation-provider-failure",
        title: "E2E provider recovery",
        messages: [],
        context: {},
      },
    });
  }
  if (
    aiScenario === "provider-failure" &&
    path === "/api/ai/chat" &&
    req.method === "POST"
  ) {
    return readJsonBody(req)
      .then((body) => {
        if (
          typeof body.message !== "string" ||
          !body.message.trim() ||
          typeof body.requestId !== "string" ||
          !body.requestId
        ) {
          return sendJson(res, { success: false, message: "Invalid chat request" }, 400);
        }
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        res.write(
          'data: {"type":"conversation","conversationId":"conversation-provider-failure"}\n\n',
        );
        setTimeout(() => {
          if (res.destroyed || res.writableEnded) return;
          res.end(
            'data: {"type":"error","message":"Nhà cung cấp AI tạm thời không khả dụng","retryable":true}\n\n',
          );
        }, 350);
      })
      .catch(() => sendJson(res, { success: false, message: "Invalid chat request" }, 400));
  }
  if (
    aiScenario === "provider-recovery" &&
    path === "/api/ai/chat" &&
    req.method === "POST"
  ) {
    return readJsonBody(req)
      .then((body) => {
        if (
          body.conversationId !== "conversation-provider-failure" ||
          typeof body.message !== "string" ||
          !body.message.trim() ||
          typeof body.requestId !== "string" ||
          !body.requestId
        ) {
          return sendJson(res, { success: false, message: "Invalid recovery request" }, 400);
        }
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        res.end(
          [
            {
              type: "conversation",
              conversationId: body.conversationId,
            },
            {
              type: "text",
              content:
                "Phản hồi đã phục hồi có nguồn. [Nguồn Knowledge Base](/exercises)",
            },
            {
              type: "done",
              conversationId: body.conversationId,
            },
          ].map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
        );
      })
      .catch(() => sendJson(res, { success: false, message: "Invalid recovery request" }, 400));
  }
  if (path === "/api/e2e/stop-response/release" && req.method === "POST") {
    const pending = pendingStopResponse;
    pendingStopResponse = null;
    const released = Boolean(
      pending && !pending.res.destroyed && !pending.res.writableEnded,
    );
    if (released) {
      pending.res.end(
        [
          { type: "text", content: "Suffix không được phát sau Stop." },
          {
            type: "done",
            conversationId: "conversation-stop-response",
          },
        ].map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
      );
    }
    return sendJson(res, { success: true, released });
  }
  if (
    aiScenario === "stop-response" &&
    path === "/api/ai/conversations/conversation-stop-response" &&
    req.method === "GET"
  ) {
    return sendJson(res, {
      success: true,
      data: {
        conversationId: "conversation-stop-response",
        title: "E2E stopped response",
        messages: [
          {
            _id: "message-user-stop-response",
            role: "user",
            content: "Dừng câu trả lời đang phát",
          },
          {
            _id: "message-assistant-stop-response",
            role: "assistant",
            content: "Đoạn phản hồi đã phát trước khi dừng.",
          },
        ],
        context: {},
      },
    });
  }
  if (
    aiScenario === "stop-response" &&
    path === "/api/ai/chat" &&
    req.method === "POST"
  ) {
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    const pending = { res };
    pendingStopResponse = pending;
    res.on("close", () => {
      if (pendingStopResponse === pending) pendingStopResponse = null;
    });
    res.write(
      [
        {
          type: "conversation",
          conversationId: "conversation-stop-response",
        },
        {
          type: "text",
          content: "Đoạn phản hồi đã phát trước khi dừng.",
        },
      ].map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
    );
    return;
  }
  if (aiScenario === "conversation-switch" && path === "/api/ai/history") {
    return sendJson(res, {
      success: true,
      data: {
        conversationId: "conversation-a",
        messages: [
          {
            _id: "message-a-user-existing",
            role: "user",
            content: "Câu hỏi trước đó ở phiên A",
          },
        ],
      },
    });
  }
  if (
    aiScenario === "conversation-switch" &&
    path === "/api/ai/conversations"
  ) {
    return sendJson(res, {
      success: true,
      data: [
        {
          _id: "conversation-a",
          title: "Phiên A",
          updatedAt: new Date().toISOString(),
        },
        {
          _id: "conversation-b",
          title: "Phiên B",
          updatedAt: new Date().toISOString(),
        },
      ],
    });
  }
  if (
    aiScenario === "conversation-switch" &&
    path === "/api/ai/conversations/conversation-a" &&
    req.method === "GET"
  ) {
    return sendJson(res, {
      success: true,
      data: {
        conversationId: "conversation-a",
        title: "Phiên A",
        messages: [
          {
            _id: "message-a-user",
            role: "user",
            content: "Tiếp tục trả lời ở phiên A",
          },
          ...(aiSwitchStreamCompleted
            ? [
                {
                  _id: "message-a-assistant",
                  role: "assistant",
                  content: "Phản hồi A đã hoàn tất ở nền",
                },
              ]
            : []),
        ],
        context: {},
      },
    });
  }
  if (
    aiScenario === "conversation-switch" &&
    path === "/api/ai/conversations/conversation-b" &&
    req.method === "GET"
  ) {
    return sendJson(res, {
      success: true,
      data: {
        conversationId: "conversation-b",
        title: "Phiên B",
        messages: [
          {
            _id: "message-b-assistant",
            role: "assistant",
            content:
              "Nội dung ổn định của phiên B. [Nguồn phiên B](/exercises)",
          },
        ],
        context: {},
      },
    });
  }
  if (
    aiScenario === "conversation-switch" &&
    path === "/api/ai/chat" &&
    req.method === "POST"
  ) {
    aiSwitchStreamCompleted = false;
    let disconnected = false;
    res.on("close", () => {
      if (!res.writableEnded) disconnected = true;
    });
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.write(
      [
        'data: {"type":"conversation","conversationId":"conversation-a"}',
        "",
        'data: {"type":"text","content":"Phản hồi A đang chạy... "}',
        "",
      ].join("\n") + "\n",
    );
    setTimeout(() => {
      if (disconnected) return;
      aiSwitchStreamCompleted = true;
      res.end(
        [
          'data: {"type":"text","content":"và đã hoàn tất ở nền"}',
          "",
          'data: {"type":"done","conversationId":"conversation-a"}',
          "",
        ].join("\n") + "\n",
      );
    }, 3000);
    return;
  }
  if (
    aiScenario === "paced-final" &&
    path === "/api/ai/conversations/conversation-paced-final" &&
    req.method === "GET"
  ) {
    return sendJson(res, {
      success: true,
      data: {
        conversationId: "conversation-paced-final",
        title: "E2E progressive response",
        messages: [
          {
            _id: "message-user-paced-final",
            role: "user",
            content: "Trả lời tăng dần cho tôi",
          },
          {
            _id: "message-assistant-paced-final",
            role: "assistant",
            content: PACED_AI_RESPONSE,
          },
        ],
        context: {},
      },
    });
  }
  if (
    aiScenario === "paced-final" &&
    path === "/api/ai/chat" &&
    req.method === "POST"
  ) {
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.end(
      [
        { type: "conversation", conversationId: "conversation-paced-final" },
        { type: "text", content: PACED_AI_RESPONSE },
        { type: "done", conversationId: "conversation-paced-final" },
      ].map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
    );
    return;
  }
  if (path === "/api/ai/conversations" || path === "/api/ai/history") {
    return sendJson(res, { success: true, data: [] });
  }
  if (path === "/api/ai/credits" && req.method === "GET") {
    return sendJson(res, {
      success: true,
      data: {
        quota: {
          serviceKey: "ai_credits",
          tier: "user",
          limit: 20,
          remaining: 18,
          resetAt: null,
          windows: [
            { key: "daily", limit: 20, remaining: 18, resetAt: null, periodLabel: "24 giờ" },
            { key: "monthly", limit: 80, remaining: 78, resetAt: null, periodLabel: "30 ngày" },
          ],
        },
        costs: { chat: 1, chat_image: 2, smart_search_surcharge: 4, meal_scan: 2 },
      },
    });
  }
  if (
    path === "/api/ai/conversations/conversation-e2e" &&
    req.method === "GET"
  ) {
    return sendJson(res, {
      success: true,
      data: {
        conversationId: "conversation-e2e",
        title: "E2E conversation",
        messages: [
          {
            _id: "message-user-e2e",
            role: "user",
            content: "Tạo một buổi tập an toàn",
          },
          {
            _id: "message-assistant-e2e",
            role: "assistant",
            content: "Phản hồi AI deterministic",
          },
        ],
        context: {},
      },
    });
  }
  if (path === "/api/ai/chat" && req.method === "POST") {
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.end(
      [
        'data: {"type":"conversation","conversationId":"conversation-e2e"}',
        "",
        'data: {"type":"text","content":"Phản hồi AI deterministic"}',
        "",
        'data: {"type":"done","conversationId":"conversation-e2e"}',
        "",
      ].join("\n"),
    );
    return;
  }
  if (path === "/api/recipes/categories" || path === "/api/recipes/areas") {
    return sendJson(res, { success: true, data: [] });
  }

  return req.method === "GET"
    ? sendJson(res, {
        success: true,
        data: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
      })
    : sendJson(res, { success: true, data: {} });
};

const server = http.createServer((req, res) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, X-CSRF-Token, X-E2E-Role, X-E2E-Trainer-Access, X-E2E-Ai-Scenario, X-Request-Id",
    );
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    res.setHeader("Access-Control-Expose-Headers", "X-CSRF-Token");
  }
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }
  const path = new URL(req.url, `http://127.0.0.1:${PORT}`).pathname;
  if (path === "/health") return sendJson(res, { success: true });
  if (path.startsWith("/api/")) return handleApi(req, res, path);
  return sendJson(res, { success: false, message: "Not found" }, 404);
});

server.listen(PORT, "127.0.0.1");
const close = () => {
  pendingStopResponse?.res.destroy();
  pendingStopResponse = null;
  server.close(() => process.exit(0));
};
process.on("SIGTERM", close);
process.on("SIGINT", close);
