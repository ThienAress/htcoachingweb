# HLV nhập số đo cơ thể trên app

HLV mở hồ sơ khách trong **Khách của tôi**, vào **Tiến trình**, **Kết quả đo thành phần cơ thể**, rồi bấm **Nhập số đo**.
Tính năng theo phiếu đo thành phần cơ thể của trang HLV trên web, dùng chung dịch vụ và dữ liệu, không đổi cấu trúc.

## Hợp đồng dưới `/api/v1`

| Đường dẫn | Đầu vào | Kết quả |
| --- | --- | --- |
| GET `/coach-body-assessments/:clientId` | `coachAssessmentQuery` (kỳ, để trống là kỳ hiện tại) | `coachAssessmentReadResponse` |
| PUT `/coach-body-assessments/:clientId/:weekStartDateKey` | `coachAssessmentSaveRequest` | `coachAssessmentResponse` |
| POST `/coach-body-assessments/:clientId/:weekStartDateKey/publish` | `coachAssessmentPublishRequest` | `coachAssessmentResponse` |

- Cùng cổng cờ với Khách của tôi (`APP_COACH_CLIENTS_ENABLED`, danh sách HLV). Bearer, Zod strict, `v1ReadLimiter`,
  `v1WriteLimiter` cộng `weeklyCheckinMutationLimiter` như web.
- Máy chủ còn cần `BODY_ASSESSMENT_WRITES_ENABLED` bằng `true` và đủ index theo
  [runbook](../operations/runbooks/body-assessment-indexes.md). Thiếu một trong hai thì lệnh ghi trả 503 và không lưu gì,
  phần đọc vẫn chạy.
- Mỗi lần đọc và ghi đều kiểm khách còn buổi với đúng HLV này. Ngoài phạm vi trả 404 `COACH_CLIENT_UNAVAILABLE`.
- **Lưu nháp** chỉ HLV thấy. **Gửi cho khách** thay bản khách đang xem và tạo một thông báo trong app.
- Gửi cần ngày đo (không quá hôm nay), thiết bị và ít nhất một khối lượng. Thiếu vùng nào thì phải xác nhận
  (`confirmPartial`). Kỳ đã gửi thì mỗi lần sửa cần lý do, lý do nằm trong lịch sử sửa.
- `requestId` chống bấm hai lần. `expectedRevision` là bản HLV đang xem, bản đã đổi ở nơi khác trả 409.
- `periods` là các kỳ đã bắt đầu trong 12 tháng gần nhất.

## Trên app

- Gửi khi còn sửa dở thì app lưu nháp trước rồi mới gửi. Bước gửi lỗi thì bản nháp vẫn còn, bấm lại chỉ gửi bước thiếu.
- Số nhận cả dấu phẩy và dấu chấm. Khối lượng trên 300 kg hoặc mức tham chiếu trên 1.000% bị chặn vì gần như chắc là gõ nhầm.
  Trần này chỉ có trên app.
- Phiếu đang nhập nằm trong bộ nhớ của phiên đăng nhập (`MeasureWorkProvider`), không ghi xuống máy. Khóa màn hình hoặc
  chuyển app rồi quay lại vẫn còn. Đăng xuất hoặc hệ thống đóng app thì mất.
- Đổi kỳ hoặc rời màn khi đang nhập dở thì hỏi trước. Mất mạng chỉ khóa nút lưu và gửi.
- Khách không còn thuộc HLV thì app đóng phiếu và bỏ số đang nhập.
- Màn hẹp hoặc chữ rất to thì ẩn hình cơ thể để ô nhập đủ rộng.

## Kiểm chứng

`coachBodyAssessments.integration` kiểm quyền, IDOR, trường thừa, phát lại, bản cũ, thiếu vùng, lý do sửa và lúc máy chủ
tạm dừng ghi. Jest `coachAssessments` kiểm màn nhập ở mọi khổ, số lẻ, gửi lỗi giữa chừng, bản cũ, đổi kỳ, mất mạng, app
xuống nền và khách vừa đổi HLV.
