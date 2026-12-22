import { File, Paths } from "expo-file-system";
import { printToFileAsync } from "expo-print";
import { isAvailableAsync, shareAsync } from "expo-sharing";
import { Platform } from "react-native";
import type { PlanEntry } from "./planner";
import { workoutHtml } from "./workoutPdf";

function removeExport(uri: string) {
  if (!uri.startsWith(Paths.cache.uri.replace(/\/?$/, "/"))) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Hệ điều hành có thể đã dọn bản tạm.
  }
}

export async function shareWorkout(entries: PlanEntry[]) {
  if (!entries.length || !(await isAvailableAsync())) return false;
  const { uri } = await printToFileAsync({ html: workoutHtml(entries), width: 595, height: 842 });
  let shared = false;
  try {
    await shareAsync(uri, {
      mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: "Lưu hoặc chia sẻ lịch tập",
    });
    shared = true;
    return true;
  } finally {
    // Trên Android, bảng chọn có thể đóng trước khi ứng dụng nhận đọc xong tệp.
    if (shared && Platform.OS === "android") setTimeout(() => removeExport(uri), 60_000);
    else removeExport(uri);
  }
}
