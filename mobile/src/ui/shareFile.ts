import { File, Paths } from "expo-file-system";
import { shareAsync, type SharingOptions } from "expo-sharing";
import { Platform } from "react-native";

function removeExport(uri: string) {
  if (!uri.startsWith(Paths.cache.uri.replace(/\/?$/, "/"))) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Hệ điều hành có thể đã dọn bản tạm.
  }
}

/** Mở bảng chia sẻ của máy cho một tệp tạm rồi xóa tệp đó. */
export async function shareFile(uri: string, options: SharingOptions) {
  let shared = false;
  try {
    await shareAsync(uri, options);
    shared = true;
  } finally {
    // Trên Android, bảng chọn có thể đóng trước khi ứng dụng nhận đọc xong tệp.
    if (shared && Platform.OS === "android") setTimeout(() => removeExport(uri), 60_000);
    else removeExport(uri);
  }
}
