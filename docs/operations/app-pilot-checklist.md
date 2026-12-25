# Checklist pilot ứng dụng HT Coaching

Dùng một bản ghi kết quả riêng cho mỗi bản dựng iOS và Android. Ghi phiên bản app, số bản dựng,
runtime, kênh, commit máy chủ, hệ điều hành, loại mạng, vai trò thử, người phụ trách và kết quả.
Chỉ lưu số liệu tổng hợp, mã lỗi và mã yêu cầu đã khử định danh. Đánh dấu từng ô sau khi quan sát
kết quả trên đúng môi trường.

## Trước khi mời người thử

- [ ] Xác nhận nhóm khách đã đồng ý, HLV phụ trách, một HLV ngoài nhóm, người quản trị thử
  và người nhận sự cố. Chuẩn bị thiết bị iOS và Android thật, có ít nhất một Android tầm trung.
- [ ] Đối chiếu bản API với [hợp đồng v1](../specs/contracts-and-mobile-wiring.md) và bản app
  cũ nhất còn hỗ trợ. Kiểm tra đăng nhập, đọc hồ sơ, quyền từng vai trò, đăng xuất và thu hồi phiên.
- [ ] Kiểm tra môi trường thử tách riêng cơ sở dữ liệu, nơi lưu ảnh, cấu hình gửi thư, push và
  sổ lượt. Dùng dữ liệu giả cho thử lỗi, xóa và hoàn buổi. Giữ hai tính năng AI đóng cho tới khi
  duyệt phạm vi người dùng, nguồn lượt và việc chia sẻ dữ liệu.
- [ ] Ghi nhận cấu hình đã duyệt, bản dựng ổn định gần nhất và người có quyền tắt từng tính năng.
  Đối chiếu số buổi và trạng thái hàng đợi trước mỗi lần đổi cờ.

## Dữ liệu demo cho App Review và pilot

Từ thư mục gốc, dùng Node 22.23.1 và phụ thuộc của server. Lệnh mẫu dành cho một MongoDB replica
set cục bộ tách biệt, trên cổng của nút chính. Dùng URI do máy chủ bộ nhớ cấp khi chạy kiểm thử.

```sh
node server/src/scripts/seedAppDemo.js "mongodb://127.0.0.1:27017/ht_app_demo"
node server/node_modules/vitest/vitest.mjs run --root server seedAppDemo
```

- [ ] Tạo DB trống dành riêng trước khi khởi động API thử. Script nhận đúng một URI qua đối số.
  Chấp nhận một host `localhost`, `127.0.0.1` hoặc `[::1]`, cổng tùy chọn, DB `ht_app_demo`
  hoặc tên kèm dấu gạch dưới và 1–24 chữ thường ASCII hoặc chữ số. Tùy chọn URI duy nhất là
  `replicaSet`. Kết nối trực tiếp tới loopback. MongoDB phải hỗ trợ giao dịch.
- [ ] Kiểm tra sự kiện `app_demo.ready`. Lần đầu tạo khách `app.customer@example.invalid`,
  HLV `app.coach@example.invalid`, gói PT đã duyệt còn 5 buổi và giáo án **Buổi làm quen**
  với hai bài tập. Mã HLV mẫu là `00000000000000000000da02`, chỉ dùng trong DB cục bộ.
  Chạy lại trên cùng bộ mẫu giữ số buổi đã dùng. Khi nhận `app_demo.rejected`, kiểm tra
  đích và chọn DB demo trống mới nếu đã có dữ liệu khác.
- [ ] Các địa chỉ trên là dữ liệu giả cho kiểm thử cục bộ. Script tạo hồ sơ nghiệp vụ, bỏ trống
  mật khẩu, liên kết Google/Apple và phiên đăng nhập. Kiểm thử dùng nhà cung cấp giả.
