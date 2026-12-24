import { File, Paths } from "expo-file-system";

// Tệp trống, chỉ ghi nhớ máy này đã xem giới thiệu. Gỡ app là mất nên cài lại sẽ xem lại từ đầu.
const mark = () => new File(Paths.document, "da-xem-gioi-thieu");

/** Không đọc được bộ nhớ thì coi như đã xem, để không chắn đường vào đăng nhập. */
export function introSeen() {
  try {
    return mark().exists;
  } catch {
    return true;
  }
}

export function markIntroSeen() {
  try {
    mark().create({ overwrite: true });
  } catch {
    // Không ghi được thì lần mở sau giới thiệu hiện lại, người dùng vẫn vào đăng nhập bình thường.
  }
}
