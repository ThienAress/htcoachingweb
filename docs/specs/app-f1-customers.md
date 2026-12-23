# Khách F1 trên app

HLV có gói mở khu F1 vào **Khách của tôi**, bấm **Khách F1** để thêm khách, làm khảo sát ngay trước mặt khách và quyết định cho khách
đánh giá thể chất. Theo trang Khách F1 trên web, dùng chung bản ghi `F1Customer` và `F1Intake`, không đổi cấu trúc.

Bản này gồm danh sách, thêm, hồ sơ, xóa và khôi phục, khảo sát sáu bước, quyết định của HLV. Ảnh tư thế, đánh giá thể chất, phân tích tự động,
dự đoán và đánh giá giữa các giai đoạn vẫn làm trên web, app nói rõ ở hồ sơ.

## Hợp đồng dưới `/api/v1`

| Đường dẫn | Đầu vào | Kết quả |
| --- | --- | --- |
| GET `/f1-customers` | Phiên | `f1CustomersResponse`, tối đa 200, chỉ tên, mã, bước và mức sẵn sàng |
| POST `/f1-customers` | `f1CustomerRequest` | `f1CustomerResponse`, 201 |
| GET `/deleted-f1-customers` | Phiên | `deletedF1CustomersResponse` |
| GET `/f1-customers/:id` | `workoutParams` | `f1CustomerResponse` |
| DELETE `/f1-customers/:id` | `workoutParams` | `f1CustomerRemovedResponse` |
| POST `/f1-customers/:id/restore` | `workoutParams` | `f1CustomerResponse` |
| GET `/f1-customers/:id/intake` | `workoutParams` | `f1IntakeResponse` |
| PATCH `/f1-customers/:id/intake` | `f1IntakeDraftRequest`, đúng một phần của một bước | `f1IntakeResponse` |
| POST `/f1-customers/:id/intake/submit` | `f1IntakeRequest` | `f1CustomerResponse` |
| PUT `/f1-customers/:id/test-permission` | `f1TestPermissionRequest` | `f1CustomerResponse` |

- Cổng: cờ Khách của tôi (`APP_COACH_CLIENTS_ENABLED`, danh sách HLV), rồi gói còn hạn có quyền `f1CrmAi`. Kiểm lại ở từng lần gọi. Thiếu gói trả 403
  `TRAINER_ENTITLEMENT_REQUIRED`, không kèm lời mời mua gói. Quản trị viên dùng web.
- App gửi `X-App-F1-Customers: 1` trên `GET /coach-capabilities` để nhận `f1Enabled`. Thiếu hoặc sai thì ẩn lối vào.
- Chỉ đọc và ghi khách do chính HLV phụ trách. Khách của HLV khác và khách không tồn tại cùng trả 404 `F1_CUSTOMER_NOT_FOUND`.
- Danh sách không nhận từ khóa tìm, để tên và số điện thoại không nằm trên đường dẫn. App tự lọc, không phân biệt dấu.
- Hạn mức đếm mọi khách HLV đã tạo, kể cả đã xóa. Hết hạn mức trả 403 `F1_QUOTA_EXCEEDED`.
- Xóa giữ 7 ngày. Khách đang ở mục đã xóa trả 409 `F1_CUSTOMER_SOFT_DELETED`, quá hạn khôi phục trả 410 `F1_RESTORE_EXPIRED`. Xóa và khôi phục có nhật ký kiểm toán.
- Mức sẵn sàng, lý do hoãn và lưu ý do máy chủ tính khi hoàn tất khảo sát. App không gửi và không tự tính các mục này.
- Web và app dùng chung `f1Customers.service`, `f1Intake.service`, `f1IntakeRules.service` và `f1Access.service`.

## Trên app

- Khảo sát đang làm, form thêm khách và ghi chú quyết định nằm trong bộ nhớ của phiên đăng nhập (`F1WorkProvider`), không ghi xuống máy. Khóa màn hình
  vẫn còn, đăng xuất hoặc hệ thống đóng app thì mất. Màn trống khi app chạy nền.
- Bấm **Tiếp tục** thì lưu nháp bước đó. **Lưu nháp và để sau** lưu mọi bước còn thay đổi. Lần sau mở lại đúng bước còn dở.
- Khảo sát đã hoàn tất mở lại thì chỉ xem. Sửa xong phải hoàn tất lại mới gửi, vì lưu nháp trên bản đã hoàn tất làm khách quay về bước khảo sát.
- Ba mục đồng ý để tắt sẵn, HLV hỏi khách rồi mới bật. Web bật sẵn.
- Mất phản hồi khi tạo khách thì lần bấm sau dò lại danh sách trước, không tạo thêm để khỏi tốn hạn mức.
- Khách bị tạm hoãn thì HLV phải tự chọn quyết định, app không chọn sẵn.

## Kiểm chứng

`f1Customers.integration` kiểm Bearer, cờ, gói, IDOR ở mọi thao tác, trường thừa, hạn mức, lưu nháp, hoàn tất, quyết định, xóa và khôi phục. Các bộ F1 của web chạy
lại nguyên vẹn sau khi chuyển phần xử lý sang service. Jest `f1Customers` kiểm mọi khổ màn, sáu bước, mất mạng, app xuống nền, mất phản hồi và mất quyền giữa chừng.
