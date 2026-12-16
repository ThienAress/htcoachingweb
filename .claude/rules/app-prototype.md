---
paths:
  - "prototypes/**"
---

# Prototype app — luật rút từ GĐ3

Bằng chứng của từng luật ở `docs/lessons.md`. Áp dụng khi viết plan giao Codex hoặc review thay đổi trong `prototypes/`;
khi dựng app chính thức thì thêm thư mục của app vào `paths`.

- Trạng thái hiển thị của một bản ghi (bữa ăn, check-in, buổi tập) do một hàm dùng chung tính từ dữ liệu gốc (hàng chờ,
  bản đã gửi, nhận xét HLV); mọi màn gọi hàm đó. Plan thêm trạng thái mới kèm ca kiểm cùng bản ghi trên mọi màn hiện nó.
- Mũi tên Quay lại và sheet lùi theo lịch sử; bước đã xong (gửi, lưu) thay mục hiện tại thay vì thêm mục. Xử lý nền (có
  mạng lại, bắt buộc cập nhật) giữ màn người dùng đang mở và giữ đích của thông báo. Luồng mới thêm ca Back/Forward vào
  `prototypes/app-gd3/tests/back-navigation.spec.mjs`.
- Plan cố ý đổi hành vi mà test cũ có thể đang khóa (lịch sử Back/Forward, thứ tự, giờ): grep test theo hành vi đó
  (`goBack`, `goForward`, nhãn, giờ), ghi ca khớp vào test_strategy và xin chủ dự án duyệt đổi kỳ vọng trước khi giao;
  chép nguyên văn câu duyệt vào plan.
- Mô tả giao diện trong plan (nút, biểu tượng, nơi hiện dữ liệu) trích từ bảng: tên board, số cột, nhãn nguyên văn trong
  `data/routes.json`. Điều bảng chưa có ghi vào assumptions kèm câu hỏi cho chủ dự án.
- Task thêm trạng thái bảng chưa vẽ: vẽ bảng và xuất lại `routes.json` ngay sau khi merge, trước task kế tiếp.
