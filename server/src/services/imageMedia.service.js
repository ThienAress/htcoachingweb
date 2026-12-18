import { randomUUID } from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import { resolveCloudinaryFolder } from "../utils/cloudinaryPath.js";
import { recordCloudinaryUsage } from "../observability/providerUsageMetrics.js";
import { isAvatarStorageKey } from "./avatarMedia.service.js";
import { configureCloudinary } from "./coachingPrivateMedia.service.js";

const folder = () => resolveCloudinaryFolder("htcoaching/meal-photos-private");
export const newMealStorageKey = () => folder() + "/" + randomUUID();
const privateKey = key => typeof key === "string" && key.startsWith(folder() + "/")
  && /^[a-f0-9-]{36}$/i.test(key.slice(folder().length + 1));

let adapter;
export const setImageMediaAdapterForTests = value => {
  if (process.env.NODE_ENV !== "test") throw new Error("Chỉ dùng trong kiểm thử.");
  adapter = value;
};

export const mealImageAsset = ({ storageKey, bytes }) => ({
  provider: "cloudinary", storageKey, resourceType: "image", deliveryType: "authenticated", format: "jpg", bytes,
});

export const isOwnedImageAsset = asset => asset?.provider === "cloudinary" && asset.resourceType === "image"
  && ((asset.deliveryType === "authenticated" && privateKey(asset.storageKey))
    || (asset.deliveryType === "upload" && isAvatarStorageKey(asset.storageKey)));

const uploadStream = (buffer, options) => new Promise((resolve, reject) => {
  configureCloudinary();
  const stream = cloudinary.uploader.upload_stream(options, (error, result) => {
    if (error || !result?.public_id) reject(new Error("Image upload failed"));
    else resolve(result);
  });
  stream.once("error", reject);
  stream.end(buffer);
});

export const uploadMealImage = async (storageKey, buffer) => {
  if (!privateKey(storageKey)) throw new Error("Invalid image destination");
  const options = {
    folder: folder(), public_id: storageKey.slice(folder().length + 1),
    resource_type: "image", type: "authenticated", access_mode: "authenticated",
    allowed_formats: ["jpg"], overwrite: false, backup: false, timeout: 60000,
  };
  try {
    if (adapter) await adapter.upload(buffer, options);
    else await uploadStream(buffer, options);
    recordCloudinaryUsage({ operation: "upload", success: true, bytes: buffer.length });
  } catch {
    recordCloudinaryUsage({ operation: "upload", success: false });
    throw new Error("Image upload failed");
  }
};

export const signMealImage = async storageKey => {
  if (!privateKey(storageKey)) throw new Error("Invalid image reference");
  const expiresInSeconds = 300;
  if (adapter) return { url: await adapter.sign(storageKey, expiresInSeconds), expiresInSeconds };
  configureCloudinary();
  const url = cloudinary.utils.private_download_url(storageKey, "jpg", {
    resource_type: "image", type: "authenticated", expires_at: Math.floor(Date.now() / 1000) + expiresInSeconds,
    attachment: false,
  });
  return { url, expiresInSeconds };
};

export const deleteImageAsset = async asset => {
  if (!isOwnedImageAsset(asset)) throw new Error("Invalid image reference");
  const options = { resource_type: "image", type: asset.deliveryType, invalidate: true, timeout: 15000 };
  try {
    if (!adapter) configureCloudinary();
    const result = adapter
      ? await adapter.destroy(asset.storageKey, options)
      : await cloudinary.uploader.destroy(asset.storageKey, options);
    const deleted = result?.result === "ok";
    const notFound = result?.result === "not found";
    recordCloudinaryUsage({ operation: "delete", success: deleted || notFound });
    return { deleted, notFound };
  } catch {
    recordCloudinaryUsage({ operation: "delete", success: false });
    throw new Error("Image deletion failed");
  }
};