- [ ] Trước khi gửi duyệt, chủ dự án chuẩn bị riêng tài khoản thử có thể đăng nhập bình thường
  trên bản phân phối, có dữ liệu giả cô lập và quyền tối thiểu cho từng vai trò. Kiểm tra từ cài
  mới bằng luồng đăng nhập chuẩn. Gửi cách vào màn khách và HLV cùng thông tin truy cập qua
  kênh riêng của App Review và App access. Thu hồi quyền khi kết thúc. Xem [ADR 0004](../architecture/adr/0004-mobile-app-with-react-native-and-expo.md).

## EAS, APNs và FCM

- [ ] Liên kết đúng dự án EAS của nhóm và xác minh `extra.eas.projectId` hoặc
  `Constants.easConfig.projectId` trong bản cài. Khi thiếu ID, ứng dụng bỏ qua đăng ký push.
  [Cấu hình app](../../mobile/app.config.ts) hiện kế thừa `extra` và lấy runtime theo phiên bản app.
- [ ] [Cấu hình EAS](../../mobile/eas.json) hiện có `development`, `preview`, `production`.
  Trước khi dùng EAS Update, cấu hình `expo-updates`, URL cập nhật và gắn profile `preview`
  với kênh `staging`, profile `production` với kênh `production`. Xác minh kênh, runtime và API
  trên từng bản cài. Thử khôi phục bản JavaScript tốt trước đó trên staging, đúng runtime.
  Thay đổi plugin, mã native hoặc quyền cần bản dựng mới. Chỉ dùng cập nhật từ xa cho sửa lỗi
  JavaScript giữ hành vi đã duyệt. [Quy tắc phiên bản](../architecture/adr/0007-api-v1-namespace-for-shared-web-and-app-contract.md)
- [ ] Trong môi trường build Expo, cấp `EXPO_PUBLIC_API_URL` là origin HTTPS để app tự thêm
  `/api/v1`. Đối chiếu `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`,
  `EXPO_PUBLIC_IOS_BUNDLE_ID` và `EXPO_PUBLIC_ANDROID_PACKAGE` với từng ứng dụng đã đăng ký.
  Thay các định danh mẫu. Chỉ đặt cấu hình công khai ở phía app. [Thiết lập native](../../mobile/README.md)
- [ ] iOS — đối chiếu Bundle ID, URL scheme đảo từ client ID của Google, team và hồ sơ ký.
  Bật Sign in with Apple và Push Notifications. Kiểm tra quyền APNs của bản đã ký và thông tin
  xác thực gửi APNs trong EAS cho đúng nhóm phát triển. Thử trên bản TestFlight.
- [ ] Android — đối chiếu package, SHA-1 của chứng chỉ thực tế từng bản cài và OAuth Android.
  Gắn `android.googleServicesFile` với cấu hình Firebase đúng package trong bản dựng. Kiểm tra
  thông tin xác thực FCM v1 của dự án trong EAS, khóa riêng chỉ ở hệ thống quản lý thông tin xác thực.
  Kiểm tra kênh thông báo Android `htcoaching` trong bản thử nghiệm kín.
- [ ] Dùng development build để kiểm tra native trước, sau đó thử lại bằng đúng bản ký phân phối.
  Xác nhận việc nhận và mở thông báo trên cả hai máy. [Đăng ký push](../../mobile/src/push/registerPush.ts)

## Biến cần đối chiếu trên Render

Kiểm tra theo từng dịch vụ API và tiến trình nền của môi trường đích. Bảng liệt kê tên biến.
Giữ bí mật trong kho cấu hình của dịch vụ. Đối chiếu thêm [kiểm tra sẵn sàng](../../server/src/config/productionReadiness.js)
và [cấu hình đăng nhập](../../server/src/config/providerAuth.js) theo nhà cung cấp đã phê duyệt.

