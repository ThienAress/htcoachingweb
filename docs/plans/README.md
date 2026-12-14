# Implementation Plans — HTCoachingWeb

Generated on 2026-07-28. Execute plans in dependency order and pass every verification gate before moving on.

## Execution Order & Status

| Plan | Title | Priority | Effort | Depends on | Status |
|---|---|---:|---:|---|---|
| 113 | [Khôi phục truy xuất vector và mở đường nạp tri thức](./113-restore-vector-retrieval-and-open-knowledge-ingestion.md) | P1 | L | 090A, 095, 096A | IN PROGRESS / FOCUSED / NOT STARTED |
| 112 | [Giảm nhận diện nhầm của bộ lọc quyền riêng tư Knowledge Base](./112-tune-knowledge-privacy-false-positives.md) | P1 | M | 096C | IN PROGRESS / FOCUSED / NOT STARTED |
| 111 | [Launch Đánh giá bản thân cho HT Fitness+](./111-launch-fitness-plus-self-assessment.md) | P1 | L | 052, 054 | IN PROGRESS / FOCUSED / NOT STARTED |
| 110 | [Improve AI adherence and gate JEV pilot](./110-improve-ai-adherence-and-gate-jev-pilot.md) | P0 | L | 092–096C | PLANNED / NONE / NOT STARTED |
| 109 | [Harden financial consistency and recovery](./109-harden-financial-consistency-and-recovery.md) | P0 | XL | 023, 081, 085 | DONE / LIVE IN PRODUCTION 2026-10-12 |
| 096C | [Repair draft knowledge publication](./096c-repair-draft-knowledge-publication.md) | P1 | L | 096A | IN PROGRESS |
| 096B | [Recover completed staging KB timeout](./096b-recover-completed-kb-timeout.md) | P0 | M | 096A | IN PROGRESS |
| 096A | [Enable Vibi production profile](./096a-enable-vibi-production-profile.md) | P1 | M | 096 | IN PROGRESS |
| 096 | [Certify Vibi with grounded evidence](./096-certify-vibi-with-grounded-evidence.md) | P1 | L | 095 + PR204 | IN PROGRESS / LIVE ON OFFICIAL DEEPSEEK 2026-10-11 |
| 095 | [Integrate DeepSeek staging trial](./095-integrate-deepseek-staging-trial.md) | P1 | L | 094B baseline | IN PROGRESS / PR202 STAGING LIVE; VIBI GATEWAY + UI15 AUTHORIZED; VERIFICATION PENDING |
| 094C | [Certify and promote assistant release](./094c-certify-and-promote-assistant-release.md) | P1 | M | 094B | IN PROGRESS / BOUNDED COLD-START READINESS + PRODUCTION GATES |
| 094B | [Resolve source provenance and retest staging](./094b-resolve-source-provenance-and-retest-staging.md) | P1 | M | 094A | DONE / STAGING LIVE / UI15 14 PASS, 1 FAIL (93.3%) |
| 094A | [Fix assistant sources and UI acceptance](./094a-fix-assistant-sources-and-ui-acceptance.md) | P1 | L | 094 | IN PROGRESS / PR #190 LIVE; UI15 ACCEPTANCE BELOW TARGET |
| 094 | [Isolate the AI staging release](./094-isolate-ai-staging-release.md) | P0 | M | 092 | IN PROGRESS / AI + approved Progress hotfix; LOCAL QA; NOT DEPLOYED |
| 092 | Khôi phục HT Assistant ổn định trước khi mở rộng tiếp | P0 | L | 090, 090A | IN PROGRESS / 2026-09-23: five bounded fixes after 15-question staging review; release pending |
| 091 | Modernize GitHub Actions and close release operations | P1 | M | 090A | DONE / FOCUSED — LOCAL WORKFLOW PATCH; NOT COMMITTED |
| 090A | Rollout guarded Knowledge Base embeddings trên staging | P1 | L | 090, PR #114 | DONE / PRODUCTION VERIFIED — AC-009 PASS; OBSERVATION KEEP |
| 090 | Biến HT Assistant thành fitness-first và grounding KB bằng evidence | P1 | L | 031, 052 | DONE / PRODUCTION VERIFIED — AC-009 PASS; OBSERVATION KEEP |
| 089 | Thống nhất effective coach và HLV chính mặc định | P1 | L | 086, 087 | DONE / FOCUSED — FULL SERVER RADAR TEST FAIL; NOT DEPLOYED |
| 088 | Session Governor: telemetry và model recommendations | P1 | M | — | DONE / FOCUSED — REPO-LOCAL |
| 001 | Hoàn thiện vòng đời gói HLV và bảo vệ AI output | P1 | L | — | IMPLEMENTED / VERIFIED |
| 002 | Loại bỏ drift giá và hợp đồng thương mại giữa FE/BE | P1 | L | 001 | DEPLOYED / VERIFIED ON STAGING |
| 003 | Xây dựng Today Dashboard thành trung tâm đồng hành hằng ngày | P1 | XL | 001, 002 | IMPLEMENTED / LOCAL VERIFIED — STAGING + F1 LINK PENDING |
| 003A | Ship Today Dashboard read-only từ nguồn canonical hiện có | P1 | L | 003 | IMPLEMENTED / VERIFIED |
| 003B | Daily Journal, wellness quick log và privacy lifecycle | P1 | L | 003A | IMPLEMENTED / VERIFIED |
| 003C | Lưu và version hóa meal plan từ nguồn Food canonical | P1 | L | 003B | IMPLEMENTED / VERIFIED |
| 003D | Gắn meal plan và ghi bữa ăn nhanh theo ngày | P1 | L | 003C | IMPLEMENTED / VERIFIED |
| 003E | Coaching habit assignment, completion và streak | P1 | L | 003D | IMPLEMENTED / VERIFIED |
| 003F | Weekly Check-in và Progress Hub | P1 | XL | 003E | IMPLEMENTED / VERIFIED |
| 003G | Coach collaboration, notifications và audit | P1 | XL | 003F | IMPLEMENTED / LOCAL VERIFIED |
| 003H | Privacy, performance và staged rollout hardening | P1 | L | 003G | IMPLEMENTED / LOCAL VERIFIED — STAGING PENDING |
| 004 | Mở Today Dashboard từ trang chủ mà không cạnh tranh popup | P1 | S | 003H | IMPLEMENTED / VERIFIED |
| 005 | Khôi phục accessibility gate cho Trainer và F1 mobile | P1 | S | 004 | IMPLEMENTED / VERIFIED |
| 006 | Chuyển Today thành Customer Dashboard theo module | P1 | L | 003H, 004 | IMPLEMENTED / VERIFIED |
| 007 | Deploy Customer Dashboard lên staging và xác minh từ xa | P1 | S | 003H, 004, 005, 006 | DEPLOYED / VERIFIED ON STAGING |
| 008 | Đồng bộ đầy đủ tài khoản test vào local và staging | P1 | S | 007 | DEPLOYED / VERIFIED ON STAGING |
| 009 | Việt hóa Customer Dashboard và trực quan hóa tiến trình | P1 | M | 003F, 006, 008 | IMPLEMENTED / VERIFIED |
| 010 | Tách tiến độ hoàn thành theo module của Customer Dashboard | P1 | M | 003B, 003C, 006, 009 | IMPLEMENTED / LOCAL VERIFIED — PRERENDER BLOCKED |
| 011 | Thêm mục tiêu sức khỏe do HLV và admin thiết lập | P1 | L | 008, 009, 010 | IMPLEMENTED / LOCAL VERIFIED - MIGRATION NOT RUN |
| 012 | Tách quản lý học viên khỏi Coach Online | P1 | M | 009, 010, 011 | IMPLEMENTED / LOCAL VERIFIED |
| 013 | Đơn giản hóa quản lý mục tiêu và thói quen của học viên | P1 | M | 011, 012 | DONE / LOCAL VERIFIED |
| 014 | Chuẩn hóa thói quen hằng ngày và báo cáo tuần theo tháng | P1 | M | 013 | DONE / LOCAL VERIFIED |
| 015 | Mở luồng Theo dõi sức khỏe từ Nghiệp vụ huấn luyện | P1 | S | 012, 014 | DONE / LOCAL VERIFIED |
| 016 | Rút gọn dropdown và gom nghiệp vụ vào Quản lý khách hàng | P1 | M | 012, 015 | IMPLEMENTED / LOCAL VERIFIED — VISUAL MANUAL PENDING |
| 017 | Harden agent governance và loại bỏ instruction drift | P1 | M | — | DONE / VERIFIED |
| 018 | Chuẩn hóa TanStack Query v5 và vòng đời server state | P1 | L | 001, 002, 003H | DONE / LOCAL VERIFIED |
| 019 | Harden auth và F1 authorization | P1 | M | — | DONE / LOCAL VERIFIED |
| 020 | Codify security review governance | P1 | M | 019 | DONE / LOCAL VERIFIED — STAGING PENDING |
| 021 | Harden mobile AI chat and trainer Free eligibility | P1 | M | 001, 002, 018 | DONE / LOCAL VERIFIED — MANUAL IOS PENDING |
| 022 | Thay chữ ký tay bằng xác nhận hợp đồng qua OTP | P1 | L | 002, 019, 020 | SUPERSEDED BY 023 / NOT DEPLOYED |
| 023 | Khôi phục chữ ký tay và hoàn thiện trải nghiệm hợp đồng | P1 | L | 002, 019, 020, 022 | DONE / LOCAL VERIFIED — NOT DEPLOYED |
| 024 | Thêm trang Quét món ăn với ước tính calo và macro | P1 | L | 017, 019 | DONE / LOCAL VERIFIED — ALPHA DATA GATE PENDING |

