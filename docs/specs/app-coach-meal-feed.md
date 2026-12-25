# Bữa ăn khách trên ứng dụng (Phase 4B)

HLV mở **Bữa ăn khách** để đọc báo cáo dinh dưỡng khách đã gửi, xem ảnh, trao đổi trong ngày
và đánh dấu đã xem thông báo. Mỗi dòng ứng với một khách và một ngày theo giờ Việt Nam.

## Phạm vi so với web

- [Báo cáo dinh dưỡng trên web](../../client/src/pages/trainer/TrainerClientOverview.jsx) lấy
  `nutrition.submittedAt` và chỉ hiển thị bữa `eaten`. Nhật ký chung có thể vẫn đang nháp khi
  phần dinh dưỡng đã gửi. App tổng hợp cùng loại báo cáo thành danh sách theo ngày để HLV
  chọn nhanh trên màn hình nhỏ. Có thể lọc theo khách, theo ngày hoặc kết hợp hai điều kiện.
- Web có trạng thái đọc thông báo `nutrition_submitted` cho từng người nhận. **Đánh dấu đã xem**
  dùng đúng trạng thái này. Xem chi tiết và gửi nhận xét là hai thao tác độc lập với việc đọc
  thông báo. Web chưa lưu quyết định duyệt từng món. Trạng thái chờ nhận xét trong bản mẫu
  không được dùng để suy ra duyệt, từ chối hay khóa bữa.
- Dịch vụ nhận xét dùng chung đích `daily_journal` với phần trao đổi trong ngày của khách.
  Màn này cho đọc và gửi. Nội dung nói về cả ngày, kể cả các trao đổi khác đã có trên nhật ký.
  Sửa, gỡ và quản lý danh sách khách đầy đủ nằm ngoài phạm vi Phase 4B.

## Bật theo tài khoản

Mặc định tắt. Trong môi trường thử, đặt `APP_COACH_MEAL_FEED_ENABLED=true` và
`APP_COACH_MEAL_FEED_TRAINER_IDS` theo bảng bên dưới rồi nạp lại cấu hình máy chủ.
Dùng ID tài khoản HLV trong cơ sở dữ liệu. Quy tắc giống [check-in](app-coach-checkin.md).

| Danh sách khi cờ bật | Người có thể vào tab |
| --- | --- |
| Thiếu hoặc rỗng | Chỉ quản trị viên |
| Một hoặc nhiều ObjectId 24 ký tự hex, ngăn bằng dấu phẩy | Các HLV có tên trong danh sách và quản trị viên |
| `*` | Mọi tài khoản có quyền HLV hoặc quản trị viên |
| ID sai, dấu phẩy thừa hoặc trộn `*` với ID | Đóng cho tất cả, kể cả quản trị viên |

Cờ và ID được bỏ khoảng trắng ở hai đầu, so sánh không phân biệt hoa thường. Chỉ giá trị
`true` mở cờ. Kiểm tra sẵn sàng sản xuất báo `APP_COACH_MEAL_FEED_ENABLED_INVALID` hoặc
`APP_COACH_MEAL_FEED_TRAINER_IDS_INVALID` khi cấu hình sai. Đặt cờ về `false` và nạp lại
để thu hồi. Quyền check-in và Quét món ăn có cờ riêng.

Cổng theo dõi hằng ngày `isTodayPlatformEnabled` phải mở, gồm phê duyệt
`TODAY_PLATFORM_PRODUCTION_APPROVED` trên production. `TODAY_COMMENT_WRITES_ENABLED=true`
cho phép gửi nhận xét. Khi dừng ghi, khách và HLV có quyền vẫn đọc được lịch sử.

App gửi `X-App-Meal-Features: 1` đến `GET /api/v1/coach-capabilities` để nhận thêm
`mealFeedEnabled` và `mealScanEnabled`. Phiên bản cũ nhận DTO cũ. App coi trường thiếu là tắt.
Mọi route tự kiểm lại phiên, vai trò tải từ DB, `resolveTrainerAccess` (gồm thuê bao HLV),
cờ theo ID và cổng theo dõi. Header chỉ chọn dạng phản hồi.

## API dưới `/api/v1`

