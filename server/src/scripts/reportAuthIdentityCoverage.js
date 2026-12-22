import { pathToFileURL } from "node:url";
import { parseIdentityOptions, printCommandError, withIdentityDatabase } from "./authIdentityCommand.js";

export const reportAuthIdentityCoverage = async (args, env = process.env) => {
  const options = parseIdentityOptions(args);
  return withIdentityDatabase(options, env, async ({ users, identities }) => {
    const missingGoogleByRole = { user: 0, trainer: 0, admin: 0 };
    const missing = await users.aggregate([
      { $project: { role: 1 } },
      { $lookup: {
        from: identities.collection.name,
        localField: "_id",
        foreignField: "userId",
        pipeline: [
          { $match: { provider: "google", status: "active" } },
          { $project: { _id: 1 } },
          { $limit: 1 },
        ],
        as: "google",
      } },
      { $match: { google: { $size: 0 } } },
      { $group: { _id: "$role", count: { $sum: 1 } } },
    ]);
    for (const { _id, count } of missing) {
      if (Object.hasOwn(missingGoogleByRole, _id)) missingGoogleByRole[_id] = count;
    }
    const pending = await identities.countDocuments({ status: "pending" });
    return { missingGoogleByRole, pending };
  });
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  reportAuthIdentityCoverage(process.argv.slice(2))
    .then(({ missingGoogleByRole, pending }) => {
      console.log(JSON.stringify({
        "Tài khoản chưa liên kết Google": {
          "Người dùng": missingGoogleByRole.user,
          "Huấn luyện viên": missingGoogleByRole.trainer,
          "Quản trị viên": missingGoogleByRole.admin,
        },
        "Liên kết chờ duyệt": pending,
      }, null, 2));
    })
    .catch(printCommandError);
}