| Phạm vi | Tên biến |
| --- | --- |
| Máy chủ và phiên | `NODE_ENV`, `APP_ENV`, `MONGO_URI`, `JWT_SECRET`, `REFRESH_SECRET`, `CLIENT_URL`, `PUBLIC_API_ORIGIN`, `ALLOWED_ORIGINS`, `LOG_HASH_SECRET`, `OPS_METRICS_TOKEN` |
| Google | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, `GOOGLE_IOS_CLIENT_ID`, `GOOGLE_ANDROID_CLIENT_ID` |
| Đăng nhập thử trong Expo Go, chỉ staging | `APP_BROWSER_LOGIN_ENABLED` |
| Bản app thấp nhất còn dùng được, để trống là không chặn | `APP_MINIMUM_VERSION_IOS`, `APP_MINIMUM_VERSION_ANDROID` |
| Apple | `APPLE_SIGN_IN_ENABLED`, `APPLE_BUNDLE_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`, `APPLE_TOKEN_ENCRYPTION_KEY` |
| Push có xác thực, email và tác vụ nền | `EXPO_ACCESS_TOKEN`, `RESEND_API_KEY`, `BACKGROUND_JOBS_ENABLED` |
| Ảnh riêng tư và lịch dọn | `F1_MEDIA_STORAGE_PROVIDER`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `ACCOUNT_DELETION_MEDIA_INTERVAL_MS`, `ACCOUNT_DELETION_MEDIA_CLAIM_TIMEOUT_MS` |
| Hôm nay và quyền ghi | `TODAY_DASHBOARD_ENABLED`, `TODAY_PLATFORM_PRODUCTION_APPROVED`, `TODAY_JOURNAL_WRITES_ENABLED`, `TODAY_HABIT_WRITES_ENABLED`, `TODAY_WEEKLY_CHECKIN_WRITES_ENABLED`, `TODAY_COMMENT_WRITES_ENABLED`, `TODAY_MEAL_PLAN_WRITES_ENABLED` |
| HLV | `APP_CHECKIN_ENABLED`, `APP_CHECKIN_TRAINER_IDS`, `APP_COACH_MEAL_FEED_ENABLED`, `APP_COACH_MEAL_FEED_TRAINER_IDS`, `APP_COACH_CLIENTS_ENABLED`, `APP_COACH_CLIENTS_TRAINER_IDS`, `DEFAULT_ADMIN_TRAINER_ID` |
| Quét món ăn và trợ lý | `APP_MEAL_SCAN_ENABLED`, `APP_AI_CHAT_ENABLED`, `MEAL_SCAN_PROVIDER`, `AI_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_SEARCH_MODEL`, `GEMINI_PAID_SERVICE_CONFIRMED`, `GEMINI_UNPAID_MEAL_SCAN_DATA_USE_ACCEPTED` |

## Bật thử và thu hồi

1. Chọn staging, kiểm tra máy chủ đúng bản và tài khoản đúng vai trò. Bật Apple sau khi đối chiếu
   khóa, mã ứng dụng và khóa mã hóa. Mở Hôm nay bằng `TODAY_DASHBOARD_ENABLED`. Production cần
   thêm `TODAY_PLATFORM_PRODUCTION_APPROVED`. Bật lần lượt quyền ghi nhật ký và bữa ăn, thói quen,
   báo cáo tuần, nhận xét, lưu thực đơn theo phạm vi đã duyệt. Các cờ ghi dùng chung với web.
2. Chuẩn bị danh sách riêng cho từng chức năng HLV. Dùng ObjectId của tài khoản User gồm 24 ký tự
   hex, cách nhau bằng dấu phẩy. Bật từng cờ bằng chuỗi `true` viết thường, tắt bằng `false`.
   Dùng danh sách đích danh cho pilot. Dấu sao đứng riêng mở cho mọi HLV đủ quyền. Mã sai, dấu
   phẩy thừa hoặc trộn dấu sao với mã sẽ chặn cả danh sách.
3. Nạp lại cấu hình trên mọi tiến trình API. Trong app mở lại từ nền, kiểm tra kết quả
   `GET /api/v1/coach-capabilities` bằng phiên của người trong nhóm, người ngoài nhóm và khách.
   Các header trong bảng nhận giá trị `1` để chọn trường bổ sung. App cũ coi trường thiếu là tắt.
   Kiểm tra cả màn hình và kết quả đọc hoặc ghi có quyền tương ứng.

