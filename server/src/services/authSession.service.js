import crypto from "node:crypto";

import jwt from "jsonwebtoken";
import mongoose from "mongoose";

import AuthSession, { SESSION_UUID_PATTERN } from "../models/AuthSession.js";
import User from "../models/User.js";
import {
  migrateLegacySession,
  readLegacyUser,
  revokeLegacyFamily,
  revokeLegacyVerifier,
} from "./authSessionLegacy.service.js";
import { safeLog } from "../utils/safeLogger.js";
import { incrementMetric } from "../observability/metrics.js";

export const ACCESS_TOKEN_MAX_AGE_MS = 15 * 60 * 1000;
export const REFRESH_TOKEN_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const MAX_ACTIVE_SESSIONS = 10;
const REFRESH_TOKEN_DIGEST_DOMAIN = "htcoaching.refresh-token.v1\0";

export class AuthSessionError extends Error {
  constructor(code = "AUTH_REFRESH_INVALID") {
    super(code);
    this.name = "AuthSessionError";
    this.code = code;
  }
}

export const isAuthSessionError = (error) =>
  error instanceof AuthSessionError;

const invalidRefresh = () => new AuthSessionError();

const digestRefreshToken = (token) =>
  crypto
    .createHmac("sha256", process.env.REFRESH_SECRET)
    .update(REFRESH_TOKEN_DIGEST_DOMAIN, "utf8")
    .update(token, "utf8")
    .digest("hex");

const tokenDigestMatches = (token, storedDigest) => {
  if (typeof storedDigest !== "string" || !/^[0-9a-f]{64}$/iu.test(storedDigest)) {
    return false;
  }
  const presented = Buffer.from(digestRefreshToken(token), "hex");
  const stored = Buffer.from(storedDigest, "hex");
  return crypto.timingSafeEqual(presented, stored);
};

const signAccessToken = (user, sessionId) =>
  jwt.sign(
    { id: user._id, role: user.role, sid: String(sessionId) },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "15m" },
  );

const remainingSeconds = (expiresAt) =>
  Math.floor((expiresAt.getTime() - Date.now()) / 1000);

const signRefreshToken = (user, { familyId, jti, expiresAt }) => {
  if (remainingSeconds(expiresAt) < 1) throw invalidRefresh();

  return jwt.sign(
    {
      id: user._id,
      familyId,
      exp: Math.floor(expiresAt.getTime() / 1000),
    },
    process.env.REFRESH_SECRET,
    { algorithm: "HS256", jwtid: jti },
  );
};

const verifyRefreshToken = (token, { ignoreExpiration = false } = {}) => {
  try {
    const decoded = jwt.verify(token, process.env.REFRESH_SECRET, {
      algorithms: ["HS256"],
      ignoreExpiration,
    });
    if (
      !decoded ||
      typeof decoded !== "object" ||
      !mongoose.isObjectIdOrHexString(decoded.id)
    ) {
      throw invalidRefresh();
    }
    return decoded;
  } catch {
    throw invalidRefresh();
  }
};

const readFamilyClaims = (decoded) => {
  const hasFamilyClaim = Object.hasOwn(decoded, "familyId");
  const hasJtiClaim = Object.hasOwn(decoded, "jti");
  if (!hasFamilyClaim && !hasJtiClaim) return null;

  if (
    typeof decoded.familyId !== "string" ||
    typeof decoded.jti !== "string" ||
    !SESSION_UUID_PATTERN.test(decoded.familyId) ||
    !SESSION_UUID_PATTERN.test(decoded.jti)
  ) {
    throw invalidRefresh();
  }

  return { familyId: decoded.familyId, jti: decoded.jti };
};

const sessionResult = (user, session, refreshToken) => {
  const now = Date.now();
  const refreshTokenMaxAgeMs = session.absoluteExpiresAt.getTime() - now;
  if (session.idleExpiresAt.getTime() <= now || refreshTokenMaxAgeMs <= 0) throw invalidRefresh();

  return {
    user,
    accessToken: signAccessToken(user, session._id),
    refreshToken,
    refreshTokenMaxAgeMs,
  };
};

const reportReuse = () => {
  incrementMetric("auth.refresh_reuse_detected");
  safeLog.security("auth.refresh_reuse_detected", {
    outcome: "family_revoked",
  });
};

const nextRefresh = (user, familyId, expiresAt) => {
  const currentJti = crypto.randomUUID();
  const refreshToken = signRefreshToken(user, { familyId, jti: currentJti, expiresAt });
  return { refreshToken, currentJti, tokenDigest: digestRefreshToken(refreshToken) };
};

const newWebSession = (user, familyId, expiresAt) => {
  const { refreshToken, currentJti, tokenDigest } = nextRefresh(user, familyId, expiresAt);
  const record = {
    userId: user._id,
    familyId,
    currentJti,
    tokenDigest,
    clientType: "web",
    idleExpiresAt: expiresAt,
    absoluteExpiresAt: expiresAt,
  };
  return { record, refreshToken };
};

const revocation = (reason) => ({
  $set: {
    revokedAt: new Date(),
    revokeReason: reason,
    // Xóa verifier cũ, giữ định dạng bắt buộc của trường digest.
    tokenDigest: crypto.randomBytes(32).toString("hex"),
  },
});

const revokeSession = async (userId, familyId, reason) => {
  const result = await AuthSession.updateOne(
    { userId, familyId, revokedAt: null },
    revocation(reason),
  );
  return result.modifiedCount === 1;
};

