import mongoose from "mongoose";

const pushDeviceSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  authSessionId: { type: mongoose.Schema.Types.ObjectId, ref: "AuthSession", required: true },
  platform: { type: String, enum: ["ios", "android"], required: true },
  expoPushToken: { type: String, maxlength: 256, select: false, required: true },
  enabled: { type: Boolean, default: true, required: true },
  lastSeenAt: { type: Date, required: true, default: Date.now },
  createdAt: { type: Date, required: true, immutable: true, default: Date.now },
});

pushDeviceSchema.index({ expoPushToken: 1 }, { unique: true, name: "uniq_expo_push_token" });
pushDeviceSchema.index({ authSessionId: 1 }, { unique: true, name: "uniq_push_session" });
pushDeviceSchema.index({ userId: 1, enabled: 1 }, { name: "enabled_push_devices" });

export default mongoose.model("PushDevice", pushDeviceSchema);
