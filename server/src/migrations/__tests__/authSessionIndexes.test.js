import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { setupTestDB, teardownTestDB } from "../../__tests__/setup.js";
import AuthSession from "../../models/AuthSession.js";
import {
  applyAuthSessionIndexes,
  authorizeAuthSessionIndexTarget,
  inspectAuthSessionIndexes,
} from "../20261217-auth-session-indexes.js";

const collection = AuthSession.collection;
const secondaryIndexes = async () =>
  (await collection.indexes()).filter(({ name }) => name !== "_id_");

describe("AuthSession index migration", () => {
  beforeAll(async () => {
    await setupTestDB();
    await AuthSession.init();
  });

  beforeEach(async () => {
    await collection.deleteMany({});
    await collection.dropIndexes();
  });

  afterAll(teardownTestDB);

  it("preflights without writing, creates exactly three indexes and reruns safely", async () => {
    expect(collection.name).toBe("authsessions");
    const first = await inspectAuthSessionIndexes();
    expect(first.map(({ status }) => status)).toEqual(["missing", "missing", "missing"]);
    expect(await secondaryIndexes()).toEqual([]);

    const created = await applyAuthSessionIndexes(first);
    expect(created.map(({ status }) => status)).toEqual(["created", "created", "created"]);
    const indexes = await secondaryIndexes();
    expect(indexes.map(({ name, key, unique, expireAfterSeconds }) => ({
      name, key, unique: Boolean(unique), ttl: expireAfterSeconds ?? null,
    }))).toEqual([
      { name: "auth_session_family_unique", key: { familyId: 1 }, unique: true, ttl: null },
      {
        name: "auth_session_user_active",
        key: { userId: 1, revokedAt: 1, lastUsedAt: -1 },
        unique: false,
        ttl: null,
      },
      { name: "auth_session_expiry_ttl", key: { absoluteExpiresAt: 1 }, unique: false, ttl: 2592000 },
    ]);
    const second = await inspectAuthSessionIndexes();
    expect(second.every(({ status }) => status === "present")).toBe(true);
    const rerun = await applyAuthSessionIndexes(second);
    expect(rerun.filter(({ status }) => status === "unchanged")).toHaveLength(3);
    expect(await secondaryIndexes()).toEqual(indexes);
  });

  it("blocks all changes when an existing name has the wrong TTL", async () => {
    await collection.createIndex(
      { absoluteExpiresAt: 1 },
      { name: "auth_session_expiry_ttl", expireAfterSeconds: 3600 },
    );
    const before = await secondaryIndexes();
    const reports = await inspectAuthSessionIndexes();
    expect(reports.find(({ contract }) => contract.name === "auth_session_expiry_ttl").status)
      .toBe("name_conflict");
    await expect(applyAuthSessionIndexes(reports)).rejects.toThrow("blocked");
    expect(await secondaryIndexes()).toEqual(before);
  });

  it("reports duplicate groups without disclosing their keys", async () => {
    await collection.insertMany([{ familyId: "duplicate" }, { familyId: "duplicate" }]);
    const reports = await inspectAuthSessionIndexes();
    const unique = reports.find(({ contract }) => contract.options.unique);
    expect(unique.duplicateGroupCount).toBe(1);
    await expect(applyAuthSessionIndexes(reports)).rejects.toThrow("blocked");
    expect(await secondaryIndexes()).toEqual([]);
  });

  it("locks the database, target, confirmation flag and environment for apply", () => {
    const env = {
      APP_ENV: "staging",
      MONGO_URI: "mongodb://127.0.0.1:27017/htcoaching_staging",
      MIGRATION_TARGET_DATABASE: "htcoaching_staging",
    };
    const args = new Set(["--target=staging"]);
    expect(authorizeAuthSessionIndexTarget({ env, args, apply: false })).toMatchObject({
      valid: true, targetDatabase: "htcoaching_staging",
    });
    expect(() => authorizeAuthSessionIndexTarget({
      env: { ...env, MIGRATION_TARGET_DATABASE: "wrong" }, args, apply: false,
    })).toThrow("target lock");
    expect(() => authorizeAuthSessionIndexTarget({
      env, args: new Set(["--target=production"]), apply: false,
    })).toThrow("APP_ENV");
    args.add("--apply");
    expect(() => authorizeAuthSessionIndexTarget({ env, args, apply: true }))
      .toThrow("--confirm-auth-session-indexes");
    args.add("--confirm-auth-session-indexes");
    expect(() => authorizeAuthSessionIndexTarget({ env, args, apply: true }))
      .toThrow("MIGRATION_PHASE_CONFIRMATION_REQUIRED");
    expect(authorizeAuthSessionIndexTarget({
      env: { ...env, CONFIRM_AUTH_SESSION_INDEX_MIGRATION: "yes" }, args, apply: true,
    })).toMatchObject({ valid: true, targetDatabase: "htcoaching_staging" });
  });
});
