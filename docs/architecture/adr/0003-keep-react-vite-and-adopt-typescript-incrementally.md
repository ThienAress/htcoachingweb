# ADR 0003: Giữ React + Vite cho web, chuyển TypeScript theo lớp; chưa chuyển Next.js

- **Status**: ACCEPTED (2026-12-17, chủ dự án duyệt)
- **Date**: 2026-12-15
- **Owners**: frontend / platform (chủ dự án duyệt cuối)
- **Supersedes**: none

## Context

Chủ dự án muốn chuyển đổi lớn ngay khi web (kể cả production) mới chạy thử, vì sau này có người dùng sẽ khó hơn, và nghĩ Next.js +
TypeScript tốt hơn cho SEO và được chuộng hơn. Quyết định phải dựa trên mã nguồn thật, không dựa trên độ phổ biến.

Hiện trạng đã xác minh trong repo (2026-12-15, `main` @ 4f3f998):

- Web là SPA React 19 + Vite 8 + React Router 7 + TanStack Query 5 + Tailwind CSS 4 + React Hook Form/Zod 4, khoảng 93 nghìn dòng
  JS/JSX (không tính test), 198 file trang, 49 service, **0 file TypeScript**. Route khai báo lazy trong `client/src/App.jsx`.
- Phần cần SEO nhỏ: sitemap đang commit có 9 URL core, 39 URL nội dung, 10 URL công thức; route động (blog, công thức, bài tập, hồ sơ HLV,
  kết quả khách hàng) được sinh lúc build. SEO đã có: prerender bằng Puppeteer sau build (`client/scripts/prerender.js`), sitemap sinh từ
  API (`client/scripts/generate-sitemap.js`), build hook Netlify khi nội dung đổi (`server/src/utils/triggerBuild.js`), bundle budget
  (`client/scripts/check-bundle-budget.js`: entry 230 KB gzip, route 200 KB gzip), mẫu Core Web Vitals (`server/src/models/WebVitalSample.js`).
- Phần lớn mã là workspace sau đăng nhập (khách, HLV, admin): không cần SEO, cần tương tác và trạng thái client.
- Auth web dựa trên cookie httpOnly (`SameSite=None; Secure`), CSRF double-submit. Production cùng site: API ở subdomain `api.` của tên miền chính;
  staging khác site (API trên tên miền của Render). Interceptor `client/src/utils/api.js` là file nhạy cảm theo `.claude/rules/security.md`.
- Nguồn lực là 1 chủ dự án + AI agent; cùng giai đoạn phải xây app di động (ADR 0004), nên mọi đợt viết lại web đều lấy bớt nguồn lực của app.

## Decision

1. **Giữ React + Vite + React Router** cho toàn bộ web (public và workspace). Không chuyển Next.js trong lộ trình hiện tại trừ khi chạm điều
   kiện xem lại bên dưới.
2. **Chuyển TypeScript theo lớp, không big-bang**:
   - bước 1: thêm `tsconfig` cho client với `allowJs`, `checkJs: false`, `strict: true` cho file `.ts/.tsx` mới; chạy `tsc --noEmit` trong CI;
   - bước 2: file mới viết TypeScript; ưu tiên lớp gọi API (`client/src/services/*.service.js`), hook query, hàm tính toán thuần
     (TDEE, dinh dưỡng, định dạng số, `dateKey` theo `Asia/Ho_Chi_Minh`) và gói hợp đồng dùng chung với app (ADR 0006);
   - bước 3: trang lớn chỉ chuyển khi đằng nào cũng phải sửa lớn; không mở PR chỉ để đổi đuôi file;
   - server chuyển sau, bắt đầu từ module phục vụ app.
3. **Giữ prerender + sitemap** cho SEO; bổ sung bằng chứng (Search Console, Core Web Vitals thực tế từ `WebVitalSample`) trước mọi lần bàn lại.
4. **Không dùng Rust** cho web hay backend: nút thắt hiện tại là I/O, MongoDB, nhà cung cấp AI và cold start sau deploy, không phải CPU;
   xử lý ảnh đã dùng `sharp` (libvips).

## Alternatives Considered

