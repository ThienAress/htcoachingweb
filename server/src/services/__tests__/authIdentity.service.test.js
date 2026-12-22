import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { clearCollections, setupTestDB, teardownTestDB } from "../../__tests__/setup.js";
import AuthIdentity from "../../models/AuthIdentity.js";
import Order from "../../models/Order.js";
import User from "../../models/User.js";
import Wallet from "../../models/Wallet.js";
import WalletTransaction from "../../models/WalletTransaction.js";
import { getMetricsSnapshot, resetMetricsForTests } from "../../observability/metrics.js";
import { safeLog } from "../../utils/safeLogger.js";
import { resolveProviderLogin } from "../authIdentity.service.js";
import { verifyGoogleLogin } from "../googleLogin.service.js";

vi.mock("../trainerSubscriptionGrant.service.js", () => ({
  claimPendingTrainerGrantForUser: vi.fn(),
}));

const email = "athlete@gmail.com";
const google = (overrides = {}) => ({
  provider: "google", subject: randomUUID(), email, emailVerified: true,
  name: "Học viên", avatar: "avatar.jpg", ...overrides,
});
const loginWeb = async (input) => {
  const done = vi.fn();
  await verifyGoogleLogin(null, null, {
    id: input.subject,
    displayName: input.name,
    emails: [{ value: input.email, verified: input.emailVerified }],
    photos: [{ value: input.avatar }],
    _json: { hd: input.hostedDomain },
  }, done);
  expect(done).toHaveBeenCalledTimes(1);
  return done.mock.calls[0];
};

beforeAll(async () => {
  await setupTestDB();
  await Promise.all([AuthIdentity.init(), User.init()]);
});
afterEach(async () => {
  vi.restoreAllMocks();
  resetMetricsForTests();
  await clearCollections();
});
afterAll(teardownTestDB);

