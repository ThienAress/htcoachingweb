# Bữa ăn, ảnh riêng tư và thông báo đẩy

Khách mở **Dinh dưỡng** từ **Hôm nay** để ghi bữa, xem tổng dinh dưỡng, nộp báo cáo và trao đổi với
huấn luyện viên (HLV). Màn hình dùng ngày Việt Nam (`Asia/Ho_Chi_Minh`). Khách có thể tiếp tục gửi
bữa đã lưu trên máy sau khi mất mạng. Trên web, khách và HLV có quyền xem ảnh từ nhật ký.
[Phạm vi ứng dụng](../architecture/adr/0004-mobile-app-with-react-native-and-expo.md) ·
[Hợp đồng và cách nối ứng dụng](contracts-and-mobile-wiring.md)

## Hợp đồng HTTP

Các thao tác v1 đi qua `defineRoute` và dùng phiên Bearer của ứng dụng. Máy chủ lấy chủ sở hữu và
phiên từ xác thực. Cookie đơn thuần bị từ chối trên các đường Bearer. Đường cuối bảng dùng router
nhật ký web và cookie hiện có. Dấu — chỉ thao tác dùng giới hạn chung của API khi bật giới hạn.
Cột cuối là tên schema kiểm phản hồi thành công gồm `success` và `data`. Đầu vào, tham số phân trang
và mã thao tác v1 có trong [OpenAPI](../../packages/contracts/openapi/v1.json).

