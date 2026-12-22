import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { pushDeviceRequest, pushDeviceResponse } from "../src/index.js";

it("kiểm tra mã do Expo cấp và chỉ trả trạng thái", () => {
  for (const prefix of ["ExponentPushToken", "ExpoPushToken"]) {
    const device = { platform: "ios", expoPushToken: prefix + "[" + randomUUID() + "]" };
    expect(pushDeviceRequest.safeParse(device).success).toBe(true);
    expect(pushDeviceRequest.safeParse({ ...device, userId: "other" }).success).toBe(false);
    expect(pushDeviceRequest.safeParse({ ...device, platform: "web" }).success).toBe(false);
    expect(pushDeviceResponse.safeParse({ success: true, data: { ...device, enabled: true } }).success).toBe(false);
  }
  for (const value of ["", "other", "ExpoPushToken[]", "ExpoPushToken[a b]", "ExpoPushToken[bad]/path"]) {
    expect(pushDeviceRequest.safeParse({ platform: "android", expoPushToken: value }).success).toBe(false);
  }
});
