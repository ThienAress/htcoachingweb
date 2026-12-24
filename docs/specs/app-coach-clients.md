# Khách của tôi và lịch dạy trên app

HLV có thể tìm khách theo tên, xem hồ sơ theo ngày Việt Nam và mở hồ sơ ngay từ buổi
dạy sắp tới. Từ 23/12/2026 HLV đặt, đổi và hủy được buổi dạy trên app
như trang Lịch tập khách hàng của web (xem mục "Đặt, đổi và hủy buổi dạy"), và soạn, gửi, đánh giá
[giáo án](app-coach-workout-plans.md), đặt [mục tiêu, thói quen](app-coach-goals.md), nhập
[số đo cơ thể](app-coach-body-assessments.md), và soạn [bài tập trực tuyến theo ngày](app-coach-online-workouts.md) ngay trong hồ sơ khách.
Các phần khác của hồ sơ chỉ đọc. Gói có khu F1 thì màn này có thêm lối vào [Khách F1](app-f1-customers.md).
HLV thêm khách mới và quản lý [gói tập](app-coach-packages.md) cũng từ màn này.

## Bật thử và thu hồi quyền

- Bật `APP_COACH_CLIENTS_ENABLED` bằng `true` và khai báo `APP_COACH_CLIENTS_TRAINER_IDS`
  bằng các ObjectId 24 ký tự hex, cách nhau bằng dấu phẩy. Dùng riêng `*` để mở rộng
  cho toàn bộ HLV đủ quyền. Mặc định đóng. Danh sách trống, một mã sai hoặc trộn dấu sao
  với mã đều chặn truy cập. Tắt cờ để thu hồi.
- Cổng Hôm nay phải mở, gồm phê duyệt riêng ở production. Quyền đến từ vai trò HLV
  hoặc quyền HLV qua gói còn hạn trong DB.
- Quản trị viên vào khu này như một HLV (chủ dự án duyệt 24/12/2026): cổng luôn chuyển vai trò `trainer` cho dịch vụ
  phía sau, nên chỉ thấy khách, lịch, giáo án và khách F1 được giao cho chính tài khoản đó, dù web cho quản trị viên xem
  tất cả. Nhật ký kiểm toán ghi vai trò HLV kèm mã tài khoản. `coachAdminAccess.integration.test.js` giữ ranh giới này.
- App gửi `X-App-Coach-Clients: 1` trên `GET /api/v1/coach-capabilities` để nhận
  `clientsEnabled`. Trường vắng hoặc sai thì ẩn tab. Cờ check-in và bảng tin bữa ăn
  độc lập. Khi cả năm tab cùng hiện, dùng nhãn ngắn Khách và Bữa ăn, với tên đầy đủ
  cho trình đọc màn hình. Khi chỉ có quyền xem khách, tab này là trang đầu của HLV.
- Dùng phiên Bearer hiện có theo ADR 0005, giới hạn HLV 14/30 ngày. Máy chủ đọc lại
  tài khoản, quyền và phân công trên mỗi yêu cầu. Lỗi quyền 403 khiến app tải lại
  quyền. Mã 404 dùng chung cho khách ngoài phạm vi, hết buổi, xung đột và tự xem.

## Hợp đồng đọc dưới `/api/v1`

Tám thao tác GET dùng `defineRoute`, `apiLimiter` trước Bearer, Zod strict từ
`@htcoaching/contracts` và phản hồi `private, no-store`. Các lỗi qua `sendApiError`.
Khi nhật ký hoặc huấn luyện lỗi nguồn, trả 503 để app cho thử lại.

| Đường dẫn | Đầu vào | Dữ liệu |
| --- | --- | --- |
| `/coach-clients` | Phiên | Danh sách ID và tên, sắp theo tiếng Việt |
| `/coach-clients/:clientId` | `dateKey` và `days` thuộc 7, 30, 90, 180 | Nhật ký, bữa ăn, thói quen, mục tiêu hiện tại, báo cáo tuần, tiến trình đến ngày chọn và huấn luyện trong ngày |
| `/coach-clients/:clientId/photos/:photoId/url` | `journalId` bắt buộc ở truy vấn | URL ký trong 300 giây |
| `/coach-clients/:clientId/workout-plans` | Trang và giới hạn | Giáo án HLV đã giao hoặc đã hoàn thành |
| `/coach-clients/:clientId/workout-plans/:planId` | Mã giáo án | Buổi, bài tập, đánh giá, ghi chú |
| `/coach-clients/:clientId/body-assessments` | Trang và giới hạn | Các lần đo đã công bố để xem và đối chiếu |
| `/coach-attention-items/:clientId` | `dateKey` | Tối đa ba mục cần chú ý: loại, ngày gần nhất và số ngày trong bảy ngày tính tới `dateKey` |
| `/coach-schedules` | Trang và giới hạn | Buổi sắp dạy của chính HLV với khách còn thuộc phạm vi. Lịch cũ dùng thứ trong tuần, 0 là thứ hai |

