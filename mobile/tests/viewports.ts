import type { screen } from "@testing-library/react-native";
import { Dimensions } from "react-native";

export const tablet = { portrait: 820, landscape: 1180, split: 390 };

const heights = new Map([
  [320, 640],
  [360, 800],
  [tablet.split, 844],
  [430, 932],
  [744, 1133],
  [tablet.portrait, tablet.landscape],
  [1024, 1366],
  [tablet.landscape, tablet.portrait],
]);

export const screenWidths = Array.from(heights.keys());
const original = { window: Dimensions.get("window"), screen: Dimensions.get("screen") };

export function setViewport(width: number, fontScale = 1, screenWidth = width) {
  const height = heights.get(screenWidth);
  if (!height) throw new Error("Chưa có chiều cao cho màn hình rộng " + screenWidth);
  Dimensions.set({
    window: { ...original.window, width, height, fontScale },
    screen: { ...original.screen, width: screenWidth, height, fontScale },
  });
}

export function expectKeyboardScroll(input: ReturnType<typeof screen.getByLabelText>) {
  let container = input.parent;
  while (container && container.props.keyboardShouldPersistTaps !== "handled") {
    container = container.parent;
  }
  expect(container?.props.automaticallyAdjustKeyboardInsets).toBe(true);
}

export function restoreViewport() {
  Dimensions.set(original);
}
