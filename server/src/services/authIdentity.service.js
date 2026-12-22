import mongoose from "mongoose";
import AuthIdentity from "../models/AuthIdentity.js";
import User from "../models/User.js";
import { incrementMetric } from "../observability/metrics.js";
import { safeLog } from "../utils/safeLogger.js";
import { mayAutoLinkGoogle } from "./authIdentityRisk.service.js";

const userFields = "_id name email avatar role";
const failure = (status, code, message) => Object.assign(new Error(message), {
  status, code, expose: true,
});
const rejected = () => failure(401, "IDENTITY_INVALID", "Không thể xác minh tài khoản. Vui lòng đăng nhập lại.");
export const GOOGLE_CONFLICT_MESSAGE =
  "Tài khoản này đã liên kết với một tài khoản Google khác. Vui lòng liên hệ hỗ trợ.";
const conflict = (provider) => failure(409, "IDENTITY_ALREADY_LINKED", provider === "google"
  ? GOOGLE_CONFLICT_MESSAGE
  : "Tài khoản Apple đã được liên kết. Vui lòng kiểm tra lại hoặc liên hệ hỗ trợ.");
const appleEmailConflict = () => failure(409, "ACCOUNT_EXISTS_LINK_REQUIRED",
  "Email này đã có tài khoản. Vui lòng đăng nhập bằng Google rồi liên kết Apple trong phần tài khoản.");

const normalizeProfile = ({ provider, subject, email, emailVerified, hostedDomain, name, avatar }) => {
  if (!["google", "apple"].includes(provider) || typeof subject !== "string" ||
      !subject || subject.length > 255 || /\s/u.test(subject)) throw rejected();

  if (provider === "google" || email != null) {
    if (emailVerified !== true || typeof email !== "string" || email.length > 320 ||
        !/^[^@\s]+@[^@\s]+\.[^@\s]+$/u.test(email)) throw rejected();
  }
  const domain = typeof hostedDomain === "string" && hostedDomain.length <= 253
    ? hostedDomain.toLowerCase() : undefined;
  return {
    provider, subject, email: email?.toLowerCase(), emailVerified: emailVerified === true,
    hostedDomain: provider === "google" ? domain : undefined,
    name: typeof name === "string" && name.trim() ? name.trim().slice(0, 150) : "Người dùng",
    avatar: typeof avatar === "string" && avatar.length <= 2048 ? avatar : "",
  };
};

const attributes = (profile, userId) => ({
  userId,
  provider: profile.provider,
  subject: profile.subject,
  emailAtLink: profile.email,
  emailVerified: profile.emailVerified,
  hostedDomain: profile.hostedDomain,
});

const insertActive = async (profile, userId, session, isLogin) => {
  const [identity] = await AuthIdentity.create([{
    ...attributes(profile, userId),
    status: "active",
    linkedAt: new Date(),
    lastLoginAt: isLogin ? new Date() : null,
  }], { session });
  return identity;
};

const createAccount = async (profile, session) => {
  const [user] = await User.create([{
    email: profile.email, name: profile.name, avatar: profile.avatar, role: "user",
  }], { session });
  const identity = await insertActive(profile, user._id, session, true);
  return { user, identity, metric: "auth.identity_linked" };
};

// Đặt việc thêm liên kết vào cùng thứ tự ghi với xóa tài khoản hoặc đổi quyền.
const lockUser = async (userId, session) => {
  const result = await User.updateOne({ _id: userId }, { $inc: { __v: 1 } }, { session });
  if (result.matchedCount !== 1) throw rejected();
};