| Chức năng | Điều kiện mở | Kết quả cần đối chiếu |
| --- | --- | --- |
| [Check-in](../specs/app-coach-checkin.md) | `APP_CHECKIN_ENABLED` và `APP_CHECKIN_TRAINER_IDS` | `checkinEnabled`. Danh sách trống chỉ mở cho quản trị viên. Xóa cần `canDelete` và xác thực gần đây |
| [Bữa ăn khách](../specs/app-coach-meal-feed.md) | Hôm nay, `APP_COACH_MEAL_FEED_ENABLED` và `APP_COACH_MEAL_FEED_TRAINER_IDS` | `X-App-Meal-Features` trả `mealFeedEnabled`. Danh sách trống chỉ mở cho quản trị viên. Gửi nhận xét cần quyền ghi nhận xét |
| [Khách của tôi](../specs/app-coach-clients.md) | Hôm nay, `APP_COACH_CLIENTS_ENABLED` và `APP_COACH_CLIENTS_TRAINER_IDS` | `X-App-Coach-Clients` trả `clientsEnabled`. Chỉ HLV đủ quyền. Danh sách trống chặn tất cả. Quản trị viên bị chặn |
| [Quét món ăn](../specs/app-meal-scan.md) | `APP_MEAL_SCAN_ENABLED`, vai trò khách | `X-App-Meal-Features` trả `mealScanEnabled`. Dùng nhà cung cấp giả trên staging cô lập và kiểm tra hạn mức thử |
| [HT Assistant](../specs/app-ai-assistant.md) | `APP_AI_CHAT_ENABLED` yêu cầu chính xác chuỗi bật, vai trò khách | `X-App-Assistant` trả `assistantEnabled`. Đối chiếu thêm `GET /api/v1/ai-chat-capabilities` |

Hai cờ AI áp dụng cho toàn bộ vai trò khách trong môi trường. Chỉ mở khi phạm vi này đã được duyệt.
Thử trợ lý với nhà cung cấp giả trong môi trường kiểm thử riêng. Tạo thực đơn thông thường dùng
hạn mức `meal_plan` và thuật toán chung. [Chi tiết dinh dưỡng](../specs/app-nutrition-tools.md)

**Thu hồi** — Loại mã của một HLV hoặc tắt cờ chức năng, nạp lại trên mọi tiến trình và kiểm lại
quyền khi app trở về từ nền. Xác nhận máy chủ từ chối thao tác mới. Đối soát buổi và lượt đã ghi
trước khi thử lại. Với sự cố hiển thị, phục hồi bản JavaScript tốt cùng runtime hoặc phát hành
bản sửa native sau khi duyệt. Kiểm tra lại quyền và đồng bộ trên cả hai nền tảng.

## Kiểm tra trên máy thật

Lặp lại từng ca phù hợp trên iOS và Android. Thử lúc mạng tốt, khi ngắt mạng và sau khi mở lại app.
Kiểm tra nhãn tiếng Việt, tên bài tập tiếng Anh và trình đọc màn hình.

### Bố cục từng màn trên máy thật

**NOT RUN** — Chưa xác nhận trên thiết bị. Ghi mẫu máy, hệ điều hành, bản dựng, kích thước cửa sổ,
cỡ chữ, hướng màn hình và kết quả cho từng màn. Đính kèm ảnh đã che thông tin cá nhân nếu gặp lỗi.

- **Expo Go** — Từ gốc repo chạy `node mobile/start-staging.cjs`, mở mã QR trong Expo Go. Chỉ thử thư viện
  bài tập, công thức (gồm trang chi tiết), TDEE và soạn buổi tập. Chế độ này không đăng nhập.
- **Expo Go có đăng nhập** — Chạy `node mobile/start-staging.cjs app` để thử cả app với tài khoản staging.
  Cách bật và giới hạn nằm trong [đăng nhập qua trình duyệt](../specs/app-browser-login-staging.md).
