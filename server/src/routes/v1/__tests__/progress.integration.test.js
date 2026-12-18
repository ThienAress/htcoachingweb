import * as schemas from "@htcoaching/contracts";
import { expect, it, vi } from "vitest";
import BodyAssessment from "../../../models/BodyAssessment.js";
import WeeklyCheckin from "../../../models/WeeklyCheckin.js";
import WeeklyCheckinRevision from "../../../models/WeeklyCheckinRevision.js";
import { reportingCalendar } from "../../../services/customerProgress.service.js";
import { reviewWeeklyCheckin } from "../../../services/weeklyCheckinReview.service.js";
import {
  addDaysToDateKey, getMonthWeekPeriod, getPreviousMonthWeekPeriod, getVietnamDateKey,
} from "../../../utils/dateKey.js";
import { command, customerFixture, data } from "./customerFixture.js";

const member = customerFixture();
const day = getVietnamDateKey();
const week = getMonthWeekPeriod(day).startDateKey;
const previous = getPreviousMonthWeekPeriod(day).startDateKey;
const root = "/weekly-checkins/";
const base = root + week;
const submit = base + "/submit";
const correct = base + "/corrections";
const history = base + "/revisions";
const progress = "/progress?days=30";
const assessments = "/body-assessments";
const send = (...args) => member.send(...args);
const read = response => data(response, schemas.weeklyCheckinResponse);
const draft = (revision = 0, weightKg = 64) => ({
  ...command(revision), patch: { body: { weightKg, hipCm: 100, waistCm: 76 } },
});
const report = async () => data(await send("get", progress), schemas.progressResponse);

it("yêu cầu Bearer, bác cookie, khóa kỳ không hợp lệ, thêm trường và phân trang sai", async () => {
  await member.checkRoutes([
    ["get", root + "me"], ["get", base], ["put", base], ["post", submit],
    ["post", correct], ["get", history], ["get", progress], ["get", assessments],
  ]);
  for (const path of [root + addDaysToDateKey(week, 1), history + "?limit=51",
    root + "2026-02-30", "/progress?days=31", assessments + "?page=0"]) {
    expect((await send("get", path)).status, path).toBe(400);
  }
  expect((await send("put", base).send(draft(0, 29))).status).toBe(400);
  expect((await send("post", submit).send({ ...command(1), clientId: member.trainer.id })).status).toBe(400);
  expect((await send("post", correct).send({ ...draft(1), reason: "  " })).status).toBe(400);
  vi.stubEnv("TODAY_WEEKLY_CHECKIN_WRITES_ENABLED", "false");
  expect(read(await send("get", base)).writeMode).toBe("closed");
  expect((await send("put", base).send(draft())).status).toBe(503);
});

it("trả các kỳ của bốn tháng theo ngày Việt Nam, kể cả tuần gộp", async () => {
  const result = data(await send("get", root + "me"), schemas.weeklyPeriodsResponse);
  expect(result.today).toBe(day);
  expect(new Set(result.periods.map(item => item.startDateKey.slice(0, 7))).size).toBe(4);
  expect(result.periods).toContainEqual(getMonthWeekPeriod(day));
  expect(reportingCalendar(new Date("2026-11-30T16:59:59Z")).today).toBe("2026-11-30");
  const midnight = reportingCalendar(new Date("2026-11-30T17:00:00Z"));
  expect(midnight.today).toBe("2026-12-01");
  expect(midnight.periods).toContainEqual({
    index: 1, startDateKey: "2026-12-07", rangeStartDateKey: "2026-12-01", endDateKey: "2026-12-13",
  });
});