| 024A | Harden Meal Scan cho món ăn toàn cầu và xác nhận có kiểm soát | P1 | L | 024 | DONE / LOCAL VERIFIED — WEIGHED HOLDOUT PENDING |
| 025 | Thêm provenance Food DB, packaged-food lookup và authenticated Meal Scan E2E | P1 | L | 024A | COMPLETE / LOCAL VERIFIED |
| 026 | Mở Meal Scan anonymous có quota và căn giữa hành trình sử dụng | P1 | M | 024, 024A, 025 | DONE — AUTH QUOTA SUPERSEDED BY 026A / NOT DEPLOYED |
| 026A | Giới hạn chi phí Meal Scan và mặc định mock ở development | P1 | S | 026 | IMPLEMENTED / LOCAL VERIFIED — CAP AMOUNT PENDING |
| 026B | Thu thập thành phần khai báo và đơn giản hóa kết quả Meal Scan | P1 | M | 026A | IMPLEMENTED / LOCAL VERIFIED |
| 026C | Tính thành phần khai báo vào tổng Meal Scan | P1 | M | 026B | RELEASE CANDIDATE VERIFIED — STAGING PENDING |
| 027 | Hoàn thiện hành trình public ưu tiên giá trị | P1 | M | 003C, 004, 018 | IMPLEMENTED / LOCAL VERIFIED — LIVE FOOD PREVIEW + PRERENDER PENDING |
| 028 | Xây dựng SEO & Conversion Analytics an toàn | P1 | XL | 019, 020, 027 | IN PROGRESS — 028A–028C LOCAL VERIFIED |
| 028A | Instrument public SEO/conversion measurement | P1 | M | 028 | DONE / LOCAL VERIFIED — LIVE GA4 PENDING |
| 028B | Build Admin SEO analytics read model | P1 | L | 028A | DONE / NODE 22 LOCAL VERIFIED — LIVE GOOGLE + STRICT PRERENDER PENDING |
| 028C | Link explicit business conversions | P1 | L | 028B | DONE / NODE 22 LOCAL VERIFIED — STAGING INDEX APPLY + STRICT PRERENDER PENDING |
| 028D | Pilot OpenSEO read-only MCP | P1 | M | 028B | TASKS APPROVED — OPS APPROVALS REQUIRED |
| 029 | Quản lý ảnh Homepage theo stable key | P1 | M | 027, 028A | COMPLETE |
| 030 | Modernize agent workflows with composable, enforced skills | P1 | L | 017 | COMPLETE / VERIFIED |
| 031 | Mở HT Assistant theo ngữ cảnh toàn website cho guest | P1 | L | 019, 020, 021, 026A, 027 | IMPLEMENTED / LOCAL VERIFIED — FULL SERVER + PRERENDER ENV BLOCKED |
| 032 | Mở quản trị riêng theo từng huấn luyện viên | P1 | L | 016, 019, 023, 031 | COMPLETE / LOCAL VERIFIED |
| 033 | Chuẩn hóa quyền truy cập và hạn mức dịch vụ | P1 | L | 026A, 027, 030, 031, 032 | COMPLETE / FOCUSED VERIFIED — FULL SERVER + PRERENDER ENV BLOCKED |
| 034 | Đồng bộ quyền lợi gói HLV và mở soạn thảo bảng trong Blog | P1 | M | 033 | DONE / LOCAL VERIFIED |
| 035 | Xây dựng Upstream Skill Radar và trang Admin Radar công nghệ | P1 | L | 017, 030 | IMPLEMENTED / LOCAL VERIFIED — AUTHENTICATED VISUAL PENDING |
| 036 | Thích nghi các finding từ baseline Upstream Skill Radar | P1 | L | 030, 035 | IMPLEMENTED / LOCAL VERIFIED — PRERENDER ENV BLOCKED |
| 037 | Bật provider đã phê duyệt và hoàn tất production indexes | P1 | M | 025, 028C, 033 | IN PROGRESS |
| 038 | Ổn định HT Assistant, lưu thực đơn, HLV mặc định và SEO | P0 | L | 003C, 024A, 026C, 031, 033 | RELEASE CANDIDATE VERIFIED — STAGING PENDING |
| 039 | Theo dõi vòng đời cải tiến và xuất báo cáo PDF | P1 | M | 033, 038 | RELEASE CANDIDATE VERIFIED — STAGING PENDING |
| 040 | Tách analytics production, lọc đối tượng và cá nhân hóa Meal Plan an toàn | P0/P1 | XL | 028A–028C, 033, 038, 039 | IMPLEMENTED / LOCAL VERIFIED — PRODUCTION DATA ROLLOUT PENDING |
| 041 | Tinh gọn danh mục Food production cho Meal Plan eat-clean | P0 | M | 040 | PRODUCTION CURATED / API VERIFIED |
| 042 | Hoàn thiện dị ứng, Food DB và giá ước tính trong Meal Plan | P0/P1 | L | 040, 041 | IN PROGRESS |
| 043 | Đồng bộ catalog test công khai vào local và staging | P1 | M | 041, 042 | COMPLETE / LOCAL + STAGING VERIFIED |
| 044 | Việt hóa quản trị Food và nạp giá thị trường vào local | P1 | L | 042, 043 | COMPLETE / LOCAL VERIFIED — FULL SERVER QA TIMEOUT |
| 045 | Đơn giản hóa giá Meal Plan và theo dõi phụ thuộc hệ thống | P1 | M | 033, 042, 044 | IMPLEMENTED / PARTIAL LOCAL VERIFIED — VITEST + BUILD ENV BLOCKED |
| 046 | Ổn định nền tảng, AI Memory có kiểm soát và motion discipline | P0/P1 | XL | 017, 020, 030, 031, 035, 038, 040 | LOCAL VERIFIED — PRODUCTION READINESS BLOCKED |
| 047 | Triển khai TDEE có độ tin cậy, độ phức tạp bài tập và Tiến trình cơ thể | P1 | L | 003F, 006, 016, 031, 046 | COMPLETED |
| 048 | Thêm nguồn Radar động và làm rõ phục hồi GitHub rate limit | P1 | L | 035, 036 | COMPLETE / LOCAL VERIFIED — AUTH VISUAL + PRODUCTION GITHUB PENDING |
| 049 | Đồng bộ theme HLV và các công cụ tập luyện của học viên | P1 | M | 006, 016 | LOCAL VERIFIED — STAGING BLOCKED (DEPENDENCY AUDIT) |
| 050 | Xây UI quality gates deterministic và pilot icon morph có kiểm soát | P1 | L | 017, 030, 046 | COMPLETE / LOCAL VERIFIED — DEPENDENCY AUDIT BLOCKED |
| 051 | Tự động đối soát SePay và cộng ví an toàn | P0 | L | 018 | IMPLEMENTED LOCALLY |
| 052 | Harden AI evals, tool boundaries và scale readiness | P0→P1 | XL | 020, 031, 033, 038, 046 | LOCAL COMPLETE / EXTERNAL ROLLOUT PENDING |
| 053 | Harden backend foundations và async resilience | P0→P2 | L | 052 | LOCAL COMPLETE / EXTERNAL OPS PENDING |
| 052A | Launch HT Fitness+ self-service entitlements | P1 | XL | 033, 051 | IMPLEMENTED / LOCAL VERIFIED — STAGING INDEX PREFLIGHT PASS / DEPLOY PENDING |
| 053A | Harden production backup and repository recovery | P0 | L | 020, 046, 052A | IN PROGRESS — DATABASE DR VERIFIED / SOURCE SCHEDULE PENDING |
| 054 | Mở rộng quota AI Chat và Meal Scan theo entitlement | P1 | L | 033, 052, 052A | LOCAL COMPLETE / STAGING DEPLOY PENDING |
| 055 | Containerize backend runtime and pilot Docker staging | P1 | L | 020, 053 | LOCAL DOCKER + FULL QA VERIFIED / RENDER PILOT PENDING |
| 056 | Isolate Skill Radar worker và harden production recovery/monitoring | P0→P1 | L | 053 | IN PROGRESS — PAID/OFF-DEVICE GATES PENDING |
| 057 | Hiển thị nutrition ước tính cho toàn bộ công thức | P1 | M | 025 | DONE / LOCAL VERIFIED |
| 058 | Ổn định Pricing và hoàn thiện Recipe community/nutrition | P1 | L | 025, 052A, 057 | DONE / LOCAL VERIFIED |
| 058A | Đồng bộ 10 công thức production vào local và staging | P1 | S | 043, 057, 058 | DONE / LOCAL + STAGING VERIFIED |
| 059 | Chuẩn hóa scrollbar và hoàn thiện quy đổi nutrition công thức | P1 | L | 057, 058, 058A | DONE / FOCUSED VERIFIED — FULL SERVER SUITE BLOCKED |
| 060 | Tinh gọn nhật ký coaching, nutrition thủ công và wellness theo ngày | P1 | XL | 003F, 011, 016, 059 | IMPLEMENTED / LOCAL VERIFIED — FULL SERVER + PRERENDER BLOCKED |
| 061 | Harden SEO fallback và đồng bộ một chiều một tài khoản test | P0/P1 | L | 008, 038, 053A, 060 | IN PROGRESS |
| 062 | Tinh gọn báo cáo coaching, tiến trình và thông báo đúng ngữ cảnh | P1 | XL | 003F, 011, 016, 047, 060 | IMPLEMENTED / LOCAL VERIFIED — PRERENDER + MANUAL AUTH BLOCKED |
| 063 | Xây biểu đồ Tiến trình cơ thể rõ xu hướng | P1 | M | 047, 062 | IMPLEMENTED / LOCAL VERIFIED — POSTBUILD + MANUAL AUTH BLOCKED |
| 064 | Thống nhất biểu đồ và điều khiển Tiến trình | P1 | M | 062, 063 | IMPLEMENTED / LOCAL VERIFIED — MANUAL AUTH BLOCKED |
| 065 | Thêm ảnh chữ ký Bên A và kỳ báo cáo tuần linh hoạt | P1 | L | 023, 060, 062 | IMPLEMENTED / LOCAL VERIFIED — FULL SERVER SUITE BLOCKED |
| 066 | Harden promotion release và live acceptance staging | P0 | L | 053A, 055, 056, 065 | IMPLEMENTED / LOCAL + LIVE STAGING ACCEPTANCE VERIFIED — DEPLOY WORKFLOWS PENDING |
| 067 | Hoàn thiện lưu thực đơn, bữa ăn phát sinh và workspace HLV | P1 | L | 003C, 003D, 012, 064 | IMPLEMENTED / LOCAL VERIFIED — FULL SERVER RUNNER BLOCKED |
| 068 | Ghi và gửi dinh dưỡng thực tế trong ngày | P1 | L | 003C, 003D, 060, 067 | IMPLEMENTED / LOCAL VERIFIED — PRERENDER ENV BLOCKED |
| 069 | Lập lịch thói quen theo tuần và tinh gọn báo cáo HLV | P1 | M | 062, 065, 068 | DONE / LOCAL VERIFIED |
| 070 | Ghim kho từ ngữ không phù hợp và chuyển báo cáo sang khu vực hỗ trợ | P1 | M | 067, 068, 069 | DONE / LOCAL VERIFIED |
| 071 | Ưu tiên thư viện bài tập và chỉ nhắc kế hoạch cho học viên có gói | P1 | L | 004, 033, 047, 049 | DONE / LOCAL VERIFIED |
| 071A | Thêm chi tiết bài tập, hướng dẫn setup, video và đánh giá | P1 | L | 047, 071 | DONE / LOCAL VERIFIED — LIVE CLOUDINARY + STRICT PRERENDER PENDING |
| 072 | Nhập hàng loạt hướng dẫn và độ phức tạp kỹ thuật bài tập | P1 | M | 047, 071A | DONE / LOCAL VERIFIED — FULL SERVER + AUTH E2E BLOCKED |
| 073 | Nhập dinh dưỡng công thức từ catalog production | P1 | L | 058A, 059, 072 | DONE / LOCAL VERIFIED — ADMIN DRAFT EXPORT + FULL SERVER SUITE BLOCKED |
| 074 | Harden P1 security và thêm công cụ vận hành HLV | P1 | XL | 019, 020, 033, 066 | DONE / NODE 22 LOCAL FULL — MIGRATIONS NOT RUN |
| 075 | Rà soát catalog, chuẩn hóa phản hồi submit và gom Mục tiêu sức khỏe | P1 | XL | 039, 047, 060, 062, 067, 068, 069, 071A, 074 | DONE / NODE 22 LOCAL FULL |
| 076 | Gửi email buổi sáng nhắc khách cập nhật sức khỏe | P1 | L | 003B, 003G, 060, 075 | DONE / NODE 22 LOCAL FULL — PRODUCTION FLAGS OFF |
| 077 | Harden agent evidence và đo chất lượng Search | P1 | L | 017, 030, 035 | DONE / NODE 22 LOCAL FULL — HISTORY RISK RECORDED |
| 078 | Build supervised agent harness và Search pilot | P2 | L | 077 | DONE / NODE 22 LOCAL FULL — PRODUCTION ROLLOUT NOT AUTHORIZED |
| 079 | Curate Search indexing và chuẩn hóa đơn vị dinh dưỡng công thức | P0 | L | 038, 059, 061, 071A, 072, 073 | DONE / PRODUCTION VERIFIED — LIVE |
| 080 | Build serverless incident response và refresh Radar | P0 | L | 035, 048, 056, 078 | DONE / LOCAL FULL VERIFIED — ROLLOUT NOT STARTED |
| 081 | Thưởng nạp ví theo bậc và thiết kế lại Profile HLV | P0/P1 | L | 002, 018, 029, 051 | DONE / PRODUCTION VERIFIED — LIVE |
| 082 | Harden refresh-session rotation và logout | P1 | M | 019, 020 | DONE / PRODUCTION VERIFIED — LIVE |
| 082A | Tạo Auth cutover boundary cho Render Free | P0 | M | 082 | DONE / PRODUCTION VERIFIED — LIVE |
| 083 | Chuẩn hóa các pattern upstream đã xác minh vào agent governance | P1 | M | 017, 020, 030, 035, 077, 078, 082 | DONE / FOCUSED VERIFIED — RELEASE BUILD SITEMAP TIMEOUT |
| 084 | Đối soát và promotion release candidate an toàn | P0 | L | 077, 078, 079, 080, 081, 082, 082A, 083 | DONE / PRODUCTION VERIFIED — LIVE |
| 085 | Harden bảo mật và vận hành không phụ thuộc provider | P0 | XL | 023, 024A, 053A, 056, 066, 074, 082 | DONE / PRODUCTION VERIFIED — LIVE; PAID PROVIDER GATES DEFERRED |
| 086 | Chuẩn hóa email khách hàng và Dashboard tự quản lý | P0 | XL | 003H, 006, 023, 052A, 060, 062, 065, 068, 075, 076 | DONE / FOCUSED VERIFIED — RELEASE PRERENDER + FULL SERVER RUNNER BLOCKED |
| 087 | Áp dụng nhận diện và kết quả đo thành phần cơ thể | P1 | L | 003F, 003H, 060, 062, 065, 086 | DONE / LOCAL FULL — 753 CLIENT, 1421 SERVER, 112 E2E; NOT DEPLOYED |

