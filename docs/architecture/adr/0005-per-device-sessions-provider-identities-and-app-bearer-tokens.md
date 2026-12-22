# ADR 0005: Phiên đăng nhập theo thiết bị, định danh theo `sub` của nhà cung cấp và token Bearer cho app

- **Status**: ACCEPTED (2026-12-17, chủ dự án duyệt)
- **Date**: 2026-12-15
- **Owners**: backend / security / mobile (chủ dự án duyệt cuối)
- **Supersedes**: none

## Context

App di động (ADR 0004) cần đăng nhập bền trên điện thoại, chạy song song với web. Hiện trạng đã xác minh trong code (`main` @ 4f3f998):

- `server/src/services/authSession.service.js`: access JWT 15 phút, refresh 7 ngày; `createAuthSession` **ghi đè** `User.refreshSession`
  (familyId, currentJti, expiresAt, revokedAt, revokeReason) và digest `User.refreshToken`. Mỗi user chỉ có **một** phiên refresh:
  đăng nhập ở thiết bị mới làm phiên ở thiết bị cũ hết hiệu lực. Xoay vòng dùng CAS (`findOneAndUpdate` theo currentJti + digest),
  digest là HMAC-SHA256 có tách miền, so sánh `timingSafeEqual`; dùng lại token cũ thì thu hồi cả family.
- `server/src/middlewares/auth.middleware.js`: `protect` chỉ đọc cookie `accessToken`, không nhận `Authorization: Bearer`; mỗi request gọi `User.findById`.
- `server/src/middlewares/csrf.js`: double-submit với token ngẫu nhiên 32 byte, **chưa gắn với phiên**. Production cùng site (API ở subdomain `api.`
  của tên miền chính), CORS allowlist và header tùy chỉnh bắt buộc làm giảm rủi ro, nhưng OWASP khuyến nghị biến thể signed gắn session.
- `server/src/config/passport.js`: chỉ có Google OAuth, tìm user **theo email** (`User.findOne({ email })`), không lưu `sub`; quyền admin cấp theo danh sách
  email trong biến môi trường lúc đăng nhập. Không có đăng nhập mật khẩu (`User.password` là trường cũ, không có `bcrypt.compare`).
- `server/src/routes/user.routes.js`: `DELETE /api/users/:id` chỉ dành cho admin; người dùng chưa tự xóa được tài khoản.
  `server/src/services/accountDeletion.service.js` đã có danh sách collection được giữ lại (đơn hàng, hợp đồng, ví, giao dịch, audit...).
- Yêu cầu store: App Review 4.8 (có đăng nhập Google thì phải có Sign in with Apple hoặc phương án tương đương), 5.1.1(v) (tự xóa tài khoản trong app;
  với Sign in with Apple phải thu hồi token qua REST API của Apple), Google Play yêu cầu xóa tài khoản trong app và qua link web.
- Chuẩn tham chiếu: RFC 8252 (OAuth cho app native), RFC 9700 §4.14 (refresh token cho public client phải phát hiện replay bằng rotation hoặc sender-constrained),
  Google OpenID Connect (dùng `sub` làm khóa định danh, email có thể đổi).

## Decision

1. **Kho phiên theo thiết bị.** Thêm collection phiên riêng (tên chốt trong spec, ví dụ `AuthSession`): `userId`, `familyId`, `currentJti`, digest HMAC,
   `clientType` (`web | ios | android`), nhãn thiết bị không định danh (ví dụ "iPhone · iOS"), `createdAt`, `lastUsedAt`, `idleExpiresAt`, `absoluteExpiresAt`,
   `revokedAt`, `revokeReason`. Giữ nguyên CAS, HMAC tách miền và thu hồi family khi phát hiện dùng lại. Giới hạn số phiên hoạt động mỗi user (10, bỏ phiên cũ nhất; chủ dự án duyệt 2026-12-17).
   Đăng xuất chỉ thu hồi phiên hiện tại; có thao tác "đăng xuất các thiết bị khác".
