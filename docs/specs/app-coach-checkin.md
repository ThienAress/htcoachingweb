# Check-in của HLV và quản trị viên trên app

Phase 4A đưa việc ghi nhận buổi tập vào ứng dụng HT Coaching. Web và app cùng ghi vào
`Checkin` và `Order` trong giai đoạn chuyển tiếp. Quyết định về phạm vi, phiên và API nằm trong
[ADR 0004](../architecture/adr/0004-mobile-app-with-react-native-and-expo.md),
[ADR 0005](../architecture/adr/0005-per-device-sessions-provider-identities-and-app-bearer-tokens.md)
và [ADR 0007](../architecture/adr/0007-api-v1-namespace-for-shared-web-and-app-contract.md).

## Bật thử và tắt khẩn

Máy chủ đọc hai biến cấu hình khi xét quyền. Mặc định check-in trên app tắt.

| `APP_CHECKIN_ENABLED` | `APP_CHECKIN_TRAINER_IDS` | Người được ghi nhận buổi tập trên app |
| --- | --- | --- |
| Bỏ trống hoặc `false` | Bất kỳ | Không ai |
| `true` | Bỏ trống | Quản trị viên |
| `true` | Danh sách ID người dùng phân cách bằng dấu phẩy | Quản trị viên và các HLV trong danh sách còn quyền |
| `true` | `*` | Quản trị viên và mọi HLV còn quyền |

1. Đưa máy chủ có đủ bảy thao tác v1 vào sử dụng trước bản app mới. App gọi API quyền ngay sau khi lấy hồ sơ.
2. Để bật cho từng HLV, đặt `APP_CHECKIN_ENABLED=true` và điền ID tài khoản `User` vào
   `APP_CHECKIN_TRAINER_IDS`. Mỗi ID gồm 24 chữ số thập lục phân. Dùng dấu phẩy giữa hai ID.
   Thẻ đăng ký, mã gói tập và email không phải ID tài khoản.
3. Kiểm tra cấu hình bằng `productionReadiness` và nạp lại cấu hình trên mọi tiến trình API.
   Kiểm tra `checkinEnabled` của người trong đợt thử, một HLV ngoài đợt và một khách.
   Xóa một ID khỏi danh sách để dừng riêng HLV đó.
4. **Tắt khẩn** bằng `APP_CHECKIN_ENABLED=false`, nạp lại cấu hình trên toàn bộ tiến trình.
   Kiểm tra `checkinEnabled: false` và lỗi `APP_CHECKIN_DISABLED` khi HLV gọi bộ chọn gói.
   Hướng dẫn HLV dùng web, kiểm tra lịch sử trước khi ghi lại buổi vừa gửi dở.

Chỉ giá trị `true` sau khi bỏ khoảng trắng và chuyển về chữ thường mới bật tính năng.
Danh sách sai định dạng, có phần tử rỗng hoặc ghép `*` với ID làm tắt quyền trên app cho cả quản trị viên.
`productionReadiness` báo `APP_CHECKIN_TRAINER_IDS_INVALID` khi danh sách sai.
Thay cờ không cần di chuyển dữ liệu. Các giao dịch đã hoàn tất vẫn có hiệu lực.

## Quyền và vùng dữ liệu

`protectBearer` đối chiếu phiên, tải lại người dùng từ DB và lấy vai trò ở mỗi yêu cầu.
`resolveTrainerAccess` dùng chung với `requireTrainerAccess` trên web. Vai trò `trainer`, `admin`
và người có `TrainerSubscription` với `isActive: true`, `endDate > now` đều có quyền HLV.
Cờ chỉ cho phép sử dụng quyền sẵn có qua app.

| Tài khoản | Khu vực khi đăng nhập | Bộ chọn gói | Lịch sử và sửa | Xóa |
| --- | --- | --- | --- | --- |
| Khách | Bốn tab Khách | Không | Chỉ xem lịch tập của mình ở khu Khách | Không |
| HLV | HLV | Gói có `trainerId` của mình | Gói có `trainerId` của mình | Không |
| Khách có đăng ký HLV còn hiệu lực | HLV, chuyển qua lại với Khách ở Tài khoản | Như HLV | Như HLV | Không |
| Quản trị viên | HLV | Theo phân công như web | Toàn bộ | Toàn bộ, cần xác thực gần đây |