## Dependency Notes

- Plan 090 phụ thuộc sitewide assistant của 031 và AI hardening của 052; giữ Flash Lite/quota/guest permissions,
  chỉ nâng routing, evidence lifecycle, privacy-safe feedback và retrieval quality trước rollout riêng.

- Plan 088: Session Governor (MODERATE, DONE, FOCUSED, NOT APPLICABLE),
  skill/footer/model recommendations; không đổi product hoặc Codex global config.

- Plan 051 phụ thuộc Plan 018 vì Wallet/Account đã có query keys, polling và
  server-authoritative balance; plan thêm SePay webhook/API v2, transaction-specific
  idempotency, mismatch review và không backfill lịch sử trước cutover.

- Plan 001 keeps pricing, entitlements, email grants and retention in one lifecycle because all flows create or consume `TrainerSubscription` records.
- Plan 002 depends on Plan 001 because it hardens the trainer catalog, checkout and deposit policies introduced or touched by that lifecycle.
- Plan 003 depends on Plans 001–002 because eligibility và trainer assignment phải ổn định trước khi tổng hợp lịch, coaching, workout, journal và progress vào một protected dashboard.
- Plan 004 depends on Plan 003H because homepage discovery chỉ được mở sau khi route, privacy và hardening của Today Dashboard đã hoàn tất local.
- Plan 005 depends on Plan 004 because lỗi được phát hiện trong full regression gate khi bàn giao homepage entry.
- Plan 006 depends on 003H và 004 vì nó tái cấu trúc presentation của Today đã harden và thay entry homepage hiện có bằng customer shell.
- Plan 007 depends on 003H–006 vì staging chỉ được deploy sau khi Dashboard, homepage entry và regression accessibility đã hoàn tất local.
- Plan 008 depends on 007 vì dữ liệu test phải được đồng bộ vào đúng runtime đã deploy để kiểm tra Customer Dashboard end-to-end.
- Plan 009 depends on 003F, 006 và 008 vì biểu đồ dùng read model tiến trình, product shell và snapshot local đã xác minh.
- Plan 012 depends on 009-011 vì workspace tái sử dụng progress presentation, module completion và wellness targets đã hoàn tất.
- Plan 015 depends on 012 và 014 vì nó tái sử dụng client workspace, ownership
  Order hiện có và contract Habit/Wellness đã ổn định.
