import { fireEvent, render, screen } from "@testing-library/react-native";
import { View } from "react-native";
import { ScreenGuard } from "../ScreenGuard";
import { Text } from "../Text";

let broken = true;
function Screen() {
  if (broken) throw new TypeError("undefined is not an object (evaluating 'day.entries.length')");
  return <Text>Bữa trưa</Text>;
}

it("một màn lỗi thì báo tại chỗ, phần còn lại của app vẫn dùng được và mở lại được màn đó", async () => {
  const quiet = jest.spyOn(console, "error").mockImplementation(() => undefined);
  broken = true;
  await render(<View><ScreenGuard><Screen /></ScreenGuard><Text>Trang chủ</Text></View>);
  expect(screen.getByRole("header", { name: "Màn này vừa gặp lỗi" })).toBeTruthy();
  expect(screen.getByText("Trang chủ")).toBeTruthy();
  expect(screen.queryByText(/undefined|TypeError|entries/)).toBeNull();
  expect(screen.queryByText("Về trang chủ")).toBeNull();
  await fireEvent.press(screen.getByText("Mở lại"));
  expect(screen.getByText("Màn này vừa gặp lỗi")).toBeTruthy();
  broken = false;
  await fireEvent.press(screen.getByText("Mở lại"));
  expect(screen.getByText("Bữa trưa")).toBeTruthy();
  expect(screen.queryByText("Màn này vừa gặp lỗi")).toBeNull();
  quiet.mockRestore();
});

it("màn không có menu ở đáy thì vẫn có lối về trang chủ", async () => {
  const quiet = jest.spyOn(console, "error").mockImplementation(() => undefined);
  const leave = jest.fn();
  broken = true;
  await render(<ScreenGuard leave={leave}><Screen /></ScreenGuard>);
  await fireEvent.press(screen.getByText("Về trang chủ"));
  expect(leave).toHaveBeenCalledTimes(1);
  quiet.mockRestore();
});
