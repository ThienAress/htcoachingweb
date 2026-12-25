# HTCOACHINGWEB

Nền tảng coaching thể hình: website public (SEO), workspace HLV/admin, công cụ số cho học viên
(HT Assistant, Meal Scan, Meal Plan, TDEE, thư viện bài tập, theo dõi tiến trình), ví và hợp đồng.

## Giao tiếp

- Trả lời bằng tiếng Việt; giữ nguyên tên code, API và lệnh.
- Ngắn gọn, có bằng chứng; nói rõ giả định và những gì chưa kiểm chứng.
- Thiếu thông tin nhưng tra được trong repo thì tự tra rồi làm tiếp. Chỉ hỏi khi lựa chọn làm đổi đáng kể
  hành vi, dữ liệu, bảo mật hoặc phạm vi.

## An toàn Git và dữ liệu

- Git chỉ dùng read-only (`status`, `diff`, `log`) trừ khi user yêu cầu rõ. Không tự commit, push, pull,
  merge, rebase, reset hay checkout.
- Không chạy migration, seed, cleanup staging, script production hoặc ghi dữ liệu thật khi chưa có yêu cầu
  và chưa xác nhận đúng target.
- Không đọc, in hoặc commit `.env`, secret, token, cookie; không hardcode credential.
- Không xóa file backup hoặc dead code có sẵn nếu user không yêu cầu.

## Kiến trúc

- `client/`: React 19 SPA, Vite 8, React Router 7, Tailwind CSS 4, TanStack Query 5, React Hook Form + Zod.
- `server/`: Express 5, Mongoose 9/MongoDB, JWT trong httpOnly cookie + CSRF, Passport Google OAuth.
- `packages/contracts/` định nghĩa request và DTO của `/api/v1` bằng Zod 4, xuất ESM, kiểu TypeScript và OpenAPI 3.1.
- `mobile/` dùng Expo Router, React Native và TanStack Query. Phiên app dùng Bearer và SecureStore.
  Đọc [luật riêng của app](mobile/CLAUDE.md) trước khi sửa `mobile/` hoặc viết plan app cho Codex.
  Xem [cách nối gói và thêm endpoint v1](docs/specs/contracts-and-mobile-wiring.md).
- `e2e/` Playwright · `workers/` Cloudflare watchdog · `scripts/` release/ops/security gates · `docs/` tài liệu.
- Luồng backend: route → controller → service → model. Frontend gọi API qua `client/src/services/*.service.js`
  và axios instance `client/src/utils/api.js`.
- Đặt tên endpoint: `.claude/rules/api-design.md` (ADR 0002); cổng `server/src/routes/__tests__/apiNaming.contract.test.js`.
- HT Assistant nằm ở `server/src/services/ai/` (provider deepseek/gemini/mock) và `client/src/components/ChatWidget/`.
- Deploy: frontend Netlify, backend Render chạy Node trực tiếp theo [runbook](docs/operations/runbooks/render-native-runtime.md) và `.node-version`. `server/Dockerfile` chỉ dùng cho CI và pilot.
- Từ vựng nghiệp vụ canonical: `CONTEXT.md` (User vs Coaching Customer, Trainer, Effective Coach,
  HT Fitness+ Member...). Đọc khi chạm role, quyền, entitlement hoặc dữ liệu coaching.
- Quyết định kiến trúc bền: `docs/architecture/adr/`. Chỉ viết ADR khi quyết định khó đảo ngược, sẽ gây bất ngờ
  nếu thiếu context và có trade-off thật giữa ít nhất hai phương án.
- Taxonomy tài liệu: `docs/README.md`. Spec ở `docs/specs/`, plan ở `docs/plans/` (máy đọc qua `plan-state.json`).

## Bất biến bảo mật

Luôn đúng ở mọi thay đổi; chi tiết nằm trong `.claude/rules/security.md`.

