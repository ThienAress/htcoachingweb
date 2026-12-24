import { File, Paths } from "expo-file-system";
import { isAvailableAsync } from "expo-sharing";
import { vietnamDateKey } from "../ui/dates";
import { shareFile } from "../ui/shareFile";
import { displayDay } from "../workouts/labels";

type Choice = { title: string; value: string; expiresAt: string };
const day = (date?: string) => displayDay(vietnamDateKey(date ? new Date(date) : undefined));

/** Cùng nội dung với bản tải trên web, viết thành chữ để mở được trên mọi máy. */
export function memoryText(enabled: boolean, choices: Choice[]) {
  return [
    "Trí nhớ AI của HT Assistant", "Tải ngày " + day(), "", "Cho phép trợ lý ghi nhớ: " + (enabled ? "Đang bật" : "Đang tắt"), "",
    ...choices.length ? choices.flatMap(({ title, value, expiresAt }) => [title + ": " + value, "Giữ đến " + day(expiresAt), ""])
      : ["Chưa có lựa chọn nào được lưu."],
  ].join("\n").trimEnd() + "\n";
}

/** Mở bảng chia sẻ để người dùng tự lưu tệp. Trả về false khi máy không hỗ trợ. */
export async function shareMemory(enabled: boolean, choices: Choice[]) {
  if (!(await isAvailableAsync())) return false;
  const file = new File(Paths.cache, "Trí nhớ AI " + day().replaceAll("/", "-") + ".txt");
  // iPhone chỉ đọc đúng tiếng Việt trong tệp chữ khi có dấu BOM ở đầu.
  await file.write("\uFEFF" + memoryText(enabled, choices));
  await shareFile(file.uri, { mimeType: "text/plain", UTI: "public.plain-text", dialogTitle: "Lưu bản sao trí nhớ AI" });
  return true;
}
