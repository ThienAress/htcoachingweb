# Giáo án, lịch tập và thư viện bài tập trên điện thoại

Khách mở **Tập luyện** để xem giáo án, lịch tuần, thư viện, số buổi và lịch sử điểm danh.
**Lịch & bài tập** trên Hôm nay mở tuần chứa ngày đang xem. Mỗi giáo án là một buổi.
Tên bài tập giữ tiếng Anh. Chạm **Xem hướng dẫn** để mở bài có tên khớp trong thư viện.

## Phạm vi và tác động

| Hợp đồng | Nguồn và quyền | Nơi dùng | Kiểm chứng |
| --- | --- | --- | --- |
| Giáo án | `customerWorkoutFilter`, `WorkoutPlan`, `User` | Danh sách web, danh sách và chi tiết v1 | `workoutPlan.relationship`, `workouts.integration` kiểm chủ, nháp, email cũ, DTO |
| Thư viện | `listExercises`, `findExercise`, điểm kỹ thuật của `Exercise` | Web giữ tìm tên, app tìm thêm mô tả và nhóm cơ | `exercise.routes`, `exercise.controller`, tìm không dấu và giới hạn media |
| Đọc lịch | `trainingWeek`, `bookingTrainer`, `trainerBusyTimes` | Hôm nay, Tập luyện và trang đặt lịch web | Ngày Việt Nam, khung bận chỉ có giờ, gói hết buổi |
| Đặt, đổi, hủy | `trainingScheduleCommand.service.js`, lịch, khóa khung giờ, sổ lệnh, audit | Web và app chung giao dịch | `phase7.schedule-booking`, `effectiveCoachScheduleReplay`, `workouts.integration` kiểm đồng thời, chủ, phát lại |
| Xác thực | `defineRoute`, `protectBearer`, vai trò DB, `validateV1`, `respond` | `Session.workouts` | `v1Policy`, `csrfCoverage`, `prefixCoverage`, `apiNaming`, cookie bị từ chối |
| Màn hình | `mobile/app/training.tsx`, `mobile/src/workouts/` | Danh sách ảo hóa, chi tiết, xác nhận thao tác | Jest kiểm 360, 390, 420 px, mất mạng, thử lại, thu hồi quyền |

## API dưới `/api/v1`

Các thao tác đọc dùng Bearer và `apiLimiter`. Ba lệnh ghi dùng Bearer và `scheduleMutationLimiter`
chung với web. Máy chủ yêu cầu vai trò `user` cho giáo án và lịch khách. Mọi tài khoản đăng nhập
được xem thư viện. Phản hồi riêng tư đặt `private, no-store`. [OpenAPI](../../packages/contracts/openapi/v1.json)

| Thao tác | Đầu vào | Phản hồi |
| --- | --- | --- |
| GET `/workout-plans/me` | `workoutPlanQuery` | `workoutPlanListResponse` |
| GET `/workout-plans/:id` | `workoutParams` | `workoutPlanResponse` |
| GET `/exercises` | `exerciseQuery` | `exerciseListResponse` |
| GET `/exercises/:id` | `workoutParams` | `exerciseDetailResponse` |
| GET `/training-bookings/me` | `trainingWeekQuery` | `trainingWeekResponse` |
| GET `/training-bookings/busy-times` | `busyTimesQuery` | `busyTimesResponse` |
| POST `/training-bookings` | `bookingRequest` | `bookingResponse`, mới 201, lặp 200 |
| PUT `/training-bookings/:id` | `bookingEditRequest` | `bookingResponse` |
| DELETE `/training-bookings/:id` | `bookingCancelRequest` | `bookingResponse` |

- Danh sách mặc định 20, tối đa 50 dòng mỗi trang. Giáo án được giao hoặc hoàn thành lấy theo
  `clientId`, chỉ dùng email của tài khoản hiện tại với bản cũ thiếu ID như Hôm nay. Chi tiết
  ngoài quyền trả 404. DTO bao gồm nhóm bài, sets, reps, nhịp, thời lượng, ghi chú, mức tạ và
  đánh giá. Trao đổi dùng luồng `workout_plan` của gói 6, chịu cờ và quyền riêng của luồng đó.