- **B — Chuyển từng phần sang Next.js + TS** (public trên Next.js, workspace giữ Vite): được SSR/ISR cho trang public. Không chọn vì sẽ có hai
  frontend, hai build, hai cách gọi API và chia đôi luồng auth/CSRF; i18n và mã GSAP/DOM phải viết lại cho môi trường server; Netlify chạy Next.js
  qua adapter OpenNext nên thêm một lớp vận hành; lợi ích SEO biên rất nhỏ với khoảng 100 URL đã prerender.
- **C — Dựng lại frontend (Next.js + TS), tái dùng backend**: sạch nhất về lâu dài nhưng viết lại khoảng 93 nghìn dòng và 198 trang, 33 spec e2e
  phải viết lại, rủi ro mất tính năng cao, và không giải quyết vấn đề thật của khách (báo cáo ăn uống trên điện thoại). Không chọn.
- **A+ — Sau này chỉ tách các trang nội dung** không cần đăng nhập (blog, công thức, thư viện bài tập, hồ sơ HLV, câu chuyện khách hàng) sang framework
  sinh trang tĩnh/SSR (Next.js hoặc Astro); công cụ có đăng nhập tùy chọn (quét món ăn, đặt lịch, TDEE) và workspace ở lại SPA Vite, nên không chia đôi luồng auth/CSRF.
  Đây là hướng đi đầu tiên nếu chạm điều kiện xem lại bên dưới, thay vì chuyển toàn bộ web. Chưa làm bây giờ vì thêm một deploy, phải đồng bộ header/footer,
  design tokens và i18n giữa hai frontend.
- **A — Giữ React + Vite, chuyển TS dần** (chọn): rủi ro thấp nhất, không chạm luồng auth đang chạy, nguồn lực dồn cho app.

## Consequences

- Positive: không phá auth/CSRF và SEO đang chạy; TypeScript tăng an toàn khi AI agent sửa code lớn; type và schema dùng chung được với app.
- Negative/trade-off: phần public vẫn phụ thuộc prerender (build lâu hơn, cần backend thức lúc build — known issue); JS và TS cùng tồn tại nhiều tháng;
  người mới có thể kỳ vọng Next.js.
- Rủi ro: TS chỉ mang tính trang trí nếu file mới không bật `strict` hoặc dùng `any` hàng loạt; type lệch dữ liệu thật nếu biên API không có validation runtime (Zod).
- Rủi ro của đường prerender Puppeteer: build cần Chromium và API đang thức; HTML prerender có thể lệch bản SPA sau hydrate; lỗi khó thấy
  (ví dụ commit 80a7b55 sửa trang prerender preload chunk từ localhost). Cần smoke test HTML prerender trong CI và theo dõi thời gian build.
- Core Web Vitals xấu không tự động là lý do đổi framework: trước hết xử lý ảnh, font, script bên thứ ba và kích thước bundle; chỉ đổi khi chứng minh được kiến trúc SPA là nút thắt.
- Chi phí dài hạn: thấp (thêm `tsc` vào CI, không thêm hạ tầng hay chi phí hosting).
- Điều kiện xem lại ADR:
  1. nội dung public vượt khoảng 1.000 URL hoặc cần cập nhật theo phút (ISR thật sự cần);
  2. Core Web Vitals p75 của trang public trên dữ liệu thật 28 ngày xấu (LCP > 2,5 s hoặc INP > 200 ms) mà tối ưu SPA/prerender không sửa được;
  3. prerender làm build vượt 15 phút hoặc thất bại lặp lại;
  4. cần cá nhân hóa nội dung public có SEO (SSR theo người xem);
  5. có kỹ sư chuyên Next.js tham gia lâu dài.

## Evidence

- `client/package.json`, `client/src/App.jsx`, `client/scripts/prerender.js`, `client/scripts/generate-sitemap.js`,
  `client/scripts/check-bundle-budget.js`, `client/public/sitemap-*.xml`, `server/src/utils/triggerBuild.js`.
- `netlify.toml` (build Netlify, biến prerender), `.claude/rules/known-issues.md` (prerender phụ thuộc backend thức).
- Báo cáo GĐ1 "Chiến lược web và app di động" (artifact riêng tư gửi chủ dự án, 2026-12-15) và ADR 0004, 0006.
