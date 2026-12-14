import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import request from "supertest";
import {
  clearCollections,
  createTestApp,
  createTestUser,
  setupTestDB,
  teardownTestDB,
  withAuth,
} from "../../__tests__/setup.js";
import { errorHandler } from "../../middlewares/errorHandler.js";
import AuditLog from "../../models/AuditLog.js";
import CoachingHabit from "../../models/CoachingHabit.js";
import DailyJournal from "../../models/DailyJournal.js";
import FitnessSubscription from "../../models/FitnessSubscription.js";
import Order from "../../models/Order.js";
import TrainingSchedule from "../../models/TrainingSchedule.js";
import WeeklyCheckin from "../../models/WeeklyCheckin.js";
import progressRoutes from "../../routes/progress.routes.js";
import { getClientProgress } from "../../services/progress.service.js";
import {
  addDaysToDateKey,
  getAppDayOfWeek,
  getMonthWeekPeriod,
  getVietnamDateKey,
  getVietnamDayRangeUtc,
} from "../../utils/dateKey.js";

let app;
const today = getVietnamDateKey();
const range = getVietnamDayRangeUtc(today);

const createAssigned = async (suffix) => {
  const trainer = await createTestUser({
    email: "progress-trainer-" + suffix + "@example.com",
    role: "trainer",
  });
  const client = await createTestUser({
    email: "progress-client-" + suffix + "@example.com",
  });
  await Order.create({
    userId: client.user._id,
    trainerId: trainer.user._id,
    name: client.user.name,
    email: client.user.email,
    package: "PT",
    sessions: 5,
    totalSessions: 5,
    status: "approved",
  });
  return { client, trainer };
};

beforeAll(async () => {
  await setupTestDB();
  app = createTestApp();
  app.use("/api/progress", progressRoutes);
  app.use(errorHandler);
});

afterEach(async () => {
  vi.useRealTimers();
  await clearCollections();
});
afterAll(teardownTestDB);

