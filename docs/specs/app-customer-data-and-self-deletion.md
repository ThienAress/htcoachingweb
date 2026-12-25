# Dữ liệu khách trên ứng dụng và tự xoá tài khoản

Phạm vi gồm tổng quan Hôm nay, lịch sử tập luyện, thông báo của người nhận và
tự xoá tài khoản khách trên web và ứng dụng. Xem [cách nối gói hợp đồng](contracts-and-mobile-wiring.md),
[ADR 0005 mục 8](../architecture/adr/0005-per-device-sessions-provider-identities-and-app-bearer-tokens.md)
và [ADR 0007](../architecture/adr/0007-api-v1-namespace-for-shared-web-and-app-contract.md).

## Hợp đồng HTTP

Mọi đường dẫn trong bảng có tiền tố `/api/v1`. Cột giới hạn ghi middleware riêng của thao tác.
Trong môi trường bật giới hạn, `globalLimiter` của `/api` còn áp dụng cho toàn bộ bảng.
Các thao tác Hôm nay, tập luyện và thông báo dùng chung giới hạn theo IP với web khi có.
Hai bước tự xoá có hạn mức riêng theo tài khoản, dùng chung giữa các phiên web và app.
Máy chủ kiểm xác thực và CSRF khi cần trước khi tính lượt. Vượt hạn mức trả 429 `RATE_LIMITED`.
`defineRoute` khai báo chính sách xác thực và đặt mã thao tác trong `req.v1Operation`.
Tên ở cột DTO là schema cho toàn bộ phản hồi thành công trong
[`@htcoaching/contracts`](../../packages/contracts/src/index.ts).

| Phương thức | Đường dẫn | Xác thực | Giới hạn riêng | Dịch vụ | DTO |
| --- | --- | --- | --- | --- | --- |
| GET | `/today/:dateKey` | Bearer | `todayDashboardReadLimiter` | `getTodayDashboard` | `todayResponse` |
| GET | `/today/prompt-eligibility` | Bearer | `todayDashboardReadLimiter` | `getTodayProgressPromptEligibility` | `promptEligibilityResponse` |
| GET | `/me/training` | Bearer | `apiLimiter` | `getCustomerTraining` dùng chung với `GET /api/check-ins/me` | `trainingResponse` |
| GET | `/me/packages` | Bearer | `v1IpLimiter`, `v1ReadLimiter` | `getMyPackages` đọc `Order`, `FitnessSubscription`, `TrainerSubscription` của chính tài khoản | `packagesResponse` |
| GET | `/notifications` | Bearer | — | `listInAppNotifications` | `notificationsResponse` |
| POST | `/notifications/:notificationId/read` | Bearer | `notificationMutationLimiter` | `markNotificationRead` | `notificationReadResponse` |
| POST | `/notifications/read-all` | Bearer | `notificationMutationLimiter` | `markAllNotificationsRead` | `notificationsReadAllResponse` |
| GET | `/notifications/preferences` | Bearer | — | `getNotificationPreference` | `notificationPreferencesResponse` |
| PUT | `/notifications/preferences` | Bearer | `notificationMutationLimiter` | `updateNotificationPreference` | `notificationPreferencesResponse` |
| GET | `/me/profile` | Bearer | `v1IpLimiter`, `v1ReadLimiter` | `readContact` | `contactResponse` |
| PATCH | `/me/profile` | Bearer | `v1IpLimiter`, `v1WriteLimiter` | `changeContact` chỉ ghi tên, số điện thoại, địa chỉ có trong yêu cầu | `contactResponse` |
| PUT | `/me/avatar` | Bearer | `v1IpLimiter`, `v1WriteLimiter`, `avatarUploadLimiter` (10 lượt mỗi giờ) | `replaceAvatar` | `avatarResponse` |
| GET | `/me/deletion-preview` | Cookie hoặc Bearer | `deletionPreviewLimiter` (20 lượt mỗi 15 phút) | `previewAccountDeletion`, `getActiveFitnessPlusSubscription` | `deletionPreviewResponse` |
| DELETE | `/me` | Cookie hoặc Bearer | `selfDeletionLimiter` (5 lượt mỗi giờ) | `deleteOwnAccount`, `deleteAccountData`, `revokeAppleToken` | `deleteAccountResponse` |

