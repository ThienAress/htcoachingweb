# HLV soạn bài tập trực tuyến trên app

HLV mở hồ sơ khách trong **Khách của tôi**, vào **Giáo án**, rồi chọn **Bài tập trực tuyến theo ngày** hoặc soạn thẳng cho ngày
đang xem. Tính năng theo trang "Coach Online" trên web, dùng chung dữ liệu `CoachingDay`, không đổi cấu trúc và không có cờ ghi riêng.

## Hợp đồng dưới `/api/v1`

| Đường dẫn | Đầu vào | Kết quả |
| --- | --- | --- |
| GET `/coach-online-workouts` | `coachOnlineWorkoutQuery` (khách, trang) | `coachOnlineWorkoutsResponse` |
| GET `/coach-online-workouts/:clientId/:dateKey` | `coachOnlineWorkoutParams` | `coachOnlineWorkoutResponse`, `data` là `null` khi chưa có bài |
| PUT `/coach-online-workouts/:clientId/:dateKey` | `coachOnlineWorkoutRequest` | `coachOnlineWorkoutResponse`, 201 khi tạo mới |
| DELETE `/coach-online-workouts/:clientId/:dateKey` | `coachOnlineWorkoutParams` | `coachOnlineWorkoutRemovedResponse` |
| GET `/coach-online-workouts/:clientId/:dateKey/comments` | `mealPageQuery` | `commentThreadResponse` |
| POST `/coach-online-workouts/:clientId/:dateKey/comments` | `coachMealCommentRequest` | `commentResponse`, mới 201, gửi lại cùng `requestId` 200 |

- Cùng cổng cờ với Khách của tôi (`APP_COACH_CLIENTS_ENABLED`, danh sách HLV). Bearer, Zod strict, `v1IpLimiter`,
  `v1ReadLimiter` và `v1WriteLimiter`.
- Mỗi lần đọc và ghi đều kiểm khách còn buổi với đúng HLV này. Ngoài phạm vi trả 404 `COACH_CLIENT_UNAVAILABLE`.
- Mỗi khách một buổi mỗi ngày. Ngày do HLV khác giao trả 409 `ONLINE_WORKOUT_TAKEN`, không kèm nội dung.
- `revision` là bản HLV đang xem, `null` khi tạo mới. Bản đã đổi (HLV sửa ở máy khác, hoặc khách vừa tập) trả 409
  `ONLINE_WORKOUT_CHANGED`. Gửi lại đúng nội dung đã lưu thì nhận bản đã lưu, nên bấm lại sau khi mất mạng không tạo bài trùng.
- Bài khách đã tập hoặc đã phản hồi không bỏ được: 422 `ONLINE_WORKOUT_EXERCISE_USED`. Phần khách đã gửi luôn được giữ.
- Xóa ngày xóa luôn bình luận và xếp lịch xóa video của khách, chung `removeCoachingDay` với web. Xóa lại lần nữa vẫn thành công.
- Trao đổi dùng chung khung nhận xét của web với loại `coaching_day`. Chỉ HLV đang phụ trách đọc và viết được, trên buổi do chính mình giao.
  Ngày chưa có bài trả 404 `ONLINE_WORKOUT_NOT_FOUND`. Máy chủ tự tìm buổi theo khách và ngày, app không gửi mã buổi. Mỗi lần HLV đọc
  được ghi nhật ký kiểm toán. Viết thêm giới hạn `coachingCommentMutationLimiter` như web.
- `rest` là thời gian nghỉ, lưu ở trường `weight` như web. Video tổng quan của buổi cũ được giữ nguyên.
- Đường dẫn video của khách có chữ ký, chỉ dùng được vài phút.

## Trên app

- Gửi là khách thấy ngay, không có bản nháp, như web. Bài đang soạn nằm trong bộ nhớ của phiên đăng nhập (`OnlineWorkProvider`),
  không ghi xuống máy. Khóa màn hình hoặc chuyển app vẫn còn, đăng xuất hoặc hệ thống đóng app thì mất.
- Đổi ngày hoặc rời màn khi đang soạn dở thì hỏi trước. Mất mạng chỉ khóa nút gửi. Mất quyền xem khách thì bỏ bài đang soạn.
- Chọn bài từ thư viện thì điền luôn video mẫu. Đổi sang bài không có video thì bỏ link vừa điền, còn link HLV tự dán thì giữ.
- App lấy lại đường dẫn ngay trước khi mở video khách quay.
- Khách tập và gửi video ở [màn riêng của khách](app-online-workouts.md).
- Khung "Trao đổi với khách" nằm dưới bài của ngày đang xem trong mục Giáo án của hồ sơ. Mất mạng thì giữ lời nhắn, gửi lại không tạo tin trùng.
- Chưa có trên app: HLV tải tệp video mẫu lên (web cho tới 25 MB).

## Kiểm chứng

`coachOnlineWorkouts.integration` kiểm quyền, IDOR, trường thừa, phát lại, bản cũ, ngày của HLV khác, giữ phần khách đã làm, xóa kèm
video, hai máy cùng tạo và phần trao đổi (quyền, IDOR, gửi lại, xóa theo buổi). Jest `clientFollowUp` kiểm khung trao đổi. Jest `coachOnline` kiểm màn soạn ở mọi khổ, video của khách, xóa, đổi ngày, mất mạng, app xuống nền, bản cũ
và khách vừa đổi HLV.