describe("Progress Hub API", () => {
  it("loads circumference-only reports and derives ratio from the same record", async () => {
    const { client, trainer } = await createAssigned("circumference-only");
    await WeeklyCheckin.create({ clientId: client.user._id, weekStartDateKey: getMonthWeekPeriod(today).startDateKey,
      status: "submitted", body: { waistCm: 80, hipCm: 100, abdomenCm: 86 } });
    const own = await withAuth(request(app).get("/api/progress?days=30"), client.accessToken);
    const coach = await withAuth(request(app).get(`/api/progress/trainer/clients/${client.user._id}?days=30`), trainer.accessToken);
    expect(own.status).toBe(200);
    expect(own.body.data.bodyProgress).toMatchObject({
      hipCm: { current: { value: 100 } }, abdomenCm: { current: { value: 86 } },
      waistHipRatio: { unit: "", current: { value: 0.8 } },
    });
    expect(coach.body.data.bodyProgress).toEqual(own.body.data.bodyProgress);
  });
  it("accepts a six-month range for the authenticated client", async () => {
    const assigned = await createAssigned("six-month-range");

    const response = await withAuth(
      request(app).get("/api/progress?days=180"),
      assigned.client.accessToken,
    );

    expect(response.status).toBe(200);
    expect(response.body.data.range.days).toBe(180);
  });

  it("builds Fitness+ progress from self-saved draft data only", async () => {
    const client = await createTestUser({
      email: "progress-fitness-self-managed@example.com",
    });
    await FitnessSubscription.create({
      userId: client.user._id,
      planCode: "fitness_plus_max",
      planTitle: "Toàn diện",
      billingCycle: "month",
      amount: 299000,
      startDate: new Date(Date.now() - 60_000),
      endDate: new Date(Date.now() + 86_400_000),
      status: "active",
    });
    await Promise.all([
      DailyJournal.create({
        clientId: client.user._id,
        trainerIdAtCreation: client.user._id,
        dateKey: today,
        status: "draft",
        wellness: { energy: 8 },
        revision: 1,
      }),
      WeeklyCheckin.create({
        clientId: client.user._id,
        trainerIdAtCreation: client.user._id,
        weekStartDateKey: getMonthWeekPeriod(today).startDateKey,
        status: "draft",
        body: { weightKg: 70, waistCm: 80 },
        revision: 1,
      }),
    ]);

    const response = await withAuth(
      request(app).get("/api/progress?days=30"),
      client.accessToken,
    );

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      accessMode: "self_managed",
      wellness: { energy: { latest: 8 } },
      bodyProgress: {
        weightKg: { current: { value: 70 } },
        waistCm: { current: { value: 80 } },
      },
    });
    expect(response.body.data.compliance.scheduleAttendance.percent).toBeNull();
  });

  it("keeps legacy and canonical month-start reports distinct at the range boundary", async () => {
    const assigned = await createAssigned("month-start-boundary");
    await WeeklyCheckin.create([
      {
        clientId: assigned.client.user._id,
        trainerIdAtCreation: assigned.trainer.user._id,
        weekStartDateKey: "2026-09-28",
        status: "submitted",
        body: { weightKg: 73 },
      },
      {
        clientId: assigned.client.user._id,
        trainerIdAtCreation: assigned.trainer.user._id,
        weekStartDateKey: "2026-10-01",
        status: "submitted",
        body: { weightKg: 72 },
      },
      {
        clientId: assigned.client.user._id,
        trainerIdAtCreation: assigned.trainer.user._id,
        weekStartDateKey: "2026-10-02",
        status: "draft",
        body: { weightKg: 99 },
      },
      {
        clientId: assigned.client.user._id,
        trainerIdAtCreation: assigned.trainer.user._id,
        weekStartDateKey: "2026-10-05",
        status: "reviewed",
        body: { weightKg: 71 },
      },
      {
        clientId: assigned.client.user._id,
        trainerIdAtCreation: assigned.trainer.user._id,
        weekStartDateKey: "2026-10-12",
        status: "submitted",
        body: { weightKg: 70 },
      },
    ]);

    const progress = await getClientProgress({
      clientId: assigned.client.user._id,
      days: 7,
      now: new Date("2026-10-02T12:00:00+07:00"),
    });

    expect(progress.bodyProgress.weightKg.series).toEqual([
      { dateKey: "2026-09-28", periodStartDateKey: "2026-09-28", value: 73 },
      { dateKey: "2026-10-01", periodStartDateKey: "2026-10-01", value: 72 },
      { dateKey: "2026-10-05", periodStartDateKey: "2026-10-01", value: 71 },
    ]);
  });

  it("includes only the current canonical draft for self-managed progress at month start", async () => {
    // The subscription check reads the system clock separately from the report date.
    const now = new Date("2026-10-01T12:00:00+07:00");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);

    const client = await createTestUser({
      email: "progress-month-start-self-managed@example.com",
    });
    await FitnessSubscription.create({
      userId: client.user._id,
      planCode: "fitness_plus_max",
      planTitle: "Toàn diện",
      billingCycle: "month",
      amount: 299000,
      startDate: new Date("2026-09-01T00:00:00+07:00"),
      endDate: new Date("2026-11-01T00:00:00+07:00"),
      status: "active",
    });
    await WeeklyCheckin.create([
      {
        clientId: client.user._id,
        trainerIdAtCreation: client.user._id,
        weekStartDateKey: "2026-10-05",
        status: "draft",
        body: { waistCm: 80 },
      },
      {
        clientId: client.user._id,
        trainerIdAtCreation: client.user._id,
        weekStartDateKey: "2026-10-12",
        status: "draft",
        body: { waistCm: 79 },
      },
    ]);

    const progress = await getClientProgress({
      clientId: client.user._id,
      days: 7,
      now,
    });

    expect(progress.bodyProgress.waistCm.series).toEqual([
      { dateKey: "2026-10-05", periodStartDateKey: "2026-10-01", value: 80 },
    ]);
  });

  it("keeps the complete six-month body series beyond the old 20-report cap", async () => {
    const assigned = await createAssigned("six-month-series");
    const reports = Array.from({ length: 25 }, (_, index) => ({
      clientId: assigned.client.user._id,
      trainerIdAtCreation: assigned.trainer.user._id,
      weekStartDateKey: addDaysToDateKey(today, -7 * (24 - index)),
      body: { weightKg: 80 - index * 0.2 },
      status: "submitted",
      submittedAt: new Date(),
    }));
    await WeeklyCheckin.create(reports);

    const response = await withAuth(
      request(app).get("/api/progress?days=180"),
      assigned.client.accessToken,
    );

    expect(response.body.data.bodyProgress.weightKg.series).toHaveLength(25);
    expect(response.body.data.bodyProgress.weightKg.current.dateKey).toBe(today);
  });

  it("audits a direct admin read without storing body measurements", async () => {
    const assigned = await createAssigned("admin-audit");
    const admin = await createTestUser({
      email: "progress-admin-audit@example.com",
      role: "admin",
    });
    await WeeklyCheckin.create({
      clientId: assigned.client.user._id,
      trainerIdAtCreation: assigned.trainer.user._id,
      weekStartDateKey: today,
      body: { weightKg: 69, waistCm: 82 },
      status: "submitted",
      submittedAt: new Date(),
    });

    const response = await withAuth(
      request(app).get(
        "/api/progress/trainer/clients/" +
          assigned.client.user._id +
          "?days=30",
      ),
      admin.accessToken,
    );
    const audit = await AuditLog.findOne({
      actorId: admin.user._id,
      action: "read_client_progress",
      targetId: assigned.client.user._id,
    }).lean();

    expect(response.status).toBe(200);
    expect(audit).toMatchObject({
      actorRole: "admin",
      targetType: "user",
      metadata: { days: 30, formulaVersion: "progress-v4" },
    });
    expect(JSON.stringify(audit.metadata)).not.toMatch(/69|82|weight|waist/i);
  });

  it("shares submitted waist-only body progress with the authorized trainer", async () => {
    const assigned = await createAssigned("body-progress");
    await WeeklyCheckin.create({
      clientId: assigned.client.user._id,
      trainerIdAtCreation: assigned.trainer.user._id,
      weekStartDateKey: today,
      body: { waistCm: 82 },
      status: "submitted",
      submittedAt: new Date(),
    });

    const own = await withAuth(
      request(app).get("/api/progress?days=30"),
      assigned.client.accessToken,
    );
    const trainer = await withAuth(
      request(app).get(
        "/api/progress/trainer/clients/" +
          assigned.client.user._id +
          "?days=30",
      ),
      assigned.trainer.accessToken,
    );

    expect(own.body.data.bodyProgress).toMatchObject({
      waistCm: {
        current: { dateKey: today, value: 82 },
        delta: null,
        series: [{ dateKey: today, value: 82 }],
      },
      weightKg: { current: null, delta: null, series: [] },
    });
    expect(trainer.body.data.bodyProgress).toEqual(
      own.body.data.bodyProgress,
    );
  });

  it("excludes draft journals until the client submits them", async () => {
    const assigned = await createAssigned("submitted-journal");
    const journal = await DailyJournal.create({
      clientId: assigned.client.user._id,
      trainerIdAtCreation: assigned.trainer.user._id,
      dateKey: today,
      status: "draft",
      wellness: { energy: 8 },
      revision: 1,
    });

    const readLatestEnergy = async () => {
      const response = await withAuth(
        request(app).get("/api/progress?days=7"),
        assigned.client.accessToken,
      );
      return response.body.data.wellness.energy.latest;
    };

    const draftEnergy = await readLatestEnergy();
    await DailyJournal.updateOne(
      { _id: journal._id },
      { $set: { status: "submitted", submittedAt: new Date() } },
    );
    const submittedEnergy = await readLatestEnergy();

    expect([draftEnergy, submittedEnergy]).toEqual([null, 8]);
  });

  it("shares canonical metrics while excluding client-private habits from trainer input", async () => {
    const assigned = await createAssigned("shared");
    const lineageKey = "71111111-1111-4111-8111-111111111111";
    const habit = await CoachingHabit.create({
      clientId: assigned.client.user._id,
      trainerIdAtCreation: assigned.trainer.user._id,
      createdById: assigned.client.user._id,
      createdByRole: "user",
      lineageKey,
      version: 1,
      status: "active",
      title: "Private habit",
      category: "recovery",
      schedule: {
        daysOfWeek: [getAppDayOfWeek(today)],
        startDateKey: today,
      },
      visibility: "private",
      commandActorId: assigned.client.user._id,
      commandType: "create",
      commandRequestId: "72222222-2222-4222-8222-222222222222",
      payloadFingerprint: "a".repeat(64),
    });
    await DailyJournal.create({
      clientId: assigned.client.user._id,
      trainerIdAtCreation: assigned.trainer.user._id,
      dateKey: today,
      status: "submitted",
      submittedAt: new Date(),
      wellness: { sleepHours: 8, energy: 7 },
      habitCompletions: [
        {
          habitId: habit._id,
          lineageKey,
          version: 1,
          titleSnapshot: habit.title,
          status: "completed",
          recordedAt: new Date(),
        },
      ],
      revision: 1,
    });
    await TrainingSchedule.create({
      trainerId: assigned.trainer.user._id,
      clientId: assigned.client.user._id,
      clientName: assigned.client.user.name,
      occurrenceDateKey: today,
      startAt: new Date(range.start.getTime() + 8 * 60 * 60 * 1000),
      endAt: new Date(range.start.getTime() + 9 * 60 * 60 * 1000),
      dayOfWeek: getAppDayOfWeek(today),
      startTime: "08:00",
      endTime: "09:00",
      exerciseType: "Strength",
      status: "completed",
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    });

    const own = await withAuth(
      request(app).get("/api/progress?days=7"),
      assigned.client.accessToken,
    );
    const trainer = await withAuth(
      request(app).get(
        "/api/progress/trainer/clients/" +
          assigned.client.user._id +
          "?days=7",
      ),
      assigned.trainer.accessToken,
    );

    expect(own.status).toBe(200);
    expect(own.headers["cache-control"]).toContain("private");
    expect(own.body.data).toMatchObject({
      formulaVersion: "progress-v4",
      range: { days: 7 },
      compliance: {
        scheduleAttendance: { percent: 100 },
        habitCompliance: { numerator: 1, denominator: 1, percent: 100 },
      },
      wellness: { sleepHours: { average: 8, count: 1 } },
    });
    expect(trainer.status).toBe(200);
    expect(trainer.body.data.compliance.scheduleAttendance).toEqual(
      own.body.data.compliance.scheduleAttendance,
    );
    expect(trainer.body.data.compliance.habitCompliance).toEqual({
      numerator: 0,
      denominator: 0,
      percent: null,
    });
  });

  it("recomputes current metrics after a trainer edits and deletes source data", async () => {
    const assigned = await createAssigned("source-refresh");
    const schedule = await TrainingSchedule.create({
      trainerId: assigned.trainer.user._id,
      clientId: assigned.client.user._id,
      clientName: assigned.client.user.name,
      occurrenceDateKey: today,
      startAt: new Date(range.start.getTime() + 8 * 60 * 60 * 1000),
      endAt: new Date(range.start.getTime() + 9 * 60 * 60 * 1000),
      dayOfWeek: getAppDayOfWeek(today),
      startTime: "08:00",
      endTime: "09:00",
      exerciseType: "Strength",
      status: "scheduled",
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    });

    const readPercent = async () => {
      const response = await withAuth(
        request(app).get("/api/progress?days=7"),
        assigned.client.accessToken,
      );
      return response.body.data.compliance.scheduleAttendance.percent;
    };

    const beforeEdit = await readPercent();
    await TrainingSchedule.updateOne(
      { _id: schedule._id },
      { $set: { status: "completed" } },
    );
    const afterEdit = await readPercent();
    await TrainingSchedule.deleteOne({ _id: schedule._id });
    const afterDelete = await readPercent();

    expect([beforeEdit, afterEdit, afterDelete]).toEqual([null, 100, null]);
  });
  it("rejects invalid ranges and trainer IDOR, then revokes access immediately", async () => {
    const assigned = await createAssigned("idor");
    const outsider = await createAssigned("outsider");
    const invalid = await withAuth(
      request(app).get("/api/progress?days=365"),
      assigned.client.accessToken,
    );
    const denied = await withAuth(
      request(app).get(
        "/api/progress/trainer/clients/" +
          assigned.client.user._id +
          "?days=7",
      ),
      outsider.trainer.accessToken,
    );
    await Order.updateMany(
      { userId: assigned.client.user._id },
      { $set: { sessions: 0 } },
    );
    const ownHistory = await withAuth(
      request(app).get("/api/progress?days=30"),
      assigned.client.accessToken,
    );
    const revoked = await withAuth(
      request(app).get(
        "/api/progress/trainer/clients/" +
          assigned.client.user._id +
          "?days=30",
      ),
      assigned.trainer.accessToken,
    );

    expect(invalid.status).toBe(400);
    expect(denied.status).toBe(403);
    expect(ownHistory.status).toBe(403);
    expect(revoked.status).toBe(403);
  });
});