Server lấy người dùng và phiên từ xác thực, từ chối trộn hai loại thông tin đăng nhập.
Đường ghi dùng cookie đi qua kiểm tra CSRF có chữ ký gắn với phiên làm mới.
Thiếu xác thực trả 401. Tham số ngày, mã đối tượng, truy vấn hoặc nội dung sai trả 400.
Dữ liệu phản hồi được chiếu theo danh sách trường công khai rồi kiểm bằng schema trước khi gửi.
[OpenAPI](../../packages/contracts/openapi/v1.json) mô tả từng đầu vào và đầu ra.

## Màn hình khách

- **Hôm nay** dùng ngày `YYYY-MM-DD` theo `Asia/Ho_Chi_Minh`. Đường dẫn cố định
  `prompt-eligibility` đứng trước tham số ngày. Ứng dụng kiểm tra quyền xem nguồn,
  trạng thái gói và lỗi từng phần, sau đó hiển thị việc tiếp theo, tiến độ trong ngày,
  lịch và bài tập, dinh dưỡng, nhật ký và thói quen, tiến trình cơ thể theo thứ tự
  [tổng quan web](today-dashboard.md). Chế độ tự quản ẩn mục lịch và bài tập.
  **Dinh dưỡng** mở [Bữa ăn](app-meals-photos-push.md) của ngày đang xem.
  Các thao tác ghi chưa hỗ trợ có nhãn “sắp có trên app”. Trạng thái phần trăm rỗng
  được phân biệt với tiến độ bằng 0.
- **Tập luyện** dùng `limit` từ 1 đến 100, mặc định 100. `total` đếm mọi lượt điểm danh.
  Server lấy các đơn của khách, truy vấn lịch sử qua mã đơn, sắp xếp mới trước theo
  `createdAt` rồi `_id`. Giới hạn chỉ áp dụng cho lịch sử. Danh sách gói gồm tên,
  tổng buổi và số buổi còn lại. Mỗi lượt gồm gói, thời điểm, nhóm cơ, ghi chú khách
  xem được trên `/my-history` và số buổi còn lại sau lượt đó. Ứng dụng chia năm lượt
  mỗi trang, ghi rõ khi chỉ hiển thị các lượt gần nhất. Tên khách lấy từ hồ sơ phiên.
- **Thông báo** dùng `status=all` hoặc `unread`, mặc định tất cả, `page` từ 1,
  `limit` từ 1 đến 50, mặc định 20. Chuông và trang đầu chia sẻ dữ liệu.
  Khi đánh dấu đã đọc, ứng dụng tải lại các trang đang mở và số chưa đọc theo người nhận.
  Mã hợp lệ thuộc người khác trả 404. Mỗi mục chỉ gồm mã công khai, tiêu đề, tên các trường
  còn thiếu, giờ tạo và giờ đọc. Đổi tuỳ chọn gửi `expectedRevision` cùng bốn cờ trong ứng dụng.
  Kênh email chỉ gửi hai cờ bổ sung khi người dùng đủ điều kiện chọn lưu kênh này.
  Xung đột phiên bản trả 409 và ứng dụng tải lại bản hiện tại.
  Màn cài đặt cũng cho biết quyền thông báo trên thiết bị và cho phép khách bật thông báo đẩy.
  Hôm nay và thông báo cùng qua cổng `requireTodayPlatform` của web.

## Mục Tài khoản và ảnh đại diện

Tài khoản chỉ chứa phần cài đặt: ảnh đại diện, thông báo, thiết bị đăng nhập, liên kết Apple, đổi khu vực,
đăng xuất và xoá tài khoản. Ngoài ra có một dòng **Gói của tôi**, cùng nguồn với tab Đơn hàng trên web: gói đang chờ, đang dùng và
đã kết thúc. Khách thấy gói tập và HT Fitness+, khu HLV chỉ thấy gói HLV. Server không trả giá, mã giao dịch hay thông tin liên hệ, app
không có cách mua hoặc gia hạn (ADR 0004). Gói quá hạn mà lịch dọn chưa chạy vẫn báo hết hạn. Số ngày còn lại tính theo ngày Việt Nam. Số buổi còn lại của gói nằm ở **Tập luyện**. HLV xem số check-in ở **Check-in**.
Lối vào thư viện bài tập và công thức của HLV vẫn ở đây vì chế độ HLV chưa có tab khác cho hai mục này.