const rejectReuse = async (userId, familyId) => {
  await revokeSession(userId, familyId, "reuse");
  reportReuse();
  throw invalidRefresh();
};

const enforceSessionLimit = async (session) => {
  const now = new Date();
  const active = {
    userId: session.userId,
    revokedAt: null,
    absoluteExpiresAt: { $gt: now },
    idleExpiresAt: { $gt: now },
  };
  // Cùng thứ tự cho mọi lượt đăng nhập đồng thời, kể cả khi trùng mili giây.
  const excess = await AuthSession.find(active)
    .sort({ lastUsedAt: -1, _id: -1 })
    .skip(MAX_ACTIVE_SESSIONS)
    .select("_id")
    .lean();
  if (excess.length) {
    await AuthSession.updateMany(
      { ...active, _id: { $in: excess.map(({ _id }) => _id), $ne: session._id } },
      revocation("session_limit"),
    );
  }
};

export const createAuthSession = async (user) => {
  const currentUser = await User.findById(user._id);
  if (!currentUser) throw new Error("Auth session user no longer exists");
  const expiresAt = new Date(
    Math.floor((Date.now() + REFRESH_TOKEN_MAX_AGE_MS) / 1000) * 1000,
  );
  const { record, refreshToken } = newWebSession(currentUser, crypto.randomUUID(), expiresAt);
  const session = await AuthSession.create(record);
  await enforceSessionLimit(session);
  return sessionResult(currentUser, session, refreshToken);
};

const rotateLegacy = async (userId, { familyId, jti }, token) => {
  const user = await readLegacyUser(userId);
  const legacy = user?.refreshSession;
  if (!legacy || legacy.familyId !== familyId) {
    // Một request khác có thể vừa chuyển đổi phiên giữa hai lần đọc.
    if (await revokeSession(userId, familyId, "reuse")) reportReuse();
    throw invalidRefresh();
  }
  if (legacy.revokedAt || !(legacy.expiresAt > new Date())) throw invalidRefresh();
  if (legacy.currentJti !== jti || !tokenDigestMatches(token, user.refreshToken)) {
    await revokeLegacyFamily(userId, familyId, "reuse");
    return rejectReuse(userId, familyId);
  }

  const { record, refreshToken } = newWebSession(user, familyId, legacy.expiresAt);
  const migrated = await migrateLegacySession(user, record);
  if (!migrated) {
    await revokeLegacyFamily(userId, familyId, "reuse");
    return rejectReuse(userId, familyId);
  }
  if (migrated.failed) throw invalidRefresh();
  await enforceSessionLimit(migrated.session);
  return sessionResult(migrated.user, migrated.session, refreshToken);
};

export const rotateAuthSession = async (refreshToken) => {
  const decoded = verifyRefreshToken(refreshToken);
  const { id } = decoded;
  const claims = readFamilyClaims(decoded);
  if (!claims) {
    await revokeLegacyVerifier(id);
    throw invalidRefresh();
  }
  const { familyId, jti } = claims;
  const session = await AuthSession.findOne({ familyId }).select("+tokenDigest").lean();
  if (!session) return rotateLegacy(id, claims, refreshToken);

  const now = new Date();
  if (!session.userId.equals(id) || session.revokedAt) throw invalidRefresh();
  if (!(session.absoluteExpiresAt > now) || !(session.idleExpiresAt > now)) {
    throw invalidRefresh();
  }
  if (session.currentJti !== jti || !tokenDigestMatches(refreshToken, session.tokenDigest)) {
    return rejectReuse(id, familyId);
  }

  const user = await User.findById(id);
  if (!user) throw invalidRefresh();
  const next = nextRefresh(user, familyId, session.absoluteExpiresAt);
  const lastUsedAt = new Date();
  const updated = await AuthSession.findOneAndUpdate(
    {
      _id: session._id,
      userId: id,
      familyId,
      currentJti: jti,
      tokenDigest: session.tokenDigest,
      revokedAt: null,
      absoluteExpiresAt: { $gt: lastUsedAt },
      idleExpiresAt: { $gt: lastUsedAt },
    },
    { $set: { currentJti: next.currentJti, tokenDigest: next.tokenDigest, lastUsedAt } },
    { returnDocument: "after", runValidators: true },
  );
  if (!updated) return rejectReuse(id, familyId);
  return sessionResult(user, updated, next.refreshToken);
};

export const revokeAuthSession = async (refreshToken) => {
  let decoded;
  let claims;
  try {
    decoded = verifyRefreshToken(refreshToken, { ignoreExpiration: true });
    claims = readFamilyClaims(decoded);
  } catch (error) {
    if (isAuthSessionError(error)) return false;
    throw error;
  }
  if (!claims) return revokeLegacyVerifier(decoded.id);
  const { familyId } = claims;
  const { id } = decoded;
  const session = await AuthSession.findOne({ familyId }).select("userId revokedAt").lean();
  if (session) {
    if (session.revokedAt || !session.userId.equals(id)) return false;
    return revokeSession(id, familyId, "logout");
  }
  const result = await revokeLegacyFamily(id, familyId, "logout");
  if (result.modifiedCount === 1) return true;
  // Phiên cũ có thể vừa được chuyển đổi sau lần đọc đầu tiên.
  return revokeSession(id, familyId, "logout");
};
