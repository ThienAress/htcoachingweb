# Nhật ký, thói quen và tiến trình trên ứng dụng

Từ **Hôm nay**, khách mở **Nhật ký & thói quen** theo ngày đang xem hoặc **Tiến trình cơ thể**
để xem biểu đồ đến ngày hiện tại. Trong nhật ký, phần thứ hai là **Báo cáo tuần** cho khách có
huấn luyện viên (HLV) và **Số đo tuần** cho hội viên HT Fitness+ tự theo dõi.
[Hợp đồng và cách nối ứng dụng](contracts-and-mobile-wiring.md) · [Hôm nay trên web](today-dashboard.md)

## Hợp đồng HTTP

Cả 18 thao tác đi qua `defineRoute`, dùng Bearer của ứng dụng và lấy chủ dữ liệu từ phiên.
Thiếu Bearer hoặc chỉ có cookie trả 401. Máy chủ từ chối yêu cầu trộn thông tin đăng nhập.
`platformInput` kiểm cờ nền tảng Hôm nay, sau đó kiểm tham số, nội dung và truy vấn với Zod.
Đầu vào sai hoặc thừa trường trả 400. Cờ nền tảng tắt trả 503. Các thao tác ghi dùng lại cờ ghi của web.
Máy chủ đặt `Cache-Control: private, no-store` khi trả DTO qua `respond` và chuyển lỗi nghiệp vụ
qua `sendApiError`. Ứng dụng đọc thông báo tiếng Việt.

Dấu — chỉ giới hạn chung của API khi bật giới hạn. Các giới hạn riêng dùng chung bộ đếm với web
trong cửa sổ 15 phút. Ghi nhật ký và đọc tiến trình có giới hạn riêng 120 lần mỗi loại.
Ghi thói quen và báo cáo tuần có giới hạn riêng 60 lần mỗi loại. Cột DTO ghi tên schema kiểm cả
`success` và `data`. [OpenAPI v1](../../packages/contracts/openapi/v1.json)