Chạm ảnh đại diện để chọn từ thư viện hoặc chụp mới. Mọi vai trò đổi được ảnh của chính mình.
App cho cắt ảnh vuông, mã hoá lại rồi gửi `multipart/form-data` với một tệp `photo` tối đa 5 MB.
Máy chủ kiểm nội dung thật của tệp, mã hoá lại để bỏ EXIF, lưu cùng thư mục và cách cắt với web.
Đổi xong, máy chủ dọn ảnh cũ nếu ảnh đó do người dùng tải lên. Ảnh lấy từ Google giữ nguyên.
Tệp sai hoặc quá lớn trả 400 `INVALID_AVATAR`. Chưa có ảnh hoặc không tải được thì app hiện chữ cái đầu của tên.

## Tự xoá trong Tài khoản

Chỉ vai trò `user` được xem trước và tự xoá. Với `trainer` hoặc `admin`, server trả
403 `ACCOUNT_DELETION_NOT_SELF_SERVICE` kèm hướng dẫn liên hệ quản trị viên.
Luồng quản trị `DELETE /api/users/:id` tiếp tục gọi dịch vụ xoá theo quyền quản trị.
Trong app, HLV có dòng **Xóa tài khoản** mở màn hướng dẫn: vì sao cần HT Coaching xóa giúp, điều gì xảy ra, nút soạn sẵn email và nút gọi điện.
App không gửi gì lên server ở màn này. Quản trị viên không có dòng đó. Apple mục 5.1.1(v) đòi app cho tạo tài khoản phải cho bắt đầu xóa ngay trong app;
cách gửi email có thể chưa đủ, cần chủ dự án quyết trước khi nộp App Store.

## Trang công khai cho cửa hàng ứng dụng

Web có hai trang song ngữ, không cần đăng nhập: `/quyen-rieng-tu/` và `/xoa-tai-khoan/` (`client/src/pages/legal/`, chữ trong `locales/*/legal.json`,
email và số điện thoại trong `client/src/config/contact.js` và `mobile/src/links.ts`). App mở trang Quyền riêng tư từ màn đăng nhập, Tài khoản và phần xin đồng ý
của HT Assistant; bản nối API thử thì mở web thử. Đổi nhà cung cấp AI, tra cứu, lưu trữ, thanh toán hay thời hạn giữ dữ liệu thì sửa trang này và câu xin đồng ý trên app lẫn web trong cùng PR,
rồi đổi ngày cập nhật. Nút xóa trên web đưa khách qua đăng nhập và về thẳng `/account?tab=deletion`.

1. Khi khách chọn **Xoá tài khoản**, web và ứng dụng tải bản xem trước riêng của tài khoản.
   Cả hai hiển thị số dư ví, tên và số buổi còn lại của từng đơn đã duyệt, tên và ngày hết hạn
   gói HT Fitness+ đang hoạt động, nhóm dữ liệu bị xoá và nhóm dữ liệu được giữ.
   Tên nhóm giữ lại lấy theo `ACCOUNT_DELETION_RETAINED_COLLECTIONS`.
2. Server xác định `requiresRecentLogin` từ phiên còn hiệu lực của chính người dùng.
   `AuthSession.authenticatedAt` là trường ngày tuỳ chọn, bất biến, ghi khi đăng nhập tương tác
   Google trên web hoặc Google/Apple trên app. Mốc được chấp nhận từ 10 phút trước tới hiện tại.
   Làm mới và chuyển phiên cũ giữ nguyên yêu cầu này. Phiên thiếu mốc cần đăng nhập lại.
   Trường được thêm theo cách tương thích với dữ liệu cũ, không cần cập nhật hàng loạt.
3. Khi có số dư dương, buổi tập còn lại hoặc gói còn hạn, khách chọn **Tôi chấp nhận mất các
   quyền lợi trên**, sau đó xác nhận **Xoá vĩnh viễn**. Web dùng hộp xác nhận và axios hiện có.
   Ứng dụng hiển thị bước xác nhận cuối ngay trong màn này. Khi đang gửi, nút xoá bị khoá.
   Nội dung DELETE chỉ có `confirm: true` và `acknowledgedLosses` kiểu boolean.
