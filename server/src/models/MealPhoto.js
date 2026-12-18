import mongoose from "mongoose";

const mealPhotoSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  clientKey: { type: String, required: true, maxlength: 36, immutable: true },
  status: { type: String, enum: ["pending", "attached"], required: true, default: "pending" },
  dateKey: { type: String, maxlength: 10 },
  entryId: { type: String, maxlength: 36 },
  storageKey: { type: String, required: true, maxlength: 500, select: false, immutable: true },
  width: { type: Number, required: true, min: 1, max: 1600 },
  height: { type: Number, required: true, min: 1, max: 1600 },
  bytes: { type: Number, required: true, min: 1 },
  // Giữ chỗ trước khi tải để hai máy chủ không cùng gửi một ảnh.
  readyAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now, required: true },
});
mealPhotoSchema.index({ userId: 1, clientKey: 1 }, { unique: true, name: "uniq_meal_photo_user_key" });
mealPhotoSchema.index({ status: 1, createdAt: 1 }, { name: "meal_photo_cleanup" });
mealPhotoSchema.index({ userId: 1, dateKey: 1, entryId: 1 }, { name: "meal_photo_journal" });

export default mongoose.model("MealPhoto", mealPhotoSchema);