- Plan 016 depends on 012 và 015 vì nó dùng Trainer workspace và health entry hiện có
  làm nền để tổ chức lại toàn bộ điều hướng nghiệp vụ.
- Plan 017 độc lập với product roadmap; chỉ harden instruction system và không chạm Doppler/environment.
- Plan 018 phụ thuộc 001–002 cho subscription/wallet contracts và 003H cho private cache hardening;
  wallet/account runtime chỉ được triển khai sau khi spec riêng được duyệt.
- Plan 019 độc lập với product roadmap; harden OAuth state, cookie-only token contract, dev-login và
  F1 ownership mà không đổi schema hoặc dữ liệu.
- Plan 020 phụ thuộc 019 để biến security findings và regression evidence thành threat model, coverage
  ledger, bounded Codex Security workflow và release gates trước khi promote staging/main.
- Plan 021 phụ thuộc 001–002 cho trainer lifecycle/commercial contract và 018 cho subscription snapshot;
  đồng thời sửa độc lập runtime viewport/theme của AI Chat mà không đổi schema hoặc dữ liệu thật.
- Plan 022 phụ thuộc 002 cho contract thương mại, 019 cho ownership/auth và 020 cho security evidence;
  thay chữ ký ảnh bằng OTP nhưng giữ tương thích documents/PDF lịch sử.