Bộ chọn của quản trị viên dùng `effectiveCoachOrderFilter` như `getCheckinOrderOptions` trên web.
Quản trị viên thấy gói giao cho chính mình. Chỉ quản trị viên là HLV chính mặc định thấy thêm gói cũ
chưa giao HLV. Quyền tạo của quản trị viên ở service chung áp dụng cho mọi gói đủ điều kiện.
Phạm vi bộ chọn hẹp hơn phạm vi lịch sử theo quyết định của chủ dự án. Khi chuyển HLV,
máy chủ xét lại chủ gói cả khi đọc lịch sử, sửa và trả kết quả cho lần gửi lặp.

## Hợp đồng v1

Ghép các đường dẫn dưới đây với `/api/v1`. Mọi route khai báo qua `defineRoute` với `auth: "bearer"`.
Dữ liệu thành công nằm trong `{ success: true, data }`. Các tên schema trong bảng trỏ đến
[contracts](../../packages/contracts/src/checkins.ts), [xác thực](../../packages/contracts/src/auth.ts)
và [OpenAPI v1](../../packages/contracts/openapi/v1.json).

| Phương thức và đường dẫn | Xác thực và giới hạn | Service | Đầu vào → DTO trả về | Lỗi riêng |
| --- | --- | --- | --- | --- |
| `GET /coach-capabilities` | Bearer, `apiLimiter` | `resolveTrainerAccess`, `isAppCheckinEnabled` | `coachCapabilitiesResponse` | Khách thường nhận 200, `coachMode: false` |
| `GET /orders/checkin-options` | Bearer HLV, `apiLimiter` | `listCheckinOrders` | `checkinOptionsQuery` → `checkinOptionsResponse` | `VALIDATION_FAILED` |
| `POST /check-ins` | Bearer HLV, `apiLimiter` | `recordCheckin` | `checkinCreateRequest` → `checkinCreateResponse` | `CHECKIN_ORDER_UNAVAILABLE`, `CHECKIN_ORDER_FORBIDDEN`, `CHECKIN_TIME_INVALID` |
| `GET /check-ins` | Bearer HLV, `apiLimiter` | `listCheckins` | `checkinHistoryQuery` → `checkinHistoryResponse` | `VALIDATION_FAILED` |
| `PUT /check-ins/{id}` | Bearer HLV, `apiLimiter` | `editCheckin` | `checkinParams`, `checkinUpdateRequest` → `checkinUpdateResponse` | `CHECKIN_EDIT_FORBIDDEN`, `TRAINING_CHECKIN_NOT_FOUND`, `CHECKIN_TIME_INVALID` |
| `DELETE /check-ins/{id}` | Bearer admin, `apiLimiter` | `removeCheckin` | `checkinParams` → `checkinDeleteResponse` | `FORBIDDEN`, `REAUTH_REQUIRED`, `TRAINING_CHECKIN_NOT_FOUND`, `CHECKIN_REFUND_UNAVAILABLE` |
| `POST /auth/reauthentications` | Bearer admin, `authLimiter` | `createProviderIdVerifier`, `resolveReauthenticationUser`, `replaceAdminSession` | `reauthenticationRequest` → `authResponse` | `FORBIDDEN`, `APPLE_SIGN_IN_DISABLED`, `REAUTH_INVALID`, `REAUTH_ACCOUNT_MISMATCH` |

- `apiLimiter` áp dụng 50 yêu cầu trong 15 phút. Tiền tố `/api/v1/auth` dùng chung `authLimiter`
  với giới hạn 5 lần thất bại trong 15 phút. Khi chạm giới hạn, v1 trả 429 `RATE_LIMITED`.
- Thiếu Bearer, chỉ có cookie, access hết hạn hoặc phiên đã thu hồi trả 401 `SESSION_INVALID`.
  Gửi kèm cookie xác thực và Bearer trả 400 `AUTH_MIXED_CREDENTIALS`. Web tiếp tục dùng cookie và CSRF.
- Năm thao tác gói và buổi tập đòi quyền HLV. Thiếu quyền trả 403 `TRAINER_ACCESS_REQUIRED`.
  Nếu đã có quyền nhưng cờ tắt, máy chủ trả 403 `APP_CHECKIN_DISABLED` và hướng dẫn dùng web.
  Xác thực lại cũng kiểm tra quyền quản trị và cờ. Các lỗi về quyền và xác thực lại trong bảng trả 403.
- Dữ liệu sai trả 400 `VALIDATION_FAILED` hoặc `CHECKIN_ID_INVALID` nếu sai mã buổi trong đường dẫn.
  Gói chưa duyệt, hết buổi hoặc thời gian không hợp lệ trả 400. Buổi không tồn tại trả 404.
  Lỗi nghiệp vụ qua `sendApiError`. App hiển thị thông báo tiếng Việt.