- **Development build** — Mở bản dựng phát triển để thử nút Google và Apple native, thông báo đẩy và xác nhận quản trị viên.
  Expo Go thiếu module Google native. Với chức năng AI, dùng môi trường giả lập đã duyệt.

Thử từng dòng bên dưới ở cỡ chữ hệ thống **mặc định và 1,3×** trên ít nhất một Android rộng 360 px,
một iPhone và một iPad hoặc máy tính bảng Android. Trên máy tính bảng thử **cả dọc và ngang**.
Đối chiếu với [bộ cỡ cửa sổ dùng trong test](../../mobile/tests/viewports.ts).

- [ ] Nội dung nằm giữa, rộng tối đa 620 trên máy tính bảng. Tên dài, số liệu và nhãn nút vẫn đọc đủ.
  Cuộn tới nút chính, kiểm tra vùng chạm tối thiểu 48 × 48 và khoảng cách với các nút cạnh nhau.
- [ ] Kiểm tra mép tai thỏ, thanh trạng thái, thanh tab và vùng vuốt về màn hình chính.
  Mở bàn phím tại ô cuối, cuộn để thấy ô đang nhập và chạm được nút lưu hoặc gửi.
- [ ] Nhập dở, xoay qua lại rồi thu và mở rộng cửa sổ chia đôi trên iPad. Kiểm tra nội dung,
  lựa chọn, vị trí điểm trên biểu đồ và thao tác tiếp tục sửa hoặc lưu.

| Màn cần thử | Thao tác cần quan sát ở cả hai cỡ chữ |
| --- | --- |
| Khởi động, đăng nhập, khôi phục phiên và kiểm tra quyền | Xem trạng thái chờ, lỗi, nút Google, Apple, thử lại và màn dành cho tài khoản làm việc trên web. |
| Thanh tab khách và HLV | Mở từng tab, kiểm tra nhãn khi HLV có đủ quyền và sau khi chuyển vai trò. |
| Hôm nay | Chuyển ngày, mở chuông và các lối tắt. |
| Nhật ký và thói quen | Sửa thông tin sức khỏe, thói quen, ghi chú, báo cáo tuần và xem lịch sử. |
| Tiến trình | Đổi khoảng ngày và vùng cơ thể, chạm điểm, chuyển điểm trước và sau, đọc trục và báo cáo. |
| Bữa ăn | Tạo, sửa bữa, chọn và phóng to ảnh, đóng ảnh, nhập nhận xét và nộp ngày. |
| Quét món ăn | Xem bước đồng ý, ảnh, các thành phần, chỉnh khẩu phần và kiểm tra nút lưu. |
| Danh sách thực đơn | Chuyển trang và mở một thực đơn. |
| Thực đơn đã lưu | Xem chi tiết từng món, khẩu phần và tổng dinh dưỡng. |
| Tạo thực đơn | Sửa sở thích, chỉ số dinh dưỡng, tìm món, tự chọn, xem gợi ý và lưu nháp. |
| TDEE | Nhập số thập phân, chọn mức vận động, mục tiêu và đọc kết quả. |
| Thư viện công thức | Tìm, lọc, chuyển trang và mở món. |
| Chi tiết công thức | Đọc nguyên liệu, hướng dẫn dài, xem phần lưu và đánh giá khi có quyền. |
| Tập luyện | Xem gói tập, lịch sử và mở các công cụ. |
| Lịch tập | Chuyển ngày và thử các trường của biểu mẫu đặt lịch. |
| Danh sách giáo án | Chuyển trang và mở giáo án có tiêu đề dài. |
| Chi tiết giáo án | Kiểm tra từng phần, chỉ số bài tập, hướng dẫn và nhận xét. |
| Thư viện bài tập | Tìm, lọc theo cơ và dụng cụ, chuyển trang. |
| Hướng dẫn bài tập | Xem ảnh, tên dài, hướng dẫn và đánh giá khi có quyền. |
| Soạn buổi tập | Thêm, chọn từ thư viện, sửa ghi chú cuối hộp thoại, hủy, lưu và mở phần xuất PDF. |
| HT Assistant | Thử lịch sử, đồng ý, công tắc tìm kiếm, nhập nhiều dòng, gửi, dừng và báo cáo. |
| Thông báo | Lọc, đánh dấu đã đọc, phân trang, thử công tắc và cài đặt email, thông báo đẩy. |
| Tài khoản | Kiểm tra tên và email dài, thiết bị, liên kết Apple, đổi vai trò, đăng xuất và màn xác nhận xóa. |
| HLV · Check-in | Tìm khách, xem chữ viết tắt, chọn gói, ngày giờ, nhóm cơ, ghi chú và xác nhận. |
| HLV · Lịch sử | Lọc, xem chi tiết và thử biểu mẫu sửa check-in. |
| HLV · Khách của tôi | Tìm khách, xem lịch dạy, hồ sơ, nhật ký, dinh dưỡng, sức khỏe, lịch sử và giáo án. |
| HLV · Bữa ăn khách | Lọc danh sách, mở chi tiết, phóng to và đóng ảnh, nhập nhận xét. |

