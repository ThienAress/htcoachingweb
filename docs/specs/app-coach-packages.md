# HLV thêm khách và quản lý gói tập trên app

HLV gửi gói tập của khách mới, xem mọi gói mình phụ trách và sửa thông tin ngay trên app, như trang `/trainer/orders`
của web. HT Coaching duyệt, hủy và xóa gói trên web như trước. App không nhận tiền. Giá nằm
trong [hợp đồng](app-contracts.md), không nằm trong gói tập.

## Ai dùng được

Tài khoản có quyền `clientsEnabled` (xem [Khách của tôi](app-coach-clients.md)). Quản trị viên vào như một HLV nên chỉ thấy
gói được giao cho chính tài khoản đó. Gói của người khác và mã không tồn tại đều trả cùng một lỗi 404.

## Đường dẫn `/api/v1`

| Đường dẫn | Đầu vào | Kết quả |
| --- | --- | --- |
| GET `/coach-packages` | Phiên | Gói đang chờ, đang tập và 100 gói kết thúc gần nhất, không kèm email hay số điện thoại |
| POST `/coach-packages` | `coachPackageRequest` | `coachPackageResponse`, mới 201, gửi lặp 200 |
| GET `/coach-packages/:id` | Mã gói | `coachPackageResponse` đủ thông tin liên hệ |
| PUT `/coach-packages/:id` | `coachPackageEditRequest` | `coachPackageResponse` |

Service `coachPackages.service.js` dùng chung phần giữ chỗ khách và tạo tài khoản với web qua `orderClient.service.js`.
Máy chủ tự lấy mã HLV từ phiên, app không gửi được HLV, trạng thái hay mã tài khoản khách.

## Quy tắc

- Gói mới luôn ở trạng thái chờ. Email chưa có tài khoản thì máy chủ tạo tài khoản khách, giống web. Email được đổi về chữ thường
  trước khi tìm, để một khách không có hai tài khoản.
- Gói HLV đã đủ số khách thì trả 409 `TRAINER_CAPACITY_EXCEEDED` kèm số tối đa. App giữ phần đã nhập để gửi lại sau.
- Gói đang chờ sửa được mọi ô. Đổi email thì gói gắn sang tài khoản của email mới. Đổi số buổi thì tổng số buổi đổi theo.
- Gói đang tập chỉ sửa tên, số điện thoại, nơi tập, giờ tập và ghi chú. Gói đã kết thúc hoặc đã hủy không sửa được.
- Yêu cầu sửa kèm `updatedAt` đã đọc. Gói vừa đổi ở nơi khác thì trả 409 `ORDER_STATE_CONFLICT`. Gửi lại đúng nội dung đã lưu thì trả
  kết quả cũ, không báo lỗi.
- Giới hạn ghi 30 lần mỗi giờ cho một tài khoản (`orderMutationLimiter`), cộng các giới hạn chung của v1.

## Trên app

- Khách của tôi, "Thêm khách": biểu mẫu khách và gói. Gửi xong thì về danh sách gói tập, gói mới nằm ở "Đang chờ xác nhận".
- Khách của tôi, "Gói tập": tìm theo tên không phân biệt dấu, ba nhóm Đang chờ xác nhận, Đang tập, Đã kết thúc.
- Trong một gói: tiến độ buổi tập, thông tin liên hệ, "Sửa thông tin", "Mở hồ sơ khách". Gói đã kết thúc có "Tạo gói mới cho khách",
  điền sẵn phần liên hệ, HLV tự chọn mức hỗ trợ và số buổi.
- Khóa máy hoặc mất mạng giữ nguyên phần đang nhập, chỉ khóa nút gửi. Thoát khi có thay đổi thì hỏi lại.
- Tên gói và nơi tập gửi lên đúng giá trị web đang lưu (`mobile/src/coach/packageLabels.ts`), giá trị lạ vẫn hiện nguyên văn.

## Giống web khi sửa gói đang chờ

- Đổi email là đổi sang tài khoản có email đó, chưa có thì tạo tài khoản khách, rồi kiểm lại giới hạn khách của HLV. Gói còn gắn tài khoản có email khác
  (bị sửa trên web trước 24/12/2026) thì mở form trên web và bấm Lưu là được gắn lại.
- Đổi số buổi là đổi cả tổng số buổi. Gói đã duyệt thì tổng số buổi giữ nguyên.
- Web và app dùng cùng danh sách nơi tập (`client/src/constants/orderGyms.js`, `mobile/src/coach/packageLabels.ts`), test `orderGyms.test.js` giữ hai bên khớp nhau.
  Đơn trên web lưu trước 24/12/2026 với "Chung cư Flora Novia" có thể là Phú Đông Sky Garden, cần HLV xem lại.

## Kiểm thử

`coachPackages.integration.test.js` (quyền, quyền sở hữu, giới hạn khách, gửi lặp, sửa đồng thời, từng trạng thái),
`packages/contracts/tests/coachPackages.test.ts` và `mobile/tests/__tests__/coachPackages.test.tsx`.
