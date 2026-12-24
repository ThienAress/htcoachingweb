import { act, renderHook } from "@testing-library/react-native";
import { AppState } from "react-native";
import { whilePicking } from "../systemPicker";
import { useClientScreenVisible } from "../useClientScreenVisible";

jest.mock("expo-router", () => ({ useIsFocused: () => true }));

it("xuống nền thì đóng màn khách, đang mở bộ chọn của máy thì giữ", async () => {
  let become!: (state: string) => Promise<void>;
  jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
    become = state => act(async () => { listener(state as never); });
    return { remove: jest.fn() } as never;
  });
  const { result } = await renderHook(useClientScreenVisible);
  expect(result.current).toBe(true);
  await become("inactive");
  expect(result.current).toBe(false);
  await become("active");

  let choose!: () => void;
  const picking = whilePicking(() => new Promise<void>(resolve => { choose = resolve; }));
  await become("background");
  expect(result.current).toBe(true);
  choose();
  await picking;
  await become("active");
  expect(result.current).toBe(true);
  await expect(whilePicking(() => Promise.reject(new Error("từ chối quyền")))).rejects.toThrow("từ chối quyền");
  await become("background");
  expect(result.current).toBe(false);
});
