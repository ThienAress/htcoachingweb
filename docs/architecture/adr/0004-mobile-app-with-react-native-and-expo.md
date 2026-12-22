# ADR 0004: App di động React Native + Expo (TypeScript), khách trước rồi chế độ HLV/admin; kiểm chứng nghiệp vụ bằng prototype và bản thử nghiệm kín

- **Status**: ACCEPTED (2026-12-17, chủ dự án duyệt)
- **Date**: 2026-12-15, cập nhật 2026-12-16 theo quyết định của chủ dự án
- **Owners**: mobile / platform (chủ dự án duyệt cuối)
- **Supersedes**: none

## Context

Khách dùng điện thoại là chính và ngại vào web để báo cáo ăn uống: luồng hiện tại trong `DailyJournal` bắt chọn món và nhập gram
(`server/src/models/DailyJournal.js`, mode `follow_plan | recipe | manual`). Khách muốn mở app, chụp món ăn, bấm gửi cho HLV. HLV hiện ghi buổi tập
(`Checkin` theo `Order`) và hệ thống gửi email cho khách (`server/src/controllers/checkin.controller.js`, `sendCheckinMail`).

Chủ dự án xác nhận ngày 15/12/2026: khách gần như không vào web, nên ưu tiên app là chính; làm một app chung, mỗi loại tài khoản có mục quản lý
riêng. Ngày 16/12/2026 chủ dự án chốt thêm (mục 13, 15, 16, 17 của báo cáo GĐ1): web cho mỗi loại tài khoản thấy gì thì app cho thấy y như vậy,
nên khách có gói tập xem được số buổi còn lại và lịch sử tập trong app như trên web; check-in của HLV chuyển vào app ở Phase 4A và được gỡ hẳn khỏi
web khi check-in trên app ổn định; bỏ lát cắt mobile web, kiểm chứng bằng prototype rồi pilot bằng bản thử nghiệm kín.

Ràng buộc đã xác minh:

- Không có push, service worker hay web manifest trong repo; thông báo hiện có là trong ứng dụng (`InAppNotification`) và email (Resend).
- Ảnh Meal Scan gửi base64 ≤ 300 KB trong JSON (`server/src/middlewares/mealScanImage.js`) và **không được lưu**; `DailyJournal` không có trường ảnh.
- Media riêng tư đã có mẫu Cloudinary `type: authenticated` + URL tải có hạn 300 giây (`server/src/services/f1MediaStorage.service.js`,
  `server/src/services/coachingPrivateMedia.service.js`).
- Phiên đăng nhập hiện chỉ một thiết bị mỗi user và chỉ qua cookie (ADR 0005).
- Check-in buổi tập hiện chỉ có trên web (`/api/check-ins`, `server/src/routes/checkin.routes.js`): tạo và sửa cần quyền HLV + CSRF, HLV chỉ
  check-in cho gói của mình; gói phải đã duyệt và còn buổi; chống trùng theo `(orderId, clientRequestId)`; trừ buổi bằng `$inc`, về 0 thì kết thúc
  coaching; chỉ admin xóa được và xóa thì hoàn 1 buổi (`server/src/controllers/checkin.controller.js`).
- Khách có gói tập xem số buổi còn lại và lịch sử check-in trên web, chỉ đọc: mục "Điểm danh" ở trang Hôm nay
  (`client/src/pages/today-dashboard/TodayDashboardSections.jsx`) và trang `/my-history` (`client/src/pages/MyHistory.jsx`, `GET /api/check-ins/me`).
  Khi HLV check-in, khách chỉ nhận email; web không tạo thông báo trong ứng dụng cho check-in.
- Web đã phân loại tài khoản theo thứ tự Admin > HLV > khách coaching > hội viên HT Fitness+ > khách chưa có gói
  (`server/src/services/customerDashboardAccess.service.js`).
- Máy phát triển là Windows; đội là 1 chủ dự án không chuyên kỹ thuật + AI agent; code web là JavaScript/React.
- Hệ thống có ví, gói AI, Meal Scan trả phí và gói phần mềm cho HLV: thanh toán trong app sẽ chạm chính sách thanh toán của store.
- Cần: camera và thư viện ảnh, nén ảnh, upload chịu được mạng yếu, push, hàng đợi offline, lưu token an toàn, phát hành App Store và Google Play.

## Decision