4. `deleteOwnAccount` truyền chính khách làm tác nhân và đích cho `deleteAccountData`.
   Trong giao dịch MongoDB, dịch vụ kiểm lại vai trò, phiên, mốc đăng nhập và quyền lợi.
   Phiên quá hạn xác nhận trả 403 `REAUTH_REQUIRED`. Web hướng dẫn đăng xuất và đăng nhập lại.
   App mở đăng nhập ngay tại chỗ, đối chiếu mã tài khoản và vai trò, kết thúc phiên cấp nhầm,
   tải lại bản xem trước và yêu cầu xác nhận lại. Nếu còn quyền lợi và thiếu sự chấp nhận,
   server trả 409 `DELETION_LOSS_NOT_ACKNOWLEDGED`. Hai giao diện tải lại quyền lợi.
5. Trong cùng giao dịch, dịch vụ đọc bản mã thông tin thu hồi Apple nếu có và gọi
   `revokePushDevices` để xoá mọi `PushDevice` của khách. Cả luồng quản trị và tự xoá đều
   dọn ảnh bữa ăn đã gắn và đang chờ. Dịch vụ kiểm tra liên kết F1, quyền sở hữu
   video huấn luyện, xếp việc dọn media, xoá dữ liệu cá nhân, mọi phiên web/app và liên kết
   đăng nhập. Bản ghi `AccountDeletionRecord` và nhật ký `self_delete_account` được ghi cùng
   giao dịch. Liên kết F1 hoặc nguồn video chưa xác minh khiến giao dịch dừng với 409.
6. Sau khi giao dịch thành công, dịch vụ gọi `revokeAppleToken` một lần nếu có bản mã.
   Việc gọi bên ngoài sau giao dịch tránh gọi lại khi MongoDB chạy lại callback. Lỗi thu hồi
   được ghi bằng `safeLog` và nhật ký `apple_revocation_failed` để vận hành rà soát.
   Phiên và liên kết đã bị xoá, nên nhật ký chỉ là dấu vết sự cố, không lưu khoá để tự thử lại.
7. Server trả `{ "success": true, "data": { "deleted": true } }`.
   Với cookie, server xoá cookie truy cập, làm mới và CSRF. Web dọn phiên cục bộ và về trang chủ.
   App dọn hàng đợi, ảnh cục bộ và SecureStore rồi về màn chào. Nếu thiết bị đang khoá, khách có
   thể thử lại bước dọn kho. Lỗi kết nối khi gửi yêu cầu xoá giữ phiên trên máy để kiểm tra lại.
   Dùng lại phiên cũ sau khi xoá trả 401.

## Ranh giới dữ liệu

Mười nhóm được giữ gồm đơn hàng, hợp đồng, yêu cầu nạp tiền, ví, giao dịch ví, giao dịch
ngân hàng, gói HT Fitness+, gói dành cho huấn luyện viên, nhật ký kiểm tra và lịch sử chuyển
huấn luyện viên. Quyền truy cập các quyền lợi chấm dứt khi tài khoản bị xoá.
Xem [chính sách dữ liệu còn lưu](account-deletion-residual-data-retention.md).

Video huấn luyện và ảnh F1 đã liên kết đi qua hàng đợi và quy trình dọn dữ liệu hiện có.
Kết quả xoá tài khoản xác nhận giao dịch cơ sở dữ liệu. Tiến độ xử lý media thuộc các tác vụ nền.
Ảnh bữa ăn và ảnh đại diện Cloudinary do hệ thống tải lên đi qua `AccountDeletionMediaJob`.
Dịch vụ nhận diện ảnh đại diện bằng URL HTTPS trên `res.cloudinary.com`, đúng tài khoản Cloudinary,
kiểu `image/upload` và thư mục `htcoaching/avatars` theo môi trường. Tác vụ nền kiểm tra lại
thư mục và loại tài sản trước khi xoá. Ảnh Google và URL ngoài phạm vi được bỏ qua.
Việc xác minh toàn bộ phiên bản sao lưu của nhà cung cấp vẫn cần theo dõi riêng.