Mọi thao tác dùng `defineRoute` với Bearer, kiểm đầu vào bằng schema strict trong
[contracts](../../packages/contracts/src/coachMeals.ts) và trả dữ liệu riêng tư với `no-store`.
Bốn GET chung `apiLimiter` (50 yêu cầu trong 15 phút). Mỗi bộ giới hạn ghi dưới đây cho phép
120 yêu cầu trong 15 phút, dùng cùng bộ đếm với tính năng tương ứng trên web.

| Thao tác | Giới hạn | Dịch vụ và hợp đồng |
| --- | --- | --- |
| `GET /coach-meals` | `apiLimiter` | `coachMealQuery` → `listCoachMeals` → `coachMealFeedResponse` |
| `GET /coach-meals/:journalId` | `apiLimiter` | `coachMealParams` → `getCoachMeal`, `toNutritionDto` → `coachMealResponse` |
| `GET /coach-meals/:journalId/photos/:photoId/url` | `apiLimiter` | `coachMealPhotoParams` → `getMealPhotoUrl`, `signMealImage` → `mealPhotoUrlResponse` |
| `GET /coach-meals/:journalId/comments` | `apiLimiter` | `coachMealParams`, `mealPageQuery` → `listCoachingComments` → `commentThreadResponse` |
| `POST /coach-meals/:journalId/comments` | `coachingCommentMutationLimiter` | `coachMealCommentRequest` → `createCoachingComment` → `commentResponse` |
| `POST /coach-meals/:journalId/read` | `notificationMutationLimiter` | `coachMealParams`, thân rỗng → `markNotificationRead` → `coachMealReadResponse` |

Danh sách và luồng nhận xét nhận `page` từ 1 và `limit` từ 1 đến 50, mặc định 20.
Danh sách còn nhận `dateKey` dạng `YYYY-MM-DD` và `clientId` là ObjectId. Máy chủ lọc quyền
trước khi đếm và phân trang, sắp theo ngày, thời điểm gửi và ID giảm dần. Khách ngoài phạm vi
cho kết quả rỗng. Thao tác trực tiếp với báo cáo ngoài phạm vi trả 404.

- Dòng tóm tắt có `id` của nhật ký, `clientId`, `clientName`, `dateKey`, `submittedAt`,
  `meals` là tên bữa và `isRead`. Chỉ lấy tên từ hồ sơ. Nếu thiếu tên, có ký tự @ hoặc từ
  tám chữ số, hiển thị “Khách hàng”. DTO loại email, điện thoại, thông tin gói, ghi chú,
  chỉ số sức khỏe khác và khóa lưu trữ ảnh.
- Chi tiết thêm `entries`, `dailyTotals` và `canReadComments`. Mỗi bữa có tên, mô tả,
  thực phẩm thực ăn theo thực đơn (tên, số gam, đạm, tinh bột, béo, kcal) và `photoId` nếu có.
  Tổng ngày dùng phép cộng bữa đã ăn của web.
- `isRead` là `false` khi có thông báo chưa đọc, `true` khi đã đọc và `null` khi người xem
  không có thông báo tương ứng. Máy chủ tự tìm thông báo mới nhất theo đúng người nhận,
  khách, loại, đích `daily_journal` và ID nhật ký. Gọi lặp trả `{ isRead: true }`.
- Nhận xét trả ID, vai trò, có phải của mình, nội dung, trạng thái, thời điểm tạo và sửa.
  Nhận xét đã gỡ có nội dung rỗng. Luồng trả thêm `canComment` và `pagination`.
  Gửi `{ requestId, body }` với UUID v4 và 1–2.000 ký tự văn bản thuần. Chuẩn hóa UUID về
  chữ thường. Dịch vụ web kiểm quyền trong giao dịch và chống trùng theo tác giả, mã yêu cầu
  và dấu vân tay nội dung. Lần đầu trả 201, phát lại hợp lệ trả 200. Dùng lại mã với nội dung
  khác trả 409. Gửi đồng thời cùng mã chỉ tạo một nhận xét.

## Phân quyền, ảnh và thông báo

