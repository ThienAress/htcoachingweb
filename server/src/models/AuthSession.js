import mongoose from "mongoose";

export const SESSION_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

const authSessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    familyId: { type: String, required: true, maxlength: 64, match: SESSION_UUID_PATTERN },
    currentJti: { type: String, required: true, maxlength: 64 },
    tokenDigest: { type: String, required: true, match: /^[0-9a-f]{64}$/iu, select: false },
    clientType: { type: String, enum: ["web", "ios", "android"], default: "web", required: true },
    deviceLabel: { type: String, maxlength: 80, default: null },
    createdAt: { type: Date, required: true, default: Date.now, immutable: true },
    // Không đặt mặc định: phiên cũ được chuyển đổi lúc refresh chưa xác thực lại.
    authenticatedAt: { type: Date, immutable: true },
    lastUsedAt: { type: Date, required: true, default: Date.now },
    idleExpiresAt: { type: Date, required: true },
    absoluteExpiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    revokeReason: {
      type: String,
      enum: ["logout", "reuse", "session_limit", "logout_others"],
      default: null,
    },
  },
  { collection: "authsessions", strict: "throw" },
);

authSessionSchema.index(
  { familyId: 1 },
  { name: "auth_session_family_unique", unique: true },
);
authSessionSchema.index(
  { userId: 1, revokedAt: 1, lastUsedAt: -1 },
  { name: "auth_session_user_active" },
);
authSessionSchema.index(
  { absoluteExpiresAt: 1 },
  { name: "auth_session_expiry_ttl", expireAfterSeconds: 2592000 },
);

export default mongoose.model("AuthSession", authSessionSchema);
