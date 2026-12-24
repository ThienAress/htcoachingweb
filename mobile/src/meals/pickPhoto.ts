import { File, Paths } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as Picker from "expo-image-picker";
import { ApiError } from "../api/client";
import { whilePicking } from "../ui/systemPicker";

export function removeTemporary(uri?: string) {
  if (!uri || !uri.startsWith(Paths.cache.uri.replace(/\/?$/, "/"))) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Hệ điều hành có thể đã dọn bộ nhớ đệm của bộ chọn ảnh.
  }
}

/** `square` cho người dùng tự cắt ảnh vuông trước khi gửi, dùng cho ảnh đại diện. */
export const pickPhoto = (source: "camera" | "library", square = false) => whilePicking(() => choosePhoto(source, square));

async function choosePhoto(source: "camera" | "library", square: boolean) {
  const options: Picker.ImagePickerOptions = {
    mediaTypes: ["images"], allowsMultipleSelection: false, quality: 1, exif: false,
    ...(square && { allowsEditing: true, aspect: [1, 1] }),
  };
  const edge = square ? 800 : 1600;
  if (source === "camera" && !(await Picker.requestCameraPermissionsAsync()).granted) {
    throw new ApiError("Hãy cho phép dùng máy ảnh trong cài đặt hoặc chọn ảnh từ thư viện.");
  }
  const result = source === "camera"
    ? await Picker.launchCameraAsync(options)
    : await Picker.launchImageLibraryAsync(options);
  if (result.canceled) return;
  const asset = result.assets[0];
  if (!asset?.width || !asset.height) throw new ApiError("Không đọc được ảnh. Vui lòng chọn ảnh khác.");
  const { width, height, uri } = asset;
  const context = ImageManipulator.manipulate(uri);
  try {
    if (Math.max(width, height) > edge) context.resize(width > height ? { width: edge } : { height: edge });
    const rendered = await context.renderAsync();
    try {
      // Kể cả ảnh nhỏ cũng được mã hoá lại từ điểm ảnh, bỏ dữ liệu EXIF và vị trí.
      const output = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.7 });
      return output.uri;
    } finally {
      rendered.release();
    }
  } finally {
    context.release();
    removeTemporary(uri);
  }
}
