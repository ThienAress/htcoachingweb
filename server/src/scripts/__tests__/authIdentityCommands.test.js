import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { replicaSetOptions } from "../../__tests__/mongoRuntime.js";
import AuditLog from "../../models/AuditLog.js";
import AuthIdentity from "../../models/AuthIdentity.js";
import User from "../../models/User.js";
import { runIdentityLinkCommand } from "../linkAuthIdentity.js";
import { reportAuthIdentityCoverage } from "../reportAuthIdentityCoverage.js";

let mongo;
let env;
let actor;
let owner;
let pending;

const target = "--target=staging";
const flags = ["--apply", "--confirm-auth-identity-link"];
const args = () => [target, "--identity-id", pending.id, "--actor-user-id", actor.id];
const apply = () => runIdentityLinkCommand([...args(), ...flags], env);
const assertPrivate = (result) => {
  for (const value of [owner.id, actor.id, owner.email, actor.email, pending.subject, pending.id]) {
    expect(JSON.stringify(result).includes(value)).toBe(false);
  }
};

beforeAll(async () => {
  mongo = await MongoMemoryReplSet.create(replicaSetOptions);
  env = {
    APP_ENV: "staging", MONGO_URI: mongo.getUri("htcoaching_staging"),
    MIGRATION_TARGET_DATABASE: "htcoaching_staging", CONFIRM_AUTH_IDENTITY_LINK: "yes",
  };
  await mongoose.connect(env.MONGO_URI);
  await Promise.all([User.init(), AuthIdentity.init(), AuditLog.init()]);
});
beforeEach(async () => {
  [actor, owner] = await User.create([
    { role: "admin", email: "actor@example.invalid" },
    { role: "trainer", email: "trainer@example.invalid" },
  ]);
  pending = await AuthIdentity.create({
    userId: owner.id, status: "pending", subject: randomUUID(), provider: "google",
    emailAtLink: owner.email, emailVerified: true,
  });
});
afterEach(async () => {
  vi.restoreAllMocks();
  await AuthIdentity.deleteMany({});
  await AuditLog.deleteMany({});
  await User.deleteMany({});
});
afterAll(async () => {
  try {
    await mongoose.disconnect();
  } finally {
    await mongo?.stop();
  }
});

describe("liên kết thủ công và báo cáo độ phủ", () => {
  it("mặc định chạy thử và kiểm tra các điều kiện ghi", async () => {
    const result = await runIdentityLinkCommand(args(), { ...env, CONFIRM_AUTH_IDENTITY_LINK: "" });
    expect(result).toContain("Chạy thử");
    assertPrivate(result);
    await expect(runIdentityLinkCommand([...args(), "--apply"], env)).rejects.toThrow("--confirm-auth-identity-link");
    await expect(runIdentityLinkCommand([...args(), ...flags], { ...env, CONFIRM_AUTH_IDENTITY_LINK: "no" }))
      .rejects.toThrow("MIGRATION_PHASE_CONFIRMATION_REQUIRED");
    for (const changes of [{ MIGRATION_TARGET_DATABASE: "wrong" }, { APP_ENV: "production" }]) {
      await expect(runIdentityLinkCommand([...args(), ...flags], { ...env, ...changes })).rejects.toThrow();
    }
    for (const input of [
      args().slice(1), args().slice(0, -2), [...args(), "--identity-id", pending.id],
      [target, "--identity-id", "wrong", "--actor-user-id", actor.id],
      [target, "--identity-id", pending.id, "--actor-user-id", owner.id],
      [target, "--identity-id", new mongoose.Types.ObjectId().toString(), "--actor-user-id", actor.id],
    ]) await expect(runIdentityLinkCommand([...input, ...flags], env)).rejects.toThrow();
    expect(await AuthIdentity.findById(pending.id).lean()).toEqual(pending.toObject());
    expect(await AuditLog.countDocuments()).toBe(0);
  });

  it("chuyển đúng một định danh và tạo đúng một nhật ký khi ghi đồng thời", async () => {
    const outcomes = await Promise.allSettled([apply(), apply()]);
    const success = outcomes.filter((r) => r.status === "fulfilled");
    expect(success).toHaveLength(1);
    assertPrivate(success[0].value);
    expect(await AuthIdentity.findById(pending.id)).toMatchObject({
      status: "active", userId: owner._id, linkedAt: expect.any(Date),
    });
    await expect(apply()).rejects.toThrow();
    expect((await User.findById(owner.id)).role).toBe("trainer");
    const logs = await AuditLog.find({}).lean();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      actorId: actor._id, actorRole: "admin", action: "link_auth_identity",
      targetType: "user", targetId: owner._id, outcome: "succeeded",
    });
    expect(JSON.stringify(logs[0]).includes(pending.subject)).toBe(false);
    expect(JSON.stringify(logs[0]).includes(owner.email)).toBe(false);
  });

  it("từ chối khi người dùng đã có liên kết khác hoặc đã bị xóa", async () => {
    const active = await AuthIdentity.create({ userId: owner.id, provider: "google", subject: randomUUID() });
    await expect(apply()).rejects.toThrow();
    await AuthIdentity.deleteOne({ _id: active.id });
    await User.deleteOne({ _id: owner.id });
    await expect(apply()).rejects.toThrow();
    expect((await AuthIdentity.findById(pending.id)).status).toBe("pending");
    expect(await AuditLog.countDocuments()).toBe(0);
  });

  it("hoàn tác liên kết khi lỗi ghi nhật ký", async () => {
    vi.spyOn(mongoose.Model, "create").mockRejectedValueOnce(new Error("audit failed"));
    await expect(apply()).rejects.toThrow();
    expect((await AuthIdentity.findById(pending.id)).status).toBe("pending");
  });

  it("chỉ đọc số lượng theo vai trò và số liên kết chờ", async () => {
    const user = await User.create({ email: "new@example.invalid" });
    await AuthIdentity.create([
      { userId: user.id, provider: "google", subject: randomUUID() },
      { userId: actor.id, provider: "apple", subject: randomUUID() },
      { userId: owner.id, provider: "google", subject: randomUUID(), status: "pending" },
    ]);
    const before = await AuthIdentity.find().sort({ _id: 1 }).lean();
    const report = await reportAuthIdentityCoverage([target], env);
    assertPrivate(report);
    expect(report).toEqual({ missingGoogleByRole: { user: 0, trainer: 1, admin: 1 }, pending: 2 });
    expect(await AuthIdentity.find().sort({ _id: 1 }).lean()).toEqual(before);
    expect(await AuditLog.countDocuments()).toBe(0);
    await expect(reportAuthIdentityCoverage([target, "--apply"], env)).rejects.toThrow();
    await expect(reportAuthIdentityCoverage(["--target=production"], env)).rejects.toThrow();
    await expect(reportAuthIdentityCoverage([], env)).rejects.toThrow();
  });
});