2. **Web giữ nguyên cách truyền token**: cookie httpOnly + CSRF, access 15 phút, refresh 7 ngày, nhưng mỗi trình duyệt là một phiên riêng.
   CSRF chuyển sang **signed double-submit gắn với id phiên** (HMAC của id phiên + giá trị ngẫu nhiên), làm cùng đợt với kho phiên và trước khi `/api/v1` nhận người dùng thật.
3. **App dùng Bearer**: access token ngắn hạn giữ trong bộ nhớ; refresh token trong SecureStore (Keychain/Keystore), không dùng AsyncStorage.
   Refresh gọi endpoint riêng của `/api/v1` với token trong body, không dùng cookie. Access token có `aud` tách bạch web và app; Bearer chỉ được nhận trên route
   `/api/v1` khai báo cho phép (ADR 0007); request mang cả cookie phiên lẫn `Authorization` bị từ chối.
4. **Xoay vòng nghiêm ngặt, không có grace window** ở MVP. App gom refresh về một luồng (single-flight), không tự thử lại refresh một cách mù quáng;
   khi phiên hết hạn thì giữ nguyên hàng đợi ảnh offline và mời đăng nhập lại. Ghi số lần buộc đăng nhập lại để quyết định sau này.
5. **Thời hạn phiên app cho khách**: access 15 phút; idle 30 ngày; tuyệt đối 90 ngày tính từ lần xác thực đầu, **không gia hạn khi xoay vòng**;
   refresh chạy nền không được tự kéo dài idle khi khách không dùng app. Không áp dụng cho HLV và admin.
   **Chế độ HLV/admin trong app** (Phase 4A, ADR 0004: check-in buổi tập chuyển từ web sang app) dùng cùng kho phiên và Bearer, thời hạn ngắn hơn;
   đề xuất HLV idle 14 ngày, tuyệt đối 30 ngày; admin idle 7 ngày, tuyệt đối 14 ngày. Thao tác nhạy cảm, trước hết là admin xóa check-in (hoàn buổi
   cho khách), đòi xác thực lại khi lần xác thực gần nhất đã quá 5 phút: access token mang thời điểm xác thực, route kiểm ở server. Vai trò lấy từ user
   trong DB mỗi request như `protect` hiện tại, không tin vai trò trong token hay do app gửi lên. Chủ dự án duyệt các con số trong mục này ngày 2026-12-17; spec dùng đúng các số này.
   Access token mang id phiên; `protect` (vốn đã truy vấn DB mỗi request) kiểm phiên chưa bị thu hồi, để thu hồi phiên, khóa hoặc xóa tài khoản và đổi quyền
   có hiệu lực ngay, không đợi access token hết hạn.
6. **Định danh theo nhà cung cấp.** Thêm collection định danh (ví dụ `AuthIdentity`): `userId`, `provider` (`google | apple`), `subject`, `emailAtLink`,
   `emailVerified`, `linkedAt`, `lastLoginAt`, unique theo (`provider`, `subject`). Sau khi chuyển đổi, đăng nhập tra theo (`provider`, `sub`), không theo email.
   - Google: app dùng SDK native lấy ID token, server kiểm `iss`, `aud` (client ID của web/iOS/Android), `exp`, nonce nếu có, rồi phát phiên của hệ thống.
     ID token của Google không bao giờ được dùng làm phiên.
   - Apple: Sign in with Apple trên iOS, kiểm chữ ký qua JWKS của Apple và nonce; xử lý email relay; lưu refresh token của Apple đã mã hóa để thu hồi khi xóa tài khoản.
   - Gắn `sub` cho user đang có **phân loại theo rủi ro**, vì `email_verified` chỉ chứng minh email đã được xác minh lúc tạo tài khoản Google, không chứng minh
     người đăng nhập hôm nay còn sở hữu email bên thứ ba đó:

     | Trường hợp | Chính sách |
     |---|---|
     | Đã có identity `(google, sub)` | Đăng nhập theo identity |
     | Địa chỉ Gmail, chưa có `sub`, user thường | Tự gắn có điều kiện ở lần đăng nhập kế tiếp |
     | Google Workspace (có claim `hd`) | Tự gắn có điều kiện, theo dõi rủi ro địa chỉ bị cấp lại cho người khác |
     | Email bên thứ ba, không có `hd` | Không tự gắn; xác minh bổ sung quyền sở hữu tài khoản cũ |
     | Admin, HLV, tài khoản có ví hoặc giao dịch | Xác minh và liên kết thủ công, có audit |
     | `sub` đã gắn với user khác | Từ chối, xử lý thủ công |

     Unique index theo (`provider`, `subject`), liên kết nguyên tử, không bao giờ ghi đè identity đã có. Với vài chục người dùng, xác minh thủ công nhóm rủi ro cao rẻ hơn xử lý liên kết nhầm. Chủ dự án duyệt bảng chính sách này ngày 2026-12-17.
   - Apple không tự gộp theo email. App có luồng liên kết Apple vào user hiện hữu khi đang đăng nhập bằng Google; không tạo user mới làm mất liên kết với HLV.
