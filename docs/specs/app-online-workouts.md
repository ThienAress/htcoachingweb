# Khách tập trực tuyến trên app

Khách mở **Tập luyện**, chọn **Bài tập trực tuyến**, vào một ngày rồi tập lần lượt từng bài: xem video mẫu, quay video 15 đến 20 giây
gửi HLV và ghi cảm nhận. Tính năng theo trang "Coach Online" trên web, dùng chung dữ liệu `CoachingDay` và chung service lưu video
(`coachingFeedbackVideo.service.js`), không đổi cấu trúc.

## Hợp đồng dưới `/api/v1`

| Đường dẫn | Đầu vào | Kết quả |
| --- | --- | --- |
| GET `/online-workouts` | `onlineWorkoutQuery` (trang) | `onlineWorkoutsResponse` |
| GET `/online-workouts/:dateKey` | `onlineWorkoutParams` | `onlineWorkoutResponse`, `data` là `null` khi ngày đó không có bài |
| PUT `/online-workouts/:dateKey/exercises/:exerciseId/note` | `onlineWorkoutNoteRequest` | `onlineWorkoutSavedResponse` |
| PUT `/online-workouts/:dateKey/exercises/:exerciseId/video` | tệp `video`, tối đa 25 MB | `onlineWorkoutSavedResponse` |
| DELETE `/online-workouts/:dateKey/exercises/:exerciseId/video` | `onlineWorkoutExerciseParams` | `onlineWorkoutSavedResponse` |

- Bearer, Zod strict, `v1IpLimiter`, `v1ReadLimiter` và `v1WriteLimiter`. Lượt tải video dùng chung bộ đếm với web.
- Mọi truy vấn lọc theo người đăng nhập. Bài của người khác và bài HLV đã bỏ đều trả 404 `ONLINE_WORKOUT_EXERCISE_GONE`, và máy chủ
  kiểm quyền trước khi nhận tệp.
- Tệp đi thẳng vào kho riêng tư, không nằm trong bộ nhớ máy chủ. Sai loại, quá nặng, thừa trường hoặc kho không đọc được thì trả 400
  `INVALID_ONLINE_WORKOUT_VIDEO`. Lưu không được thì xóa tệp vừa tải lên.
- Có video là bài được tính đã tập, đủ mọi bài là xong buổi. Thay hoặc gỡ video thì hẹn xóa tệp cũ trong cùng giao dịch.
- Ghi cảm nhận tăng `__v`, nên HLV đang sửa cùng ngày phải tải bản mới, không ghi đè phần khách vừa viết.
- Đường dẫn video có chữ ký, chỉ mở được vài phút.

## Trên app

- Bài sau mở khi mọi bài trước đã có video, như web. Bài đã có video luôn mở lại được.
- App kiểm thời lượng 14,5 đến 20,9 giây và 25 MB trước khi gửi. iPhone cắt được video dài ngay khi chọn và thu nhỏ video. Android không
  có hai bước đó, nên video quay ở chất lượng cao có thể vượt 25 MB, khi đó app chỉ cách giảm.
- Gửi hỏng thì giữ video để gửi lại, gửi xong thì xóa tệp tạm. Khách cần giữ app mở trong lúc gửi.
- Cảm nhận tự lưu khi rời ô nhập và có nút lưu ngay. Thu gọn bài hoặc sang thẻ khác không mất chữ đang gõ.
- Trao đổi về ngày tập dùng `/coaching-comments/coaching_day` đã có. HLV trả lời trên web.
- Video mẫu và video của khách mở bằng ứng dụng ngoài. Xem ngay trong app cần thêm thư viện phát video.

## Kiểm chứng

`onlineWorkouts.integration` kiểm Bearer, IDOR, trường thừa, lưu cảm nhận, tải, thay và gỡ video, tệp sai, bài bị bỏ giữa lúc tải và lỗi
kho lưu trữ. Jest `onlineWorkouts` và `pickVideo` kiểm cả luồng ở mọi khổ, thứ tự mở bài, gửi lại, gỡ video, mất mạng, bài vừa bị bỏ,
giới hạn thời lượng và dung lượng. Chưa kiểm được trên máy thật: máy quay, khung cắt và thu nhỏ video của iPhone.
