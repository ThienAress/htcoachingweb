import mongoose from "mongoose";

const encryptedTokenSchema = new mongoose.Schema({
  iv: { type: String, required: true },
  tag: { type: String, required: true },
  data: { type: String, required: true },
}, { _id: false, strict: "throw" });

const identitySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  provider: { type: String, enum: ["google", "apple"], required: true },
  subject: { type: String, required: true, minlength: 1, maxlength: 255, match: /\S/u },
  status: { type: String, enum: ["active", "pending"], required: true, default: "active" },
  emailAtLink: { type: String, maxlength: 320 },
  emailVerified: { type: Boolean, default: false },
  hostedDomain: { type: String, maxlength: 253 },
  linkedAt: {
    type: Date,
    default() {
      return this.status === "active" ? new Date() : null;
    },
  },
  lastLoginAt: { type: Date, default: null },
  appleRefreshToken: { type: encryptedTokenSchema, select: false, default: undefined },
}, { collection: "authidentities", strict: "throw", timestamps: true });

identitySchema.index(
  { provider: 1, subject: 1 },
  { name: "auth_identity_provider_subject_unique", unique: true },
);
identitySchema.index(
  { userId: 1, provider: 1 },
  {
    name: "auth_identity_user_provider_active_unique",
    unique: true,
    partialFilterExpression: { status: "active" },
  },
);
identitySchema.index({ userId: 1 }, { name: "auth_identity_user" });

export default mongoose.model("AuthIdentity", identitySchema);