- Quyền gồm `coachMode`, `customerMode`, `checkinEnabled` và `canDelete`. Hai trường đầu chỉ khu vực
  tài khoản có quyền vào. `canDelete` cho biết vai trò quản trị, còn thao tác phải qua cờ và kiểm tra thời gian.
- Bộ chọn tìm theo tên hoặc email, `search` tối đa 50 ký tự, mặc định 30 gói và tối đa 50.
  Chỉ lấy gói `approved` còn buổi. Mỗi gói gồm `id`, `name`, `package`, `sessions` và
  `checkedInTodayAt` nếu đã có lần ghi nhận trong ngày Việt Nam. Mốc giờ lấy theo gói, sau khi lọc quyền.
- Mỗi buổi trả `id`, `name`, `package`, `time`, `muscle`, `note`, `remainingSessions`.
  Số buổi còn lại là ảnh chụp tại lần ghi. DTO gói và buổi không chứa email, điện thoại, `_id`, `__v`
  hoặc mã yêu cầu. Lịch sử lọc tên, nhận cặp `month` và `year`, `page` từ 1, `limit` từ 1 đến 100
  (mặc định 10). Kết quả gồm `items` mới nhất trước và `pagination` với `page`, `limit`, `total`, `totalPages`.

## Ghi, sửa và hoàn buổi

Web và app gọi [service ghi](../../server/src/services/checkin.service.js) và
[service đọc](../../server/src/services/checkinQueries.service.js) chung. Web giữ cấu trúc phản hồi cũ.

- Tạo bằng `orderId`, `clientRequestId` UUID v4, `muscle` và tùy chọn `time`, `note`.
  Giao dịch MongoDB cập nhật gói bằng `$inc` có điều kiện còn buổi và lưu check-in.
  Khi bật nền tảng Hôm nay, buổi cuối đặt `sessionsExhaustedAt` và đồng bộ thời hạn lưu nhật ký.
  Chỉ sau khi ghi mới thành công mới gửi email `checkin_recorded` theo lựa chọn của khách.
  Lỗi gửi thư không hủy buổi đã lưu. Khách không nhận thông báo trong app cho thao tác này.
- Khóa duy nhất `(orderId, clientRequestId)` dùng chung hai kênh. Lần đầu trả 201 với
  `{ checkin, idempotentReplay: false }`. Gửi lại cùng khóa trả 200, `idempotentReplay: true` và
  buổi đã lưu. Không trừ thêm buổi hay gửi lại email. Hai khóa khác nhau vẫn phải qua điều kiện còn buổi.
- Sửa ít nhất một trong ba trường `time`, `muscle`, `note`. Thời gian theo ISO có múi giờ,
  nhóm cơ có nội dung và tối đa 200 ký tự, ghi chú tối đa 2.000 ký tự. Sửa giữ nguyên gói và số buổi.
- Xóa trong giao dịch và cộng đúng một buổi khi số buổi còn lại nhỏ hơn tổng số buổi.
  App yêu cầu hoàn thành công, trả `{ refundedSessions: 1 }`. Nếu gói không thể nhận lại buổi,
  toàn bộ giao dịch hoàn tác với 409 `CHECKIN_REFUND_UNAVAILABLE` để tránh mất bản ghi.
  Đây là điều kiện bổ sung của app. Khi bật nền tảng Hôm nay, máy chủ xóa mốc hết buổi và tính lại hạn lưu.
- Sau khi giao dịch xóa thành công, service chung tăng bộ đếm `checkin.deleted` và ghi sự kiện bảo mật
  cùng tên với `actorId`, `checkinId`, `orderId` và `platform` (`web` hoặc `app` do controller xác định).
  Lần xóa thất bại hoặc giao dịch bị hoàn tác không tạo sự kiện và không tăng bộ đếm.

## Xác thực lại và thời hạn phiên

Máy chủ đối chiếu `auth_time` trong access đã xác minh chữ ký với `session.createdAt` theo giây.
Xóa được khi tuổi xác thực từ 0 đến 300.000 ms, kể cả đúng 5 phút. Làm mới access giữ nguyên mốc này.
Quá hạn trả 403 `REAUTH_REQUIRED` để app mời đăng nhập tương tác, tránh tự xoay refresh vì lỗi 401.

