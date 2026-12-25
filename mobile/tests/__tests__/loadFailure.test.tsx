import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { ApiError, causeOf, keptMessage } from "../../src/api/client";
import { font, type } from "../../src/theme";
import { Action } from "../../src/ui/controls";
import { failedTitle, loadedText, LoadFailure } from "../../src/ui/LoadFailure";
import { Notice } from "../../src/ui/Notice";

const offline = new ApiError("Chưa kết nối được.", 0);
const slow = new ApiError("Chưa kết nối được.", 0, "TIMEOUT");
const busy = new ApiError("Hệ thống đang bận.", 503, "SERVICE_UNAVAILABLE");
const gone = new ApiError("Không tìm thấy nội dung bạn cần.", 404, "NOT_FOUND");

it("tách mất mạng, máy chủ bận hoặc trả lời quá lâu, và lỗi khác", () => {
  expect([offline, slow, busy, gone, new Error("x")].map(causeOf)).toEqual(["offline", "busy", "busy", "other", "other"]);
});

it("tên phần chưa tải được lấy từ câu lúc đang tải", () => {
  expect(failedTitle("Đang tải gói tập…")).toBe("Chưa tải được gói tập");
  expect(failedTitle("Đang mở cuộc trò chuyện…")).toBe("Chưa mở được cuộc trò chuyện");
  expect(failedTitle("Đang kiểm tra quyền lợi…")).toBe("Chưa kiểm tra được quyền lợi");
  expect(failedTitle("")).toBe("Chưa tải được dữ liệu");
});

it("bản đã tải ghi giờ Việt Nam, sang ngày khác thì ghi cả ngày", () => {
  jest.useFakeTimers({ now: new Date("2026-12-24T05:00:00Z") });
  try {
    expect(loadedText("Đang tải thực đơn…", Date.parse("2026-12-24T01:15:00Z"))).toBe("Đây là thực đơn tải lúc 08:15.");
    expect(loadedText("Đang kiểm tra giờ bận…", Date.parse("2026-12-23T01:15:00Z"))).toMatch(/^Đây là dữ liệu tải lúc .*23\/12\/2026.*\.$/);
  } finally {
    jest.useRealTimers();
  }
});

it.each([
  ["mất mạng", offline, "Đang mất mạng.\nKiểm tra Wi-Fi hoặc dữ liệu di động."],
  ["trả lời quá lâu", slow, "HT Coaching đang bận.\nBạn thử lại sau ít phút."],
  ["máy chủ bận", busy, "HT Coaching đang bận.\nBạn thử lại sau ít phút."],
  ["lỗi khác", gone, gone.message],
])("cả màn chưa tải được vì %s thì nói rõ nguyên nhân", async (_name, error, text) => {
  const retry = jest.fn();
  await render(<LoadFailure error={error} loading="Đang tải thông báo…" retry={retry} />);
  expect(screen.getByRole("header")).toHaveTextContent("Chưa tải được thông báo");
  expect(screen.getByRole("alert")).toHaveTextContent(text.replace("\n", " "));
  await fireEvent.press(screen.getByLabelText("Thử lại"));
  expect(retry).toHaveBeenCalledTimes(1);
});

it.each([
  ["mất mạng", offline, undefined, "Đang mất mạng. Chưa tải được thực đơn."],
  ["mất mạng nhưng có bản cũ", offline, Date.now(), /^Đang mất mạng\. Đây là thực đơn tải lúc \d\d:\d\d\.$/],
  ["máy chủ bận", busy, undefined, "Chưa tải được thực đơn."],
  ["máy chủ bận nhưng có bản cũ", busy, Date.now(), /^Chưa tải được bản mới\. Đây là thực đơn tải lúc \d\d:\d\d\.$/],
  ["lỗi khác", gone, undefined, "Chưa tải được thực đơn. Không tìm thấy nội dung bạn cần."],
])("một phần của màn chưa tải được vì %s thì báo gọn tại chỗ", async (_name, error, loadedAt, text) => {
  await render(<LoadFailure part error={error} loading="Đang tải thực đơn…" loadedAt={loadedAt} retry={jest.fn()} />);
  expect(screen.queryByRole("header")).toBeNull();
  expect(screen.getByRole("alert")).toHaveTextContent(text);
  expect(screen.getByLabelText("Thử lại")).toBeEnabled();
});

it.each([
  ["Đang mất mạng.", " Bạn cứ nhập tiếp, có mạng lại thì gửi."],
  ["Còn 2 mục cần xem lại,", " đang báo đỏ ở trên."],
])("thông báo in đậm phần đầu: %s", async (first, rest) => {
  await render(<Notice tone="warning">{first + rest}</Notice>);
  const family = (text: string) => StyleSheet.flatten(screen.getByText(text, { normalizer: value => value }).props.style).fontFamily;
  expect(family(first + rest)).toBe(font.semibold);
  expect(family(rest)).toBe(type.body.fontFamily);
});

it("câu một vế không bị cắt đôi, số thập phân không bị coi là hết câu", async () => {
  await render(<Notice>Khối lượng từ 1 đến 1.000 g.</Notice>);
  expect(StyleSheet.flatten(screen.getByRole("alert").props.style).fontFamily).toBe(font.semibold);
});

it("nút của thông báo nằm cạnh chữ nhưng không thuộc phần được đọc", async () => {
  await render(<Notice action={<Action small label="Thử lại" onPress={jest.fn()} />}>Chưa tải được lịch.</Notice>);
  expect(within(screen.getByRole("alert")).queryByLabelText("Thử lại")).toBeNull();
  expect(screen.getByLabelText("Thử lại")).toBeVisible();
});

it("gửi biểu mẫu hỏng tạm thời thì nói rõ phần đã nhập vẫn còn, lỗi khác giữ câu của máy chủ", () => {
  expect(keptMessage(busy, "gửi")).toBe("Chưa gửi được. Những gì bạn nhập vẫn còn. Hãy gửi lại sau ít phút.");
  expect(keptMessage(offline, "lưu")).toBe("Chưa lưu được. Những gì bạn nhập vẫn còn. Kiểm tra Wi-Fi hoặc dữ liệu di động rồi lưu lại.");
  expect(keptMessage(gone, "lưu")).toBe(gone.message);
});
