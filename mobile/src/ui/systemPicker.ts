import { Platform } from "react-native";

let opened = 0;
export const pickerOpen = () => opened > 0;

/** Máy ảnh, thư viện ảnh và hộp hỏi quyền của máy cũng làm app chuyển nền trong lúc chúng đang mở. */
export async function whilePicking<T>(pick: () => Promise<T>) {
  opened += 1;
  try {
    return await pick();
  } finally {
    opened -= 1;
  }
}

/** iPhone: bảng của app phải đóng hẳn rồi mới mở bộ chọn, không thì bộ chọn bị đóng theo bảng. */
export const sheetClosed = () => new Promise<void>(resolve => setTimeout(resolve, Platform.OS === "ios" ? 300 : 0));