### Tài khoản và xác thực lại

- [ ] Google trên cả hai hệ điều hành và Apple trên iOS — thử hủy, đăng nhập thành công, mở lại
  app, chuyển mạng và làm mới phiên. Thử liên kết Apple từ Tài khoản, đăng nhập lại đúng hồ sơ.
  Kiểm tra khách, HLV và quản trị viên nhìn thấy đúng chức năng được cấp.
- [ ] Đăng nhập trên hai máy. Xem tên và phiên hiện tại trong Thiết bị. Thu hồi máy thứ hai,
  kiểm tra máy đó phải đăng nhập lại. Đăng xuất giữa lúc làm mới phiên rồi đổi tài khoản,
  kiểm tra dữ liệu và thông báo cũ đã được dọn.
- [ ] Dùng khách thử dành riêng cho thao tác xóa. Đối chiếu bản xem trước trên web và app.
  Sau 10 phút kể từ đăng nhập tương tác, kiểm tra lời mời xác thực lại. Hủy hoặc chọn nhầm
  tài khoản phải dừng thao tác. Khi chọn đúng, tải lại quyền lợi và xác nhận mất quyền lợi trước
  khi xóa. Kiểm tra phiên cũ, push, ảnh, hàng đợi và SecureStore đã được dọn. Thử lại bước dọn
  khi thiết bị từng bị khóa. [Quy trình xóa](../specs/app-customer-data-and-self-deletion.md)

### Push, ảnh và hàng đợi offline

- [ ] Từ cài đặt thông báo, thử từ chối, cấp quyền và rút quyền hệ điều hành. Đối chiếu đăng ký
  và hủy đăng ký tại `/api/v1/push-devices/current`. Bật thông báo trong ứng dụng và nhóm nhận xét.
- [ ] Để HLV nhận xét bữa đã nộp. Kiểm tra máy khách nhận một tin **Bạn có thông báo mới**, nội
  dung riêng tư chỉ hiện sau khi mở ứng dụng. Chạm tin khi app đang mở, ở nền và đã đóng.
  Xác nhận mở đúng ngày bữa ăn. Tắt nhóm nhận xét, đổi tài khoản hoặc thu hồi phiên rồi thử lại.
  Ghi nhận giao thực tế trên máy bên cạnh ticket của Expo.
- [ ] Tạo bữa có ảnh, bật chế độ máy bay, lưu thêm bữa và nộp ngày. Đóng app, mở lại rồi bật mạng.
  Kiểm tra nhãn chờ gửi, từng bữa gửi xong trước khi nộp, mỗi ảnh và bữa xuất hiện đúng một lần.
- [ ] Ngắt mạng sau khi tải ảnh, sau khi lưu bữa và trước khi nhận phản hồi nộp. Thử lại cùng
  nội dung. Kiểm tra sửa, bỏ bữa lỗi và nộp lại. Đăng xuất khi còn bữa chờ, vào tài khoản khác
  và kiểm tra hàng cũ đã dọn. Thử hết phiên và đăng nhập lại cùng chủ để tiếp tục đồng bộ.
