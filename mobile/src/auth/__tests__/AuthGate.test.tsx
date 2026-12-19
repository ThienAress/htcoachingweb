import { render, screen, fireEvent } from "@testing-library/react-native";
import { Text } from "react-native";
import { profile, ok, settings, tokens } from "../../../tests/fixtures";
import { administrator, both, coachMember, customer, trainer } from "../../../tests/coachFixtures";
import { createClient } from "../../api/client";
import { Session } from "../session";
import { AuthGate, useMember } from "../AuthGate";

jest.mock("../LoginScreen", () => ({
  LoginScreen: () => jest.requireActual("react").createElement("Text", {}, "Đăng nhập"),
}));

it.each(["trainer", "admin", "user"])("giao diện theo vai trò %s từ /me", async role => {
  const fetchImpl = jest.fn().mockResolvedValueOnce(ok(tokens(1)))
    .mockResolvedValueOnce(ok({ ...profile, role }))
    .mockResolvedValueOnce(ok(role === "user" ? customer : { ...trainer, canDelete: role === "admin", checkinEnabled: false }))
    .mockResolvedValueOnce(ok({ loggedOut: true }));
  const store = {
    read: jest.fn().mockResolvedValue("r"),
    save: jest.fn().mockResolvedValue(undefined),
    clear: jest.fn().mockResolvedValue(undefined),
  };
  const session = new Session(createClient({ ...settings, fetchImpl }), store, () => "foreground");
  await render(<AuthGate session={session}><Text>Tab khách hàng</Text></AuthGate>);
  if (role === "user") {
    expect(await screen.findByText("Tab khách hàng")).toBeVisible();
    expect(screen.queryByText(/làm việc trên web/)).toBeNull();
  } else {
    expect(await screen.findByText("Tài khoản này làm việc trên web")).toBeVisible();
    expect(screen.getByText(/Check-in trên app chưa bật cho tài khoản của bạn/)).toBeVisible();
    expect(screen.queryByText("Tab khách hàng")).toBeNull();
    await fireEvent.press(screen.getByText("Đăng xuất"));
    expect(await screen.findByText("Đăng nhập")).toBeVisible();
    expect(store.clear).toHaveBeenCalledTimes(1);
  }
});

function Workspace() {
  const { mode, canDelete, switchMode } = useMember();
  return (
    <>
      <Text>{mode === "coach" ? "HLV" : "Khách"}</Text>
      {canDelete && <Text>Được xóa</Text>}
      {switchMode && <Text onPress={switchMode}>Đổi chế độ</Text>}
    </>
  );
}

it.each([trainer, administrator, both, customer])("quyền trên app %j", async rights => {
  const { session, capabilities } = coachMember(rights);
  await render(<AuthGate session={session}><Workspace /></AuthGate>);
  expect(await screen.findByText(rights.coachMode ? "HLV" : "Khách")).toBeVisible();
  expect(!!screen.queryByText("Được xóa")).toBe(rights.canDelete);
  expect(capabilities).toHaveBeenCalledTimes(1);
  if (rights === both) {
    await fireEvent.press(screen.getByText("Đổi chế độ"));
    expect(await screen.findByText("Khách")).toBeVisible();
    await fireEvent.press(screen.getByText("Đổi chế độ"));
    expect(await screen.findByText("HLV")).toBeVisible();
  } else {
    expect(screen.queryByText("Đổi chế độ")).toBeNull();
  }
});

it("HLV qua gói chưa bật vẫn vào được khu khách và quay lại hướng dẫn", async () => {
  const { session } = coachMember({ ...both, checkinEnabled: false });
  await render(<AuthGate session={session}><Workspace /></AuthGate>);
  await fireEvent.press(await screen.findByText("Chuyển sang Khách"));
  expect(await screen.findByText("Khách")).toBeVisible();
  await fireEvent.press(screen.getByText("Đổi chế độ"));
  expect(await screen.findByText("Tài khoản này làm việc trên web")).toBeVisible();
});

it("quyền lỗi thì cho thử lại, không hiện dữ liệu của khu đã chọn", async () => {
  const { session, capabilities } = coachMember();
  capabilities.mockRejectedValueOnce(new Error("offline"));
  await render(<AuthGate session={session}><Workspace /></AuthGate>);
  const retry = await screen.findByText("Thử lại");
  expect(screen.queryByText("HLV")).toBeNull();
  await fireEvent.press(retry);
  expect(await screen.findByText("HLV")).toBeVisible();
});
