import { fireEvent, screen, waitFor } from "@testing-library/react-native";

/** Bấm như người dùng: chờ nút hiện và mở khóa. Màn vừa tải lại còn khóa nút thêm một nhịp, máy CI chậm hay bấm trúng lúc đó. */
export async function tap(label: string | RegExp) {
  await screen.findByLabelText(label);
  await waitFor(() => expect(screen.getByLabelText(label)).toBeEnabled());
  await fireEvent.press(screen.getByLabelText(label));
}

/** Bấm vào nút đang khóa để kiểm app chặn gửi lặp hoặc chặn khi mất mạng. */
export async function tapLocked(label: string | RegExp) {
  await fireEvent.press(await screen.findByLabelText(label));
}
