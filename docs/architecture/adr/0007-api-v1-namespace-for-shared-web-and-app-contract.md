# ADR 0007: Mở namespace `/api/v1` cho hợp đồng dùng chung web và app; `/api` cũ giữ nguyên, chỉ nhận cookie

- **Status**: ACCEPTED (2026-12-17, chủ dự án duyệt)
- **Date**: 2026-12-15, cập nhật 2026-12-16 theo quyết định của chủ dự án
- **Owners**: backend / mobile (chủ dự án duyệt cuối)
- **Supersedes**: phần versioning của [ADR 0002](./0002-api-naming-and-versioning.md), chỉ trong phạm vi `/api/v1`; phần `/api` vẫn theo ADR 0002.

## Context

- ADR 0002 giữ `/api`, không thêm `/v1`, và ghi điều kiện xem lại "khi có client bên thứ ba". App di động là client sống lâu: bản đã cài không tự cập nhật,
  store duyệt mất vài giờ đến vài ngày, người dùng có thể giữ bản cũ hàng tháng. Web (Netlify) và server (Render) vốn đã deploy lệch thời điểm; app kéo dài khoảng lệch này.
- `server/server.js` mount khoảng 52 prefix, khoảng 400 khai báo route; CSRF gắn theo từng route (khoảng 300 chỗ dùng ở 44 file route); `protect` chỉ đọc cookie.
- App cần Bearer (ADR 0005). Mở Bearer trên toàn bộ `/api` thì không chứng minh được từng route có đúng chính sách xác thực và CSRF.
- Request native không có `Origin`; CORS hiện cho phép request không có Origin, nên CORS không phải rào chắn cho app.
- Chưa có OpenAPI hay contract test cho response (audit BF-06).

## Decision

1. Mở **`/api/v1` chỉ cho bề mặt hợp đồng ổn định** mà web và app cùng dùng: endpoint mới (bữa ăn có ảnh, phiên native, thiết bị push, tự xóa tài khoản,
   danh sách thiết bị) và một số nghiệp vụ cũ được đưa vào khi app cần. `/api` giữ nguyên: chỉ cookie + CSRF, tiếp tục theo ADR 0002 cho phần chỉ web dùng.
   Nghiệp vụ cũ đưa vào trước hết là **số buổi còn lại và lịch sử tập của khách** (MVP, chỉ đọc, `bearer`, cùng kiểm ownership như `GET /api/check-ins/me`),
   rồi **check-in buổi tập** (Phase 4A, ADR 0004): route `/api/v1` cho chế độ HLV/admin trong app khai báo `bearer`;
   form web giữ `/api/check-ins` (cookie + CSRF) trong thời gian chạy song song. Hai đường gọi chung service check-in, chung kiểm ownership và trạng thái gói,
   chung phạm vi chống trùng `(orderId, clientRequestId)` và mã thao tác (mục 4). Qua cổng gỡ check-in trên web thì gỡ hẳn route ghi cũ, không giữ dự phòng
   (chủ dự án chốt 16/12/2026); route đọc cũ chỉ giữ cho phần web còn dùng, như trang khách xem lịch sử của mình (`GET /api/check-ins/me`).
2. Mỗi route `/api/v1` **khai báo chính sách xác thực lúc đăng ký**: `public`, `cookie` (cookie + CSRF), `bearer` (token app) hoặc `cookie|bearer`
   (một trong hai, không bao giờ cả hai trong cùng request). Route không khai báo thì server không khởi động (có test).
3. Dùng chung lớp phân quyền, ownership và service nghiệp vụ; **không mặc định dùng lại router hay handler cũ** nếu handler phụ thuộc middleware, cookie,
   định dạng response hay redirect riêng của web. Response `/api/v1` đi qua DTO của gói hợp đồng (ADR 0006), không trả document Mongoose.
4. Cùng một nghiệp vụ ở `/api` và `/api/v1` dùng chung **mã thao tác logic** cho rate limit và quota, và chung phạm vi idempotency (`clientRequestId`).
5. Log và metric ghi phiên bản API, mã thao tác, kiểu xác thực, nền tảng và phiên bản app, request id; không ghi định danh người dùng hay payload.
6. Trong `/api/v1` chỉ thay đổi **kiểu cộng thêm**: thêm field tùy chọn, thêm endpoint. Không đổi tên, xóa, đổi kiểu hay ý nghĩa field. Enum mới chỉ thêm khi các bản app
   còn hỗ trợ đã có nhánh "giá trị lạ". Thay đổi phá vỡ: route mới, route cũ giữ làm bí danh có header `Deprecation`/`Link`, đếm lượt gọi theo phiên bản app, gỡ khi dưới ngưỡng.