- Plan 023 thay thế Plan 022 trước khi deploy vì tài khoản cá nhân chưa đủ điều kiện SMS Brandname; khôi phục chữ ký tay hai bên nhưng giữ UI/PDF và security hardening hữu ích.
- Plan 024 phụ thuộc 017 cho agent/AI governance và 019 cho cookie-only auth; feature
  không lưu ảnh, không đổi schema và tách endpoint Meal Scan khỏi chat SSE.

- Plan 024A phụ thuộc 024 vì nó harden provider/result contract và review workflow hiện có;
  vẫn không lưu ảnh/kết quả hay coi benchmark synthetic là nutrition ground truth.
- Plan 025 phụ thuộc 024A vì nó mở rộng review local-only bằng provenance và packaged-food reference;
  không backfill dữ liệu thật, không gọi external source là canonical và không deploy.
- Plan 026 phụ thuộc 024–025 vì nó mở anonymous access trên endpoint Meal Scan đã harden, giữ review
  và barcode boundaries hiện có, đồng thời chỉ thay presentation của public page.
- Plan 026A phụ thuộc 026 vì nó đổi authenticated quota sang 10 lượt/24 giờ, giữ anonymous 2 lượt/24 giờ, tách dev mock khỏi production provider và không chạm wallet.
- Plan 026B phụ thuộc 026A vì nó thêm bước khai báo/khóa/xác nhận trước request nhưng giữ nguyên quota,
  privacy, mock-development và cost boundaries đã harden.
