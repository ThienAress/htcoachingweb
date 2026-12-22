import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { avatarDeletionAsset, createAvatarCloudinaryUploadOptions } from "../avatarMedia.service.js";

describe("avatar Cloudinary privacy policy", () => {
  beforeEach(() => {
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
    vi.stubEnv("APP_ENV", "staging");
  });
  afterEach(() => { vi.unstubAllEnvs(); });

  const root = "https://res.cloudinary.com/demo/image/upload/";
  const path = "htcoaching/staging/avatars/profile.png";

  it("chỉ nhận ảnh trong thư mục đúng môi trường và đúng tài khoản Cloudinary", () => {
    expect(avatarDeletionAsset(root + path)).toEqual({
      provider: "cloudinary", storageKey: "htcoaching/staging/avatars/profile",
      resourceType: "image", deliveryType: "upload", format: "png",
    });
    for (const invalid of [
      undefined, "", "abc", root + "htcoaching/avatars/profile.jpg",
      root + path + "/extra.jpg", root + path + "?query=1", root + path.replace("avatars", "avatars-other"),
      root + path.replace("profile", "%2e%2e%2Ffile"), root + "v123/../" + path,
      root.replace("demo", "other") + path, root.replace("upload", "authenticated") + path,
      root.replace("https:", "http:") + path, root.replace(".com", ".com.example.org") + path,
    ]) {
      expect(avatarDeletionAsset(invalid)).toBeNull();
    }
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "");
    expect(avatarDeletionAsset(root + path)).toBeNull();
  });

  it("forces backup off at the avatar upload seam", () => {
    expect(createAvatarCloudinaryUploadOptions()).toMatchObject({
      folder: "htcoaching/avatars",
      backup: false,
    });
  });
});