1. Khi nhận `REAUTH_REQUIRED`, app dùng Bearer gọi `GET /api/v1/auth/sessions` trước khi mở Google
   hoặc Apple. App lấy `id` của phiên duy nhất có `current: true` làm `sid`. Nếu không xác định được
   đúng một phiên, app dừng xác thực. App tính `N = base64url(SHA-256("reauth:" + sid))` trên chuỗi
   UTF-8, bỏ dấu đệm `=`. Google nhận `N`, app gửi `provider`, `idToken`, `nonce: N`. Với Apple trên iOS,
   app chuyển `SHA-256(N)` dạng hex chữ thường cho SDK và gửi `provider`, `identityToken`, `rawNonce: N`.
2. Máy chủ tự tính `N` từ phiên đã được `protectBearer` xác minh. Máy chủ so sánh timing-safe trường
   nonce trong yêu cầu với `N` và claim nonce đã ký với giá trị tương ứng của Google hoặc Apple.
   Bằng chứng chỉ có hiệu lực cho phiên đó, kể cả khi cùng quản trị viên có nhiều phiên.
   Máy chủ kiểm chữ ký, nhà phát hành, đối tượng nhận và hạn. `iat` phải sau `auth_time` và nằm trong
   khoảng từ `now - 120` đến `now + MAX_CLOCK_SKEW` (60 giây), kể cả hai biên. Google cần email
   đã xác minh. Định danh nhà cung cấp phải thuộc đúng người đang đăng nhập. Liên kết Google đang chờ
   phải qua đối chiếu email như đăng nhập.
3. Trong cùng giao dịch, máy chủ thu hồi phiên cũ cùng liên kết push, kiểm lại danh tính và
   quyền quản trị, cấp một phiên mới cùng nền tảng và nhãn thiết bị. Nếu thất bại, giao dịch hoàn tác.
   Thay thế một đổi một giữ giới hạn thiết bị và tận dụng `createdAt` của phiên mới làm mốc xác thực,
   tránh thêm trường vào DB. Access và refresh của phiên cũ hết hiệu lực.
4. App kiểm tra lại chủ tài khoản, lưu refresh vào SecureStore rồi gửi lại yêu cầu xóa đúng buổi đã xác nhận.
   Hủy đăng nhập hoặc chọn sai tài khoản giữ nguyên buổi. Nếu kết quả thay phiên về sau khi đã thoát
   hoặc lưu thất bại, app yêu cầu thu hồi phiên vừa cấp.

Mỗi lần từ chối với `REAUTH_INVALID` hoặc `REAUTH_ACCOUNT_MISMATCH` tăng bộ đếm `auth.reauth_rejected`.
Sự kiện bảo mật cùng tên chỉ ghi `provider` và `reason` là mã lỗi tương ứng.

| Người dùng | Hết hạn khi không tương tác | Trần tính từ ngày tạo phiên |
| --- | ---: | ---: |
| Khách thường | 30 ngày | 90 ngày |
| HLV, kể cả người có đăng ký HLV đang hoạt động | 14 ngày | 30 ngày |
| Quản trị viên | 7 ngày | 14 ngày |

Theo khái niệm Trainer trong [CONTEXT](../../CONTEXT.md), quyền HLV qua đăng ký cũng áp dụng
thời hạn HLV. Máy chủ xét lại khi tạo hoặc xoay phiên app, độc lập với cờ và tab đang mở.
Access tối đa 15 phút và bị chặn bởi các hạn của phiên. Chạy nền không kéo dài hạn chờ.
Khi khách có thêm quyền HLV, lần xoay kế tiếp áp trần từ lúc tạo và kiểm tra thời gian đã chờ
từ lần tương tác. Hết đăng ký không kéo dài trần tuyệt đối đã thu hẹp.

## Rủi ro đã biết

Nếu phản hồi thay phiên bị mất sau khi máy chủ đã hoàn tất giao dịch, phiên cũ đã bị thu hồi
và quản trị viên phải đăng nhập lại. Phiên mới mồ côi chiếm một chỗ trong giới hạn thiết bị
đến khi hết hạn do không tương tác (7 ngày với quản trị viên).

## Màn hình và trạng thái

- Sau `/me`, `AuthGate` tải quyền, cho thử lại hoặc đăng xuất nếu lỗi. HLV và quản trị viên đã bật
  vào ba tab Check-in, Lịch sử, Tài khoản. Khi tắt, app hiện “Tài khoản này làm việc trên web”
  kèm “Check-in trên app chưa bật cho tài khoản của bạn”. Người có cả hai quyền vẫn chuyển được sang Khách.
  App kiểm tra lại quyền HLV khi trở về từ nền và tải lại hồ sơ khi máy chủ báo mất quyền hay tắt cờ.
  Mất mạng, 429 hoặc 5xx không phải mất quyền: app giữ các mục đang có và hỏi lại sau 15 giây. Máy chủ trả ít quyền
  hơn hoặc từ chối thì ẩn ngay. Rời app từ một phút, hỏi được quyền xong app tải mới dữ liệu đang mở
  (`mobile/src/auth/useCapabilities.ts`), trừ cuộc trò chuyện với HT Assistant. Vừa có mạng lại, hoặc hỏi được quyền sau
  một lần lỗi tạm thời, app cũng tải như vậy: phần báo “Chưa tải được…” tự hiện dữ liệu mà không cần bấm Thử lại.