- Plan 026C phụ thuộc 026B vì nó biến dữ liệu khai báo đang chỉ hiển thị thành breakdown server-authoritative,
  cộng vào total/macro score và đánh dấu rõ mục không có nutrition source mà không đổi schema.
- Plan 027 phụ thuộc 003C cho lưu Meal Plan, 004 cho homepage entry và 018 cho auth/server-state;
  thay presentation và anonymous client preview nhưng không đổi backend entitlement hoặc commercial contract.
- Plan 028 phụ thuộc 019–020 cho auth/security boundary và 027 cho public CTA journey; bổ sung đo lường,
  read model, admin dashboard rồi mới mở OpenSEO/MCP, không lưu raw IP hoặc làm public runtime phụ thuộc provider.
- Plan 028A–028D là các release gate của Plan 028: measurement → read model/dashboard → explicit conversion;
  OpenSEO chỉ pilot sau khi dashboard cache-first đã ổn định và vẫn tách khỏi core runtime.
- Plan 030 phụ thuộc 017 vì mở rộng agent governance đã harden bằng router, invocation metadata,
  domain memory, review và handoff có validator enforcement; không chạm product runtime.
- Plan 031 phụ thuộc auth/security/chat/public-journey đã harden để mở guest trong quota, giữ CSRF/ownership
  và đưa page context canonical vào cùng contract mà không làm public runtime đọc raw DOM.
