import { Animated } from "react-native";

jest.mock("expo-blur", () => {
  const { View } = jest.requireActual("react-native");
  return { BlurView: View, BlurTargetView: View };
});

// Jest không gắn nút giao diện vào Fabric. Giữ thời lượng và đường cong, chạy bằng đồng hồ JS.
const timing = Animated.timing;
jest.spyOn(Animated, "timing").mockImplementation((value, config) =>
  timing(value, { ...config, useNativeDriver: false }));