| Phương thức | Đường dẫn | Xác thực | Giới hạn riêng | Dịch vụ và nguồn dữ liệu dùng chung | DTO |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/v1/daily-journals/:dateKey/nutrition` | Bearer | — | `customerMealDay`, `assertCustomerJournalRead`, `getOwnedSavedMealPlan` | `mealDayResponse` |
| PUT | `/api/v1/daily-journals/:dateKey/meals/:entryId` | Bearer | `dailyJournalMutationLimiter` | `upsertDailyMeal`, `saveDailyJournal` | `mealDayResponse` |
| PUT | `/api/v1/daily-journals/:dateKey/nutrition/assignment` | Bearer | `dailyJournalMutationLimiter` | `saveDailyJournal` | `mealDayResponse` |
| POST | `/api/v1/daily-journals/:dateKey/nutrition/submit` | Bearer | `dailyJournalMutationLimiter` | `submitDailyJournalNutrition` | `mealDayResponse` |
| GET | `/api/v1/saved-meal-plans` | Bearer | — | `customerPlans`, `listOwnedSavedMealPlans` | `mealPlanListResponse` |
| GET | `/api/v1/foods` | Bearer | — | `customerFoods` với `Food` | `mealFoodsResponse` |
| GET | `/api/v1/recipes` | Bearer | — | `customerRecipes` với `Recipe.isPublished` | `mealRecipesResponse` |
| GET | `/api/v1/coaching-comments/:targetType/:targetId` | Bearer | — | `listCoachingComments` | `commentThreadResponse` |
| POST | `/api/v1/coaching-comments` | Bearer | `coachingCommentMutationLimiter` | `createCoachingComment` | `commentResponse` |
| PATCH | `/api/v1/coaching-comments/:commentId` | Bearer | `coachingCommentMutationLimiter` | `editCoachingComment` | `commentResponse` |
| DELETE | `/api/v1/coaching-comments/:commentId` | Bearer | `coachingCommentMutationLimiter` | `removeCoachingComment` | `commentResponse` |
| POST | `/api/v1/meal-photos` | Bearer | `mealPhotoUploadLimiter` | `uploadMealPhoto`, `assertCustomerJournalRead` | `mealPhotoResponse` |
| GET | `/api/v1/meal-photos/:photoId/url` | Bearer | — | `getMealPhotoUrl` | `mealPhotoUrlResponse` |
| PUT | `/api/v1/push-devices/current` | Bearer | `pushDeviceMutationLimiter` | `registerPushDevice` | `pushDeviceResponse` |
| DELETE | `/api/v1/push-devices/current` | Bearer | `pushDeviceMutationLimiter` | `revokePushDevices` | `pushDeviceResponse` |
| GET | `/api/daily-journals/meal-photos/:photoId/url` | Cookie | — | `getMealPhotoUrl`, `assertTrainerJournalRead` | `mealPhotoUrlResponse` |

Bữa ăn và nhận xét dùng cùng bộ giới hạn ghi theo IP với web. Tải ảnh giới hạn 30 lần mỗi giờ
theo tài khoản. Hai thao tác thiết bị dùng chung 60 lượt mỗi 15 phút theo tài khoản. Vượt hạn mức
trả 429 `RATE_LIMITED`. Lỗi xác thực trả 401, dữ liệu sai trả 400 và đối tượng của khách khác trả 404.
Các DTO công khai chỉ đưa ra trường phục vụ giao diện. Khoá lưu trữ, địa chỉ email, mã thiết bị
và trường nội bộ của MongoDB nằm ngoài DTO.

## Ghi bữa và nộp dinh dưỡng

- `mealDayResponse` chứa ngày, chế độ quản lý, mã nhật ký, phiên bản (`revision`), quyền sửa, thực đơn
  được áp dụng, danh sách bữa, tổng dinh dưỡng và thời điểm nộp. Danh sách thực đơn thuộc khách.
  Có thể tìm thực phẩm và công thức công khai bằng `search`. Các danh sách hỗ trợ `page` và `limit`.
- Mỗi bữa có `entryId` UUID do thiết bị tạo. Khoá đồng bộ gồm khách, ngày và `entryId`. Lệnh PUT
  đọc nhật ký trong giao dịch, so sánh nội dung đã chuẩn hoá và cập nhật riêng mục đó. Gửi lại
  cùng nội dung trả trạng thái hiện tại, kể cả sau khi nộp, giữ nguyên `editCount` và `revision`.
  Cập nhật kiểm phiên bản trong điều kiện ghi. Nếu hai máy cùng tạo ngày, chỉ mục duy nhất theo
  khách và ngày cùng bước đọc lại sau xung đột ngăn tạo thêm bữa trùng.
- Mỗi ngày tối đa 10 bữa. Theo thực đơn (`follow_plan`) có các trạng thái đã ăn (`eaten`),
  thay đổi (`changed`) hoặc bỏ qua (`skipped`). Khách chỉnh định lượng tối đa tám thực phẩm.
  Chọn công thức (`recipe`) và ghi tay (`manual`) dùng trạng thái đã ăn. Máy chủ tính `actualTotals`
  theo luật của web và bỏ qua giá trị do ứng dụng gửi. Theo [quy tắc ghi nhanh của web](today-dashboard.md),
  thay đổi tên hoặc mô tả của bữa nhập tay dùng một lượt sửa duy nhất. Máy chủ quản lý
  `editCount`. Đổi trạng thái, định lượng bữa theo thực đơn hoặc thay ảnh giữ nguyên bộ đếm này.
  Hết lượt sửa trả 409 `MEAL_EDIT_LIMIT_REACHED`. Ngày đã khoá trả 409 `DAY_LOCKED`.
- Áp dụng hoặc bỏ thực đơn và nộp dinh dưỡng dùng `expectedRevision` và `requestId` UUID v4.
  Khách ghi được hôm nay và bảy ngày trước đó nếu cờ tính năng, chế độ quản lý và trạng thái nộp cho phép.
  Khách tự quản chỉ cập nhật nhật ký. Khách có HLV nộp dinh dưỡng qua luồng dùng chung với web.
  Web chưa hỗ trợ xoá riêng một bữa đã lưu. Phạm vi v1 đi theo cùng quy tắc.
- Nhận xét hiển thị dưới ngày của khách. Dịch vụ kiểm quyền khách với bốn loại mục tiêu
  `daily_journal`, `coaching_day`, `weekly_checkin` và `workout_plan`. Mỗi lệnh ghi có `requestId`.
  Khách sửa hoặc xoá nhận xét của chính mình bằng `editKey` của bản đang hiển thị. Dịch vụ
  đối chiếu khoá với phiên bản nội bộ và kiểm tra lệnh cũ khi gửi lại sau khi mất phản hồi.
  Bản đã thay đổi trả 409 `STALE_COMMENT_REVISION`.

## Vòng đời ảnh

1. Khách chọn ảnh bằng bộ chọn hệ thống hoặc mở máy ảnh. Ứng dụng mã hoá lại thành JPEG chất lượng
   0,7 và thu cạnh dài về tối đa 1.600 px. Mỗi ảnh mới có `clientKey` UUID riêng, dùng làm
   `Idempotency-Key`. Yêu cầu multipart có duy nhất trường tệp `photo`, tối đa 5 MB.
2. Máy chủ kiểm chữ ký đầu tệp JPEG, PNG, WebP hoặc HEIC và yêu cầu `sharp` giải mã được.
   Máy chủ xoay ảnh theo hướng gốc, giới hạn cạnh dài 1.600 px, xuất JPEG chất lượng 80 và bỏ
   siêu dữ liệu, kể cả EXIF và GPS. Sai tệp trả `INVALID_MEAL_PHOTO`, sai hoặc thiếu khoá trả
   `INVALID_IDEMPOTENCY_KEY`.
3. Chỉ mục duy nhất `MealPhoto(userId, clientKey)` giữ chỗ trước khi tải lên. Cloudinary nhận
   ảnh kiểu `authenticated` trong `htcoaching/meal-photos-private` qua `resolveCloudinaryFolder`,
   với mã ngẫu nhiên. Sau khi có `readyAt`, các lần gửi lại cùng khoá trả cùng `photoId`.
   Lượt song song có thể đợi hoặc nhận `MEAL_PHOTO_BUSY` để thử lại. Khi thử lại sau năm phút,
   phần giữ chỗ chưa hoàn tất được xếp dọn trước khi tạo lại.
4. Mỗi bữa có tối đa một `photoId` tuỳ chọn, được giữ trong phiên bản nhật ký. Có thể bổ sung trường
   cho nhiều ảnh về sau. PUT bỏ qua trường này để giữ ảnh, gửi `null` để gỡ. Trong cùng giao dịch,
   `syncMealPhotos` chỉ nhận ảnh đã sẵn sàng của chủ nhật ký, đang chờ (`pending`) hoặc đã gắn
   (`attached`) đúng ngày và bữa. Ảnh đã dùng cho bữa khác trả 409 `MEAL_PHOTO_IN_USE`.
5. Khi thay, gỡ ảnh hoặc loại bữa khỏi dữ liệu ngày, máy chủ xoá bản ghi ảnh cũ và tạo
   `AccountDeletionMediaJob` trong cùng giao dịch. Sau khi ghi thành công, máy chủ yêu cầu dọn
   ảnh và thử lại theo lịch nếu Cloudinary lỗi. Tác vụ `account_deletion_media` chạy mặc định
   mỗi năm phút, dọn tối đa 100 ảnh chờ quá 24 giờ mỗi lượt trước khi xử lý hàng đợi.
   [Xoá tài khoản](app-customer-data-and-self-deletion.md) dọn cả ảnh chờ và ảnh đã gắn.
   Việc dọn ảnh đang tải đợi qua thời hạn tải lên để tránh bỏ sót tệp.

### Quyền xem

Ứng dụng chỉ cấp liên kết cho chủ ảnh. Router web đặt đường ảnh trước `/:dateKey`.
Chủ ảnh xem được ảnh đã sẵn sàng. Với người khác, máy chủ kiểm ảnh vẫn gắn đúng bữa trong nhật ký
và dùng `assertTrainerJournalRead` để xét HLV đang phụ trách (Effective Coach) tại thời điểm xin
liên kết. Quản trị viên được xem theo quyền đọc nhật ký hiện có, có bản ghi kiểm tra
`read_daily_journal`. Người ngoài phạm vi và HLV cũ nhận 404.

Cả hai đường trả liên kết ký hạn 300 giây với `Cache-Control: private, no-store`. Ứng dụng chỉ
giữ liên kết và ảnh từ xa trong bộ nhớ. Web dùng axios lấy ảnh thu nhỏ ở lịch sử ghi nhanh,
bữa theo thực đơn và báo cáo dinh dưỡng của HLV. Hộp thoại cho xem lớn. Khi liên kết hết hạn,
giao diện xin lại, phân biệt ảnh đã xoá với lỗi tải có thể thử lại.

## Hàng đợi trên thiết bị

SQLite `meals.db` có bảng `meal_queue`. Mỗi hàng chứa `id` khoá chính, `ownerUserId`, `dateKey`,
`kind` và `payload` JSON. Với bữa (`meal`), `id` là `entryId`. Với lệnh nộp (`submit`), `id` là
`requestId`. Chỉ mục riêng giới hạn một lệnh nộp cho mỗi chủ và ngày. Dữ liệu hàng gồm trạng thái,
số lần thử, thời điểm thử tiếp và nội dung cần gửi. Tệp JPEG chờ gửi nằm trong thư mục tài liệu
`pending-meals` với tên theo `clientKey`. Ứng dụng chép ảnh trước khi ghi hàng và dọn tệp mất
liên kết khi mở lại.

1. Khi đã xác thực, ứng dụng kết nối hàng đợi với chủ phiên. Bữa đang chờ hiển thị ngay
   với nhãn **Đang chờ gửi** hoặc **Đang gửi**. Các lần đánh thức dùng chung một lượt xử lý.
   Sau khi khởi động lại, hàng đang gửi quay về trạng thái chờ và dùng lại các mã đã lưu.
2. Nếu có ảnh mới, tải ảnh trước, lưu `uploadedId` vào SQLite rồi PUT bữa. Máy chủ phải trả đúng
   ngày, mã bữa và mã ảnh yêu cầu thì ứng dụng mới xoá hàng, dọn tệp và hiển thị **Đã gửi**.
   Mất phản hồi ở bất kỳ bước nào vẫn dùng lại mã cũ. Khi ảnh chờ đã hết hạn, lỗi
   `MEAL_PHOTO_NOT_FOUND` cho phép thử tải lại từ tệp trên máy.
3. Lệnh nộp chờ tất cả bữa cùng ngày, kể cả bữa lỗi. Ứng dụng đọc ngày, ghi phiên bản trước POST
   và dùng lại phiên bản khi thử lại. Nếu ngày đã nộp, ứng dụng xác nhận luôn. Xung đột
   `STALE_REVISION` yêu cầu tải lại ngày khi khách thử lại. Bỏ bữa trong hàng đợi cũng huỷ
   lệnh nộp cùng ngày trong một thao tác SQLite.
4. Mở lại ứng dụng hoặc có mạng trở lại sẽ kích hoạt đồng bộ. Lỗi tạm thời dùng thời gian đợi
   tăng theo luỹ thừa hai với độ trễ ngẫu nhiên. Sau sáu lần thất bại, hiển thị
   **Chưa gửi được, thử lại**. Lỗi dữ liệu, quyền hoặc xung đột dừng tự gửi, hiện lý do và
   cho phép sửa bữa, thử lại hoặc bỏ. Lỗi 401 chờ làm mới phiên hoặc đăng nhập lại cùng tài khoản.
5. Khi phiên thay đổi, ứng dụng bỏ kết quả đến muộn của phiên cũ. Chỉ chủ hàng được gửi.
   Đăng xuất, xoá tài khoản hoặc đăng nhập tài khoản khác dọn hàng và ảnh cũ. Mục tiêu kiểm thử
   là không mất và không trùng bữa trong các ca ngắt mạng, đóng ứng dụng và gửi đồng thời.

## Thông báo đẩy

Ứng dụng hỏi quyền khi khách chọn bật trong cài đặt thông báo. Màn này hiện trạng thái quyền
hệ điều hành và nút mở cài đặt thiết bị. Sau đăng nhập, khi có mạng lại hoặc khi trở về ứng dụng,
thiết bị đã được cấp quyền có thể đăng ký. Thiếu `projectId` EAS thì ứng dụng bỏ qua đăng ký
và chỉ ghi lý do ở bản phát triển. Khi khách rút quyền, ứng dụng yêu cầu huỷ đăng ký.

- PUT kiểm định dạng `expoPushToken` và đối chiếu `platform` với phiên iOS hoặc Android. Mỗi
  `PushDevice` gắn một phiên còn hiệu lực. Mã nhận thông báo và mã phiên đều có chỉ mục duy nhất.
  Đăng ký lại thay mã cũ của phiên hoặc chuyển mã sang tài khoản hiện tại trong giao dịch.
  DELETE chỉ thu hồi thiết bị của phiên hiện tại.
- Trước khi đăng xuất hoặc tự xoá, ứng dụng dừng hàng đợi và thử huỷ đăng ký. Máy chủ thu hồi
  thiết bị khi kết thúc phiên, kể cả thu hồi phiên khác từ web hoặc app. Xoá tài khoản gọi
  `revokePushDevices` cho toàn bộ tài khoản trong giao dịch. Khi gửi, máy chủ lọc lại phiên
  còn hoạt động và thiết bị đang bật của đúng người nhận.
- `createInAppNotification` áp dụng quy tắc tự thông báo, chống trùng và tuỳ chọn hiện có.
  Khi đã có tuỳ chọn, cần bật `inAppEnabled` và nhóm tương ứng (`comments`, `journal`, `weekly`).
  Chỉ thông báo vừa tạo mới phát sinh lượt gửi. `withNotificationTransaction` chỉ gửi sau
  khi giao dịch thành công, bỏ danh sách của lần chạy bị huỷ. Nhận xét HLV dùng loại
  `coaching_comment_created` hiện có.
- Máy chủ dùng `fetch` tới Expo theo lô tối đa 100 tin, có thể bật xác thực qua
  `EXPO_ACCESS_TOKEN`. Tiêu đề **HT Coaching**, nội dung **Bạn có thông báo mới**.
  `data` chỉ có `notificationId` và `route`. Bấm nhận xét của HLV trên nhật ký ngày mở
  `/meals?dateKey=YYYY-MM-DD`. Các đích khác hoặc ngày sai mở `/notifications`.
  Nội dung nhận xét, dữ liệu sức khoẻ và liên kết ảnh nằm ngoài thông báo đẩy.
- Phản hồi tức thời (`ticket`) có lỗi `DeviceNotRegistered` tắt đúng lần đăng ký đã gửi,
  kể cả khi mã vừa chuyển sang phiên khác trong lúc chờ phản hồi. Lỗi mạng hoặc Expo được
  ghi bằng `safeLog` với số lượng, không ghi mã thiết bị hay nội dung. Thông báo trong ứng dụng
  vẫn dùng được khi gửi đẩy thất bại. Gửi đẩy sau giao dịch hiện phụ thuộc tiến trình đang chạy.

## Trước khi phát hành

- Gắn `projectId` EAS và cấu hình APNs cho iOS, FCM cho Android theo từng môi trường.
- Kiểm tra bản dựng trên thiết bị thật với quyền cho phép và từ chối, đổi tài khoản, thu hồi phiên,
  chạm thông báo khi mở và khi đóng ứng dụng, chụp ảnh, mất mạng và mở lại giữa lượt gửi.
- Bổ sung đối soát biên nhận giao cuối (`receipts`) của Expo để xử lý lỗi giao sau khi nhận ticket.