- [ ] Kiểm tra HLV được phân công xem được ảnh, người ngoài nhóm bị từ chối và liên kết ký
  được xin lại sau 300 giây. [Ảnh, hàng đợi và push](../specs/app-meals-photos-push.md)

### Meal Scan, trợ lý, lịch tập và check-in

- [ ] Với cờ AI tắt, kiểm tra các lối vào bị ẩn. Trong môi trường giả lập đã duyệt, thử Quét
  món ăn (Meal Scan) với ảnh tối, ảnh hợp lệ, mất mạng, từ chối chia sẻ, đổi thành phần và hết
  lượt. Kiểm tra mỗi lần đổi cần đồng ý lại, gửi lặp giữ cùng mã, chỉnh khẩu phần giữ số lượt.
  Sau khi rời màn, kiểm tra ảnh tạm được dọn và nhật ký chỉ có bữa do người dùng đã lưu.
- [ ] Với HT Assistant, thử đồng ý, dừng khi đang nhận câu trả lời, thử lại và báo cáo nội dung.
  Kiểm tra lịch sử theo chủ, hiển thị khi hết lượt và các màn chỉ có chức năng đã duyệt trên app.
- [ ] Khách tìm bài tập, xem đúng giáo án, lịch tuần và đổi hoặc hủy buổi tự đặt. So TDEE cùng đầu
  vào trên web, chọn điều kiện thực đơn, tạo và lưu trong hạn mức. HLV xem đúng khách được giao.
  Chuyển phân công hoặc dùng hết buổi rồi kiểm tra lại quyền trên màn đang mở.
- [ ] HLV tìm gói thử còn 5 buổi, check-in rồi bấm nhanh hai lần và thử lại sau mất phản hồi.
  Đối chiếu lịch sử web/app có một lần ghi, còn 4 buổi. Sửa nhóm cơ, giờ và ghi chú vẫn còn 4.
  HLV khác bị chặn. Kiểm tra quyền xóa chỉ hiện cho quản trị viên đủ quyền.
- [ ] Sau hơn 5 phút, quản trị viên thử xóa buổi mẫu. Hủy hoặc đổi tài khoản khi xác thực lại
  phải giữ buổi. Xác thực đúng chủ, kiểm tra thay phiên và hoàn đúng một buổi về 5. Đối chiếu
  lịch sử, số dư buổi và nhật ký thao tác. [Quy tắc check-in](../specs/app-coach-checkin.md)

## Ma trận tác động và kiểm chứng

| Phạm vi | Điểm kiểm tra | Cách phát hiện sai lệch |
| --- | --- | --- |
| Build web | `client/contracts.resolve.js` nối Vite và Vitest với nguồn hợp đồng và Zod của client | Build Vite từ client, kiểm manifest và chạy `scripts/check-bundle-budget.js` trong thư mục chứa `dist` |
| Phiên và xóa tài khoản | Web dùng Axios, cookie và CSRF hiện có. Schema chung kiểm hai thao tác v1, danh sách thiết bị và thu hồi phiên | `DevicesTab`, `DeleteAccountSection`, `sharedContracts` và các kiểm thử chính sách v1, CSRF, tiền tố, tên API |
| Nhật ký và ảnh | Dùng schema tương ứng cho dữ liệu chung. Web giữ cấu trúc dinh dưỡng theo ngày, mục tiêu thói quen, mã phiên dạng chuỗi và các trường Axios | Kiểm thử web cho số đo rỗng, cảnh báo tiếng Việt, gỡ thực đơn, ảnh và xung đột phiên bản |
| Demo | Kết nối riêng, DB chuyên dụng, ghi trong một giao dịch | `seedAppDemo.test.js` kiểm từ chối đích, quyền HLV, giáo án, chạy lại và bảo toàn số buổi |

## Điều kiện mở rộng