7. **Quyền admin** không còn cấp theo email lúc đăng nhập; admin là thuộc tính gắn với user ID, thay đổi qua quy trình có audit. Danh sách email trong biến môi trường
   chỉ dùng một lần để khởi tạo rồi gỡ.
8. **Tự xóa tài khoản** trên web và app: yêu cầu đăng nhập gần đây, xác nhận rõ hậu quả, thu hồi mọi phiên, thiết bị push và token Apple, xóa media riêng tư;
   dữ liệu phải giữ theo luật (đơn hàng, hợp đồng, giao dịch) áp dụng chính sách theo từng collection: xóa, giữ có thời hạn, hạn chế truy cập hoặc khử nhận dạng.
   Restore từ backup phải áp lại danh sách tài khoản đã xóa để không phục hồi ngoài ý muốn.
9. **Màn hình thiết bị** cho người dùng: danh sách phiên (nền tảng, nhãn, lần dùng gần nhất), thu hồi từng phiên.

### Chuyển đổi theo expand–migrate–contract

| Bước | Việc | Rollback |
|---|---|---|
| Expand | Tạo collection phiên và định danh; phiên mới ghi vào collection mới; vẫn đọc `User.refreshSession` cho phiên cũ | Tắt cờ, quay về đường cũ; người có phiên mới đăng nhập lại, không mất dữ liệu |
| Migrate | Khi token cũ được dùng để refresh thì xoay sang một bản ghi phiên mới; Google `sub` được gắn ở lần đăng nhập kế tiếp; báo cáo chỉ đọc số user chưa có `sub` | Như trên |
| Contract | Sau ít nhất 7 ngày (hết hạn refresh cũ) và một bản phát hành ổn định: ngừng đọc trường cũ; xóa trường bằng quy trình `schema-change` (subdocument đang `strict: "throw"`) | Khôi phục từ backup đã kiểm restore; cần đăng nhập lại |

Quy tắc bắt buộc khi chuyển đổi: đường đọc dự phòng từ `User.refreshSession` **không được làm sống lại phiên đã bị thu hồi**; khi một phiên đã chuyển sang collection mới thì
collection mới là nguồn có thẩm quyền; rollback code không được rollback trạng thái thu hồi phiên. Phase 0A trước đó phải kiểm (bằng test bảng route) mọi request ghi dữ liệu
dùng cookie đều có CSRF, kể cả refresh, logout và upload multipart; CORS không có wildcard hay quy tắc tin cả subdomain.

## Alternatives Considered

