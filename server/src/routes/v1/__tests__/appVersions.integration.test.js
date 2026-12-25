import { expect, it, vi } from "vitest";
import { errorEnvelope, logoutResponse, meResponse } from "@htcoaching/contracts";
import { isAppOutdated } from "../../../config/appVersions.js";
import { customerFixture, data } from "./customerFixture.js";

const f = customerFixture();
const from = (request, platform, version) => {
  if (platform) request.set("X-App-Platform", platform);
  return version ? request.set("X-App-Version", version) : request;
};
const readsMe = async (platform, version) => {
  const response = await from(f.send("get", "/me"), platform, version);
  expect(response.status).toBe(200);
  expect(meResponse.safeParse(response.body).success).toBe(true);
};

it("so từng phần của phiên bản và cho qua khi chưa đặt, đặt sai hoặc không rõ bản", () => {
  const env = { APP_MINIMUM_VERSION_IOS: "1.10.0", APP_MINIMUM_VERSION_ANDROID: "2.0.0" };
  for (const [platform, version, old] of [
    ["ios", "1.9.9", true], ["ios", "0.99.99", true], ["ios", "1.10.0", false], ["ios", "1.10.1", false], ["ios", "2.0.0", false],
    ["android", "1.99.0", true], ["android", "2.0.0", false],
    ["web", "0.0.1", false], [undefined, "0.0.1", false], ["constructor", "0.0.1", false],
    ["ios", undefined, false], ["ios", "1.9", false], ["ios", "1.9.9-beta", false],
  ]) expect(isAppOutdated(platform, version, env), platform + " " + version).toBe(old);
  for (const value of [undefined, "", "1.10", "v1.10.0"]) {
    expect(isAppOutdated("ios", "0.0.1", { APP_MINIMUM_VERSION_IOS: value })).toBe(false);
  }
});

it("bản cũ chỉ nhận lời nhắc cập nhật trước khi đọc hay ghi dữ liệu, bản khác và web vẫn dùng bình thường", async () => {
  await readsMe("ios", "1.0.0");
  vi.stubEnv("APP_MINIMUM_VERSION_IOS", "1.2.0");
  for (const request of [
    f.send("get", "/me"), f.send("put", "/ai-memories/me").send({ enabled: true }), f.call("post", "/auth/google").send({}),
  ]) {
    const refused = await from(request, "ios", "1.1.9");
    expect(refused.status).toBe(426);
    expect(errorEnvelope.parse(refused.body)).toEqual({
      success: false, code: "APP_UPDATE_REQUIRED", message: "Bản app đang dùng đã cũ. Hãy cập nhật app để dùng tiếp.",
    });
  }
  await readsMe("ios", "1.2.0");
  await readsMe("android", "1.0.0");
  await readsMe(undefined, "1.0.0");
  expect((await f.cookie("get", "/me")).status).toBe(200);
});

it("bản cũ vẫn làm mới phiên và đăng xuất thật được", async () => {
  vi.stubEnv("APP_MINIMUM_VERSION_IOS", "9.0.0");
  const refresh = await from(f.call("post", "/auth/refresh").send({}), "ios", "1.0.0");
  expect(refresh.body.code).not.toBe("APP_UPDATE_REQUIRED");
  data(await from(f.send("post", "/auth/logout"), "ios", "1.0.0"), logoutResponse);
  vi.stubEnv("APP_MINIMUM_VERSION_IOS", undefined);
  expect((await f.send("get", "/me")).status).toBe(401);
});
