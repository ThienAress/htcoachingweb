# ADR 0006: Giữ một repo, thêm `mobile/` và gói hợp đồng dùng chung `packages/contracts`

- **Status**: ACCEPTED (2026-12-17, chủ dự án duyệt)
- **Date**: 2026-12-15
- **Owners**: platform (chủ dự án duyệt cuối)
- **Supersedes**: none

## Context

- Repo hiện là nhiều package trong một repo nhưng **không dùng npm workspaces**: `client/`, `server/`, `e2e/`, `workers/`, `scripts/` có
  `package.json` riêng; script điều phối và công cụ quản trị agent (`.agents/`, `.claude/`, inventory, validator, hook) nằm ở root.
- `server/Dockerfile` copy `server/package.json` + `server/package-lock.json` rồi `npm ci` trong `server/`; đổi bố cục cài đặt sẽ chạm build production.
- Server validate bằng express-validator trong `server/src/middlewares/validation.js` (khoảng 2.950 dòng); client dùng Zod 4 cho form;
  không có OpenAPI (audit `docs/audits/backend-foundations-and-advanced-concepts-2026-08-13.md`, BF-06). Hợp đồng API hiện chỉ được giữ bằng test rải rác.
- App di động (ADR 0004) sẽ gọi một tập nhỏ endpoint (ước tính 20–30 ở MVP). Nếu app tự viết lại type và validation, hợp đồng sẽ lệch dần.
- Đội 1 người + AI agent: AI làm việc tốt nhất khi một thay đổi API và mọi client nằm trong cùng một PR.

## Decision

1. **Giữ một repo**. Thêm `mobile/` (app Expo) và `packages/contracts/` (TypeScript) chứa:
   - Zod schema cho request/response của các endpoint app dùng, type suy ra từ schema;
   - enum và nhãn tiếng Việt dùng chung (trạng thái, bữa ăn, nhóm cơ...);
   - hàm thuần dùng chung (TDEE, quy đổi dinh dưỡng, `dateKey` theo `Asia/Ho_Chi_Minh`, định dạng số theo `.claude/rules/frontend.md`).
2. **Không dùng Nx, Turborepo hay pnpm** ở giai đoạn này. Bước đầu **không chuyển root sang npm workspaces** để không đổi lockfile và Docker của server;
   `mobile/` và `client/` tham chiếu gói hợp đồng bằng đường dẫn cục bộ; server dùng bản build JS (ESM + `.d.ts`) của gói. Cách nối cụ thể
   (dependency `file:`, alias Vite/Metro, bước build trong Docker) chốt trong spec và phải qua `impact-check` vì chạm build production.
3. Endpoint thuộc `/api/v1` (ADR 0007) validate bằng schema Zod của gói hợp đồng qua một middleware adapter; endpoint cũ giữ express-validator.
   Đây là ngoại lệ có chủ đích với `.claude/rules/backend.md`; luật đã ghi ngoại lệ này khi ADR được chấp nhận (2026-12-17).
   - Schema trong gói là **DTO** (dữ liệu trả cho client), không phải document Mongoose: không export model, không lộ trường nội bộ
     (digest token, `refreshSession`, storage key của Cloudinary, cờ quản trị...).
   - **Ranh giới import**: `packages/contracts` chỉ phụ thuộc Zod; không import từ `server/`, `client/`, `mobile/`; không dùng Mongoose, DOM hay API React Native.
     Kiểm bằng lint rule hoặc script trong job `contracts`.
4. Sinh tài liệu OpenAPI từ schema Zod cho **tập endpoint app dùng** (không phải toàn bộ 400 endpoint) và dùng nó cho contract test.
5. CI thêm job `contracts` (typecheck, unit test, kiểm thay đổi phá tương thích theo ADR 0007) và `mobile` (typecheck, lint, unit test), chạy theo path filter;
   EAS build không chạy trên mọi PR.

## Alternatives Considered

- **Multi-repo** (repo mobile riêng, gói hợp đồng publish lên registry): tách quyền và CI, nhưng phải version gói thủ công, hợp đồng dễ lệch,
  AI agent mất ngữ cảnh chéo giữa API và app. Không chọn.
- **Monorepo đầy đủ** (pnpm/npm workspaces + Turborepo hoặc Nx): cache build và đồ thị phụ thuộc tốt, nhưng đổi toàn bộ cài đặt, lockfile, Docker và CI cùng lúc,
  chưa cần với 3 ứng dụng. Để dành, xem điều kiện xem lại.
- **OpenAPI-first** (viết YAML rồi sinh code): chuẩn công nghiệp, nhưng thêm bước sinh code và server không dùng trực tiếp schema để validate. Không chọn làm nguồn gốc;
  OpenAPI là sản phẩm sinh ra từ Zod.
- **Mỗi client tự viết type**: nhanh lúc đầu, lệch hợp đồng về sau. Không chọn.

## Consequences

- Positive: một PR đổi API và cả hai client; một nguồn sự thật cho schema; bắt đầu đóng BF-06 theo phạm vi nhỏ; AI agent thấy toàn cảnh.
- Negative/trade-off: CI dài hơn (giảm bằng path filter); hai cơ chế validation cùng tồn tại ở server; cần quy ước rõ endpoint nào thuộc gói hợp đồng.
- Rủi ro: cấu hình Metro với package ngoài thư mục app; build server thêm một bước nếu import gói hợp đồng; gói hợp đồng phình thành "thư viện tiện ích chung" nếu không giữ kỷ luật;
  DTO bị viết theo document Mongoose làm lộ trường nội bộ ra client.
- Chi phí dài hạn: thấp; không thêm dịch vụ trả phí.
- Điều kiện xem lại ADR: có từ 4 ứng dụng/package trở lên hoặc CI vượt 20 phút → xem workspaces/Turborepo; có đội mobile riêng hoặc quyền truy cập cần tách → xem tách repo.

## Evidence

- `package.json` (root, không có `workspaces`), `client/package.json`, `server/package.json`, `server/Dockerfile`, `server/src/middlewares/validation.js`.
- `docs/audits/backend-foundations-and-advanced-concepts-2026-08-13.md` (BF-06: chưa có OpenAPI/contract gate).
- ADR 0004, 0007; báo cáo GĐ1 "Chiến lược web và app di động" (artifact riêng tư, 2026-12-15).