- **App dùng cookie như web**: cookie trong React Native không ổn định giữa nền tảng, double-submit cần đọc cookie, request native không có `Origin`. Không chọn.
- **Mở Bearer cho toàn bộ `/api`**: bề mặt khoảng 400 endpoint, khó chứng minh từng route đúng chính sách. Không chọn; chỉ `/api/v1` (ADR 0007).
- **Grace window khi mất response refresh**: giảm đăng nhập lại nhưng phải lưu hoặc tái tạo token kế nhiệm (hiện chỉ lưu digest), làm yếu phát hiện replay. Không chọn ở MVP.
- **Access token dài hạn, không refresh**: không thu hồi được. Không chọn.
- **Dịch vụ định danh bên thứ ba** (Firebase Auth, Auth0, Clerk...): bớt việc nhưng phải chuyển user đang có, thêm chi phí theo MAU, thêm bên xử lý dữ liệu ở nước ngoài. Chưa chọn.
- **Tiếp tục khớp theo email**: Google khuyến nghị dùng `sub`; email có thể đổi hoặc bị tái sử dụng. Không chọn.

## Consequences

- Positive: đăng nhập nhiều thiết bị không đá nhau; app đăng nhập bền; tách bạch token web và app; quyền admin không phụ thuộc email; đáp ứng 4.8 và 5.1.1(v).
- Negative/trade-off: thêm hai collection và một đường xác thực; chạm file nhạy cảm (`auth.middleware.js`, `csrf.js`, `passport.js`, `authSession.service.js`,
  `client/src/utils/api.js`) nên mỗi bước phải qua `impact-check`, `schema-change` và `security-reviewer`.
- Rủi ro: lỗi chuyển đổi làm hàng loạt người dùng bị đăng xuất; tạo trùng tài khoản khi khách dùng Apple lần đầu; quên chặn Bearer ở route cũ.
- Bộ kiểm hồi quy bắt buộc: `/api` cũ từ chối Bearer; route cookie vẫn đòi CSRF; dùng lại refresh token thu hồi family; đăng xuất chỉ thu hồi phiên hiện tại;
  xóa tài khoản thu hồi mọi phiên; không thể lấy quyền admin qua email; token web không dùng được làm Bearer; rate limit đăng nhập/refresh; không log token (`safeLog`);
  từ Phase 4A: Bearer của HLV chỉ check-in được gói của mình, admin xóa check-in thiếu xác thực lại bị từ chối, hạ quyền HLV có hiệu lực ngay trên app.
- Chi phí dài hạn: thấp về hạ tầng (không thêm dịch vụ); cần Apple Developer Program cho Sign in with Apple.
- Điều kiện xem lại ADR: tỷ lệ buộc đăng nhập lại do mất response refresh cao rõ rệt; chuyển sang dịch vụ định danh bên thứ ba; chế độ HLV/admin trong app
  cần thao tác rộng hơn check-in (ví, hợp đồng, xóa dữ liệu khách); chủ dự án chọn app riêng cho HLV/admin; có yêu cầu pháp lý về xác thực mạnh.

## Evidence

- `server/src/services/authSession.service.js`, `server/src/middlewares/auth.middleware.js`, `server/src/middlewares/csrf.js`, `server/src/config/passport.js`,
  `server/src/routes/auth.routes.js`, `server/src/routes/user.routes.js`, `server/src/services/accountDeletion.service.js`, `server/src/models/User.js`, `client/src/utils/api.js`.
- RFC 8252, RFC 9700 §4.14, OWASP CSRF Prevention Cheat Sheet (Signed Double-Submit Cookie; custom header + CORS chặt là lớp phòng vệ hợp lệ),
  Google OpenID Connect (`sub`; `email`, `email_verified`, `hd` và trường hợp Google không có thẩm quyền với email bên thứ ba), Apple App Review Guidelines 4.8 và 5.1.1(v),
  Apple TN3194 (xóa tài khoản và thu hồi token Sign in with Apple).
- Kiểm tĩnh chỉ đọc ngày 2026-12-15: 231 route ghi dữ liệu trong `server/src/routes/`, 228 có `csrfProtection` (ở route, `router.use` hoặc chuỗi middleware);
  3 route còn lại là telemetry ẩn danh (`/web-vitals`, `/csp-report`) và webhook SePay có HMAC. Kết quả heuristic, cần test bảng route ở Phase 0A.
- ADR 0004, 0006, 0007; báo cáo GĐ1 "Chiến lược web và app di động" (artifact riêng tư, 2026-12-15).
