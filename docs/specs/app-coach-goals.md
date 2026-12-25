# HLV đặt mục tiêu và giao thói quen trên app

HLV mở hồ sơ khách trong **Khách của tôi**. Mục **Nhật ký** có nút đặt hoặc sửa mục tiêu mỗi ngày, mục **Thói quen**
có nút giao thói quen theo tuần. Tính năng theo thẻ Chỉ số mục tiêu và Thói quen của trang HLV trên web, dùng chung
dịch vụ và dữ liệu, không đổi cấu trúc.

## Hợp đồng dưới `/api/v1`

| Đường dẫn | Đầu vào | Kết quả |
| --- | --- | --- |
| GET `/coach-wellness-targets/:clientId` | Mã khách | `coachTargetResponse`, `null` khi chưa đặt |
| PUT `/coach-wellness-targets/:clientId` | `coachTargetRequest` | `coachTargetResponse`, lần đầu 201 |
| GET `/coach-habits` | `coachHabitQuery` (khách, ngày) | `habitListResponse`, bỏ thói quen đã xóa |
| POST `/coach-habits` | `coachHabitRequest` | `habitResponse`, mới 201, lặp 200 |
| PUT `/coach-habits/:id` | `coachHabitEditRequest` | `habitResponse` |
| POST `/coach-habits/:id/archive` | `coachHabitArchiveRequest` | `habitResponse` |

- Cùng cổng cờ với Khách của tôi (`APP_COACH_CLIENTS_ENABLED`, danh sách HLV). Bearer, Zod strict, `v1ReadLimiter`,
  `v1WriteLimiter` cộng giới hạn riêng của mục tiêu và thói quen như web.
- Máy chủ còn cần `TODAY_WELLNESS_TARGET_WRITES_ENABLED` và `TODAY_HABIT_WRITES_ENABLED` bằng `true`. Khi đang tắt,
  lệnh ghi trả 503 và không lưu gì, xem [runbook mục tiêu](../operations/runbooks/wellness-targets.md).
- Mỗi lần đọc và ghi đều kiểm khách còn buổi với đúng HLV này. Khách ngoài phạm vi, đã chuyển HLV, hết buổi hoặc chính
  HLV trả 404 `COACH_CLIENT_UNAVAILABLE`. Thói quen của HLV khác, thói quen khách tự tạo và mã không tồn tại cùng trả
  404 `COACHING_HABIT_NOT_FOUND`.
- `requestId` chống bấm hai lần. `expectedVersion` là bản HLV đang xem, bản đã đổi ở nơi khác trả 409.
- Mục tiêu: ngủ 1 đến 24 giờ, nước 250 đến 20.000 ml, 100 đến 200.000 bước, ghi chú tối đa 500 ký tự. Cần đủ cả ba.
- Thói quen của HLV luôn chia sẻ với khách và áp dụng cho cả tuần chứa `dateKey`, từ thứ hai đến chủ nhật.
  Sửa thói quen thì chuyển nó sang tuần đang chọn, như web. Chỉ số đích đặt trên web được giữ nguyên khi sửa trên app.
- Đánh dấu hoàn thành chỉ hiện khi khách đã gửi nhật ký ngày đó. Thói quen riêng tư của khách không trả về.

## Trên app

- App cho chọn **Tuần này** hoặc **Tuần sau**. Tuần xa hơn đặt trên web.
- Thói quen khách tự tạo rồi chia sẻ chỉ để xem. Xóa phải xác nhận, nhật ký cũ của khách giữ nguyên.
- Mất mạng chỉ khóa nút lưu và giữ phần đang nhập. Đã nhập thì chạm ra ngoài không đóng bảng.
- App xuống nền hoặc sang tab khác thì hồ sơ khách tháo ra như trước. Phần đang nhập trong bảng giữ ở bộ nhớ của phiên đăng nhập (`FormWorkProvider`), mở lại là về đúng bảng đó. Khách đã đổi HLV thì bỏ.
- Khách không còn thuộc HLV thì app đóng hồ sơ, không cho sửa tiếp.

## Kiểm chứng

`coachGoals.integration` kiểm quyền, IDOR, trường thừa, phát lại, bản cũ, chuyển tuần, nhật ký chưa gửi và lúc máy chủ
tạm dừng ghi. Jest `coachGoals` kiểm hai bảng ở mọi khổ màn, số lẻ, mất mạng, bản cũ, xóa và khách vừa đổi HLV.

## Còn mở

- Web và app đều chưa báo cho khách khi HLV đổi mục tiêu hoặc giao thói quen.