| Phương thức | Đường dẫn | Xác thực | Giới hạn riêng | Dịch vụ và hàm dùng chung với web | DTO |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/v1/daily-journals/:dateKey` | Bearer | — | `resolveTodayEligibility`, `toDailyJournalDto` | `journalDayResponse` |
| PUT | `/api/v1/daily-journals/:dateKey` | Bearer | `dailyJournalMutationLimiter` | `saveDailyJournal` | `journalDayResponse` |
| POST | `/api/v1/daily-journals/:dateKey/submit` | Bearer | `dailyJournalMutationLimiter` | `submitDailyJournal` | `journalDayResponse` |
| POST | `/api/v1/daily-journals/:dateKey/corrections` | Bearer | `dailyJournalMutationLimiter` | `correctDailyJournal` | `journalDayResponse` |
| GET | `/api/v1/daily-journals/:dateKey/timeline` | Bearer | — | `assertCustomerJournalRead`, `getDailyJournalTimeline` | `journalTimelineResponse` |
| GET | `/api/v1/wellness-targets/me` | Bearer | — | `assertCustomerJournalRead`, `getClientWellnessTargetForDate` | `wellnessTargetResponse` |
| GET | `/api/v1/coaching-habits/me` | Bearer | — | `listMyCoachingHabits` | `habitListResponse` |
| POST | `/api/v1/coaching-habits` | Bearer | `coachingHabitMutationLimiter` | `createCoachingHabit` | `habitResponse` |
| PUT | `/api/v1/coaching-habits/:id` | Bearer | `coachingHabitMutationLimiter` | `updateCoachingHabit` | `habitResponse` |
| POST | `/api/v1/coaching-habits/:id/status` | Bearer | `coachingHabitMutationLimiter` | `changeCoachingHabitStatus` | `habitResponse` |
| GET | `/api/v1/weekly-checkins/me` | Bearer | — | `resolveTodayEligibility`, `getMonthWeekPeriods` | `weeklyPeriodsResponse` |
| GET | `/api/v1/weekly-checkins/:weekStartDateKey` | Bearer | — | `getMyWeeklyCheckin`, `assertWeeklyCheckinEditWindow` | `weeklyCheckinResponse` |
| PUT | `/api/v1/weekly-checkins/:weekStartDateKey` | Bearer | `weeklyCheckinMutationLimiter` | `saveWeeklyCheckin` | `weeklyCheckinResponse` |
| POST | `/api/v1/weekly-checkins/:weekStartDateKey/submit` | Bearer | `weeklyCheckinMutationLimiter` | `submitWeeklyCheckin` | `weeklyCheckinResponse` |
| POST | `/api/v1/weekly-checkins/:weekStartDateKey/corrections` | Bearer | `weeklyCheckinMutationLimiter` | `correctWeeklyCheckin` | `weeklyCheckinResponse` |
| GET | `/api/v1/weekly-checkins/:weekStartDateKey/revisions` | Bearer | — | `listWeeklyCheckinRevisions` | `weeklyHistoryResponse` |
| GET | `/api/v1/progress` | Bearer | `progressReadLimiter` | `getClientProgress` | `progressResponse` |
| GET | `/api/v1/body-assessments` | Bearer | — | `resolveCustomerDashboardAccess`, `listBodyAssessments` | `bodyAssessmentsResponse` |

Hai đường `/wellness-targets/me` và `/coaching-habits/me` nhận `dateKey` bắt buộc trong truy vấn.
`/progress` nhận `days` bằng 7, 30, 90 hoặc 180. Lịch sử tuần và danh sách đánh giá nhận `page`
từ 1 và `limit` tối đa lần lượt 50 và 100. App lấy 20 mục mỗi lần. Ngày có dạng `YYYY-MM-DD`
theo giờ Việt Nam (`Asia/Ho_Chi_Minh`).

## Phạm vi dữ liệu của khách

| Tình trạng | Nhật ký ngày và thói quen | Báo cáo, số đo và tiến trình |
| --- | --- | --- |
| Coaching đang hoạt động, đã có HLV | Nhập và gửi, xem mục tiêu, thói quen cá nhân và HLV giao, nhận xét, hoạt động trong ngày | Lưu nháp, gửi, xem kết quả duyệt và lịch sử. Có mức độ tập luyện và đánh giá đã công bố |
| HT Fitness+ tự theo dõi | Lưu cá nhân, quản lý thói quen tự tạo ở chế độ riêng tư | Lưu và cập nhật số đo cá nhân, theo dõi cơ thể, sức khỏe, bữa ăn và thói quen |
| Có cả hai gói | Ưu tiên coaching theo `resolveCustomerDashboardAccess` | Dùng quyền coaching |
| Gói coaching đang chờ phân công | Khi `canViewSources` bật, xem nhật ký với `canEdit` tắt | Kỳ báo cáo chỉ đọc. Tiến trình theo quyền gói hiện hành |
| Chưa đăng ký, đang chờ duyệt hoặc hết hiệu lực và thiếu quyền khác | Hôm nay hiển thị hướng dẫn theo trạng thái. Khách chưa đăng ký còn thấy phần giới thiệu HT Fitness+ | Mở trực tiếp khi thiếu quyền trả 403. Tiến trình dùng `PROGRESS_ENTITLEMENT_REQUIRED`, hiện **Chưa có gói huấn luyện** và liên kết **Xem gói huấn luyện** |

Khi tự theo dõi, yêu cầu xem mục tiêu HLV, dòng hoạt động hoặc đánh giá cơ thể trả 403.
App ẩn ghi chú chia sẻ và trao đổi với HLV. Khi chuyển sang tự theo dõi, lần lưu số đo cá nhân
đưa báo cáo đã gửi về nháp và xóa kết quả duyệt theo dịch vụ web. Mỗi lần đọc hoặc ghi đều kiểm
quyền hiện tại. Sửa thói quen của người khác hoặc thói quen HLV giao trả 404.

DTO chỉ liệt kê trường dùng trên app. Mã `journalId` và `checkinId` phục vụ luồng nhận xét,
`id` và `version` nhận diện phiên bản thói quen. Máy chủ loại khóa MongoDB nội bộ, thông tin
người tạo, dấu vân tay yêu cầu và ghi chú riêng. Lịch sử chỉ chứa thay đổi số đo, hành động,
thời điểm và lý do khách chỉnh sửa. Đánh giá dùng bản `published` của chính khách, kể cả khi
HLV đã tạo nháp mới cho cùng tuần. Dữ liệu sức khỏe và nội dung trao đổi nằm ngoài nhật ký hệ thống.

## Ghi đồng thời và thử lại

Mỗi lệnh có `requestId` là UUID v4. App giữ mã cho cùng nội dung khi mất phản hồi. Dịch vụ
kiểm quyền, so dấu vân tay và trả kết quả lệnh trùng. Dùng lại mã cho nội dung khác gây xung đột.
Tạo thói quen lần đầu trả 201, gửi lại thành công trả 200. Sửa thói quen và đổi trạng thái dùng
`expectedVersion`. Nhật ký và báo cáo tuần dùng `expectedRevision` của bản đã đọc, bắt đầu từ 0.

- Nhật ký nhận `patch` gồm các trường cần đổi trong `wellness`, `notes.shared` hoặc
  `habitCompletions`. Báo cáo dinh dưỡng và hàng đợi SQLite tiếp tục gọi các đường bữa ăn.
  Dịch vụ cập nhật từng trường bằng giao dịch có kiểm phiên bản. Ghi một bữa lấy phiên bản
  mới nhất trong giao dịch và giữ chỉ số, ghi chú, thói quen đã có.
- Khi lệnh nhật ký v1 đến sau hàng đợi, `revisionAfterMeals` chỉ cho dùng phiên bản mới nếu
  toàn bộ các phiên bản xen giữa có đủ lịch sử và chỉ thay đổi `nutrition.entries`,
  `nutrition.assignment` hoặc `nutrition.submittedAt`. Dấu vân tay vẫn dùng phiên bản ban đầu.
  Nếu hai lệnh cùng tạo ngày mới và gặp xung đột phiên bản 0, máy chủ thử lại một lần
  trong giao dịch mới. Xung đột với thay đổi khác trả 409.
- Khi đánh dấu, máy chủ thay đúng lượt của cùng thói quen qua các phiên bản (`lineageKey`), giữ các lượt khác. Máy chủ kiểm
  ngày áp dụng, phiên bản mới nhất và giới hạn 20 thói quen trên cả ngày. Khi đổi tên từ app,
  dịch vụ giữ mục tiêu và đơn vị đã lưu trên web dù biểu mẫu chỉ cần tên, mô tả, nhóm, ngày và chia sẻ.
- Gửi báo cáo tuần gồm hai lệnh với hai mã khác nhau. Sau khi lưu nháp, app dùng phiên bản
  trả về để nộp. Nếu bước nộp lỗi, app báo **Chưa gửi được** và nút **Thử gửi lại** chỉ lặp bước nộp với cùng mã. Khi sửa số đo,
  bản nháp đã lưu là cơ sở cho lệnh mới.

## Màn hình và trạng thái

**Nhật ký ngày.** Khách nhập giấc ngủ 0–24 giờ, nước 0–20.000 ml và 0–200.000 bước, hai trường
sau là số nguyên. Mục tiêu của HLV hiển thị giấc ngủ, nước theo lít, số bước, tiến độ và ghi chú.
Năm nhóm cảm nhận gồm năng lượng, cảm giác đói, căng thẳng, đau mỏi và mức đau. App dùng ba mức
mô tả như web, nhận cả giá trị cũ và giữ mức đau 0. Khi có đau, khách có thể ghi vị trí tối đa
120 ký tự. Ghi chú cho HLV tối đa 2.000 ký tự. Thiếu cảm nhận thì app hỏi lại trước khi gửi.

Có thể cập nhật hôm nay và bảy ngày trước khi dịch vụ cho phép. Khách tự theo dõi lưu rồi mở
**Cập nhật** để sửa. Khách coaching có một lượt sửa sau nộp dùng chung cho sức khỏe và đánh dấu
thói quen. Sửa lượt đánh dấu cần lý do 3–500 ký tự. Thói quen cá nhân cho phép tạo, sửa, tạm dừng,
tiếp tục và lưu trữ sau khi xác nhận. Thói quen theo lịch có hai lựa chọn **Hoàn thành** và **Bỏ qua**.
Dòng hoạt động hiển thị tối đa tám sự kiện kèm thời điểm và vai trò. Nhận xét ngày và tuần dùng lại
`ReportComments` với đích `daily_journal` hoặc `weekly_checkin` cùng các
[thao tác nhận xét hiện có](app-meals-photos-push.md).

**Báo cáo tuần và số đo tuần.** Máy chủ trả ngày hiện tại và các kỳ của tháng hiện tại cùng ba
tháng liền trước qua `getMonthWeekPeriods`. Phần tuần ngắn đầu tháng gộp vào tuần sau và phần
ngắn cuối tháng gộp vào tuần trước. Dùng `rangeStartDateKey` đến `endDateKey` để chọn kỳ và vẽ
mốc đầu kỳ. Khóa gửi lên là `startDateKey` của kỳ. Ví dụ ngày 01–13/12/2026 cùng có
`weekStartDateKey` là `2026-12-07`.

Sáu số đo gồm cân nặng 30–350 kg, vòng eo, hông, bụng 30–300 cm, tỷ lệ mỡ và cơ xương 1–80%.
App tính tỷ lệ eo/hông, hỏi lại nếu nộp thiếu số đo và hiển thị lịch sử theo trang.
Khách thấy lời nhận xét và điểm khi HLV đã duyệt. Kỳ hiện tại cho sửa một lần sau gửi
với lý do 3–500 ký tự. Khi sửa báo cáo đã duyệt, dịch vụ xóa đánh giá cũ và đưa báo cáo
về trạng thái đã gửi. Kỳ quá khứ còn trong hạn cần xác nhận trước khi nhập và
khóa ngay sau khi gửi cho HLV. Kỳ tương lai và kỳ ngoài hạn chỉ xem.

**Tiến trình cơ thể.** Mức độ thực hiện và sức khỏe có các khoảng 7, 30, 90 ngày.
Số đo có các khoảng 30, 90, 180 ngày. App hiển thị giá trị gần nhất, thay đổi và lịch sử số đo,
trung bình các chỉ số định lượng và mô tả gần nhất của từng cảm nhận. Nhãn trợ năng của biểu đồ
đọc xu hướng, ngày và giá trị mới nhất. Có thể chạm vào điểm hoặc dùng **Trước** và **Sau**.
Đánh giá đã công bố cho chọn lần đo, lần đối chiếu, khối nạc hoặc mỡ, vùng cơ thể và năm.
Chỉ so phần trăm khi cùng thiết bị và cơ sở tham chiếu. Khách tải thêm các trang để chọn lần đo đầu tiên.

**Kết nối và điều hướng.** TanStack Query dùng bộ nhớ đệm riêng theo phiên. Mỗi màn có trạng thái
đang tải, trống, lỗi và thử lại. Kéo xuống làm mới dữ liệu. Khi ghi, app khóa thao tác trùng,
giữ bản nháp trên màn khi gặp lỗi mạng và cảnh báo trước khi tải bản mới thay phần đang nhập.
Khi bị từ chối truy cập, màn ẩn dữ liệu cũ. Đồng bộ bữa ăn thành công làm mới cả nhật ký và tiến trình.

## Khác biệt khi dùng trên điện thoại

- App giữ nội dung của cả hai phần đã mở khi khách chuyển giữa ngày và tuần. Bộ chọn kỳ lấy trực tiếp
  lịch của máy chủ để dùng chung múi giờ và cách gộp tuần với web.
- Biểu đồ SVG dùng thao tác chạm và nút chuyển điểm thay cho rê chuột. Danh sách vùng cơ thể
  hỗ trợ chọn bằng trình đọc màn hình. Các lựa chọn xuống hàng trên màn nhỏ.
- Nhật ký và báo cáo tuần ghi trực tuyến. Chỉ bữa ăn dùng hàng đợi bền vững theo
  [ADR 0004](../architecture/adr/0004-mobile-app-with-react-native-and-expo.md).
  Khi cần đăng ký gói, app mở trang gói tập của web.
- Để tương thích với ứng dụng đã cài, thông báo nhận xét ngày vẫn mang đường dẫn
  `/meals?dateKey=…`. Khi bấm, bản mới mở `/journal?dateKey=…`. Thông báo duyệt tuần mở
  `/journal?dateKey=…&section=weekly`, thông báo đánh giá mới mở `/progress?section=composition`.
  Chỉ nhận các đích đã cho phép. Đường dẫn khác mở danh sách thông báo.
- Màn tiến trình trên web ẩn phân bố thành phần cơ thể khi tự theo dõi. Đường v1 kiểm luôn
  quyền coaching trước khi gọi dịch vụ liệt kê đánh giá để áp dụng quy tắc này cho cả liên kết trực tiếp.
