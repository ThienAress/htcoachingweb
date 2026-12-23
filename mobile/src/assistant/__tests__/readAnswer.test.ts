import { readAnswer } from "../readAnswer";

const read = (...lines: string[]) => readAnswer(lines.join("\n")).map(({ kind, spans, mark }) =>
  kind + "|" + mark + "|" + spans.map(span => span.bold ? "<" + span.text + ">" : span.text).join(""));

it("nhận đầu mục từ dấu tiêu đề, dòng in đậm và dòng đánh số có nội dung bên dưới", () => {
  expect(read("Mình giải thích nhé:", "", "## 1. Vì sao phải khởi động", "- **Tăng nhiệt độ cơ**: cơ đàn hồi tốt hơn.",
    "**2. Cấu trúc 3 lớp**", "***Lớp 1 – Làm nóng chung:*** đi bộ nhanh", "**Lưu ý:**", "3. Chọn bài theo buổi tập",
    "- Chân: squat không tạ", "  - glute bridge")).toEqual([
    "text||Mình giải thích nhé:", "title||<1. Vì sao phải khởi động>",
    "bullet||<Tăng nhiệt độ cơ>: cơ đàn hồi tốt hơn.", "title||<2. Cấu trúc 3 lớp>",
    "text||<Lớp 1 – Làm nóng chung:> đi bộ nhanh", "label||<Lưu ý:>", "title||<3. Chọn bài theo buổi tập>",
    "bullet||Chân: squat không tạ", "bullet||glute bridge",
  ]);
});

it("giữ danh sách đánh số liền nhau, phép nhân và số đo", () => {
  expect(read("1. Đi bộ 5 phút", "2. **Squat** 3*10*2", "3. Giãn cơ.", "", "Tập 3 * 10 * 2 rồi nghỉ.", "*Lớp 3 – Riêng cho bài chính:* 1–2 hiệp"))
    .toEqual([
      "step|1.|Đi bộ 5 phút", "step|2.|<Squat> 3*10*2", "step|3.|Giãn cơ.", "text||Tập 3 * 10 * 2 rồi nghỉ.",
      "text||<Lớp 3 – Riêng cho bài chính:> 1–2 hiệp",
    ]);
});

it("chuyển bảng thành dòng, bỏ đường kẻ và dấu còn dở khi đang trả lời", () => {
  expect(read("| Bài | Hiệp | Ghi chú |", "|---|:---:|---|", "| **Squat** | 3 | |", "| Plank | 2 | Giữ thẳng lưng |", "---", "Tập **đều"))
    .toEqual(["bullet||<Squat>: Hiệp: 3", "bullet||<Plank>: Hiệp: 2, Ghi chú: Giữ thẳng lưng", "text||Tập đều"]);
  expect(read("", "***", "**")).toEqual([]);
});
