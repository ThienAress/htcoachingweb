import { randomUUID } from "node:crypto";
import { inbox, item, member, packages, preferences, preview, today, training } from "../../../tests/customerFixtures";
import { ok, pending, profile, settings, tokens } from "../../../tests/fixtures";
import type { Session } from "../../auth/session";
import { ApiError } from "../client";

const prompt = {
  eligible: true, hasActiveCustomerPlan: true, hasCoaching: true,
  hasSelfAssessmentHistory: false, accessMode: "coaching",
};
const updated = {
  inAppEnabled: true, journal: true, weekly: true, comments: false, expectedRevision: 3,
};
const actions: [string, string, (s: Session) => Promise<unknown>, object, object?][] = [
  ["GET", "/today/2026-12-18", s => s.customer.today(today.dateKey), today],
  ["GET", "/today/prompt-eligibility", s => s.customer.promptEligibility(), prompt],
  ["GET", "/me/training?limit=100", s => s.customer.training(), training],
  ["GET", "/me/packages", s => s.customer.packages(), packages],
  ["GET", "/notifications?status=unread&page=2&limit=20", s => s.customer.notifications("unread", 2), inbox],
  ["POST", "/notifications/" + item.id + "/read", s => s.customer.read(item.id), { ...item, readAt: item.createdAt }],
  ["POST", "/notifications/read-all", s => s.customer.readAll(), { updated: 1 }],
  ["GET", "/notifications/preferences", s => s.customer.preferences(), preferences],
  ["PUT", "/notifications/preferences", s => s.customer.savePreferences(updated), preferences, updated],
  ["GET", "/me/deletion-preview", s => s.customer.deletionPreview(), preview],
  ["DELETE", "/me", s => s.deleteAccount(true), { deleted: true }, { confirm: true, acknowledgedLosses: true }],
];

const cases = actions.map(([method, path, act, dto, body]) => ({ method, path, act, dto, body }));

it.each(cases)("$method $path kiểm tra hợp đồng gửi và nhận", async ({ method, path, act, dto, body }) => {
  const { fetchImpl, session, store } = member();
  await session.restore();
  fetchImpl.mockResolvedValueOnce(ok({ ...dto, _id: profile.id })).mockResolvedValueOnce(ok(dto));
  await expect(act(session)).rejects.toThrow(ApiError);
  expect(store.clear).not.toHaveBeenCalled();
  await expect(act(session)).resolves.toEqual(dto);
  expect(fetchImpl).toHaveBeenLastCalledWith(settings.baseUrl + "/api/v1" + path, expect.objectContaining({
    method, credentials: "omit",
    headers: expect.objectContaining({ Authorization: "Bearer " + tokens(1).accessToken }),
  }));
  const sent = fetchImpl.mock.calls.at(-1)[1].body;
  expect(sent && JSON.parse(sent)).toEqual(body);
  expect(store.clear).toHaveBeenCalledTimes(method === "DELETE" ? 1 : 0);
});

it("chặn tham số sai trước khi gọi mạng", async () => {
  const { fetchImpl, session } = member();
  await session.restore();
  await expect(session.customer.today("2026-02-29")).rejects.toThrow(ApiError);
  await expect(session.customer.notifications("all", 0)).rejects.toThrow(ApiError);
  await expect(session.customer.read("../read-all")).rejects.toThrow(ApiError);
  await expect(session.customer.savePreferences({ ...updated, expectedRevision: -1 })).rejects.toThrow(ApiError);
  expect(fetchImpl).toHaveBeenCalledTimes(2);
});

it("đăng nhập lại nhầm tài khoản kết thúc phiên vừa cấp và giữ nguyên chủ tài khoản", async () => {
  const { fetchImpl, session, store } = member();
  await session.restore();
  const other = tokens(2);
  other.user.id = randomUUID();
  fetchImpl.mockResolvedValueOnce(ok(other)).mockResolvedValueOnce(ok({ loggedOut: true })).mockResolvedValueOnce(ok(preview));
  await expect(session.reauthenticate({
    provider: "google", body: { idToken: randomUUID(), clientType: "android" },
  })).rejects.toThrow(/đúng tài khoản/);
  expect(store.save).toHaveBeenCalledTimes(1);
  expect(fetchImpl).toHaveBeenLastCalledWith(expect.stringContaining("/auth/logout"),
    expect.objectContaining({ headers: expect.objectContaining({ Authorization: "Bearer " + other.accessToken }) }));
  await expect(session.customer.deletionPreview()).resolves.toEqual(preview);
  expect(fetchImpl).toHaveBeenLastCalledWith(expect.stringContaining("/me/deletion-preview"),
    expect.objectContaining({ headers: expect.objectContaining({ Authorization: "Bearer " + tokens(1).accessToken }) }));
});

it("yêu cầu khi đang lưu phiên đăng nhập lại chờ đúng phiên mới", async () => {
  const { fetchImpl, session, store } = member();
  await session.restore();
  const saving = pending<void>();
  const saved = pending<void>();
  store.save.mockImplementationOnce(() => {
    saving.resolve();
    return saved.promise;
  });
  fetchImpl.mockImplementation((url: string) => {
    if (url.endsWith("/auth/google")) return ok(tokens(2));
    if (url.endsWith("/auth/logout")) return ok({ loggedOut: true });
    return ok(preview);
  });
  const login = session.reauthenticate({
    provider: "google", body: { idToken: randomUUID(), clientType: "ios" },
  });
  await saving.promise;
  const read = session.customer.deletionPreview();
  saved.resolve();
  await login;
  await expect(read).resolves.toEqual(preview);
  expect(fetchImpl).toHaveBeenCalledWith(expect.stringContaining("/me/deletion-preview"),
    expect.objectContaining({ headers: expect.objectContaining({ Authorization: "Bearer " + tokens(2).accessToken }) }));
});
