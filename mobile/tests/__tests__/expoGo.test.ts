import type { ExpoConfig } from "expo/config";
import fs from "node:fs";
import path from "node:path";
import appConfig from "../../app.config";

const root = path.resolve(__dirname, "../..");
const base = JSON.parse(fs.readFileSync(path.join(root, "app.json"), "utf8")).expo as ExpoConfig;
const staging = "https://htcoachingweb-staging.onrender.com";
const before = process.env.HT_EXPO_GO_STAGING;
afterEach(() => {
  if (before === undefined) delete process.env.HT_EXPO_GO_STAGING;
  else process.env.HT_EXPO_GO_STAGING = before;
});

function configFor(mode?: string) {
  if (mode === undefined) delete process.env.HT_EXPO_GO_STAGING;
  else process.env.HT_EXPO_GO_STAGING = mode;
  return appConfig({ config: base, projectRoot: root, staticConfigPath: null, packageJsonPath: null });
}

it("đăng nhập qua trình duyệt chỉ có trong bản Expo Go nối staging", () => {
  expect(configFor("app").extra).toEqual({ ...base.extra, apiUrl: staging, browserLogin: true });
  expect(configFor("app").plugins).toEqual(base.plugins);
  expect(configFor("1").extra).toEqual({ apiUrl: staging });
  for (const mode of [undefined, "", "true", "APP"]) expect(configFor(mode).extra).not.toHaveProperty("browserLogin");
  expect(fs.readFileSync(path.join(root, "eas.json"), "utf8")).not.toContain("HT_EXPO_GO");
});

it("bản phát hành không để Android sao lưu dữ liệu của app ra ngoài máy", () => {
  expect(configFor(undefined).android?.allowBackup).toBe(false);
});

it("module thay thế đủ những gì app gọi khi khởi động và mở mục thông báo", async () => {
  const native = jest.requireActual("../../src/staging/missingNative");
  await expect(native.isAvailableAsync()).resolves.toBe(false);
  await expect(native.getPermissionsAsync()).resolves.toMatchObject({ status: "undetermined" });
  await expect(native.requestPermissionsAsync()).resolves.toMatchObject({ status: "denied" });
  await expect(native.getExpoPushTokenAsync()).resolves.toBeNull();
  expect(native.getLastNotificationResponse()).toBeNull();
  for (const listen of ["addPushTokenListener", "addNotificationResponseReceivedListener"]) {
    expect(() => native[listen](() => undefined).remove()).not.toThrow();
  }
});
