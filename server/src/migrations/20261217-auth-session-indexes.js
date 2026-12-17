import { pathToFileURL } from "node:url";

import mongoose from "mongoose";

import {
  assertConnectedMigrationTarget,
  assertMigrationEnvironment,
  getMongoDatabaseName,
} from "../config/migrationSafety.js";
import { resolveMongoConnectionOptions } from "../config/mongoConnectionOptions.js";
import AuthSession from "../models/AuthSession.js";
import { isMongoIndexContractEquivalent } from "../utils/mongoIndexContract.js";

const TARGET_NAMES = new Set([
  "auth_session_family_unique",
  "auth_session_user_active",
  "auth_session_expiry_ttl",
]);

export const getAuthSessionIndexContracts = () => AuthSession.schema.indexes()
  .filter(([, options]) => TARGET_NAMES.has(options.name))
  .map(([keys, options]) => ({ name: options.name, keys, options }));

const listIndexes = async () => {
  try {
    return await AuthSession.collection.listIndexes().toArray();
  } catch (error) {
    if (error?.code === 26 || error?.codeName === "NamespaceNotFound") return [];
    throw error;
  }
};

const countDuplicateFamilies = async () => {
  const [result] = await AuthSession.collection.aggregate([
    { $group: { _id: "$familyId", count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } },
    { $count: "count" },
  ]).toArray();
  return result?.count ?? 0;
};

const statusFor = (existing, contract) => {
  const sameName = existing.find(({ name }) => name === contract.name);
  if (sameName) {
    return isMongoIndexContractEquivalent(sameName, contract) ? "present" : "name_conflict";
  }
  if (existing.some((index) => isMongoIndexContractEquivalent(index, contract))) {
    return "name_conflict";
  }
  return "missing";
};

export const inspectAuthSessionIndexes = async () => {
  const contracts = getAuthSessionIndexContracts();
  if (new Set(contracts.map(({ name }) => name)).size !== TARGET_NAMES.size) {
    throw new Error("Auth session index contract manifest is incomplete");
  }
  const existing = await listIndexes();
  const reports = [];
  for (const contract of contracts) {
    const status = statusFor(existing, contract);
    const checkDuplicates = contract.options.unique && status === "missing" && existing.length;
    reports.push({
      contract,
      status,
      duplicateGroupCount: checkDuplicates ? await countDuplicateFamilies() : 0,
    });
  }
  return reports;
};

const hasBlocker = (reports) => reports.some(
  ({ status, duplicateGroupCount }) => status === "name_conflict" || duplicateGroupCount > 0,
);

export const applyAuthSessionIndexes = async (reports) => {
  if (hasBlocker(reports)) {
    throw new Error("Auth session index apply blocked by preflight findings");
  }
  const applied = [];
  for (const { contract, status } of reports) {
    if (status === "present") {
      applied.push({ name: contract.name, status: "unchanged" });
      continue;
    }
    const name = await AuthSession.collection.createIndex(contract.keys, contract.options);
    applied.push({ name, status: "created" });
  }
  return applied;
};

export const authorizeAuthSessionIndexTarget = ({ args, apply, env = process.env }) => {
  const target = [...args].find((arg) => arg.startsWith("--target="))?.slice("--target=".length);
  if (!["staging", "production"].includes(target)) {
    throw new Error("Use an explicit --target=staging or --target=production");
  }
  if (env.APP_ENV !== target) throw new Error("Auth session index target does not match APP_ENV");
  if (!env.MONGO_URI) throw new Error("MONGO_URI is required");
  const targetDatabase = String(env.MIGRATION_TARGET_DATABASE || "").trim();
  if (!targetDatabase || getMongoDatabaseName(env.MONGO_URI) !== targetDatabase) {
    throw new Error("Auth session index database target lock failed");
  }
  if (!apply) return { targetDatabase, valid: true };
  if (!args.has("--confirm-auth-session-indexes")) {
    throw new Error("Apply requires --confirm-auth-session-indexes");
  }
  return assertMigrationEnvironment({ env, confirmationVariable: "CONFIRM_AUTH_SESSION_INDEX_MIGRATION" });
};

const main = async () => {
  const args = new Set(process.argv.slice(2));
  const apply = args.has("--apply");
  const authorization = authorizeAuthSessionIndexTarget({ args, apply });
  await mongoose.connect(process.env.MONGO_URI, {
    ...resolveMongoConnectionOptions({ durable: true, autoIndex: false }),
    autoCreate: false,
  });
  try {
    assertConnectedMigrationTarget(mongoose.connection, authorization);
    const reports = await inspectAuthSessionIndexes();
    const applied = apply && !hasBlocker(reports) ? await applyAuthSessionIndexes(reports) : [];
    const verification = applied.length ? await inspectAuthSessionIndexes() : reports;
    const success = !hasBlocker(verification) &&
      (!apply || verification.every(({ status }) => status === "present"));
    const indexes = verification.map(({ contract, status, duplicateGroupCount }) => ({
      name: contract.name, status, duplicateGroupCount,
    }));
    console.log(JSON.stringify({ mode: apply ? "apply" : "preflight", success, indexes, applied }, null, 2));
    if (!success) process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => {
    // Lỗi MongoDB có thể chứa giá trị khóa trùng. Chỉ báo trạng thái tổng quát.
    console.error("Auth session index migration failed. Check target, confirmations and preflight.");
    process.exitCode = 1;
  });
}