1. Xây **một app React Native + Expo viết bằng TypeScript** cho iOS và Android, dùng chung cho mọi vai trò: sau khi đăng nhập, app đọc loại tài khoản
   đã có trên web và đổi giao diện theo đúng thứ tự ưu tiên của web; người dùng không tự chọn vai trò.
   - **Nguyên tắc (chủ dự án chốt 16/12/2026): web cho mỗi loại tài khoản thấy gì thì app cho thấy y như vậy.** App không bớt thông tin hay chức năng
     web đang có cho loại tài khoản đó, trừ phần trả phí (mục 5); chức năng được đưa vào app dần theo các phase dưới đây.
   - **MVP chỉ dành cho khách** (khách coaching, hội viên HT Fitness+ tự theo dõi, khách chưa có gói): đăng nhập Google/Apple, "Hôm nay", chụp và gửi
     bữa ăn có hàng đợi offline, lịch sử bữa ăn kèm nhận xét HLV, số buổi còn lại và lịch sử tập của khách có gói tập (chỉ đọc, như mục "Điểm danh" và
     trang `/my-history` trên web), thông báo, tài khoản (thiết bị, xóa tài khoản). Khách không tự check-in, như trên web. HLV và admin đăng nhập bản MVP
     thì được hướng sang web.
   - **Phase 4A, bản cập nhật đầu tiên sau MVP: chế độ HLV/admin trong cùng app, bắt đầu bằng check-in buổi tập.** Check-in chuyển hẳn từ web sang
     app: bật theo từng HLV bằng cờ; web và app gọi cùng service với cùng luật ở trên; chạy song song tới khi check-in trên app ổn định, không đặt thời
     hạn cố định. Ổn định nghĩa là qua cổng "Gỡ check-in trên web": mọi HLV có khách đã check-in bằng app, ≥ 95% check-in qua app trong 2 tuần liền, đối
     soát số buổi không có lượt trừ nhầm. Qua cổng thì gỡ hẳn check-in của HLV/admin khỏi web, không giữ form hay đường dự phòng (chủ dự án chốt
     16/12/2026); phần khách xem số buổi và lịch sử trên web không thuộc việc gỡ này. Vì vậy trước cổng, chế độ HLV/admin trong app phải làm được mọi việc
     check-in trên web đang làm: tạo, sửa và xem lịch sử check-in (HLV chỉ với gói của mình); admin xóa và hoàn 1 buổi. Khách không nhận thông báo
     check-in trong app; email `checkin_recorded` giữ như web.
   - Feed duyệt bữa ăn của HLV ở lại web tới Phase 4B.
2. **Kiểm chứng nghiệp vụ bằng prototype rồi pilot thẳng bằng bản Expo thử nghiệm kín**; không làm lát cắt mobile web vì khách gần như không vào web
   (chủ dự án chốt 16/12/2026).
   - Trước khi viết app: thử luồng chụp và gửi bữa ăn trên prototype GĐ3 (`prototypes/app-gd3/`, dữ liệu giả); sửa thiết kế theo kết quả.
     Chủ dự án chốt 17/12/2026: khách đang bận nên không chờ 3–5 khách thử; chủ dự án tự thử prototype khi cần và triển khai luôn.
     Ngưỡng GO của pilot kín bên dưới giữ nguyên, nên việc mời khách vẫn phải chuẩn bị trước khi có bản thử nghiệm kín.
   - Pilot với khách thật đã đồng ý bằng bản thử nghiệm kín: closed test trên Google Play (ít nhất 12 tester liên tục 14 ngày, vốn bắt buộc với tài khoản
     cá nhân) và TestFlight; lỗi JavaScript sửa bằng EAS Update (mục 3). Pilot dùng để chốt nghiệp vụ, dữ liệu và quyền riêng tư trước khi phát hành rộng.
   - Ngưỡng GO (chủ dự án đã duyệt): ≥ 10 khách; ≥ 80% tự gửi ảnh không cần trợ giúp; thời gian gửi trung vị ≤ 15 giây trên mạng tốt; ≥ 95% gửi thành
     công; 0 trường hợp mất hoặc trùng bữa ăn; 0 lỗi bảo mật nghiêm trọng còn mở. Đạt thì phát hành có kiểm soát; chưa đạt thì sửa trong bản thử nghiệm
     kín rồi đo lại.
3. Dùng **development build** của Expo (không phụ thuộc Expo Go), Expo Router, EAS Build để build iOS trên macOS cloud của Expo, EAS Submit để nộp store,
   EAS Update chỉ cho bản sửa JavaScript không đổi hành vi đã được duyệt, gắn với runtime version (ADR 0007), có kênh staging/production và quy trình rollback.
4. Thư viện ưu tiên trong hệ Expo: chụp/chọn ảnh (bộ chọn ảnh của hệ thống), nén, xoay và mã hóa lại ảnh để bỏ EXIF, lưu bí mật (Keychain/Keystore), push,
   SQLite + file cục bộ cho hàng đợi offline; server state dùng TanStack Query như web.
