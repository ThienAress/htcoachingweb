import { Animated } from "react-native";

jest.mock("expo-blur", () => {
  const { View } = jest.requireActual("react-native");
  return { BlurView: View, BlurTargetView: View };
});

// Cổng vào app theo dõi mạng để tự tải lại. Test cần đổi trạng thái mạng thì tự thay hàm này.
jest.mock("@react-native-community/netinfo", () => ({ addEventListener: () => () => {}, refresh: jest.fn(async () => ({})) }));

// Mọi test vào thẳng đăng nhập như máy đã xem giới thiệu; test của phần giới thiệu tự đặt lại.
jest.mock("../src/intro/seen", () => ({ introSeen: () => true, markIntroSeen: jest.fn() }));

// Jest không gắn nút giao diện vào Fabric. Giữ thời lượng và đường cong, chạy bằng đồng hồ JS.
const timing = Animated.timing;
jest.spyOn(Animated, "timing").mockImplementation((value, config) =>
  timing(value, { ...config, useNativeDriver: false }));
