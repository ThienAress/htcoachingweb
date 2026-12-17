import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setupTestDB, teardownTestDB } from "../../__tests__/setup.js";
import AuthIdentity from "../../models/AuthIdentity.js";
import {
  applyAuthIdentityIndexes,
  authorizeAuthIdentityIndexTarget,
  inspectAuthIdentityIndexes,
} from "../20261218-auth-identity-indexes.js";

const collection = AuthIdentity.collection;
const indexes = async () => (await collection.indexes()).filter(({ name }) => name !== "_id_");

beforeAll(async () => {
  await setupTestDB();
  await AuthIdentity.init();
});
beforeEach(async () => {
  await collection.deleteMany({});
  await collection.dropIndexes();
});
afterAll(teardownTestDB);

describe("chỉ mục định danh", () => {
  it("kiểm tra chỉ đọc, tạo đúng ba chỉ mục và cho phép chạy lại", async () => {
    const preflight = await inspectAuthIdentityIndexes();
    expect(preflight.map((entry) => entry.status)).toEqual(["missing", "missing", "missing"]);
    expect(await indexes()).toEqual([]);
    await applyAuthIdentityIndexes(preflight);
    const created = await indexes();
    expect(created).toMatchObject([
      { name: "auth_identity_provider_subject_unique", key: { provider: 1, subject: 1 }, unique: true },
      {
        name: "auth_identity_user_provider_active_unique", key: { userId: 1, provider: 1 },
        unique: true, partialFilterExpression: { status: "active" },
      },
      { name: "auth_identity_user", key: { userId: 1 } },
    ]);
    const repeated = await applyAuthIdentityIndexes(await inspectAuthIdentityIndexes());
    expect(repeated.every(({ status }) => status === "unchanged")).toBe(true);
    expect(await indexes()).toEqual(created);
    const userId = new mongoose.Types.ObjectId();
    const google = { userId, provider: "google", subject: "first" };
    await AuthIdentity.create(google);
    await AuthIdentity.create({ ...google, provider: "apple" });
    await AuthIdentity.create({ ...google, status: "pending", subject: "second" });
    await expect(AuthIdentity.create({ ...google, subject: "third" })).rejects.toMatchObject({ code: 11000 });
    await expect(AuthIdentity.create({ ...google, userId: new mongoose.Types.ObjectId() }))
      .rejects.toMatchObject({ code: 11000 });
  });

  it("đếm nhóm trùng đúng theo điều kiện từng chỉ mục, không tiết lộ khóa", async () => {
    const userId = new mongoose.Types.ObjectId();
    const current = { userId, provider: "google", subject: "privateSubject", status: "active" };
    await collection.insertMany([
      current, { ...current, subject: "next", _id: new mongoose.Types.ObjectId() },
      { ...current, userId: new mongoose.Types.ObjectId(), status: "pending", _id: new mongoose.Types.ObjectId() },
      { ...current, subject: "other", status: "pending", _id: new mongoose.Types.ObjectId() },
    ]);
    const preflight = await inspectAuthIdentityIndexes();
    expect(preflight.map((entry) => entry.duplicateGroupCount)).toEqual([1, 1, 0]);
    expect(JSON.stringify(preflight).includes(current.subject)).toBe(false);
    await expect(applyAuthIdentityIndexes(preflight)).rejects.toThrow("blocked");
    expect(await indexes()).toEqual([]);
    await collection.deleteOne({ subject: "next" });
    const remaining = await inspectAuthIdentityIndexes();
    expect(remaining.map((entry) => entry.duplicateGroupCount)).toEqual([1, 0, 0]);
  });

  it("chặn trước khi ghi nếu chỉ mục cùng tên có điều kiện khác", async () => {
    await collection.createIndex({ userId: 1, provider: 1 }, {
      name: "auth_identity_user_provider_active_unique", unique: true,
    });
    const before = await indexes();
    const reports = await inspectAuthIdentityIndexes();
    expect(reports[1].status).toBe("name_conflict");
    await expect(applyAuthIdentityIndexes(reports)).rejects.toThrow("blocked");
    expect(await indexes()).toEqual(before);
  });

  it("kiểm tra đích và xác nhận bổ sung trước khi ghi", () => {
    const env = {
      APP_ENV: "staging", MIGRATION_TARGET_DATABASE: "htcoaching_staging",
      MONGO_URI: "mongodb://127.0.0.1:27017/htcoaching_staging",
    };
    const args = new Set(["--target=staging"]);
    const authorize = (apply, changes = {}) => authorizeAuthIdentityIndexTarget({
      args, apply, env: { ...env, ...changes },
    });
    expect(authorize(false).valid).toBe(true);
    expect(() => authorize(false, { APP_ENV: "production" })).toThrow();
    expect(() => authorize(false, { MIGRATION_TARGET_DATABASE: "other" })).toThrow();
    args.add("--apply");
    expect(() => authorize(true)).toThrow("--confirm-auth-identity-indexes");
    args.add("--confirm-auth-identity-indexes");
    expect(() => authorize(true)).toThrow("MIGRATION_PHASE_CONFIRMATION_REQUIRED");
    expect(authorize(true, { CONFIRM_AUTH_IDENTITY_INDEX_MIGRATION: "yes" }).valid).toBe(true);
  });

  it("từ chối trường lạ và ẩn dữ liệu mã hóa theo mặc định", async () => {
    const values = { userId: new mongoose.Types.ObjectId(), subject: "account", provider: "apple" };
    expect(() => new AuthIdentity({ ...values, extra: 1 })).toThrow();
    for (const subject of ["", "a".repeat(256)]) {
      await expect(new AuthIdentity({ ...values, subject }).validate()).rejects.toThrow();
    }
    const saved = await AuthIdentity.create({ ...values, appleRefreshToken: { iv: "a", tag: "b", data: "c" } });
    const loaded = await AuthIdentity.findById(saved.id).lean();
    expect(loaded.status).toBe("active");
    expect(loaded.appleRefreshToken).toBeUndefined();
  });
});