- [ ] Theo ADR 0004, mời ít nhất 10 khách, ít nhất 80% tự gửi ảnh, trung vị gửi trên mạng tốt
  tối đa 15 giây, tối thiểu 95% gửi thành công, 0 bữa mất hoặc trùng và 0 lỗi bảo mật nghiêm trọng
  còn mở. Ghi mẫu số, kết quả và các ca lỗi. Nếu thiếu tiêu chí, sửa và đo lại trong thử nghiệm kín.
- [ ] Đối chiếu điều kiện thử nghiệm kín trên tài khoản cửa hàng trước khi phát hành. Giữ luồng
  check-in web đến khi mọi HLV có khách đã dùng app, app chiếm ít nhất 95% lượt mới mỗi tuần
  trong hai tuần liên tiếp và đối soát đúng số buổi. Loại các lần gửi lại khi tính tỷ lệ.

## Trước khi lên App Store và Google Play

Rà ngày 24/12/2026: các mục dưới đây chưa có.

- [ ] Trang chính sách quyền riêng tư công khai trên web và liên kết tới trang đó trong app. Cả hai cửa hàng đều đòi
  ([Apple 5.1.1](https://developer.apple.com/app-store/review/guidelines/#data-collection-and-storage)).
- [ ] Trang web công khai hướng dẫn yêu cầu xóa tài khoản, mở được khi chưa cài app
  ([Google Play](https://support.google.com/googleplay/android-developer/answer/13327111)). App đã có nút tự xóa.
- [ ] Mã ứng dụng trên App Store: tạo app trong App Store Connect, cấp mã số cho `EXPO_PUBLIC_IOS_APP_ID` trước khi dựng bản phát hành.
  Thiếu mã thì màn **Cập nhật app để dùng tiếp** chỉ hướng dẫn tự tìm app.
- [ ] Phiên bản tối thiểu ([cách hoạt động](../specs/contracts-and-mobile-wiring.md#phiên-bản-app-tối-thiểu)): để trống ở lần phát hành đầu.
  Chỉ nâng `APP_MINIMUM_VERSION_IOS` hoặc `APP_MINIMUM_VERSION_ANDROID` khi bản mới đã tải được trên cửa hàng đó.
- [ ] Công cụ ghi nhận app sập, đã lọc tên, token và dữ liệu sức khỏe.
- [ ] Định danh thật thay `com.example.htcoaching`, mã dự án EAS và khai báo mã hóa `ios.config.usesNonExemptEncryption`.
- [ ] API production chạy bản có `/api/v1`: đưa `staging` lên `main` theo [release checklist](./release-checklist.md), đặt lệnh build và start theo
  [runbook Render](./runbooks/render-native-runtime.md), đặt cờ `APP_*` và `TODAY_*`. Giữ `APP_BROWSER_LOGIN_ENABLED` tắt.
- [ ] Chỉ mục phiên và định danh đăng nhập trên production: `migrate:auth-session-indexes`, `migrate:auth-identity-indexes`, chạy bản xem trước rồi mới ghi.
  Chỉ mục của `PushDevice` và `MealPhoto` chưa có migration, trong khi production tắt `autoIndex`.

## Cần chủ dự án quyết

- Duyệt dự án EAS, định danh ký, cách gắn kênh, người giữ khóa APNs/FCM, người trực sự cố
  và thời điểm diễn tập khôi phục. Chốt nhóm khách và danh sách HLV riêng cho từng quyền.
- Duyệt cách cấp và thu hồi tài khoản phân phối cho reviewer qua đăng nhập chuẩn. Bộ mẫu cục bộ
  dùng replica set, một cặp khách và HLV, một gói 5 buổi cùng giáo án hai bài.
- Chốt phạm vi nhà cung cấp AI, nguồn lượt, lời xin phép, người xử lý báo cáo và cửa hàng được mở.
  Chốt cách đối soát biên nhận push sau ticket và cách đo lượt check-in mới theo kênh.
- Xác nhận cách nối web qua alias Vite theo [ADR 0006](../architecture/adr/0006-single-repo-with-shared-contracts-package.md)
  và việc duy trì các định dạng riêng của web khi khác dữ liệu v1.
