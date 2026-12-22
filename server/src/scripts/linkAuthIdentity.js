import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import AuditLog from "../models/AuditLog.js";
import {
  IdentityCommandError, parseIdentityOptions, printCommandError, withIdentityDatabase,
} from "./authIdentityCommand.js";
import { incrementMetric } from "../observability/metrics.js";

const linkPending = async ({ users, identities, logs }, options, session) => {
  const actor = await users.findOne({ _id: options["actor-user-id"], role: "admin" })
    .select("_id role").session(session).lean();
  if (!actor) throw new IdentityCommandError("Người thực hiện phải là quản trị viên hiện tại.");
  const pending = await identities.findOne({ _id: options["identity-id"], status: "pending" })
    .select("_id provider userId").session(session).lean();
  if (!pending) throw new IdentityCommandError("Không tìm thấy liên kết đang chờ duyệt.");
  const { userId, provider } = pending;
  if (!await users.exists({ _id: userId }).session(session)) {
    throw new IdentityCommandError("Không tìm thấy tài khoản cần liên kết.");
  }
  if (await identities.exists({ userId, provider, status: "active" }).session(session)) {
    throw new IdentityCommandError("Tài khoản đã có liên kết với nhà cung cấp này.");
  }
  if (!options.apply) return "Chạy thử · Có thể duyệt liên kết này.";

  // Xung đột ghi khi quyền của người duyệt thay đổi trong lúc thực hiện.
  const actorLock = await users.updateOne(
    { _id: actor._id, role: "admin" }, { $inc: { __v: 1 } }, { session },
  );
  if (actorLock.matchedCount !== 1) throw new IdentityCommandError("Vui lòng kiểm tra lại quyền quản trị.");
  const result = await identities.updateOne(
    { _id: pending._id, userId, provider, status: "pending" },
    { $set: { status: "active", linkedAt: new Date() } },
    { session, runValidators: true },
  );
  if (result.modifiedCount !== 1) throw new IdentityCommandError("Liên kết đã thay đổi. Vui lòng kiểm tra lại.");
  await logs.create([{
    actorId: actor._id, actorRole: actor.role, action: "link_auth_identity",
    targetType: "user", targetId: userId, outcome: "succeeded",
    metadata: { provider, identityId: pending._id },
  }], { session });
  return "Đã duyệt liên kết tài khoản.";
};

export const runIdentityLinkCommand = async (args, env = process.env) => {
  const options = parseIdentityOptions(args, {
    "identity-id": { type: "string" },
    "actor-user-id": { type: "string" },
    apply: { type: "boolean" },
    "confirm-auth-identity-link": { type: "boolean" },
  });
  for (const key of ["identity-id", "actor-user-id"]) {
    if (!mongoose.isObjectIdOrHexString(options[key])) {
      throw new IdentityCommandError("Mã ở --" + key + " không hợp lệ.");
    }
  }
  return withIdentityDatabase(options, env, async ({ connection, users, identities }) => {
    const logs = connection.model(AuditLog.modelName, AuditLog.schema);
    const processLink = (session) => linkPending({ users, identities, logs }, options, session);
    if (!options.apply) return processLink(null);
    const result = await connection.transaction(processLink);
    incrementMetric("auth.identity_linked");
    return result;
  });
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runIdentityLinkCommand(process.argv.slice(2))
    .then((result) => console.log(result))
    .catch(printCommandError);
}
