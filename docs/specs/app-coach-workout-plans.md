# HLV soạn và đánh giá giáo án trên app

HLV mở **Khách của tôi**, chọn **Giáo án** để xem giáo án của mọi khách, hoặc mở từ mục Giáo án trong hồ sơ
một khách. Tính năng theo trang Giáo án của HLV trên web, không đổi cấu trúc dữ liệu.

## Vòng đời

| Trạng thái | HLV làm được | Khách thấy |
| --- | --- | --- |
| Nháp (`draft`) | Sửa khách, tên, ngày, phần, bài, ghi chú. Gửi, nhân bản, xóa | Không |
| Đã giao (`published`) | Chấm sets, reps, nhịp, tạ lớn nhất, ghi chú và đánh giá cả buổi. Trao đổi, nhân bản, xóa | Có |
| Hoàn thành (`completed`) | Chỉ xem. Trao đổi, nhân bản, xóa | Có, kèm kết quả |

Gửi cần ít nhất một bài. Hoàn thành cần lý do cho mọi bài có chỉ tiêu không đạt. Lưu đánh giá chưa hoàn thành thì chưa bắt buộc.

## Hợp đồng dưới `/api/v1`

| Đường dẫn | Đầu vào | Kết quả |
| --- | --- | --- |
| GET `/coach-workout-plans` | `coachPlanQuery` | `coachPlansResponse`, mới nhất trước |
| POST `/coach-workout-plans` | `coachPlanRequest` | `coachPlanResponse`, mới 201, lặp 200 |
| GET `/coach-workout-plans/:id` | Mã giáo án | `coachPlanResponse` |
| PUT `/coach-workout-plans/:id` | `coachPlanEditRequest` | `coachPlanResponse` |
| DELETE `/coach-workout-plans/:id` | Mã giáo án | `coachPlanRemovedResponse` |
| PUT `/coach-workout-plans/:id/assessment` | `coachPlanAssessmentRequest` | `coachPlanResponse` |
| POST `/coach-workout-plans/:id/duplicate` | `coachPlanCopyRequest` | `coachPlanResponse`, mới 201, lặp 200 |
| GET, POST `/coach-workout-plans/:id/comments` | Trang, hoặc `coachMealCommentRequest` | `commentThreadResponse`, `commentResponse` |

- Cùng cổng cờ với Khách của tôi (`APP_COACH_CLIENTS_ENABLED`, danh sách HLV). Bearer, Zod strict, `v1ReadLimiter` và `v1WriteLimiter`.
- Chỉ đọc và ghi giáo án có `trainerId` là chính HLV. Giáo án của HLV khác và mã không tồn tại cùng trả 404 `WORKOUT_PLAN_NOT_FOUND`.
- Tạo, đổi khách, gửi và nhân bản kiểm lại khách còn buổi với đúng HLV này, không đạt thì 404 `COACH_CLIENT_UNAVAILABLE`.
  Xem, đánh giá và xóa giáo án cũ vẫn được khi khách đã hết buổi, như web.
- Bấm lại không tạo bản thứ hai: `_id` suy ra từ mã HLV và `clientRequestId`, nên không cần thêm trường hay chỉ mục.
- `updatedAt` là phiên bản HLV đang xem. Bản đã đổi ở nơi khác trả 409 `WORKOUT_PLAN_CHANGED`, sai trạng thái trả 409
  `WORKOUT_PLAN_LOCKED`. Gửi lại đúng nội dung đã lưu thì trả thành công.
- Tìm kiếm chỉ theo tên giáo án. Lọc theo khách dùng mã khách, không đưa tên khách lên đường dẫn.
- Xóa giáo án xóa luôn phần trao đổi trong cùng giao dịch.
- Ngày tập lưu là nửa đêm UTC như web.

## Trên app

- Khi soạn hoặc chấm, app hiện mục tiêu ngủ, nước và số bước hiện tại của khách như web (`PlanTarget`), sửa được ngay tại chỗ
  bằng cùng bảng mục tiêu trong hồ sơ khách. Khách đã chuyển HLV thì chỉ ẩn phần này, giáo án vẫn mở được.
- Lời nhắn HLV đang gõ dở được giữ theo từng cuộc trao đổi trong bộ nhớ của phiên đăng nhập (`KeptDraft`), gửi xong thì xóa.
- Bản đang soạn hoặc đang chấm nằm trong bộ nhớ của phiên đăng nhập (`PlanWorkProvider`), nên nghe điện thoại, khóa máy
  hoặc mất mạng giữa chừng không mất. Không ghi xuống máy. Đăng xuất, đổi tài khoản hoặc đóng app thì mất.
- Mất mạng chỉ khóa nút lưu và gửi. Rời màn khi còn thay đổi thì hỏi lại.
- Sửa bài dùng chung `WorkoutEntryEditor` với lịch tập PDF của khách. Phần của giáo án do HLV đặt tên, chọn từ năm phần có sẵn hoặc tự nhập.
- Giá trị đánh giá cả buổi lưu đúng chữ của web (`ĐẠT YÊU CẦU`, `CẦN CẢI THIỆN`, `XUẤT SẮC`), app chỉ đổi cách hiển thị.

## Kiểm chứng

`coachWorkoutPlans.integration` kiểm quyền, IDOR, phát lại, bản cũ, khóa trạng thái, nhân bản, xóa và trao đổi.
Jest `coachPlans` và `coachPlanReview` kiểm form ở mọi khổ màn, mất mạng, rời màn và bấm lại.

## Còn mở

- Web và app đều chưa báo cho khách khi có giáo án mới.
- API web cho sửa giáo án chưa chặn theo trạng thái ở máy chủ, chỉ khóa trên giao diện.
- Chưa có kéo đổi thứ tự bài và xuất PDF, giống trang web của HLV.