const migrateGoogle = async (profile, user, pending, session) => {
  const { provider, subject, email } = profile;
  if (pending && (!user || !pending.userId.equals(user._id) || pending.emailAtLink !== email)) {
    throw conflict(provider);
  }
  if (!user) return createAccount(profile, session);

  const userId = user._id;
  if (await AuthIdentity.exists({ userId, provider, status: "active" }).session(session)) {
    throw conflict(provider);
  }
  if (!pending) {
    await lockUser(userId, session);
    if (await mayAutoLinkGoogle(user, profile, session)) {
      const identity = await insertActive(profile, userId, session, true);
      return { user, identity, metric: "auth.identity_linked" };
    }
  }

  // Chỉ tài khoản tìm lại bằng email đã xác thực mới được đăng nhập trong giai đoạn Migrate.
  // Một định danh đã chờ duyệt không tự chuyển thành active khi hồ sơ rủi ro thay đổi.
  const identity = await AuthIdentity.findOneAndUpdate(
    { provider, subject, userId, status: "pending" },
    { $setOnInsert: { ...attributes(profile, userId), status: "pending", linkedAt: null } },
    { session, upsert: true, returnDocument: "after", runValidators: true },
  );
  return { user, identity, metric: "auth.identity_link_deferred" };
};

const login = async (profile, session) => {
  const { provider, subject, email } = profile;
  const existing = await AuthIdentity.findOne({ provider, subject }).session(session);
  if (existing?.status === "active") {
    const user = await User.findById(existing.userId).select(userFields).session(session);
    if (!user) throw rejected();
    existing.lastLoginAt = new Date();
    await existing.save({ session });
    return { user, identity: existing };
  }
  if (provider === "apple") {
    if (existing) throw conflict(provider);
    if (!email) {
      throw failure(422, "APPLE_EMAIL_REQUIRED",
        "Không nhận được email từ Apple. Vui lòng đăng nhập bằng Google rồi liên kết Apple trong phần tài khoản.");
    }
  }

  // Dữ liệu cũ có thể giữ chữ hoa. Không chọn tùy ý nếu có nhiều địa chỉ tương đương.
  const users = await User.find({ email }).collation({ locale: "en", strength: 2 })
    .select(userFields).limit(2).session(session);
  if (provider === "apple") {
    if (users.length) throw appleEmailConflict();
    return createAccount(profile, session);
  }
  if (users.length > 1) throw conflict(provider);
  return migrateGoogle(profile, users[0], existing, session);
};

const withIdentityTransaction = async (provider, operation) => {
  try {
    const { metric, ...result } = await mongoose.connection.transaction(operation);
    if (metric) incrementMetric(metric);
    return result;
  } catch (error) {
    if (error.code === 11000 || error.status === 409) {
      incrementMetric("auth.identity_conflict");
      safeLog.security("auth.identity_conflict", { provider });
      if (error.status === 409) throw error;
      if (provider === "apple" && error.keyPattern?.email) throw appleEmailConflict();
      throw conflict(provider);
    }
    throw error;
  }
};

export const resolveProviderLogin = async (input) => {
  const profile = normalizeProfile(input);
  return withIdentityTransaction(profile.provider, (session) => login(profile, session));
};

export const resolveReauthenticationUser = async (userId, input, session) => {
  const profile = normalizeProfile(input);
  const mismatch = () => failure(403, "REAUTH_ACCOUNT_MISMATCH",
    "Hãy xác thực bằng đúng tài khoản đang đăng nhập.");
  // Chỉ cho phép định danh đã có của chính chủ. Trong cùng snapshot,
  // login kiểm lại cả email Google đã xác minh nếu liên kết còn chờ duyệt.
  const linked = await AuthIdentity.exists({
    userId, provider: profile.provider, subject: profile.subject,
  }).session(session);
  if (!linked) throw mismatch();
  try {
    const { user } = await login(profile, session);
    if (!user._id.equals(userId)) throw mismatch();
    return user;
  } catch (error) {
    if (error.status === 409) throw mismatch();
    throw error;
  }
};

export const linkAppleIdentity = async (userId, input) => {
  const profile = normalizeProfile(input);
  if (profile.provider !== "apple") throw rejected();
  const result = await withIdentityTransaction("apple", async (session) => {
    const existing = await AuthIdentity.findOne({ provider: "apple", subject: profile.subject }).session(session);
    if (existing) {
      if (existing.status !== "active" || !existing.userId.equals(userId)) throw conflict("apple");
      return { identity: existing };
    }
    await lockUser(userId, session);
    if (await AuthIdentity.exists({ userId, provider: "apple", status: "active" }).session(session)) {
      throw conflict("apple");
    }
    const identity = await insertActive(profile, userId, session, false);
    return { identity, metric: "auth.identity_linked" };
  });
  return result.identity;
};
