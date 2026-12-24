import * as Notifications from "expo-notifications";
import { listenForTaps } from "../../src/push/registerPush";

jest.mock("expo-notifications", () => ({
  getLastNotificationResponse: jest.fn(), clearLastNotificationResponse: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}));
jest.mock("expo-device", () => ({ isDevice: false }));
jest.mock("expo-constants", () => ({ __esModule: true, default: {} }));

const contract = "/contracts?id=" + "a1".repeat(12);

/** Mở app từ một thông báo có đường dẫn cho trước, trả về màn được mở. */
function opened(route: unknown) {
  const open = jest.fn();
  jest.mocked(Notifications.getLastNotificationResponse).mockReturnValue({
    notification: { request: { identifier: "1", content: { data: { route } } } },
  } as never);
  listenForTaps(open)();
  expect(open).toHaveBeenCalledTimes(1);
  return open.mock.calls[0][0];
}

it.each([
  contract, "/progress?section=composition", "/meals?dateKey=2026-12-24", "/journal?dateKey=2026-12-24&section=weekly",
])("bấm thông báo mở đúng %s", route => expect(opened(route)).toBe(route));

it.each([
  undefined, 7, "/contracts", "/contracts?id=", "/contracts?id=abc", contract + "&sign=1", contract + "/../account",
  "https://example.invalid" + contract, "/meals?dateKey=2026-13-40", "/account",
])("đường dẫn lạ %s chỉ mở danh sách thông báo", route => expect(opened(route)).toBe("/notifications"));
