import { randomUUID } from "node:crypto";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { createClient } from "../../api/client";
import { Session } from "../../auth/session";
import { fail, ok, pending, profile, settings, tokens } from "../../../tests/fixtures";
import { MobileDevice } from "../../device";
import type { MealQueue } from "../../meals/queue";
import { listenForTaps, PushRegistration } from "../registerPush";

jest.mock("expo-constants", () => ({
  __esModule: true, default: { expoConfig: { extra: { eas: {} } } },
}));
jest.mock("expo-device", () => ({ isDevice: true }));
jest.mock("expo-notifications", () => ({
  AndroidImportance: { DEFAULT: 3 },
  setNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
  addPushTokenListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponse: jest.fn(),
  clearLastNotificationResponse: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}));
jest.mock("@react-native-community/netinfo", () => ({
  addEventListener: jest.fn(() => jest.fn()),
}));

const projectId = randomUUID();
const token = () => "ExpoPushToken[" + randomUUID() + "]";
const login = { provider: "google", body: { clientType: "ios", idToken: "a" } } as const;
const permissions = Notifications.getPermissionsAsync as jest.Mock;
const request = Notifications.requestPermissionsAsync as jest.Mock;
const expoToken = Notifications.getExpoPushTokenAsync as jest.Mock;
const queue = { connect: jest.fn(), pause: jest.fn(), erase: jest.fn(), online: jest.fn() };
const devicePath = "/api/v1/push-devices/current";

beforeEach(() => {
  Constants.expoConfig!.extra!.eas.projectId = projectId;
  permissions.mockResolvedValue({ granted: true });
  expoToken.mockResolvedValue({ data: token() });
});
afterEach(() => { jest.restoreAllMocks(); });

function setup() {
  const calls: string[] = [];
  const fetchImpl = jest.fn(async (url: string, options: RequestInit) => {
    const path = new URL(url).pathname;
    calls.push(options.method + " " + path);
    if (path === "/api/v1/auth/google" || path === "/api/v1/auth/refresh") return ok(tokens(1));
    if (path === devicePath) return ok({ enabled: options.method === "PUT" });
    if (path === "/api/v1/auth/logout") return ok({ loggedOut: true });
    return options.method === "DELETE" ? ok({ deleted: true }) : ok(profile);
  });
  const store = {
    read: async () => "r0", save: async () => {},
    clear: async () => { calls.push("clear"); },
  };
  const push = new PushRegistration();
  const device = new MobileDevice(queue as unknown as MealQueue, push);
  const session = new Session(createClient({ ...settings, fetchImpl }), store, () => "foreground", device);
  return { session, calls, device, push, fetchImpl };
}

it.each(["logout", "delete"] as const)("đăng nhập đăng ký, %s huỷ đăng ký trước khi dọn kho", async operation => {
  const { session, calls, device, push } = setup();
  try {
    await session.login(login);
    await push.sync();
    expect(queue.connect).toHaveBeenCalledWith(profile.id, session.meals);
    expect(expoToken).toHaveBeenCalledWith(expect.objectContaining({ projectId }));
    expect(request).not.toHaveBeenCalled();
    expect(calls).toContain("PUT " + devicePath);
    if (operation === "logout") await session.logout();
    else await session.deleteAccount(true);
    expect(calls.slice(-3)).toEqual([
      "DELETE " + devicePath, operation === "logout" ? "POST /api/v1/auth/logout" : "DELETE /api/v1/me", "clear",
    ]);
    expect(queue.erase).toHaveBeenCalledTimes(1);
  } finally {
    device.pause();
  }
});

it("chỉ xin quyền khi khách chọn trong cài đặt và đồng bộ nếu khách cho phép", async () => {
  permissions.mockResolvedValue({ granted: false, canAskAgain: true, status: "undetermined" });
  request.mockResolvedValue({ granted: true });
  const { session, calls, device, push } = setup();
  try {
    await session.restore();
    await push.sync();
    expect(request).not.toHaveBeenCalled();
    expect(calls).not.toContain("PUT " + devicePath);
    expect(push.snapshot().permission).toBe("undetermined");
    await push.sync(true);
    expect(request).toHaveBeenCalledTimes(1);
    expect(calls).toContain("PUT " + devicePath);
    expect(push.snapshot().permission).toBe("granted");
  } finally {
    device.pause();
  }
});

it("thiếu dự án EAS không gọi Expo và không cản đăng nhập", async () => {
  delete Constants.expoConfig!.extra!.eas.projectId;
  const warn = jest.spyOn(console, "info").mockImplementation(() => {});
  const { session, push, device, calls } = setup();
  try {
    await session.restore();
    await push.sync();
    expect(session.snapshot().phase).toBe("active");
    expect(expoToken).not.toHaveBeenCalled();
    expect(calls).not.toContain("PUT " + devicePath);
    expect(warn).toHaveBeenCalled();
  } finally {
    device.pause();
  }
});

it("đổi phiên khi chờ token không gửi đăng ký cũ và 401 bảo toàn hàng đợi", async () => {
  const delayed = pending<{ data: string }>();
  expoToken.mockImplementationOnce(() => delayed.promise);
  const { session, push, device, fetchImpl, calls } = setup();
  try {
    await session.restore();
    const registration = push.sync();
    fetchImpl.mockResolvedValueOnce(fail(401, "SESSION_INVALID")).mockResolvedValueOnce(fail(401, "REFRESH_INVALID"));
    await expect(session.meals.day("2026-12-18")).rejects.toMatchObject({ status: 401 });
    delayed.resolve({ data: token() });
    await registration;
    expect(calls).not.toContain("PUT " + devicePath);
    expect(queue.pause).toHaveBeenCalled();
    expect(queue.erase).not.toHaveBeenCalled();
  } finally {
    device.pause();
  }
});

it("lọc đích báo cáo tuần và đánh giá, từ chối ngày sai hoặc tham số lạ", () => {
  const open = jest.fn();
  const stop = listenForTaps(open);
  const respond = (Notifications.addNotificationResponseReceivedListener as jest.Mock).mock.calls.at(-1)[0];
  const weekly = "/journal?dateKey=2026-12-14&section=weekly";
  const assessment = "/progress?section=composition";
  try {
    for (const route of [weekly, assessment, weekly.replace("12-14", "02-30"), assessment + "&extra=1"]) {
      respond({ notification: { request: { identifier: randomUUID(), content: { data: { route } } } } });
    }
    expect(open.mock.calls).toEqual([[weekly], [assessment], ["/notifications"], ["/notifications"]]);
  } finally {
    stop();
  }
});

it("bấm khi mở máy hoặc khi đang dùng chỉ đi tới màn hợp lệ một lần", () => {
  const open = jest.fn();
  const tap = (route: string, identifier = randomUUID()) => ({
    notification: { request: { identifier, content: { data: { notificationId: profile.id, route } } } },
  });
  const meal = tap("/meals?dateKey=2026-12-18");
  (Notifications.getLastNotificationResponse as jest.Mock).mockReturnValueOnce(meal);
  const stop = listenForTaps(open);
  const respond = (Notifications.addNotificationResponseReceivedListener as jest.Mock).mock.calls[0][0];
  try {
    respond(meal);
    respond(tap("/notifications"));
    respond(tap("/meals?dateKey=2026-02-30"));
    respond(tap("https://outside.invalid"));
    expect(open.mock.calls).toEqual([["/meals?dateKey=2026-12-18"], ["/notifications"], ["/notifications"], ["/notifications"]]);
    expect(Notifications.clearLastNotificationResponse).toHaveBeenCalled();
  } finally {
    stop();
  }
});
