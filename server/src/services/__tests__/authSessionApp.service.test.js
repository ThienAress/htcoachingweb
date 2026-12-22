import { createHmac, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import {
  clearCollections, setupTestDB, teardownTestDB, TEST_JWT_SECRET, TEST_REFRESH_SECRET,
} from "../../__tests__/setup.js";
import AuthSession from "../../models/AuthSession.js";
import User from "../../models/User.js";
import { getMetricsSnapshot, resetMetricsForTests } from "../../observability/metrics.js";
import { createAuthSession, rotateAuthSession } from "../authSession.service.js";
import { createAppSession, refreshAppSession, logoutAppSession } from "../authSessionApp.service.js";

const day = 86400000;
const now = Date.UTC(2026, 11, 18, 1);
const appSession = (user, deviceLabel = null) => createAppSession(user, { clientType: "ios", deviceLabel });
const account = (role = "user") => User.create({
  name: "Học viên", email: randomUUID() + "@example.invalid", role, avatar: "pic.jpg",
});
const readSession = (access) => AuthSession.findById(jwt.decode(access).sid).select("+tokenDigest").lean();

beforeAll(setupTestDB);
afterEach(async () => {
  vi.useRealTimers();
  resetMetricsForTests();
  await clearCollections();
});
afterAll(teardownTestDB);

describe("phiên ứng dụng", () => {
  it.each([["user", 30, 90], ["trainer", 14, 30], ["admin", 7, 14]])(
    "đặt và xoay phiên %s đúng giới hạn", async (role, idle, absolute) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(now);
      const user = await account(role);
      const { data } = await appSession(user, "iPhone · iOS 18");
      const original = await readSession(data.accessToken);
      expect(original.createdAt.getTime()).toBe(now);
      expect(original.clientType).toBe("ios");
      expect(original.deviceLabel).toBe("iPhone · iOS 18");
      expect(original.absoluteExpiresAt.getTime()).toBe(now + absolute * day);
      expect(original.idleExpiresAt.getTime()).toBe(now + idle * day);
      const claim = jwt.verify(data.accessToken, TEST_JWT_SECRET, {
        algorithms: ["HS256"], audience: "htcoaching-app",
      });
      expect(claim.auth_time).toBe(now / 1000);
      expect(claim.exp - claim.iat).toBe(900);
      expect(claim.sid === String(original._id)).toBe(true);
      expect(Date.parse(data.accessTokenExpiresAt)).toBe(now + 900000);
      expect(Date.parse(data.refreshTokenExpiresAt)).toBe(now + absolute * day);
      expect(jwt.verify(data.refreshToken, TEST_REFRESH_SECRET).exp).toBe((now + absolute * day) / 1000);
      const verifier = createHmac("sha256", TEST_REFRESH_SECRET)
        .update("htcoaching.refresh-token.v1\0").update(data.refreshToken).digest("hex");
      expect(original.tokenDigest === verifier).toBe(true);

      vi.setSystemTime(now + day);
      const background = await refreshAppSession(data.refreshToken, "background");
      const afterBackground = await readSession(background.data.accessToken);
      expect(afterBackground.idleExpiresAt).toEqual(original.idleExpiresAt);
      expect(afterBackground.absoluteExpiresAt).toEqual(original.absoluteExpiresAt);
      expect(afterBackground.currentJti !== original.currentJti).toBe(true);
      expect(afterBackground.tokenDigest !== original.tokenDigest).toBe(true);

      vi.setSystemTime(now + 2 * day);
      const next = await refreshAppSession(background.data.refreshToken);
      const after = await readSession(next.data.accessToken);
      expect(after.idleExpiresAt.getTime()).toBe(now + (idle + 2) * day);
      expect(after.absoluteExpiresAt).toEqual(original.absoluteExpiresAt);
      expect(jwt.decode(next.data.accessToken).auth_time).toBe(now / 1000);
      expect(getMetricsSnapshot().counters["auth.app_refresh_succeeded"]).toBe(2);
    },
  );

  it("thu hẹp trần theo vai trò hiện tại và không kéo dài khi quay lại quyền thường", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
    const user = await account();
    const first = await appSession(user);
    vi.setSystemTime(now + day);
    await User.updateOne({ _id: user.id }, { role: "admin" });
    const second = await refreshAppSession(first.data.refreshToken, "foreground");
    expect(second.data.user.role).toBe("admin");
    const after = await readSession(second.data.accessToken);
    expect(after.absoluteExpiresAt.getTime()).toBe(now + 14 * day);
    expect(after.idleExpiresAt.getTime()).toBe(now + 8 * day);
    await User.updateOne({ _id: user.id }, { role: "user" });
    const third = await refreshAppSession(second.data.refreshToken, "foreground");
    const saved = await readSession(third.data.accessToken);
    expect(saved.absoluteExpiresAt.getTime()).toBe(now + 14 * day);
    expect(saved.idleExpiresAt).toEqual(saved.absoluteExpiresAt);
    expect(jwt.decode(third.data.refreshToken).exp).toBe((now + 14 * day) / 1000);
  });

  it("tính trần từ thời điểm tạo chính xác và giữ đơn vị giây của JWT", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now + 567);
    const user = await account();
    const initial = await appSession(user);
    const session = await readSession(initial.data.accessToken);
    expect(session.absoluteExpiresAt.getTime()).toBe(session.createdAt.getTime() + 90 * day);
    expect(session.idleExpiresAt.getTime()).toBe(now + 567 + 30 * day);
    await User.updateOne({ _id: user.id }, { role: "trainer" });
    vi.setSystemTime(now + day + 321);
    const next = await refreshAppSession(initial.data.refreshToken, "background");
    const updated = await readSession(next.data.accessToken);
    expect(updated.absoluteExpiresAt.getTime()).toBe(session.createdAt.getTime() + 30 * day);
    expect(updated.idleExpiresAt).toEqual(session.idleExpiresAt);
    const exp = jwt.decode(next.data.refreshToken).exp;
    expect(exp).toBe(Math.floor(updated.absoluteExpiresAt.getTime() / 1000));
    expect(Date.parse(next.data.refreshTokenExpiresAt)).toBe(exp * 1000);
  });

  it("khóa phiên đã quá trần mới và không làm sống lại sau khi đổi vai trò", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
    const user = await account();
    const first = await appSession(user);
    vi.setSystemTime(now + 15 * day);
    await User.updateOne({ _id: user.id }, { role: "admin" });
    await expect(refreshAppSession(first.data.refreshToken)).rejects.toMatchObject({ code: "REFRESH_INVALID" });
    await User.updateOne({ _id: user.id }, { role: "user" });
    await expect(refreshAppSession(first.data.refreshToken)).rejects.toMatchObject({ code: "REFRESH_INVALID" });
  });

  it("không cho làm mới nền ở mốc hết hạn chờ", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
    const first = await appSession(await account("admin"));
    vi.setSystemTime(now + 7 * day);
    await expect(refreshAppSession(first.data.refreshToken, "background"))
      .rejects.toMatchObject({ status: 401, code: "REFRESH_INVALID" });
  });

  it("chỉ cho một lần làm mới thắng đồng thời và vô hiệu hóa cả phiên khi phát hiện dùng lại", async () => {
    const user = await account();
    const first = await appSession(user);
    const other = await appSession(user);
    const run = () => refreshAppSession(first.data.refreshToken);
    const results = await Promise.allSettled([run(), run()]);
    const wins = results.filter((r) => r.status === "fulfilled");
    expect(wins).toHaveLength(1);
    const session = await readSession(first.data.accessToken);
    expect(session.revokeReason).toBe("reuse");
    await expect(refreshAppSession(wins[0].value.data.refreshToken)).rejects.toMatchObject({ status: 401 });
    expect((await refreshAppSession(other.data.refreshToken)).clientType).toBe("ios");
    expect(getMetricsSnapshot().counters["auth.app_refresh_rejected"]).toBe(2);
  });

  it("giới hạn 10 phiên tính chung với web và chỉ đăng xuất phiên của chính chủ", async () => {
    const user = await account();
    const old = await createAuthSession(user);
    await AuthSession.updateOne({ userId: user.id }, { lastUsedAt: new Date(0) });
    for (let i = 0; i < 9; i++) await appSession(user);
    const last = await createAppSession(user, { clientType: "android", deviceLabel: "@%Pixel · 8 (Android)-!" });
    expect(await AuthSession.countDocuments({ revokedAt: null })).toBe(10);
    expect((await readSession(old.accessToken)).revokeReason).toBe("session_limit");
    const lastRecord = await readSession(last.data.accessToken);
    expect(lastRecord.deviceLabel).toBe("Pixel · 8 (Android)-");
    await logoutAppSession((await account()).id, lastRecord._id);
    expect((await readSession(last.data.accessToken)).revokedAt).toBeNull();
    await logoutAppSession(user.id, lastRecord._id);
    expect((await readSession(last.data.accessToken)).revokeReason).toBe("logout");
    expect(await AuthSession.countDocuments({ revokedAt: null })).toBe(9);
    expect(getMetricsSnapshot().counters["auth.app_session_created"]).toBe(10);
  });

  it("chuẩn hóa nhãn, phân biệt hai loại phiên trước khi xoay", async () => {
    const user = await account();
    const web = await createAuthSession(user);
    const app = await appSession(user, "<>!*");
    expect((await readSession(app.data.accessToken)).deviceLabel).toBeNull();
    const long = await appSession(user, "Á".repeat(100));
    expect((await readSession(long.data.accessToken)).deviceLabel.length).toBe(80);
    await expect(rotateAuthSession(app.data.refreshToken)).rejects.toThrow();
    await expect(refreshAppSession(web.refreshToken)).rejects.toMatchObject({ status: 403, code: "REFRESH_INVALID" });
    expect(Boolean((await rotateAuthSession(web.refreshToken)).refreshToken)).toBe(true);
    expect(Boolean((await refreshAppSession(app.data.refreshToken)).data.refreshToken)).toBe(true);
    await expect(createAppSession(user, { clientType: "web" })).rejects.toThrow();
  });
});
