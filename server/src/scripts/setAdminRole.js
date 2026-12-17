import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import mongoose from "mongoose";

import {
  assertConnectedMigrationTarget,
  assertMigrationEnvironment,
  getMongoDatabaseName,
} from "../config/migrationSafety.js";
import { resolveMongoConnectionOptions } from "../config/mongoConnectionOptions.js";
import AuditLog from "../models/AuditLog.js";
import User from "../models/User.js";

class RoleChangeError extends Error {}

const readOptions = (args) => {
  let parsed;
  try {
    parsed = parseArgs({
      args,
      tokens: true,
      options: {
        target: { type: "string" },
        "user-id": { type: "string" },
        "actor-user-id": { type: "string" },
        grant: { type: "boolean" },
        revoke: { type: "boolean" },
        apply: { type: "boolean" },
        "confirm-admin-role-change": { type: "boolean" },
      },
    });
  } catch {
    throw new RoleChangeError("Tham số không hợp lệ. Cần --target, --user-id, --actor-user-id và --grant hoặc --revoke.");
  }
  const options = parsed.values;
  if (parsed.tokens.length !== Object.keys(options).length) {
    throw new RoleChangeError("Mỗi tham số chỉ được khai báo một lần.");
  }
  if (options.grant === options.revoke) {
    throw new RoleChangeError("Chọn đúng một thao tác --grant hoặc --revoke.");
  }
  if (!["staging", "production"].includes(options.target)) {
    throw new RoleChangeError("Cần chỉ định --target=staging hoặc --target=production.");
  }
  for (const key of ["user-id", "actor-user-id"]) {
    if (!mongoose.isObjectIdOrHexString(options[key])) {
      throw new RoleChangeError("Mã tài khoản ở --" + key + " không hợp lệ.");
    }
  }
  return options;
};

const authorizeTarget = (options, env) => {
  if (env.APP_ENV !== options.target) {
    throw new RoleChangeError("Môi trường được chọn không khớp với APP_ENV.");
  }
  const targetDatabase = String(env.MIGRATION_TARGET_DATABASE || "").trim();
  if (!targetDatabase || getMongoDatabaseName(env.MONGO_URI) !== targetDatabase) {
    throw new RoleChangeError("Tên cơ sở dữ liệu không khớp với đích đã xác nhận.");
  }
  if (!options.apply) return { targetDatabase, valid: true };
  if (!options["confirm-admin-role-change"]) {
    throw new RoleChangeError("Cần --confirm-admin-role-change khi dùng --apply.");
  }
  return assertMigrationEnvironment({ env, confirmationVariable: "CONFIRM_ADMIN_ROLE_CHANGE" });
};

const changeRole = async (users, logs, options, session) => {
  const actor = await users.findOne({ _id: options["actor-user-id"], role: "admin" })
    .select("_id role").session(session).lean();
  if (!actor) throw new RoleChangeError("Người thực hiện phải là quản trị viên hiện tại.");

  const target = await users.findById(options["user-id"]).select("_id role").session(session).lean();
  if (!target) throw new RoleChangeError("Không tìm thấy tài khoản cần đổi quyền.");

  const grant = Boolean(options.grant);
  const prefix = options.apply ? "" : "Chạy thử · ";
  if ((target.role === "admin") === grant) {
    return prefix + "Tài khoản đã có trạng thái quyền được yêu cầu.";
  }

  // Khi tự thu hồi, phải có một quản trị viên khác giữ quyền sau giao dịch.
  const keeper = actor._id.equals(target._id)
    ? await users.findOne({ _id: { $ne: target._id }, role: "admin" })
      .sort({ _id: 1 }).select("_id").session(session).lean()
    : actor;
  if (!keeper) throw new RoleChangeError("Không thể thu hồi quyền của quản trị viên cuối cùng.");

  const operation = grant ? "cấp" : "thu hồi";
  const description = operation + " quyền quản trị cho tài khoản " + target._id + ".";
  if (!options.apply) return prefix + "Sẽ " + description;

  // Cùng ghi phiên bản của người giữ quyền để các lệnh chạy đồng thời
  // xung đột và kiểm tra lại quyền, kể cả khi mỗi lệnh nhắm một tài khoản.
  const locked = await users.updateOne(
    { _id: keeper._id, role: "admin" }, { $inc: { __v: 1 } }, { session },
  );
  if (locked.modifiedCount !== 1) throw new RoleChangeError("Quyền quản trị đã thay đổi. Hãy kiểm tra lại.");

  const nextRole = grant ? "admin" : "user";
  const updated = await users.updateOne(
    { _id: target._id, role: target.role },
    { $set: { role: nextRole }, $inc: { __v: 1 } },
    { session, runValidators: true },
  );
  if (updated.modifiedCount !== 1) throw new RoleChangeError("Quyền tài khoản đã thay đổi. Hãy kiểm tra lại.");

  await logs.create([{
    actorId: actor._id,
    actorRole: actor.role,
    action: grant ? "grant_admin_role" : "revoke_admin_role",
    targetType: "user",
    targetId: target._id,
    outcome: "succeeded",
    metadata: { previousRole: target.role, nextRole },
  }], { session });
  return "Đã " + description;
};

export const runAdminRoleCommand = async (args, env = process.env) => {
  const options = readOptions(args);
  const authorization = authorizeTarget(options, env);
  const connection = mongoose.createConnection();
  try {
    await connection.openUri(env.MONGO_URI, {
      ...resolveMongoConnectionOptions({ durable: true, autoIndex: false }),
      autoCreate: false,
    });
    assertConnectedMigrationTarget(connection, authorization);
    const users = connection.model(User.modelName, User.schema);
    const logs = connection.model(AuditLog.modelName, AuditLog.schema);
    if (!options.apply) return await changeRole(users, logs, options, null);
    return await connection.transaction((session) => changeRole(users, logs, options, session));
  } finally {
    await connection.destroy();
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runAdminRoleCommand(process.argv.slice(2))
    .then((result) => console.log(result))
    .catch((error) => {
      // Lỗi kết nối, lỗi cơ sở dữ liệu và tham số thô có thể chứa dữ liệu riêng tư.
      console.error(error instanceof RoleChangeError
        ? error.message
        : "Không thể đổi quyền. Kiểm tra đích, các xác nhận và kết nối rồi thử lại.");
      process.exitCode = 1;
    });
}
