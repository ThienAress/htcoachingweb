import { act, screen, render, waitFor } from "@testing-library/react-native";
import Constants from "expo-constants";
import { Linking, Text } from "react-native";
import { member } from "../../../tests/customerFixtures";
import { fail, ok, tokens } from "../../../tests/fixtures";
import { tap } from "../../../tests/tap";
import { restoreViewport, screenWidths, setViewport } from "../../../tests/viewports";
import type { MobileDevice } from "../../device";
import { AuthGate } from "../AuthGate";

jest.mock("../LoginScreen", () => ({
  LoginScreen: () => jest.requireActual("react").createElement("Text", {}, "Đăng nhập"),
}));
jest.mock("expo-constants", () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));

const config = Constants.expoConfig as { extra: { iosAppId?: string } };
const old = () => fail(426, "APP_UPDATE_REQUIRED", "Bản app đang dùng đã cũ. Hãy cập nhật app để dùng tiếp.");
const update = "Mở App Store để cập nhật";
const device = () => ({
  start: jest.fn(), pause: jest.fn(), erase: jest.fn(), beforeExit: jest.fn(async () => undefined),
}) as unknown as jest.Mocked<MobileDevice>;

beforeEach(() => { config.extra = { iosAppId: "6400000001" }; });
afterEach(() => {
  restoreViewport();
  jest.restoreAllMocks();
});

it.each(screenWidths)("khung %i, mở app bằng bản cũ thì chỉ thấy lời nhắc, giữ bữa đang chờ và đăng xuất thật được", async width => {
  setViewport(width, 1.3);
  const phone = device();
  const { session, fetchImpl, store } = member(phone);
  fetchImpl.mockReset().mockResolvedValueOnce(ok(tokens(1))).mockResolvedValueOnce(old())
    .mockResolvedValueOnce(ok({ loggedOut: true }));
  await render(<AuthGate session={session}><Text>Tab khách hàng</Text></AuthGate>);
  expect(await screen.findByText("Cập nhật app để dùng tiếp")).toBeVisible();
  expect(screen.getByText(/Bữa ăn đang chờ gửi sẽ được gửi sau khi cập nhật/)).toBeVisible();
  expect(screen.queryByText("Tab khách hàng")).toBeNull();
  expect(phone.pause).toHaveBeenCalled();
  expect(phone.start).not.toHaveBeenCalled();
  expect(phone.erase).not.toHaveBeenCalled();
  expect(store.clear).not.toHaveBeenCalled();

  await tap("Đăng xuất");
  expect(await screen.findByText("Đăng nhập")).toBeVisible();
  expect(fetchImpl.mock.calls.at(-1)![0]).toMatch(/\/auth\/logout$/);
  expect(phone.erase).toHaveBeenCalledTimes(1);
  expect(store.clear).toHaveBeenCalledTimes(1);
});

it("đang dùng mà máy chủ nâng mức tối thiểu thì chuyển sang lời nhắc ở yêu cầu kế tiếp", async () => {
  const { session, fetchImpl } = member();
  await render(<AuthGate session={session}><Text>Tab khách hàng</Text></AuthGate>);
  expect(await screen.findByText("Tab khách hàng")).toBeVisible();
  fetchImpl.mockResolvedValueOnce(old());
  await act(async () => { await session.listDevices().catch(() => undefined); });
  expect(screen.getByText("Cập nhật app để dùng tiếp")).toBeVisible();
  expect(screen.queryByText("Tab khách hàng")).toBeNull();
});

it("chưa có phiên thì không hiện đăng xuất và không nói tới dữ liệu", async () => {
  const { session, fetchImpl, store } = member();
  store.read.mockResolvedValue(null as unknown as string);
  await session.restore();
  fetchImpl.mockReset().mockResolvedValueOnce(old());
  await session.login({ provider: "google", body: { clientType: "ios", idToken: "g" } }).catch(() => undefined);
  expect(session.snapshot()).toEqual({ phase: "outdated", signedIn: false });
  jest.spyOn(session, "restore").mockResolvedValue(undefined);
  await render(<AuthGate session={session}><Text>Tab khách hàng</Text></AuthGate>);
  expect(screen.getByLabelText(update)).toBeVisible();
  expect(screen.queryByLabelText("Đăng xuất")).toBeNull();
  expect(screen.queryByText(/Dữ liệu của bạn/)).toBeNull();
});

it("mở đúng trang trên App Store, không mở được thì chỉ cách tự tìm", async () => {
  const open = jest.spyOn(Linking, "openURL").mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("no handler"));
  const { session, fetchImpl } = member();
  fetchImpl.mockReset().mockResolvedValueOnce(ok(tokens(1))).mockResolvedValueOnce(old());
  await render(<AuthGate session={session}><Text>Tab khách hàng</Text></AuthGate>);
  await tap(update);
  await waitFor(() => expect(open).toHaveBeenCalledWith("https://apps.apple.com/app/id6400000001"));
  expect(screen.queryByText(/Chưa mở được/)).toBeNull();
  await tap(update);
  expect(await screen.findByText("Chưa mở được App Store. Hãy tự mở App Store rồi tìm HT Coaching.")).toBeVisible();
});

it("bản dựng chưa có mã App Store thì chỉ cách tự tìm thay vì mở trang sai", async () => {
  config.extra = {};
  const open = jest.spyOn(Linking, "openURL");
  const { session, fetchImpl } = member();
  fetchImpl.mockReset().mockResolvedValueOnce(ok(tokens(1))).mockResolvedValueOnce(old());
  await render(<AuthGate session={session}><Text>Tab khách hàng</Text></AuthGate>);
  await tap(update);
  expect(await screen.findByText(/^Chưa mở được App Store/)).toBeVisible();
  expect(open).not.toHaveBeenCalled();
});
