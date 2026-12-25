import request from "supertest";
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { avatarResponse, meResponse } from "@htcoaching/contracts";
import { clearCollections, createTestApp, createTestUser, setupTestDB, teardownTestDB, withAuth } from "../../../__tests__/setup.js";
import User from "../../../models/User.js";
import { createAppSession } from "../../../services/authSessionApp.service.js";
import { destroyCloudinaryAsset, uploadBufferToCloudinary } from "../../../utils/cloudinaryUpload.js";
import { v1ErrorHandler, v1Router } from "../index.js";

vi.mock("../../../utils/cloudinaryUpload.js", async load => ({
  ...await load(), uploadBufferToCloudinary: vi.fn(), destroyCloudinaryAsset: vi.fn(),
}));

const app = createTestApp();
app.use("/api/v1", v1Router, v1ErrorHandler);
const path = "/api/v1/me/avatar";
const root = "https://res.cloudinary.com/demo/image/upload/v1/";
const image = () => sharp({ create: { width: 1800, height: 1800, channels: 3, background: "#163844" } });
let owner;
let access;
let jpeg;
const send = (file = jpeg, token = access) =>
  request(app).put(path).set("Authorization", "Bearer " + token).attach("photo", file, "me.jpg");
const saved = async () => (await User.findById(owner.user.id).lean()).avatar;

beforeAll(async () => {
  await setupTestDB();
  jpeg = await image().withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "10/1 8/1 1/1" } }).jpeg().toBuffer();
});
beforeEach(async () => {
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
  uploadBufferToCloudinary.mockResolvedValue({ url: root + "htcoaching/avatars/new.jpg" });
  owner = await createTestUser();
  access = (await createAppSession(owner.user, { clientType: "ios" })).data.accessToken;
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
  await clearCollections();
});
afterAll(teardownTestDB);

it("đổi đúng ảnh của chủ phiên, bỏ vị trí trong ảnh và dọn ảnh cũ do mình tải lên", async () => {
  const other = await createTestUser({ email: "khac@example.com" });
  await User.updateOne({ _id: owner.user.id }, { avatar: root + "htcoaching/avatars/old.jpg" });
  const response = await send();
  expect(avatarResponse.parse(response.body).data.avatar).toBe(root + "htcoaching/avatars/new.jpg");
  expect(response.headers["cache-control"]).toBe("private, no-store");
  const [bytes, options] = uploadBufferToCloudinary.mock.calls[0];
  const meta = await sharp(bytes).metadata();
  expect(meta).toMatchObject({ format: "jpeg", width: 1600, height: 1600 });
  expect(meta.exif).toBeUndefined();
  expect(options.folder).toBe("htcoaching/avatars");
  expect(destroyCloudinaryAsset.mock.calls).toEqual([["htcoaching/avatars/old"]]);
  const me = await request(app).get("/api/v1/me").set("Authorization", "Bearer " + access);
  expect(meResponse.parse(me.body).data.avatar).toBe(root + "htcoaching/avatars/new.jpg");
  expect(await User.countDocuments({ avatar: /new\.jpg$/ })).toBe(1);
});

it("giữ nguyên ảnh Google cũ và vẫn thành công khi chưa dọn được", async () => {
  await User.updateOne({ _id: owner.user.id }, { avatar: "https://lh3.googleusercontent.com/a/photo" });
  expect((await send()).status).toBe(200);
  expect(destroyCloudinaryAsset).not.toHaveBeenCalled();
  destroyCloudinaryAsset.mockRejectedValue(new Error("busy"));
  expect((await send()).status).toBe(200);
  expect(destroyCloudinaryAsset).toHaveBeenCalledTimes(1);
});

it("từ chối cookie, tệp sai hoặc quá lớn mà không đổi ảnh đang dùng", async () => {
  await User.updateOne({ _id: owner.user.id }, { avatar: "https://lh3.googleusercontent.com/a/photo" });
  expect((await request(app).put(path).attach("photo", jpeg, "me.jpg")).status).toBe(401);
  expect((await withAuth(request(app).put(path), owner.accessToken).attach("photo", jpeg, "me.jpg")).status).toBe(401);
  const bad = [
    send(Buffer.from("not-a-photo")), send(Buffer.alloc(5 * 1024 * 1024 + 1)), send(await image().gif().toBuffer()),
    send().attach("photo", jpeg, "b.jpg"), request(app).put(path).set("Authorization", "Bearer " + access),
  ];
  for (const call of bad) {
    const response = await call;
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ success: false, code: "INVALID_AVATAR" });
    expect(response.body.message).toContain("tối đa 5 MB");
  }
  expect(uploadBufferToCloudinary).not.toHaveBeenCalled();
  expect(await saved()).toBe("https://lh3.googleusercontent.com/a/photo");
});

it("bỏ ảnh vừa tải khi tài khoản đã bị xoá và báo lỗi thân thiện khi kho ảnh gián đoạn", async () => {
  uploadBufferToCloudinary.mockRejectedValueOnce(new Error("secret provider detail"));
  const failed = await send();
  expect(failed.status).toBe(500);
  expect(JSON.stringify(failed.body)).not.toContain("provider");
  uploadBufferToCloudinary.mockImplementationOnce(async () => {
    await User.deleteOne({ _id: owner.user.id });
    return { url: root + "htcoaching/avatars/late.jpg" };
  });
  expect((await send()).status).toBe(401);
  expect(destroyCloudinaryAsset.mock.calls).toEqual([["htcoaching/avatars/late"]]);
});
