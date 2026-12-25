import type { ContractPdf } from "@htcoaching/contracts";
import { File, Paths } from "expo-file-system";
import { shareFile } from "../ui/shareFile";

/** Mở bảng chia sẻ để lưu vào máy hoặc gửi qua Zalo. Bản tạm trong máy được xóa ngay sau đó. */
export async function sharePdf({ fileName, base64 }: ContractPdf) {
  const file = new File(Paths.cache, fileName.replace(/[^\w.-]/g, "-"));
  await file.write(base64, { encoding: "base64" });
  await shareFile(file.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: "Lưu hoặc gửi bản PDF" });
}