- Tìm bài theo tên, mô tả hoặc nhóm cơ có bỏ dấu. Kết hợp nhóm cơ, độ phức tạp kỹ thuật và
  dụng cụ trước đếm, phân trang. Mở video HTTPS bằng trình phát hệ thống. Ảnh công khai dùng
  bộ nhớ đệm của Expo Image. Khóa lưu trữ và thông tin liên hệ nằm ngoài hợp đồng.
- Tuần từ thứ hai đến chủ nhật ở Việt Nam. Lịch khách chứa lịch đã xếp và đã hoàn thành
  của chính họ, tối đa 100 dòng. Lịch cũ suy ngày từ giờ bắt đầu hoặc ngay trước mốc kết thúc.
  Khung bận lấy từ HLV phụ trách hiện tại, chỉ trả giờ bắt đầu và kết thúc.
- Máy chủ tự phân giải HLV và gói còn hiệu lực khi đặt hoặc đổi. Bước 15 phút, buổi từ 15 phút
  đến 4 giờ trong 56 ngày tới. Tối đa một lịch hoạt động mỗi ngày. Đổi lịch tự đặt một lần
  mỗi 24 giờ. Trên app khách chỉ chọn giờ bắt đầu: buổi mới dài 60 phút (`selfBookingMinutes`), đổi giờ giữ thời lượng
  HLV đã đặt, gửi thời lượng khác trả 400 `BOOKING_DURATION_FIXED`. Có thể hủy lịch sắp tới sau khi xác nhận. Lệnh đổi và hủy kiểm `revision` và chủ
  trong giao dịch. Đặt lịch miễn phí, ghi nhận buổi thuộc luồng check-in riêng.
- App giữ `clientRequestId` UUID v4 khi thử lại cùng nội dung ở màn đang mở. Máy chủ chuẩn hóa
  chữ thường, truyền thành `requestId`. Chỉ mục tài khoản và mã lệnh, đối chiếu thao tác và
  dấu vân tay trong giao dịch dùng chung với web. Đổi đầu vào cùng mã hoặc phiên bản cũ trả 409.
  Khi giao dịch chạy lại và thấy lệnh đã ghi, trả kết quả phát lại. Chờ đổi lịch trả 429.
- Truy vấn lưu trong RAM riêng theo phiên, tối đa 5 phút sau khi rời màn. Khi lỗi kết nối có thể
  đọc lại dữ liệu đã tải. Lỗi quyền ẩn nội dung. Chỉ gửi khi có mạng. Sau khi ghi làm mới lịch,
  giờ bận và Hôm nay. Hàng đợi bữa ăn hoạt động độc lập.

## Cần chủ dự án quyết

- Web khóa cả hai phần tập và đánh giá với khách. App giữ quyền xem và trao đổi. Chỉ HLV
  hoàn thành buổi. Trang lịch của HLV có quyền riêng nên lịch tuần khách dùng dữ liệu của họ.
- Mô hình giáo án hiện dùng ghi chú cho cường độ. App hỗ trợ RPE/RIR nếu bản ghi có giá trị.
  Có thể chốt thêm trường nhập riêng đồng thời với web sau pilot.
- Web có lọc độ phức tạp và nhóm cơ. Danh mục thiếu trường dụng cụ, nên bộ lọc bổ sung dựa
  trên từ khóa trong tên và mô tả. Cần duyệt danh mục dụng cụ chuẩn nếu muốn phân loại đầy đủ.
- Dùng tên khớp chính xác để nối hướng dẫn, tối đa 500 tên mỗi giáo án. Bài tự đặt tên vẫn
  giữ đủ nội dung HLV ghi. Chỉ mở media HTTPS từ nguồn được phép.