7. Tách bạch bốn loại phiên bản: phiên bản app (người dùng thấy), build number (store), phiên bản hợp đồng API (`v1` + mã băm schema), runtime version của Expo (để EAS Update
   chỉ phát cho bản tương thích). Cấu hình công khai trả phiên bản tối thiểu và mới nhất theo nền tảng; lỗi `APP_UPDATE_REQUIRED` có thông điệp tiếng Việt.
   **Chỉ nâng phiên bản tối thiểu khi bản mới đã có trên cả hai store.**
8. Contract test chạy với schema của bản app hiện tại và bản trước đó (N và N-1); CI đỏ khi thay đổi không tương thích.
9. Cờ tính năng phía server (theo nền tảng và phiên bản) là kênh tắt khẩn cấp cho app, vì không thu hồi được binary đã cài. Cờ phải được **thực thi ở server**,
   không chỉ ẩn nút trong app; khi một tính năng bị tắt, app vẫn giữ bản nháp, vẫn đăng xuất và quản lý tài khoản (kể cả xóa tài khoản) được.
10. Test hồi quy: route `/api` cũ luôn từ chối Bearer; route `cookie` của `/api/v1` luôn đòi CSRF.

## Alternatives Considered

- **Giữ `/api`, phân biệt bằng header phiên bản** (bản nháp trước của ADR này): ít route hơn nhưng Bearer phải được bật xen kẽ trên prefix cũ, khó kiểm và dễ sót. Giữ làm phương án dự phòng.
- **Chuyển toàn bộ khoảng 400 endpoint sang `/api/v1`**: khối lượng lớn, rủi ro cao, không mang lại lợi ích cho phần chỉ web dùng. Không chọn.
- **BFF riêng cho mobile** (`/api/mobile/...`): ít round-trip nhưng nhân đôi lớp phân quyền, tăng rủi ro IDOR. Không chọn ở MVP; có thể thêm endpoint tổng hợp chỉ đọc cho màn "Hôm nay".
- **GraphQL**: đổi toàn bộ mô hình bảo mật, cache và rate limit. Không chọn.

## Consequences

- Positive: ranh giới rõ giữa phần ổn định (hợp đồng) và phần web tự do thay đổi; dễ chứng minh chính sách xác thực từng route; app cũ tiếp tục chạy khi server tiến hóa.
- Negative/trade-off: một số nghiệp vụ tồn tại ở hai prefix trong thời gian chuyển tiếp (trước hết là check-in buổi tập, tới khi qua cổng gỡ check-in
  trên web); cần kỷ luật đưa nghiệp vụ vào `/api/v1` qua service dùng chung.
- Rủi ro: rate limit, quota hoặc phân quyền lệch giữa hai prefix; quên khai báo chính sách; app cũ gọi route đã gỡ.
- Chi phí dài hạn: thấp đến vừa (contract test, cấu hình phiên bản, metric theo phiên bản, test chính sách route).
- Điều kiện xem lại ADR: cần đổi phá vỡ nhiều endpoint cùng lúc; có client bên thứ ba; phải hỗ trợ song song từ 3 phiên bản app lớn trở lên.

## Evidence

- `docs/architecture/adr/0002-api-naming-and-versioning.md`, `.claude/rules/api-design.md`, `server/server.js`, `server/src/middlewares/auth.middleware.js`,
  `server/src/middlewares/csrf.js`, `server/src/routes/__tests__/apiNaming.contract.test.js`, `server/src/routes/checkin.routes.js`,
  `server/src/controllers/checkin.controller.js`.
- `docs/audits/backend-foundations-and-advanced-concepts-2026-08-13.md` (BF-06), Express 5 Router (middleware theo router và thứ tự đăng ký).
- ADR 0004, 0005, 0006; báo cáo GĐ1 "Chiến lược web và app di động" (artifact riêng tư, 2026-12-15).