it("lưu và gửi trùng, duyệt, cập nhật một lần, lọc nội dung lịch sử và tổng hợp số đo", async () => {
  expect(read(await send("get", base))).toMatchObject({
    revision: 0, status: "draft", writeMode: "current", checkinId: null,
  });
  expect((await send("post", submit).send(command(0))).status).toBe(404);
  const save = draft();
  const saved = await send("put", base).send(save);
  expect(saved.headers["ratelimit-limit"]).toBe("60");
  expect(read(saved).revision).toBe(1);
  expect(read(await send("put", base).send(save)).revision).toBe(1);
  expect((await report()).bodyProgress.weightKg.current).toBeNull();
  const input = command(1);
  const results = await Promise.all([send("post", submit).send(input), send("post", submit).send(input)]);
  for (const response of results) expect(read(response)).toMatchObject({ revision: 2, status: "submitted" });
  expect(await WeeklyCheckin.countDocuments()).toBe(1);
  expect(await WeeklyCheckinRevision.countDocuments()).toBe(2);
  expect((await send("post", submit).send(command(2))).status).toBe(409);
  const review = { message: "Duy trì đều", rating: 8 };
  await reviewWeeklyCheckin({
    actor: { id: member.trainer.id, role: "trainer" }, clientId: member.user.id,
    weekStartDateKey: week, review, ...command(2),
  });
  expect(read(await send("get", base))).toMatchObject({ status: "reviewed", trainerReview: review });
  expect((await send("put", base).send(draft(3, 65))).status).toBe(409);
  const correction = { ...draft(3, 65), reason: "Đo lại" };
  expect((await send("post", correct).send({ ...correction, ...command(2) })).status).toBe(409);
  for (let i = 0; i < 2; i++) {
    expect(read(await send("post", correct).send(correction))).toMatchObject({
      correctionCount: 1, revision: 4, trainerReview: null, status: "submitted",
    });
  }
  expect((await send("post", correct).send({ ...draft(4), reason: "Thử lại" })).status).toBe(409);
  const page = data(await send("get", history + "?limit=2&page=1"), schemas.weeklyHistoryResponse);
  expect(page.total).toBe(4);
  expect(page.items).toMatchObject([
    { action: "correction", reason: "Đo lại", changes: [{ field: "weightKg", before: 64, after: 65 }] },
    { action: "review", changes: [], reason: "" },
  ]);
  const response = await send("get", progress);
  expect(response.headers["ratelimit-limit"]).toBe("120");
  const result = data(response, schemas.progressResponse);
  expect(result.bodyProgress.waistHipRatio.current.value).toBe(0.76);
  expect(result.bodyProgress.weightKg.series).toHaveLength(1);
  expect(result.compliance).toHaveProperty("workoutCompletion");
});

it("chỉ cho gửi một lần ở kỳ cũ và chặn hẳn khi hết hạn", async () => {
  const past = root + previous;
  expect(read(await send("put", past).send(draft())).writeMode).toBe("historical");
  read(await send("post", past + "/submit").send(command(1)));
  const rejected = await send("post", past + "/corrections").send({ ...draft(2, 70), reason: "Đo lại" });
  expect(rejected.body.code).toBe("WEEKLY_CHECKIN_HISTORICAL_LOCKED");
  const old = root + getMonthWeekPeriod(addDaysToDateKey(day, -140)).startDateKey;
  expect(read(await send("get", old)).writeMode).toBe("closed");
  expect((await send("put", old).send(draft())).status).toBe(422);
});

it("hết gói bị chặn, HT Fitness+ lưu số đo và sức khỏe cá nhân, không gửi cho HLV", async () => {
  await member.endCoaching();
  for (const path of [base, history, root + "me", progress, assessments]) {
    const denied = await send("get", path);
    expect(denied.status, path).toBe(403);
    expect(denied.body.code).toBe(path.startsWith(root)
      ? "WEEKLY_CHECKIN_ENTITLEMENT_REQUIRED" : "PROGRESS_ENTITLEMENT_REQUIRED");
  }
  expect((await send("put", base).send(draft())).status).toBe(403);
  await member.addFitness();
  expect(read(await send("put", base).send(draft()))).toMatchObject({
    accessMode: "self_managed", status: "draft", trainerReview: null,
  });
  expect((await send("post", submit).send(command(1))).status).toBe(403);
  expect((await send("post", correct).send({ ...draft(1), reason: "Đo lại" })).status).toBe(403);
  expect((await send("get", assessments)).status).toBe(403);
  data(await send("put", "/daily-journals/" + day).send({
    ...command(0), patch: { wellness: { sleepHours: 7.5, pain: 0, painArea: "" } },
  }), schemas.journalDayResponse);
  const result = await report();
  expect(result.accessMode).toBe("self_managed");
  expect(result.compliance).not.toHaveProperty("workoutCompletion");
  expect(result.bodyProgress.weightKg.current.value).toBe(64);
  expect(result.wellness.sleepHours.average).toBe(7.5);
  expect(result.wellness.daily[0]).not.toHaveProperty("painArea");
});

it("chỉ đọc bản đã công bố của chính mình dù có bản nháp mới hơn", async () => {
  const draftSnapshot = { measuredDateKey: day, note: "Riêng tư" };
  const published = {
    measuredDateKey: day, deviceLabel: "Máy A", note: "Đã chia sẻ", publishedAt: new Date(),
    segments: { leftArm: { leanKg: 1.5, fatReferencePercent: 105 } },
  };
  const record = { clientId: member.user.id, revision: 2, weekStartDateKey: week, draft: draftSnapshot };
  await BodyAssessment.create([
    { ...record, published }, { ...record, weekStartDateKey: previous },
    { ...record, clientId: member.trainer.id, published: draftSnapshot },
  ]);
  const page = data(await send("get", assessments + "?limit=20&page=1"), schemas.bodyAssessmentsResponse);
  expect(page.total).toBe(1);
  expect(page.items).toMatchObject([{
    note: "Đã chia sẻ", referenceBasis: null, segments: { leftArm: { leanKg: 1.5 } },
  }]);
  expect(JSON.stringify(page).includes("Riêng tư")).toBe(false);
  expect(data(await send("get", assessments + "?page=2"), schemas.bodyAssessmentsResponse).items).toEqual([]);
});
