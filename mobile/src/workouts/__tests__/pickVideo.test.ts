import * as Picker from "expo-image-picker";
import { removeTemporary } from "../../meals/pickPhoto";
import { pickVideo } from "../pickVideo";

const size = 25 * 1024 * 1024;
jest.mock("expo-file-system", () => ({ File: jest.fn(() => ({ size: 30 * 1024 * 1024 })) }));
jest.mock("expo-image-picker", () => ({
  launchCameraAsync: jest.fn(), launchImageLibraryAsync: jest.fn(), requestCameraPermissionsAsync: jest.fn(),
  VideoExportPreset: { H264_960x540: 5 }, UIImagePickerControllerQualityType: { VGA640x480: 3 },
}));
jest.mock("../../meals/pickPhoto", () => ({ removeTemporary: jest.fn() }));
const library = Picker.launchImageLibraryAsync as jest.Mock;
const camera = Picker.launchCameraAsync as jest.Mock;
const chosen = (part: object) => ({ canceled: false, assets: [{ uri: "file:///cache/tap.mov", duration: 17_000, fileSize: size, ...part }] });
beforeEach(() => jest.clearAllMocks());

it.each([
  ["file:///cache/tap.mov", 14_500, "video.mov", "video/quicktime"],
  ["file:///cache/tap.MP4", 20_900, "video.mp4", "video/mp4"],
])("nhận %s đúng thời lượng và đặt đúng loại tệp", async (uri, duration, name, type) => {
  library.mockResolvedValue(chosen({ uri, duration }));
  await expect(pickVideo("library")).resolves.toEqual({ uri, name, type });
  expect(Picker.requestCameraPermissionsAsync).not.toHaveBeenCalled();
  expect(library).toHaveBeenCalledWith(expect.objectContaining({ mediaTypes: ["videos"], allowsEditing: true, videoMaxDuration: 20, videoExportPreset: 5 }));
  expect(removeTemporary).not.toHaveBeenCalled();
});

it.each([
  [{ duration: 14_400 }, /ngắn hơn 15 giây/], [{ duration: 21_000 }, /dài hơn 20 giây/], [{ duration: null }, /Không đọc được video/],
  [{ fileSize: size + 1 }, /nặng hơn 25 MB/], [{ fileSize: undefined }, /nặng hơn 25 MB/],
])("từ chối %j rồi dọn tệp tạm", async (part, message) => {
  library.mockResolvedValue(chosen(part));
  await expect(pickVideo("library")).rejects.toThrow(message);
  expect(removeTemporary).toHaveBeenCalledWith("file:///cache/tap.mov");
});

it("video mẫu của HLV dài bao lâu cũng được, chỉ chặn tệp nặng", async () => {
  library.mockResolvedValueOnce(chosen({ duration: 90_000 })).mockResolvedValueOnce(chosen({ duration: 3_000, fileSize: size + 1 }));
  await expect(pickVideo("library", true)).resolves.toMatchObject({ name: "video.mov" });
  expect(library.mock.calls[0]![0]).not.toHaveProperty("videoMaxDuration");
  await expect(pickVideo("library", true)).rejects.toThrow("Video nặng hơn 25 MB. Hãy cắt ngắn hoặc quay ở 720p rồi thử lại.");
  expect(removeTemporary).toHaveBeenCalledTimes(1);
});

it("chưa cho dùng máy ảnh thì báo, thôi không quay thì không có gì", async () => {
  (Picker.requestCameraPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false }).mockResolvedValueOnce({ granted: true });
  camera.mockResolvedValueOnce({ canceled: true, assets: null });
  await expect(pickVideo("camera")).rejects.toThrow(/máy ảnh/);
  await expect(pickVideo("camera")).resolves.toBeUndefined();
  expect(camera).toHaveBeenCalledTimes(1);
});
