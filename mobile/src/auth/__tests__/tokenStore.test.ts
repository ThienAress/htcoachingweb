import * as SecureStore from "expo-secure-store";
import { tokenStore } from "../tokenStore";

jest.mock("expo-secure-store", () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 17,
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

it("chỉ lưu refresh vào cùng khóa trên thiết bị này, dùng được sau lần mở khóa đầu", async () => {
  const value = "r".repeat(10);
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(value);
  await tokenStore.save(value);
  expect(await tokenStore.read()).toBe(value);
  await tokenStore.clear();
  const key = jest.mocked(SecureStore.setItemAsync).mock.calls[0]![0];
  const options = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
  expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(1);
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(key, value, options);
  expect(SecureStore.getItemAsync).toHaveBeenCalledWith(key, options);
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(key, options);
});