## Mục cần chú ý

Khung "Cần chú ý" của web nằm đầu hồ sơ trên app. Máy chủ dùng chung `getTrainerClientAttention`: chỉ nhật ký khách đã gửi trong
bảy ngày, căng thẳng và đau mỏi từ 8, mức đau từ 7 trên thang 10. DTO chỉ có loại, ngày và số ngày, không có con số khách nhập, vùng đau
hay ghi chú. Mức đau xếp trước. Chạm một dòng thì mở mục Nhật ký của ngày đó. Không có gì thì chỉ mục Sức khỏe nói rõ, tải lỗi thì có
nút tải lại và phần còn lại của hồ sơ vẫn dùng được.

## Đặt, đổi và hủy buổi dạy

| Đường dẫn | Đầu vào | Kết quả |
| --- | --- | --- |
| GET `/coach-schedules/busy-times` | `busyTimesQuery` | Khoảng giờ bận của chính HLV trong ngày, không kèm tên khách |
| POST `/coach-schedules` | `coachScheduleRequest` | `bookingResponse`, mới 201, lặp 200 |
| PUT `/coach-schedules/:id` | `coachScheduleEditRequest` | `bookingResponse` |
| DELETE `/coach-schedules/:id` | `bookingCancelRequest` | `bookingResponse` |

- Dùng lại `trainingScheduleCommand.service` của web với `source: "trainer"`: giao dịch, khóa ô 15 phút,
  mỗi khách một buổi mỗi ngày, phiên bản `revision`, mã `clientRequestId` chống bấm hai lần và nhật ký kiểm toán.
- HLV chọn thời lượng từ 15 phút đến 4 giờ, trong 56 ngày tới, đổi được khách, và không bị giới hạn 24 giờ như khách.
  Loại bài gồm năm loại của web hoặc tự nhập tối đa 50 ký tự. Màu trên lịch web lấy theo loại bài khi tạo, app không gửi màu.
- Cùng cổng cờ với danh sách khách, giới hạn `v1WriteLimiter` cộng `scheduleMutationLimiter`.
- Buổi của HLV khác và mã không tồn tại cùng trả 404 `SCHEDULE_NOT_FOUND`. Khách ngoài phạm vi, hết buổi, xung đột
  phân công hoặc chính HLV trả 404 `COACH_CLIENT_UNAVAILABLE`. Trùng giờ hoặc trùng ngày trả 409 `COACH_SCHEDULE_CONFLICT`.
- App không có "Hủy tất cả lịch" và không gửi thông báo cho khách khi HLV đổi lịch, web cũng chưa gửi.
- Form giữ nội dung khi mất mạng và chỉ khóa nút lưu. Rời form khi đã nhập thì hỏi lại.

## Ma trận tác động

