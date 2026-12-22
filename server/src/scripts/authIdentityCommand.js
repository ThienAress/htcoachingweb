import { parseArgs } from "node:util";
import mongoose from "mongoose";

import {
  assertConnectedMigrationTarget,
  assertMigrationEnvironment,
  getMongoDatabaseName,
} from "../config/migrationSafety.js";
import { resolveMongoConnectionOptions } from "../config/mongoConnectionOptions.js";
import AuthIdentity from "../models/AuthIdentity.js";
import User from "../models/User.js";

export class IdentityCommandError extends Error {}

export const parseIdentityOptions = (args, additionalOptions = {}) => {
  let parsed;
  try {
    parsed = parseArgs({
      args, tokens: true,
      options: { target: { type: "string" }, ...additionalOptions },
    });
  } catch {
    throw new IdentityCommandError("Tham số không hợp lệ. Vui lòng kiểm tra lại.");
  }
  if (parsed.tokens.length !== Object.keys(parsed.values).length) {
    throw new IdentityCommandError("Mỗi tham số chỉ được khai báo một lần.");
  }
  if (!["staging", "production"].includes(parsed.values.target)) {
    throw new IdentityCommandError("Cần chỉ định --target=staging hoặc --target=production.");
  }
  return parsed.values;
};

const checkTarget = (options, env) => {
  if (env.APP_ENV !== options.target) {
    throw new IdentityCommandError("Môi trường được chọn không khớp với APP_ENV.");
  }
  const targetDatabase = String(env.MIGRATION_TARGET_DATABASE || "").trim();
  if (!targetDatabase || getMongoDatabaseName(env.MONGO_URI) !== targetDatabase) {
    throw new IdentityCommandError("Tên cơ sở dữ liệu không khớp với đích đã xác nhận.");
  }
  if (!options.apply) return { targetDatabase, valid: true };
  if (!options["confirm-auth-identity-link"]) {
    throw new IdentityCommandError("Cần --confirm-auth-identity-link khi dùng --apply.");
  }
  return assertMigrationEnvironment({ env, confirmationVariable: "CONFIRM_AUTH_IDENTITY_LINK" });
};

export const withIdentityDatabase = async (options, env, operation) => {
  const authorization = checkTarget(options, env);
  const connection = mongoose.createConnection();
  try {
    await connection.openUri(env.MONGO_URI, {
      ...resolveMongoConnectionOptions({ durable: true, autoIndex: false }),
      autoCreate: false,
    });
    assertConnectedMigrationTarget(connection, authorization);
    const users = connection.model(User.modelName, User.schema);
    const identities = connection.model(AuthIdentity.modelName, AuthIdentity.schema);
    return await operation({ connection, users, identities });
  } finally {
    await connection.destroy();
  }
};

export const printCommandError = (error) => {
  // Các lỗi hạ tầng có thể chứa dữ liệu nhận dạng hoặc chuỗi kết nối.
  console.error(error instanceof IdentityCommandError
    ? error.message
    : "Không thể hoàn tất. Vui lòng kiểm tra cấu hình, xác nhận và kết nối.");
  process.exitCode = 1;
};