1. Danh sách lấy tối đa 1.000 đơn `approved` còn buổi gần nhất như `getTrainerClients`.
   `effectiveCoachOrderFilter` chọn ứng viên. `resolveEffectiveCoachRecipients` kiểm theo lô
   toàn bộ đơn còn hiệu lực của mỗi khách, kể cả đơn thuộc HLV khác. Chỉ đưa vào khi có đúng
   một HLV hiệu lực trùng người xem. Loại tài khoản đã xóa, chính người xem, xung đột phân
   công, phân công lỗi và khách vượt 100 đơn đang hoạt động khỏi danh sách HLV.
2. Mỗi lần mở báo cáo, ảnh, thông báo hay nhận xét đều kiểm lại `assertEffectiveCoachAccess`.
   HLV lúc tạo nhật ký không quyết định quyền hiện tại. Quản trị viên được đọc báo cáo và ảnh
   khách còn gói như trên web, có `AuditLog` cho từng báo cáo. Để xem hoặc viết nhận xét,
   quản trị viên cũng phải là HLV hiệu lực, gồm HLV chính cấu hình hợp lệ cho đơn chưa gán.
   Hoạt động đọc và viết nhận xét được ghi audit theo khách, không ghi nội dung.
3. [Ảnh riêng tư và push](app-meals-photos-push.md) dùng lại dịch vụ gói 6. Máy chủ chỉ ký
   ảnh đã tải xong, gắn vào đúng bữa đã ăn của khách, ngày và nhật ký đã gửi. URL HTTPS
   hiệu lực 300 giây. App dùng bộ nhớ đệm trong RAM riêng cho từng người và báo cáo, làm mới
   liên kết khi mở lâu hoặc gặp lỗi tải. Route ảnh của khách vẫn chỉ cấp cho chủ ảnh.
4. Dịch vụ tạo `coaching_comment_created` theo tùy chọn nhận thông báo và gửi push sau khi
   giao dịch thành công tới thiết bị hợp lệ. Push chỉ mang lời nhắc chung, ID thông báo và
   đường dẫn tương thích `/meals?dateKey=…`. `DeviceEvents` trên app mới mở nhật ký ngày đó.

| Lỗi | Mã tiêu biểu |
| --- | --- |
| 400 thông tin phiên trộn, ID hoặc dữ liệu sai | `AUTH_MIXED_CREDENTIALS`, `INVALID_COACH_MEAL_ID`, `VALIDATION_FAILED`, `COMMENT_TEXT_ONLY` |
| 401 thiếu hoặc sai phiên app | `SESSION_INVALID` |
| 403 thiếu quyền hoặc cờ tắt | `TRAINER_ACCESS_REQUIRED`, `APP_COACH_MEAL_FEED_DISABLED` |
| 404 đối tượng thiếu hoặc ngoài quyền | `COACH_MEAL_NOT_FOUND`, `MEAL_PHOTO_NOT_FOUND`, `NOTIFICATION_NOT_FOUND`, `COMMENT_TARGET_NOT_FOUND` |
| 409 trùng mã khác dữ liệu | `COACHING_COMMENT_REQUEST_ID_REUSED` |
| 429 quá nhiều yêu cầu | `RATE_LIMITED` |
| 503 tạm dừng | `TODAY_PLATFORM_DISABLED`, `COACHING_COMMENT_WRITES_DISABLED` |

## Trên điện thoại

Mở tab **Bữa ăn khách** trong chế độ HLV. Tài khoản chỉ có quyền này vào thẳng danh sách.
Chọn một dòng để xem chi tiết, chạm ảnh để phóng to. Lọc theo khách từ chi tiết và nhập ngày
theo dạng ngày/tháng/năm. **Xoá bộ lọc** trở về danh sách chung. Cả hai màn hỗ trợ kéo để
làm mới, chờ tải, lỗi và thử lại. Danh sách có trạng thái trống và nút chuyển trang.

Bản nháp nhận xét và mã gửi nằm trong bộ nhớ của màn chi tiết. Khi mạng lỗi, giữ nội dung
để thử lại. Nút gửi khóa ngay khi bấm, lần thử lại cùng nội dung dùng lại mã. Gửi thành công
sẽ xóa nháp và tải lại trao đổi. Khi mất phạm vi truy cập, app ẩn báo cáo, ảnh và luồng
nhận xét. Khi nhận 403, app lấy lại quyền. Kiểm thử giao diện bằng Jest ở 360, 390 và 420 px.
