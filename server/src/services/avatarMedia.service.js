import { resolveCloudinaryBackupUploadOverride } from "../config/cloudinaryBackupPolicy.js";
import { resolveCloudinaryFolder } from "../utils/cloudinaryPath.js";

const avatarFolder = "htcoaching/avatars";

export const isAvatarStorageKey = key => {
  const prefix = resolveCloudinaryFolder(avatarFolder) + "/";
  return typeof key === "string" && key.startsWith(prefix) && /^[a-zA-Z0-9_-]{1,255}$/.test(key.slice(prefix.length));
};

// Chỉ nhận đúng dạng secure_url do luồng tải ảnh đại diện lưu vào User.
export const avatarDeletionAsset = url => {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  if (!cloud || typeof url !== "string") return null;
  const root = "https://res.cloudinary.com/" + cloud + "/image/upload/";
  if (!url.startsWith(root)) return null;
  const path = url.slice(root.length).replace(/^v\d+\//, "");
  const separator = path.lastIndexOf(".");
  const storageKey = path.slice(0, separator);
  const format = path.slice(separator + 1);
  if (!/^[a-z0-9]{1,20}$/i.test(format) || !isAvatarStorageKey(storageKey)) return null;
  return { provider: "cloudinary", storageKey, resourceType: "image", deliveryType: "upload", format };
};

export const createAvatarCloudinaryUploadOptions = () => ({
  folder: avatarFolder,
  backup: resolveCloudinaryBackupUploadOverride("user_avatar"),
  transformation: [
    { width: 200, height: 200, crop: "fill", gravity: "face" },
    { quality: "auto", fetch_format: "auto" },
  ],
});