5. MVP là **app đồng hành miễn phí** cho dịch vụ đã mua trên web: không có ví, nạp tiền, mua hoặc gia hạn gói, credit AI, Meal Scan trả phí hay gói phần
   mềm HLV; khách chưa có gói được dẫn sang web để xem gói.
   Trước khi đưa bất kỳ chức năng trả phí nào vào app phải rà lại entitlement và luồng thanh toán theo chính sách store, không chỉ ẩn nút.
6. **Capacitor bọc trang web làm riêng cho điện thoại** là phương án dự phòng nếu spike Expo thất bại; trang này chưa có (đã bỏ lát cắt mobile web)
   nên phải dựng thêm. Flutter và native không được chọn.

## Sửa đổi 19/12/2026

Chủ dự án yêu cầu “trên web có tính năng mealScan bạn có thể xem và đưa vào plan cho codex làm”.
Điều chỉnh mục 5 để khách đăng nhập có thể quét món ăn bằng quyền, lượt thử và hạn mức credit AI
đã có, sau cờ `APP_MEAL_SCAN_ENABLED` mặc định tắt. App tiếp tục cấm mua, nạp, gia hạn và dẫn tới
trang thanh toán. Quyết định này thay cả chỉ dẫn mở trang gói từ Hôm nay, nhật ký và tiến trình.
Chỉ cân nhắc bật sau khi duyệt quyền sử dụng theo từng kho ứng dụng trong
[đặc tả Quét món ăn](../../specs/app-meal-scan.md).

Phase 4B mở [Bữa ăn khách](../../specs/app-coach-meal-feed.md) theo từng HLV qua
`APP_COACH_MEAL_FEED_ENABLED` và `APP_COACH_MEAL_FEED_TRAINER_IDS`, mặc định tắt.
Ứng dụng đọc báo cáo dinh dưỡng khách đã gửi, dùng quyền HLV hiện tại để nhận xét theo
nhật ký ngày và dùng trạng thái đã đọc của thông báo trên web.

## Alternatives Considered

| Phương án | Lợi ích | Chi phí / rủi ro | Kết luận |
|---|---|---|---|
| Flutter | Hiệu năng và UI đồng nhất tốt | Dart: không chia sẻ được type, Zod schema, hàm tính toán, i18n với web JS; đội không có kỹ năng Dart; iOS vẫn cần build cloud | Không chọn |
| Native Swift + Kotlin | Truy cập API nền tảng đầy đủ | Hai codebase, cần Mac để build iOS, chi phí gấp đôi cho đội 1 người | Không chọn |
| PWA | Rẻ nhất, dùng lại web | iOS chỉ có push khi khách "Thêm vào màn hình chính" (iOS 16.4+); không có background sync ổn định trên iOS; không có mặt trên store; khách gần như không vào web | Không chọn |
| Capacitor | Dùng lại code web | Phải dựng trang web riêng cho điện thoại; rủi ro App Review 4.2 nếu app chỉ là website bọc lại; UI web hiện desktop-first; cookie trong WebView | Dự phòng |
| React Native + Expo | Chia sẻ TS/Zod/logic với web; build iOS không cần Mac; thư viện camera/push/secure store sẵn; đội quen React | Phải theo nhịp nâng SDK Expo; vài tính năng native sâu cần module riêng | **Chọn** |

## Consequences

- Positive: một codebase cho hai nền tảng; dùng lại kiến thức React, TanStack Query, Zod; chia sẻ gói hợp đồng với web và server (ADR 0006); phát hành không cần máy Mac;
  luồng chụp và gửi bữa ăn được thử trên prototype trước khi viết app; lỗi JavaScript trong pilot kín sửa bằng EAS Update, không chờ store duyệt.
- Negative/trade-off: component web (DOM, Tailwind, GSAP, Tiptap, react-pdf) không dùng lại được trên app; phải dựng bộ component mobile theo design tokens;
  không có lát cắt mobile web nên pilot với khách thật chỉ bắt đầu khi đã có bản Expo, lỗi nghiệp vụ lộ ra muộn hơn (giảm bằng prototype GĐ3 và EAS
  Update). App phải theo kịp web cho từng loại tài khoản: web đổi chức năng nào thì app đổi theo. Một app cho mọi vai trò cần điều hướng theo loại tài
  khoản, phiên HLV/admin ngắn hơn (ADR 0005) và quyền check-in vẫn kiểm ở server như web; trong thời gian chạy song song có hai giao diện cùng ghi
  check-in nên phải đối soát số buổi. Gỡ hẳn check-in khỏi web thì HLV không còn đường dự phòng khi app lỗi: cổng phải đạt thật; nếu cần, khôi phục
  form web từ lịch sử git rồi deploy lại (mất thời gian deploy, không tức thời).