- Plan 032 phụ thuộc workspace/auth/contract đã harden để mở Order, Contract và Check-in cho trainer theo
  owner filter backend; đồng thời giữ delete Order/Contract là quyền admin.
- Plan 033 phụ thuộc các quota, public preview, agent workflow và entitlement đã có để gom policy vào registry
  canonical, enforce theo tier và hiển thị cùng contract trong Admin mà không cần migration.
- Plan 034 phụ thuộc 033 để mở rộng cùng trang Admin bằng catalog quyền lợi HLV canonical, đồng thời bổ sung
  Tiptap TableKit độc lập với service quota và không mở mutation hoặc schema mới.
- Plan 035 phụ thuộc 017 và 030 vì mở rộng agent governance/validator hiện có bằng external upstream drift;
  dashboard chỉ đọc snapshot đã duyệt và không cho upstream tự sửa policy hoặc skill canonical.
- Plan 036 phụ thuộc 030 và 035 vì dùng workflow/validator hiện có cùng provenance Radar để thích nghi 13 finding có
  evidence; plan sửa đúng semantics baseline trước rồi mới thay local skill và không tự sửa canonical rules.
- Plan 037 phụ thuộc 025, 028C và 033 vì tái sử dụng packaged lookup, SEO/conversion index contracts và quota registry
  đã được xác minh; rollout giữ fail-closed cho provider trước khi áp production config/data operations.
- Plan 038 phụ thuộc Saved Meal Plan, Meal Scan, sitewide assistant và service-access policy hiện có để sửa đúng
  lifecycle SSE/access contract; plan không đổi quota, không persist Meal Scan và không thực hiện production write.
- Plan 039 phụ thuộc catalog Admin của 033 và các record cải tiến được thêm trong 038; plan tách current/history,
  sinh JSON/PDF read-only và không thêm schema hoặc mutation.
- Plan 040 phụ thuộc measurement/read model của 028A–028C, quota/catalog của 033, Saved Meal Plan hardening của 038
  và report lifecycle của 039; plan tách GA4 production, thêm bộ lọc đối tượng và Meal Plan constraints có nguồn.