- Không tắt hoặc nới CSRF, rate limit; JWT cookie luôn httpOnly; giữ so sánh token timing-safe.
- Role và ownership kiểm ở backend. Endpoint user-accessible lấy object theo ID phải có ownership/IDOR check.
- Không spread `req.body` vào Mongoose; validate input ở server theo pattern `server/src/middlewares/validation.js`.
- Dữ liệu sức khỏe, định danh, tài chính, hội thoại AI, token là dữ liệu nhạy cảm: chỉ lấy field cần dùng,
  log bằng `safeLog` với metadata allowlist, không log raw payload.
- Thêm external domain thì kiểm CORS và CSP trong `server/src/middlewares/securityHeaders.js`.
- Không sửa `client/src/utils/api.js` (CSRF + refresh interceptor) khi chưa rõ lý do và impact.
- Thay đổi Auth, CSRF, JWT, payment, wallet, schema hoặc AI tool có side effect: chạy skill `impact-check`
  trước khi sửa.

## Ngôn ngữ giao diện

Sản phẩm phục vụ HLV và khách hàng Việt Nam: **tiếng Việt là ưu tiên số 1** ở mọi chuỗi người dùng nhìn thấy
(nhãn, tiêu đề, nút, toast, lỗi từ API, báo cáo, gợi ý). Chi tiết: `.claude/rules/frontend.md`.

- Không hiển thị enum/mã thô (`female`, `hold_test`, `ai_report_generated`...); map sang nhãn Việt.
- Thuật ngữ chuyên ngành viết **"Tiếng Việt (English)"** — Việt trước, Anh trong ngoặc.
  Ví dụ: "Sức bền cơ bắp (Muscular Endurance)". Chỉ giữ nguyên Anh với `sets`, `reps`, `RPE`, `RIR`, `BMI`.
- **Tên bài tập luôn để tiếng Anh** ("Wall Push-Up", "Goblet Squat"): không dịch, không thêm chú thích Việt.
- Gọi tên theo cách HLV hiểu: "kết quả khảo sát" thay "intake", "phân tích tự động" thay "AI Report" (bộ luật NASM, không phải AI),
  "hoãn đánh giá" thay "HOLD TEST". Không đổi identifier, API field, enum, route.
- Ô chọn (select, dropdown): **không dùng `<select>` gốc** của trình duyệt vì danh sách thả xuống không bo góc, lệch
  giao diện. Luôn dùng `client/src/components/F1/assessment/RoundedSelect.jsx` (trong form React Hook Form thì bọc bằng
  `Controller`); trước khi bàn giao form có ô chọn, rà `grep -rn "<select" client/src` cho file vừa sửa.
- Tên có chú thích Anh chỉ dùng một cặp ngoặc: "Sức mạnh bền (Strength Endurance)"; không lồng ngoặc trong ngoặc.
- Thông báo lỗi cho người dùng: tiếng Việt thân thiện (chuyện gì đã xảy ra, nên làm gì), không có server/API/token/mã HTTP. Client dùng `getUserErrorMessage`,
  server dùng `sendApiError`; chi tiết chỉ ghi log (`.claude/rules/frontend.md`, `.claude/rules/backend.md`).
- Không lặp lại cùng một thông tin ở tiêu đề, phụ đề và thân hộp thoại; tên giai đoạn viết một lần dạng
  "Giai đoạn 2: Hypertrophy".
- Thêm tính năng/UI mới: rà toàn bộ chuỗi hiển thị trước khi bàn giao, cả message trả về từ server.

## Cách làm việc

- Chỉ sửa phần cần thiết, giữ style hiện có; không tiện tay refactor, format hay đổi quote style.
- File lớn đã biết (`client/src/pages/admin/KnowledgeBase.jsx`, `TrainerCoaching.jsx`, `sections/Pricing.jsx`,
  `server/src/middlewares/validation.js`...): chỉ sửa đúng đoạn cần, không tách file khi không được yêu cầu.
