import { File, Paths } from "expo-file-system";

// Mỗi lựa chọn là một tệp trống trong vùng riêng của app, tách theo tài khoản. Không chứa tin nhắn hay dữ liệu sức khỏe.
// Đổi lời giải thích về dữ liệu gửi cho AI thì tăng số của "agreed" để hỏi lại từ đầu.
const files = { agreed: "tro-ly-dong-y-1-", searchOff: "tro-ly-tat-tra-cuu-" };
type Choice = keyof typeof files;
const mark = (choice: Choice, account: string) => new File(Paths.document, files[choice] + account);

/** Không đọc được bộ nhớ thì coi như chưa chọn: màn chat sẽ hỏi đồng ý lại, tìm kiếm thông minh vẫn bật. */
export function readChoice(choice: Choice, account: string) {
  try {
    return mark(choice, account).exists;
  } catch {
    return false;
  }
}

export function saveChoice(choice: Choice, account: string, on: boolean) {
  try {
    const file = mark(choice, account);
    if (on) file.create({ overwrite: true });
    else if (file.exists) file.delete();
  } catch {
    // Không ghi được thì lựa chọn chỉ có hiệu lực tới khi rời màn chat.
  }
}
