import { randomUUID } from "node:crypto";
import { member } from "../../../tests/customerFixtures";
import { ok, profile, settings, tokens } from "../../../tests/fixtures";
import {
  assessments, calendar, dailyHabit, day, habit, history, progress, target, timeline, week,
} from "../../../tests/journalFixtures";
import type { Session } from "../../auth/session";
import { ApiError } from "../client";

const key = day.dateKey;
const id = profile.id;
const root = "/daily-journals/" + key;
const habits = "/coaching-habits";
const date = week.weekStartDateKey;
const weekly = "/weekly-checkins/" + date;
const command = { expectedRevision: 1, requestId: randomUUID() };
const save = { ...command, patch: { wellness: { steps: 1234 } } };
const correction = { ...save, reason: "Đo lại" };
const definition = {
  title: habit.title, category: habit.category, schedule: dailyHabit.schedule, requestId: randomUUID(),
};
const edit = { ...definition, expectedVersion: 1 };
const status = { requestId: randomUUID(), expectedVersion: 1, status: "paused" } as const;
const body = { ...command, patch: { body: { weightKg: 63.5 } } };
const amend = { ...body, reason: "Đo lại" };

const cases: [string, string, (session: Session) => Promise<unknown>, object, object?][] = [
  ["GET", root, s => s.journal.day(key), day],
  ["PUT", root, s => s.journal.save(key, save), day, save],
  ["POST", root + "/submit", s => s.journal.submit(key, command), day, command],
  ["POST", root + "/corrections", s => s.journal.correct(key, correction), day, correction],
  ["GET", root + "/timeline", s => s.journal.timeline(key), timeline],
  ["GET", "/wellness-targets/me?dateKey=" + key, s => s.journal.target(key), target],
  ["GET", habits + "/me?dateKey=" + key, s => s.journal.habits(key), { dateKey: key, items: [dailyHabit] }],
  ["POST", habits, s => s.journal.createHabit(definition), habit, definition],
  ["PUT", habits + "/" + id, s => s.journal.updateHabit(id, edit), habit, edit],
  ["POST", habits + "/" + id + "/status", s => s.journal.changeStatus(id, status), habit, status],
  ["GET", "/weekly-checkins/me", s => s.progress.periods(), calendar],
  ["GET", weekly, s => s.progress.week(date), week],
  ["PUT", weekly, s => s.progress.save(date, body), week, body],
  ["POST", weekly + "/submit", s => s.progress.submit(date, command), week, command],
  ["POST", weekly + "/corrections", s => s.progress.correct(date, amend), week, amend],
  ["GET", weekly + "/revisions?page=1&limit=20", s => s.progress.history(date), history],
  ["GET", "/progress?days=30", s => s.progress.summary(30), progress],
  ["GET", "/body-assessments?page=1&limit=20", s => s.progress.assessments(1), assessments],
];

it.each(cases.map(([method, path, run, data, input]) => ({ method, path, run, data, input })))(
  "$method $path kiểm tra Bearer và từ chối dữ liệu ngoài DTO", async ({ method, path, run, data, input }) => {
    const { session, fetchImpl } = member();
    await session.restore();
    fetchImpl.mockResolvedValueOnce(ok({ ...data, _id: id })).mockResolvedValueOnce(ok(data));
    await expect(run(session)).rejects.toThrow(ApiError);
    await expect(run(session)).resolves.toEqual(data);
    const [url, options] = fetchImpl.mock.calls.at(-1);
    expect(url).toBe(settings.baseUrl + "/api/v1" + path);
    expect(options.method).toBe(method);
    expect(options.credentials).toBe("omit");
    expect(options.headers.Authorization === "Bearer " + tokens(1).accessToken).toBe(true);
    expect(options.body && JSON.parse(options.body)).toEqual(input);
  },
);

it("bác tham số sai trước khi gửi", async () => {
  const { session, fetchImpl } = member();
  await session.restore();
  await expect(session.journal.day("2026-02-30")).rejects.toThrow(ApiError);
  await expect(session.journal.updateHabit("../foo", edit)).rejects.toThrow(ApiError);
  await expect(session.journal.save(key, { ...save, expectedRevision: -1 })).rejects.toThrow(ApiError);
  await expect(session.progress.week("x")).rejects.toThrow(ApiError);
  await expect(session.progress.history(date, -1)).rejects.toThrow(ApiError);
  await expect(session.progress.correct(date, { ...amend, reason: "" })).rejects.toThrow(ApiError);
  expect(fetchImpl).toHaveBeenCalledTimes(2);
});
