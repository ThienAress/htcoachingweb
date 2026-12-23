import * as Picker from "expo-image-picker";
import { ImageManipulator } from "expo-image-manipulator";
import { pickPhoto } from "../pickPhoto";

jest.mock("expo-file-system", () => ({ Paths: { cache: { uri: "file:///cache/" } } }));
jest.mock("expo-image-picker", () => ({
  launchCameraAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));
jest.mock("expo-image-manipulator", () => ({
  ImageManipulator: { manipulate: jest.fn() },
  SaveFormat: { JPEG: "jpeg" },
}));

it.each([
  [3000, 2000, { width: 1600 }],
  [1200, 3200, { height: 1600 }],
  [900, 700, null],
] as const)("mã hoá lại ảnh %i × %i thành JPEG với cạnh dài tối đa 1600", async (width, height, size) => {
  const asset = { uri: "file:///library/photo.png", width, height };
  (Picker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({ canceled: false, assets: [asset] });
  const output = { saveAsync: jest.fn(async () => ({ uri: "file:///cache/result.jpg" })), release: jest.fn() };
  const context = { renderAsync: async () => output, resize: jest.fn(), release: jest.fn() };
  (ImageManipulator.manipulate as jest.Mock).mockReturnValue(context);
  await expect(pickPhoto("library")).resolves.toBe("file:///cache/result.jpg");
  expect(Picker.requestCameraPermissionsAsync).not.toHaveBeenCalled();
  expect(Picker.launchImageLibraryAsync).toHaveBeenCalledWith(expect.objectContaining({ exif: false, mediaTypes: ["images"] }));
  if (size) expect(context.resize).toHaveBeenCalledWith(size);
  else expect(context.resize).not.toHaveBeenCalled();
  expect(output.saveAsync).toHaveBeenCalledWith({ format: "jpeg", compress: 0.7 });
  expect(output.release).toHaveBeenCalled();
  expect(context.release).toHaveBeenCalled();
});

it("từ chối quyền hoặc huỷ camera không ghi tệp", async () => {
  (Picker.requestCameraPermissionsAsync as jest.Mock)
    .mockResolvedValueOnce({ granted: false }).mockResolvedValueOnce({ granted: true });
  (Picker.launchCameraAsync as jest.Mock).mockResolvedValueOnce({ canceled: true });
  await expect(pickPhoto("camera")).rejects.toThrow(/máy ảnh/);
  await expect(pickPhoto("camera")).resolves.toBeUndefined();
  expect(Picker.launchCameraAsync).toHaveBeenCalledTimes(1);
  expect(ImageManipulator.manipulate).not.toHaveBeenCalled();
});

it("ảnh đại diện mở khung cắt vuông và thu về 800", async () => {
  const asset = { uri: "file:///library/me.png", width: 2000, height: 2000 };
  (Picker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({ canceled: false, assets: [asset] });
  const output = { saveAsync: async () => ({ uri: "file:///cache/me.jpg" }), release: jest.fn() };
  const context = { renderAsync: async () => output, resize: jest.fn(), release: jest.fn() };
  (ImageManipulator.manipulate as jest.Mock).mockReturnValue(context);
  await expect(pickPhoto("library", true)).resolves.toBe("file:///cache/me.jpg");
  expect(Picker.launchImageLibraryAsync).toHaveBeenLastCalledWith(expect.objectContaining({ allowsEditing: true, aspect: [1, 1], exif: false }));
  expect(context.resize).toHaveBeenCalledWith({ height: 800 });
});