- Plan 043 phụ thuộc catalog Food đã tinh gọn và contract Meal Plan/Food hiện tại; production chỉ là nguồn GET,
  còn mọi mutation bị khóa vào database local hoặc staging cô lập.
- Plan 044 phụ thuộc price contract và catalog test đã có; chỉ nạp observation có nguồn vào local, không thay macro
  hoặc mở rộng sang staging/production.
- Plan 047 phụ thuộc Progress Hub, Customer Dashboard, trainer workspace và HT Assistant đã có; plan chuẩn hóa
  estimate TDEE, thêm rubric Exercise optional và mở rộng read model cân nặng/vòng eo mà không backfill dữ liệu thật.
- Plan 048 phụ thuộc Radar nền và rate-limit semantics của 035–036; thêm nguồn GitHub động qua Admin/MongoDB nhưng giữ
  baseline Git-owned, không auto-install và không migration/backfill.
- Plan 072 phụ thuộc 047 và 071A vì tái sử dụng rubric, setup steps và Admin Exercise
  editor đã có; production chỉ là nguồn GET cho catalog bàn giao, không có mutation.
- Plan 073 phụ thuộc 058A/059 cho catalog và nutrition contract, cùng 072 cho pattern
  import JSON preview/commit; production tiếp tục chỉ là nguồn GET công khai.
- Plan 074 phụ thuộc 019/020 cho ownership/security contract, 033 cho quota registry và 066 cho
  release isolation; migration chỉ được chạy theo target/approval riêng.
- Plan 075 phụ thuộc catalog/report của 039 và các feature 047/060/062/067-069/071A/074 để cập nhật
  đúng evidence; presentation/feedback giữ nguyên API contract hiện có.
- Plan 085 tái sử dụng consent Meal Scan, recovery readiness, private media lifecycle và refresh-family
  hiện có để đóng bảy finding local; plan không bật provider backup, không gọi billing dashboard,
  không chạy migration/restore và không tạo recovery evidence mới.
- Plan 086 phụ thuộc notification/contract/Dashboard/HT Fitness+ đã có để tách rõ coaching và
  self-managed; preference mới default-off, không backfill, không đổi quota/payment và không ghi production.
- Plan 076 phụ thuộc Daily Journal/notification lifecycle và grouping sức khỏe đã ổn định; email
  mặc định opt-in false, có delivery idempotency và production flags vẫn tắt trước rollout riêng.
- Plan 077 phụ thuộc governance/skills/Radar hiện có; chỉ thêm gate deterministic và benchmark offline,
  không đổi product runtime, Search production hoặc quyền Git/production.
- Plan 078 phụ thuộc evidence/baseline của 077; chỉ thêm context/evidence/lease/state contracts và
  Search candidate offline, không tạo autonomous executor hoặc rollout product.
- Plan 079 phụ thuộc SEO fallback/prerender cùng contract Exercise/Recipe nutrition đã có; pin cohort
  20 detail URL, chuẩn hóa `mg` sang `g` tương thích ngược và tuyệt đối không tự deploy, submit GSC
  hoặc ghi dữ liệu production.
- Plan 080 phụ thuộc Radar/monitoring/agent harness hiện có; chuyển health polling sang Worker, giữ
  remediation ở Draft PR có human review và chỉ cập nhật snapshot Radar local, không deploy/push/merge.
- Plan 081 phụ thuộc policy thương mại, query state, media/profile và SePay ledger hiện có; thêm bonus
  snapshot server-authoritative cùng hai UI đã duyệt nhưng không migration, deploy hoặc ghi production.
- Plan 082 phụ thuộc auth/security governance của 019–020; harden một phiên refresh hiện hữu bằng CAS,
  family/JTI và absolute lifetime mà không migration, frontend change, deploy hoặc ghi dữ liệu thật.
- Plan 083 phụ thuộc governance/evidence/Radar hiện có cùng invariant Auth của 082; chỉ codify pattern
  đã xác minh vào rule, skill, workflow và eval, không copy upstream hoặc thay runtime/dữ liệu/môi trường.
- Plan 084 phụ thuộc toàn bộ thay đổi chưa rollout của 077–083; khóa provenance và exact SHA, tích hợp
  trên `origin/staging`, rồi bắt buộc local QA → staging acceptance → production approval/observation.

## Findings Considered and Rejected

- Refactor toàn bộ `Pricing.jsx`: rejected vì đây là known issue ngoài phạm vi; chỉ sửa khu vực trainer plans.
- Chạy migration hoặc retention cleanup trên dữ liệu thật: rejected trong implementation local; chỉ tạo migration/dry-run có cờ xác nhận.
- Viết lại Booking, OnlineCoaching hoặc WorkoutPlan cho Today Dashboard: rejected; Plan 003 bắt buộc compose/reuse các nguồn canonical hiện tại.