- Một màn lỗi lúc dựng thì hiện “Màn này vừa gặp lỗi” kèm nút Mở lại, các màn khác vẫn dùng được
  (`mobile/src/ui/ScreenGuard.tsx`).
- **H01–H03** tìm gói, chọn khách, xem số buổi, đổi ngày giờ Việt Nam nếu cần. Mặc định là thời điểm
  mở form. Khi đổi, chọn ngày từ đầu năm nay như web. Chọn ít nhất một nhóm trong Ngực, Lưng, Chân,
  Vai, Tay, Bụng, Cardio, Boxing. Ghi chú khi tạo giới hạn 500 ký tự theo form web.
  Màn xác nhận cho biết số buổi sau khi trừ, cảnh báo buổi cuối và lần thứ hai trong ngày.
  Nếu gói hết buổi hoặc chưa duyệt, app báo lý do và tải lại danh sách. Lưu thành công hiện số buổi và nút Sửa.
- **H04–H05** xem theo ngày, kéo để làm mới, tìm tên, lọc tháng và năm, chọn 5, 10 hoặc 15 buổi mỗi trang.
  Xem chi tiết rồi sửa giờ, nhóm cơ dạng chữ và ghi chú như web. Chỉ quản trị viên thấy nút Xóa
  và hộp xác nhận ghi rõ “hoàn 1 buổi cho khách”.
- **H06** dùng màn Tài khoản chung cho danh sách thiết bị, liên kết Apple khi khả dụng và đăng xuất.
  Khách có quyền HLV đổi khu vực ở đây. Tự xóa tài khoản áp dụng cho vai trò `user` như web.
  Quản trị viên có thêm đường dẫn mở trang quản trị trên web.
- Mỗi phiên có bộ nhớ TanStack Query riêng, có trạng thái đang tải, rỗng, lỗi, thử lại và đang lưu.
  Ghi trực tuyến, khóa nút trong khi gửi. Lỗi mạng giữ bản nháp trên màn hình, thử lại thủ công với cùng
  `clientRequestId`. Mở form cho buổi mới sinh khóa mới. App cập nhật cả lịch sử và bộ chọn sau khi lưu.
  Check-in không đi qua hàng đợi bữa ăn. Khi nghi mất phản hồi và đã đóng form, kiểm tra lịch sử trước khi ghi lại.

## Đề xuất đo cổng gỡ check-in trên web

[ADR 0004](../architecture/adr/0004-mobile-app-with-react-native-and-expo.md) yêu cầu mọi HLV
có khách đã dùng app để check-in, tỷ lệ qua app đạt ít nhất 95% trong hai tuần liên tiếp và đối soát
không có lượt trừ nhầm. Việc gỡ thuộc giai đoạn sau khi chủ dự án xác nhận đủ các điều kiện.

`requestTelemetry` ghi nhận `checkin.create` của v1, có thể tách 201 tạo mới và 200 gửi lặp.
Web trả 200 cho cả hai. `Checkin` chưa lưu kênh tạo. Đếm các phản hồi HTTP hoặc dựa vào phiên bản
app không cho mẫu số chính xác, nhất là khi đã ghi nhưng mất phản hồi.

Đề xuất đo tại `recordCheckin` sau khi giao dịch tạo mới hoàn tất, bỏ qua `idempotentReplay`.
Ghi bộ đếm bền vững theo tuần Việt Nam và kênh do router xác định (app hoặc web).
Đối soát tổng số lần ghi, hoàn và biến động số buổi trước khi chốt tuần, tách riêng các điều chỉnh thủ công.
Chia số lần ghi mới qua app cho tổng số lần ghi mới của cả hai kênh, tính riêng từng tuần có dữ liệu.
Đối chiếu danh sách HLV có khách với tập HLV đã ghi qua app trong báo cáo nội bộ có kiểm soát truy cập.
Không đưa tên khách, email, ghi chú, token hoặc ID cá nhân vào nhãn số liệu hay log.
Đề xuất này chưa thay đổi schema hoặc bổ sung thu thập dữ liệu.