- Rủi ro store:
  - App Review 4.8: có đăng nhập Google thì phải có thêm Sign in with Apple hoặc phương án tương đương (ADR 0005);
  - App Review 5.1.1(v): app cho tạo tài khoản phải cho khởi tạo xóa tài khoản ngay trong app;
  - App Review 2.1: phải cung cấp tài khoản demo cho reviewer. Dùng tài khoản demo cô lập, dữ liệu giả, đăng nhập như người thường; không có cửa sau xác thực;
  - App Review 3.1.1/3.1.3: không mở khóa nội dung số bằng thanh toán ngoài IAP; buổi tập trực tiếp là dịch vụ tiêu dùng ngoài app, nhận xét bất đồng bộ
    có thể bị coi là dịch vụ số, nên MVP không bán gì trong app;
  - Google Play: tài khoản developer cá nhân tạo sau 13/11/2023 phải chạy closed test với ít nhất 12 tester liên tục 14 ngày trước khi xin production;
    mọi app phải khai Health apps declaration và Data safety; có link web để xóa tài khoản;
  - Loại tài khoản developer (cá nhân hay tổ chức) quyết định tên người bán hiển thị công khai và yêu cầu closed test: chủ dự án đã chọn tài khoản
    cá nhân;
  - App riêng cho HLV/admin sẽ là listing thứ hai: review riêng và, với tài khoản Google Play cá nhân, thêm một đợt closed test 12 tester × 14 ngày.
    Phân phối riêng của Apple (Custom Apps qua Apple Business Manager) dành cho tổ chức (suy luận, chưa kiểm với tài khoản cá nhân). Đây là lý do
    chọn một app chung;
  - Từ Phase 4A, reviewer cần thêm tài khoản demo HLV cô lập với khách giả để xem được chế độ HLV.
- Chi phí dài hạn: Apple Developer Program 99 USD/năm; Google Play 25 USD một lần; EAS gói miễn phí có giới hạn build mỗi tháng (kiểm lại trang giá
  trước khi chốt ngân sách); nâng SDK Expo 1–2 lần/năm; cần ít nhất một iPhone và một Android thật để thử. Chủ dự án chấp nhận các chi phí này ngày 2026-12-17.
- Điều kiện xem lại ADR: cần tính năng native vượt khả năng module Expo (đồng bộ HealthKit/Health Connect sâu, video thời gian thực);
  hiệu năng camera/danh sách không đạt trên máy Android tầm trung; Expo đổi chính sách giá hoặc dịch vụ; có kỹ sư native chuyên trách; pilot cho thấy nghiệp vụ khác giả định;
  chủ dự án chọn app riêng cho HLV/admin; cổng gỡ check-in trên web không đạt sau hai chu kỳ đo.

## Evidence

- `server/src/models/DailyJournal.js`, `server/src/models/Checkin.js`, `server/src/controllers/checkin.controller.js`, `server/src/routes/checkin.routes.js`,
  `server/server.js` (mount `/api/check-ins`), `server/src/services/customerDashboardAccess.service.js`, `client/src/pages/admin/Checkin.jsx`,
  `server/src/middlewares/mealScanImage.js`, `server/src/services/f1MediaStorage.service.js`, `server/src/services/coachingPrivateMedia.service.js`,
  `server/src/models/InAppNotification.js`, `client/src/pages/MyHistory.jsx`, `client/src/pages/today-dashboard/TodayDashboardSections.jsx`,
  `client/src/services/checkin.service.js` (`getMyCheckins`), `server/src/constants/emailNotificationCatalog.js` (`checkin_recorded`).
- Tài liệu chính thức đã đối chiếu (2026-12-15): Apple App Review Guidelines (2.1, 4.2, 4.8, 3.1.1, 3.1.3(d)/(e)/(f), 5.1.1(v)); Google Play Console Help về yêu cầu
  kiểm thử cho tài khoản cá nhân mới, App access, Health apps declaration; Expo docs về EAS Build; WebKit "Web Push for Web Apps on iOS and iPadOS".
- Báo cáo GĐ1 "Chiến lược web và app di động" (artifact riêng tư, 2026-12-15) và quyết định của chủ dự án ngày 16/12/2026 ghi trong báo cáo đó
  (mục 13, 15, 16, 17); prototype GĐ3 `prototypes/app-gd3/` (PR #366); ADR 0005, 0006, 0007.
