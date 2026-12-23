import "../mealDevice";
import { render, screen } from "@testing-library/react-native";
import RootLayout from "../../app/_layout";

const mockFonts = jest.fn();
const mockHide = jest.fn();
jest.mock("expo-font", () => ({ useFonts: () => mockFonts(), isLoaded: () => true }));
jest.mock("expo-splash-screen", () => ({
  preventAutoHideAsync: async () => true,
  hide: () => mockHide(),
}));
jest.mock("../../src/auth/AuthGate", () => {
  const { Text } = jest.requireActual("react-native");
  return { AuthGate: () => <Text>Vào app</Text>, useMember: jest.fn() };
});

it("giữ màn khởi động tới khi có phông chữ", async () => {
  mockFonts.mockReturnValue([false, null]);
  const view = await render(<RootLayout />);
  expect(mockHide).not.toHaveBeenCalled();
  expect(screen.queryByText("Vào app")).toBeNull();

  mockFonts.mockReturnValue([true, null]);
  await view.rerender(<RootLayout />);
  expect(screen.getByText("Vào app")).toBeVisible();
  expect(mockHide).toHaveBeenCalledTimes(1);
});

it("vẫn mở app khi không nạp được phông chữ", async () => {
  mockFonts.mockReturnValue([false, new Error("Không nạp được phông")]);
  await render(<RootLayout />);
  expect(screen.getByText("Vào app")).toBeVisible();
  expect(mockHide).toHaveBeenCalledTimes(1);
});
