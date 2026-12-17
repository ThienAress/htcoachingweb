import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { replicaSetOptions } from "../../__tests__/mongoRuntime.js";
import AuditLog from "../../models/AuditLog.js";
import User from "../../models/User.js";
import { runAdminRoleCommand } from "../setAdminRole.js";

let mongo;
let env;
let actor;
let target;
const flags = ["--apply", "--confirm-admin-role-change"];
const argsFor = (action, user = target, admin = actor) => [
  "--target=staging", "--" + action, "--user-id", user.id, "--actor-user-id", admin.id,
];
const apply = (action, user, admin) => runAdminRoleCommand([...argsFor(action, user, admin), ...flags], env);
const checkOutput = (result) => {
  expect(typeof result).toBe("string");
  for (const value of [actor.name, target.name, actor.email, target.email, "@"]) {
    expect(result.includes(value)).toBe(false);
  }
};

beforeAll(async () => {
  mongo = await MongoMemoryReplSet.create(replicaSetOptions);
  env = {
    APP_ENV: "staging",
    MONGO_URI: mongo.getUri("htcoaching_staging"),
    MIGRATION_TARGET_DATABASE: "htcoaching_staging",
    CONFIRM_ADMIN_ROLE_CHANGE: "yes",
  };
  await mongoose.connect(env.MONGO_URI);
  await Promise.all([User.init(), AuditLog.init()]);
});

beforeEach(async () => {
  [actor, target] = await User.create([
    { name: "Người thực hiện", email: "actor@example.invalid", role: "admin" },
    { name: "Người được chọn", email: "target@example.invalid", role: "user" },
  ]);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await User.deleteMany({});
  await AuditLog.deleteMany({});
});

afterAll(async () => {
  try {
    await mongoose.disconnect();
  } finally {
    await mongo?.stop();
  }
});

describe("thay đổi quyền quản trị", () => {
  it("mặc định chỉ chạy thử, không ghi tài khoản và nhật ký", async () => {
    const before = await User.find().sort({ _id: 1 }).lean();
    const result = await runAdminRoleCommand(argsFor("grant"), { ...env, CONFIRM_ADMIN_ROLE_CHANGE: "" });
    expect(result).toContain("Chạy thử");
    checkOutput(result);
    expect(await User.find().sort({ _id: 1 }).lean()).toEqual(before);
    expect(await AuditLog.countDocuments()).toBe(0);
  });

  it("buộc xác nhận khi ghi và khóa môi trường, tên cơ sở dữ liệu", async () => {
    const args = argsFor("grant");
    const full = [...args, ...flags];
    await expect(runAdminRoleCommand([...args, "--apply"], env)).rejects.toThrow("--confirm-admin-role-change");
    await expect(runAdminRoleCommand(full, { ...env, CONFIRM_ADMIN_ROLE_CHANGE: "no" }))
      .rejects.toThrow("MIGRATION_PHASE_CONFIRMATION_REQUIRED");
    await expect(runAdminRoleCommand(full, { ...env, APP_ENV: "production" })).rejects.toThrow();
    await expect(runAdminRoleCommand(full, { ...env, MIGRATION_TARGET_DATABASE: "other" })).rejects.toThrow();
    await expect(runAdminRoleCommand(full.slice(1), env)).rejects.toThrow();
    const production = { ...env, APP_ENV: "production", MONGO_URI: mongo.getUri("prod_test"), MIGRATION_TARGET_DATABASE: "prod_test" };
    await expect(runAdminRoleCommand(["--target=production", ...full.slice(1)], production))
      .rejects.toThrow("MIGRATION_PRODUCTION_CONFIRMATION_REQUIRED");
    expect((await User.findById(target.id)).role).toBe("user");
    expect(await AuditLog.countDocuments()).toBe(0);
  });

  it("không nhận email, mã sai, thiếu hoặc mâu thuẫn thao tác", async () => {
    const grant = argsFor("grant");
    for (const invalid of [
      argsFor("grant", { id: target.email }),
      argsFor("grant", target, { id: "incorrect" }),
      [...grant, "--email", target.email],
      [...grant, "--revoke"],
      [...grant, "--user-id", actor.id],
      grant.filter((arg) => arg !== "--grant"),
      grant.slice(0, -2),
    ]) {
      await expect(runAdminRoleCommand([...invalid, ...flags], env)).rejects.toThrow();
    }
    expect((await User.findById(target.id)).role).toBe("user");
    expect(await AuditLog.countDocuments()).toBe(0);
  });

  it("kiểm tra quyền người thực hiện và sự tồn tại của tài khoản đích", async () => {
    const missing = { id: String(new mongoose.Types.ObjectId()) };
    await expect(apply("grant", target, target)).rejects.toThrow("quản trị viên");
    await expect(apply("grant", target, missing)).rejects.toThrow("quản trị viên");
    await expect(apply("grant", missing)).rejects.toThrow("tài khoản");
    expect((await User.findById(target.id)).role).toBe("user");
    expect(await AuditLog.countDocuments()).toBe(0);
  });

  it("ghi chính xác một nhật ký cho mỗi thay đổi dù chạy lại", async () => {
    for (const [action, role, prior] of [["grant", "admin", "user"], ["revoke", "user", "admin"]]) {
      const result = await apply(action);
      checkOutput(result);
      expect(result).toContain("Đã");
      expect((await User.findById(target.id)).role).toBe(role);
      expect(await apply(action)).toContain("đã có");
      const logs = await AuditLog.find({ action: action + "_admin_role" }).lean();
      expect(logs).toHaveLength(1);
      expect(logs[0]).toMatchObject({
        actorId: actor._id, actorRole: "admin", targetId: target._id, targetType: "user",
        outcome: "succeeded", metadata: { previousRole: prior, nextRole: role },
      });
    }
    expect(await AuditLog.countDocuments()).toBe(2);
  });

  it("từ chối thu hồi quản trị viên cuối cùng cả khi chạy thử", async () => {
    await expect(runAdminRoleCommand(argsFor("revoke", actor), env)).rejects.toThrow("cuối cùng");
    await expect(apply("revoke", actor)).rejects.toThrow("cuối cùng");
    expect((await User.findById(actor.id)).role).toBe("admin");
    expect(await AuditLog.countDocuments()).toBe(0);
  });

  it("giữ lại một quản trị viên khi hai người đồng thời tự thu hồi", async () => {
    await User.updateOne({ _id: target.id }, { $set: { role: "admin" } });
    const outcomes = await Promise.allSettled([apply("revoke", target, target), apply("revoke", actor, actor)]);
    expect(outcomes.filter((outcome) => outcome.status === "fulfilled")).toHaveLength(1);
    expect(await User.countDocuments({ role: "admin" })).toBe(1);
    expect(await AuditLog.countDocuments({ action: "revoke_admin_role" })).toBe(1);
  });

  it("hoàn tác thay đổi quyền nếu ghi nhật ký thất bại", async () => {
    vi.spyOn(mongoose.Model, "create").mockRejectedValueOnce(new Error("audit failed"));
    await expect(apply("grant")).rejects.toThrow("audit failed");
    expect((await User.findById(target.id)).role).toBe("user");
    expect(await AuditLog.countDocuments()).toBe(0);
  });
});