- File mới nên dưới 300 dòng; vượt thì phải có lý do hoặc tách module.
- Việc nhiều bước hoặc rủi ro cao: nêu plan kèm tiêu chí kiểm chứng trước khi sửa. Plan cần lưu lại
  thì dùng skill `plan-template`; feature mới chưa rõ hành vi thì dùng `feature-spec`.
- Báo cáo cuối gồm: kết quả, file chính, lệnh kiểm tra đã chạy và kết quả, phần chưa chạy, side effect.
- Thêm hoặc xóa file test/script/skill/rule: chạy `npm run agents:inventory` trước khi push (CI `secrets` đỏ nếu lệch).
- Windows: script nhiều dòng ghi ra file rồi chạy, commit bằng `-F <file>`, Node qua `fnm`, worktree mỗi lệnh git một lần gọi (`.claude/rules/windows-environment.md`).
- Sau khi user báo đã merge PR: dùng skill `staging-verify`, đợi deploy đúng bản rồi mới kiểm.
- Cũng sau mỗi lần user báo merge: `gh pr list` rồi đưa mọi PR còn mở về `main` mới (merge `main` vào nhánh, sinh lại
  inventory, push) trước khi user tới lượt merge. PR xếp chồng (nhánh chứa PR chưa merge): báo user thứ tự merge từ dưới
  lên; PR trên đã merge thì PR dưới chỉ còn đóng (`docs/lessons.md`).

## Kiểm chứng

Chọn tập nhỏ nhất đủ chứng minh thay đổi; mở rộng khi rủi ro cao.

| Mục đích | Lệnh |
|---|---|
| Client unit | `npm run test:unit:client` |
| Server unit/integration | `npm run test:unit:server` |
| Contracts | `npm --prefix packages/contracts run typecheck`, `npm --prefix packages/contracts test`, `npm --prefix packages/contracts run check:boundaries`, `npm --prefix packages/contracts run build`, `npm --prefix packages/contracts run openapi:check` |
| Mobile (sau build contracts) | `npm --prefix mobile run typecheck`, `npm --prefix mobile run lint`, `npm --prefix mobile test`, rồi `npx expo-doctor` trong `mobile/` |
| Toàn bộ unit | `npm run test:unit` |
| E2E (cần dev servers) | `npm run test:e2e` |
| Lint client | `npm run lint --prefix client` |
| Release build client (sitemap + prerender + budget) | `npm run build --prefix client` |
| UI regression gate | `npm run ui:audit -- --baseline scripts/ui-audit/baseline.json --fail-on-new-high` |
| Secret scan | `npm run security:secrets` |
| Repository boundary scan | `npm run security:data-boundaries` |
| Cấu hình Claude (CLAUDE.md, rules, skills) | `npm run agents:validate` |

- Không tuyên bố pass khi lệnh chưa chạy hoặc bị chặn bởi môi trường; nói rõ `NOT RUN`/`BLOCKED`.
- API change: kiểm response format `{ success, data | message }` và error contract.
- UI change: chạy UI regression gate, kiểm loading/empty/error/disabled và accessibility cơ bản.
- Không cập nhật baseline chỉ để CI xanh; đổi rule/baseline phải có test và lý do.

## Cấu hình Claude của repo

- `.claude/rules/`: luật theo đường dẫn, tự nạp khi chạm file khớp `paths`.
- `.claude/skills/`: quy trình theo nhu cầu. Chỉ chạy khi user gọi: `/release`, `/audit`,
  `/production-backup`, `/skill-radar`.
- `.claude/agents/security-reviewer.md`: reviewer bảo mật read-only cho thay đổi rủi ro cao.
- `.claude/settings.json`: permissions và hook chặn đọc/in secret.
- Rà lại cấu hình này sau mỗi đợt nâng model lớn hoặc 3–6 tháng: bỏ chỉ dẫn model đã tự làm tốt,
  giữ ràng buộc riêng của project.