describe("định danh Google", () => {
  it("ghi tài khoản mới và định danh cùng lúc, ưu tiên định danh khi email đổi", async () => {
    const input = google({ email: "first@example.invalid" });
    const [error, created] = await loginWeb(input);
    expect(error).toBeNull();
    expect(created).toMatchObject({ name: input.name, avatar: input.avatar, role: "user" });
    const identity = await AuthIdentity.findOne({ userId: created._id });
    expect(identity).toMatchObject({
      provider: "google", status: "active", subject: input.subject,
      emailAtLink: input.email, emailVerified: true, linkedAt: expect.any(Date),
    });
    await AuthIdentity.updateOne({ _id: identity.id }, { lastLoginAt: new Date(0) });
    const other = await User.create({ email, role: "admin" });
    const [failure, again] = await loginWeb({ ...input, email: other.email });
    expect(failure).toBeNull();
    expect(again.id).toBe(created.id);
    expect(again.role).toBe("user");
    const latest = await AuthIdentity.findById(identity.id);
    expect(latest.lastLoginAt.getTime()).toBeGreaterThan(0);
    expect(latest.emailAtLink).toBe(input.email);
    expect(getMetricsSnapshot().counters["auth.identity_linked"]).toBe(1);
    await User.deleteOne({ _id: created.id });
    expect((await loginWeb(input))[1]).toBe(false);
    expect(await User.countDocuments()).toBe(1);
  });

  it("hoàn tác tạo tài khoản nếu tạo định danh thất bại", async () => {
    vi.spyOn(AuthIdentity, "create").mockRejectedValueOnce(new Error("write failed"));
    await expect(resolveProviderLogin(google())).rejects.toThrow();
    expect(await User.countDocuments()).toBe(0);
    expect(await AuthIdentity.countDocuments()).toBe(0);
  });

  it.each([
    [email, undefined], ["coach@googlemail.com", undefined], ["member@club.test", "CLUB.test"],
  ])("tự gắn khi ít rủi ro ở %s", async (address, hostedDomain) => {
    const user = await User.create({ email: address, name: "Tên gốc" });
    await Wallet.create({ userId: user.id, balance: 0 });
    await Order.create({ trainerId: user.id });
    const input = google({ email: address, hostedDomain });
    const [, result] = await loginWeb(input);
    expect(result.id).toBe(user.id);
    expect(result.name).toBe("Tên gốc");
    expect(await AuthIdentity.countDocuments({
      userId: user.id, subject: input.subject, status: "active",
    })).toBe(1);
  });

  it.each(["admin", "trainer", "wallet", "transaction", "order", "external", "wrong-domain"])(
    "cho đăng nhập theo email nhưng hoãn liên kết đối với %s", async (reason) => {
      const role = ["admin", "trainer"].includes(reason) ? reason : "user";
      const address = ["external", "wrong-domain"].includes(reason) ? "a@fakegmail.com" : email;
      const user = await User.create({ role, email: address });
      if (reason === "wallet") await Wallet.create({ userId: user.id, balance: 1 });
      if (reason === "transaction") {
        const wallet = await Wallet.create({ userId: user.id });
        await WalletTransaction.create({
          walletId: wallet.id, userId: user.id, type: "purchase", amount: -1,
          balanceBefore: 1, balanceAfter: 0, idempotencyKey: randomUUID(),
        });
      }
      if (reason === "order") await Order.create({ userId: user.id, status: "cancelled" });
      const input = google({
        email: address, hostedDomain: reason === "wrong-domain" ? "gmail.com" : undefined,
      });
      const [, result] = await loginWeb(input);
      expect(result.id).toBe(user.id);
      expect(result.role).toBe(role);
      expect((await resolveProviderLogin(input)).user.id).toBe(user.id);
      const identities = await AuthIdentity.find({ userId: user.id }).lean();
      expect(identities).toHaveLength(1);
      expect(identities[0]).toMatchObject({ status: "pending", subject: input.subject });
      expect(getMetricsSnapshot().counters["auth.identity_link_deferred"]).toBe(2);
      expect((await User.findById(user.id)).role).toBe(role);
    },
  );

  it("không dùng định danh chờ khi đổi địa chỉ, không gắn sang người khác", async () => {
    const owner = await User.create({ role: "trainer", email });
    const input = google();
    await resolveProviderLogin(input);
    const other = await User.create({ email: "other@gmail.com" });
    for (const changed of [other.email, "new@gmail.com"]) {
      await expect(resolveProviderLogin({ ...input, email: changed }))
        .rejects.toMatchObject({ status: 409 });
    }
    expect(await User.countDocuments()).toBe(2);
    expect(await AuthIdentity.countDocuments({ userId: owner.id, status: "pending" })).toBe(1);
    expect(await AuthIdentity.countDocuments({ userId: other.id })).toBe(0);
  });

  it("từ chối chủ thể khác và chỉ ghi metadata cho xung đột", async () => {
    const security = vi.spyOn(safeLog, "security").mockImplementation(() => {});
    const { user } = await resolveProviderLogin(google());
    const [, denied, info] = await loginWeb(google());
    expect(denied).toBe(false);
    expect(info.message).toBe("Tài khoản này đã liên kết với một tài khoản Google khác. Vui lòng liên hệ hỗ trợ.");
    expect(await AuthIdentity.countDocuments({ userId: user.id })).toBe(1);
    expect(getMetricsSnapshot().counters["auth.identity_conflict"]).toBe(1);
    expect(security).toHaveBeenCalledWith("auth.identity_conflict", { provider: "google" });
  });

  it.each([true, false])("hai đăng nhập song song cùng chủ thể tạo một liên kết, có sẵn user %s", async (existing) => {
    if (existing) await User.create({ email });
    const input = google();
    const results = await Promise.allSettled([resolveProviderLogin(input), resolveProviderLogin(input)]);
    expect(results.some((r) => r.status === "fulfilled")).toBe(true);
    for (const r of results) {
      if (r.status === "rejected") expect(r.reason.status).toBe(409);
    }
    expect(await User.countDocuments()).toBe(1);
    expect(await AuthIdentity.countDocuments()).toBe(1);
  });

  it.each([undefined, "", " ", "a".repeat(256), { bad: true }])("từ chối chủ thể sai định dạng (%#)", async (subject) => {
    expect((await loginWeb(google({ subject })))[1]).toBe(false);
    expect(await AuthIdentity.countDocuments()).toBe(0);
    expect(await User.countDocuments()).toBe(0);
  });
});