| Khu vực | Nguồn và giới hạn | Kiểm chứng |
| --- | --- | --- |
| Phiên và cờ | `resolveTrainerAccess`, `readCoachRollout`, `isTodayPlatformEnabled` | `coachClientsAccess.integration` kiểm cookie, sai cờ, đổi vai trò, hết gói HLV và app cũ |
| Quan hệ | `clientNames` đọc tối đa 1.000 đơn theo web và kiểm toàn bộ đơn còn hiệu lực từng khách. `assertEffectiveCoachAccess` kiểm lại khi đọc chi tiết | Khách cần đơn đã duyệt, còn buổi và một HLV hiệu lực. Loại xung đột, khách đã chuyển, chính mình và phạm vi trên 100 đơn mỗi khách |
| Dữ liệu cá nhân | DTO khách chỉ có ID và tên, thay tên giống thông tin liên hệ bằng “Khách hàng”. `getTrainerClientOverview` dùng audit đọc hồ sơ web. Cờ nội bộ lấy phản hồi văn bản chỉ gắn với đúng HLV của buổi | `coachClients.integration` kiểm danh sách trường, ghi chú riêng, dữ liệu nháp, phản hồi thuộc HLV trước và lỗi nguồn |
| Nhật ký và sức khỏe | Chỉ ngày đã gửi, gồm giấc ngủ, lượng nước, số bước, năng lượng, cảm giác đói, căng thẳng, đau mỏi và mức đau. Ghi chú chung tách riêng. Thói quen do HLV này giao hoặc khách chia sẻ | Kiểm đủ tám chỉ số trên ngày và lịch sử. Loại vùng đau, ghi chú riêng và thói quen riêng tư |
| Bữa ăn và ảnh | `coachNutrition` lấy bữa đã ăn trong phần dinh dưỡng đã nộp độc lập. `requireCoachMeal` và `getMealPhotoUrl` kiểm báo cáo, ảnh, bữa và khách | Bộ ký giả kiểm đổi khách và thu hồi trước khi ký lại. Ảnh dùng bộ nhớ tạm, làm mới sau 270 giây khi xem lớn |
| Đặt lịch dạy | Producer: form HLV trên app và web, form khách. Consumer: lịch tuần của khách, giờ bận, nhắc lịch, lịch web của HLV | `coachSchedules.integration` kiểm quyền, IDOR, phát lại, bản cũ, trùng giờ và trùng ngày. Jest `coachLessons` kiểm form ở mọi khổ màn |
| Tiến trình và giáo án | Dùng chung `progressView`, `assessmentsView`, `customerWorkoutPlans` có điều kiện HLV và `upcomingTrainerFilter` | Kiểm bản đã công bố, giáo án khác HLV, buổi đã huỷ và lịch cũ. Lịch có cùng thời điểm dùng ID để phân trang ổn định |
| Điện thoại | `FlatList`, tìm tên có dấu hoặc không dấu, kéo tải lại, phân trang, chuyển ngày và chọn khoảng. Tháo màn khi rời tab hoặc chạy nền; bảng đang nhập (đặt buổi, mục tiêu, thói quen, một bài trong giáo án hoặc bài trực tuyến) giữ trong bộ nhớ của phiên đăng nhập (`FormWorkProvider`), mở lại là còn nguyên, gửi lại dùng đúng mã cũ, không ghi xuống máy. Dữ liệu chỉ trong phiên, thời gian giữ sau khi rời màn là 0 | Jest `coachClients`, `coachRouter`, `coachMeals` kiểm 360/390/420 px, khởi động riêng, trạng thái tải, rỗng, thử lại, mất mạng và thu hồi |

## Kiểm chứng và phạm vi pilot

Hợp đồng và OpenAPI, các kiểm thử API v1, quyền HLV, Hôm nay, tiến trình và lịch chạy
cục bộ với MongoDB tạm. Jest dùng dữ liệu giả. Expo xuất gói Android và iOS ngoại tuyến.
Cần thử thêm trên máy thật khi đổi ứng dụng, đăng xuất, đổi phân công, hết hạn URL
và mở hồ sơ bằng tài khoản vừa bị thu quyền.

## Cần chủ dự án quyết

- Chốt danh sách HLV pilot. Hiện mặc định tắt, phụ thuộc cổng Hôm nay, giới hạn ở HLV
  được cấp quyền. Bật cờ thì quản trị viên vào được, không cần có trong danh sách.
- Có cần báo cho khách khi HLV đặt, đổi hoặc hủy buổi hay không. Hiện app nhắc HLV tự nhắn.
- Chốt nhu cầu mở rộng lịch quá khứ hoặc xem video phản hồi. Hiện app hiển thị lịch
  sắp dạy như web, phần huấn luyện theo ngày dùng chữ và các chỉ số. Ảnh bữa ăn
  dùng cơ chế ký của gói 6. Hồ sơ yêu cầu kết nối mạng.
- Xác nhận giới hạn danh sách theo 1.000 đơn gần nhất của web và cách rút gọn nhãn
  khi có năm tab. Kiểm lại trên thiết bị thật trước khi mở rộng.
