import { render, screen, fireEvent } from "@testing-library/react-native";
import { Text } from "react-native";
import { profile, ok, settings, tokens } from "../../../tests/fixtures";
import { createClient } from "../../api/client";
import { Session } from "../session";
import { AuthGate } from "../AuthGate";

jest.mock("../LoginScreen", () => ({
  LoginScreen: () => jest.requireActual("react").createElement("Text", {}, "Đăng nhập"),
}));

it.each(["trainer", "admin", "user"])("giao diện theo vai trò %s từ /me", async role => {
  const fetchImpl = jest.fn().mockResolvedValueOnce(ok(tokens(1)))
    .mockResolvedValueOnce(ok({ ...profile, role })).mockResolvedValueOnce(ok({ loggedOut: true }));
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
    expect(screen.queryByText("Tab khách hàng")).toBeNull();
    await fireEvent.press(screen.getByText("Đăng xuất"));
    expect(await screen.findByText("Đăng nhập")).toBeVisible();
    expect(store.clear).toHaveBeenCalledTimes(1);
  }
});
