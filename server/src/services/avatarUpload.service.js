import User from "../models/User.js";
import { destroyCloudinaryAsset, uploadBufferToCloudinary } from "../utils/cloudinaryUpload.js";
import { safeLog } from "../utils/safeLogger.js";
import { avatarDeletionAsset, createAvatarCloudinaryUploadOptions } from "./avatarMedia.service.js";
import { encodePhoto } from "./mealPhoto.service.js";

const failure = (status, code) => Object.assign(new Error(code), { status, code });

// Chỉ dọn tệp nằm trong thư mục ảnh đại diện của mình, ảnh lấy từ Google thì để yên.
const discard = async url => {
  const asset = avatarDeletionAsset(url);
  if (!asset) return;
  try {
    await destroyCloudinaryAsset(asset.storageKey);
  } catch {
    safeLog.warn("avatar_cleanup_failed", "Chưa dọn được ảnh đại diện cũ.");
  }
};

export const replaceAvatar = async (userId, buffer) => {
  const photo = await encodePhoto(buffer).catch(() => { throw failure(400, "INVALID_AVATAR"); });
  const { url } = await uploadBufferToCloudinary(photo.data, createAvatarCloudinaryUploadOptions());
  let previous;
  try {
    previous = await User.findByIdAndUpdate(userId, { $set: { avatar: url } }, { returnDocument: "before" })
      .select("avatar").lean();
    // Tài khoản có thể bị xoá trong lúc ảnh đang tải lên.
    if (!previous) throw failure(401, "ACCOUNT_NOT_FOUND");
  } catch (error) {
    await discard(url);
    throw error;
  }
  await discard(previous.avatar);
  return { avatar: url };
};
