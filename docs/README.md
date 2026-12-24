# Tài liệu HTCOACHINGWEB

Tài liệu được tổ chức theo vai trò để giữ root `docs/` gọn và giúp tìm đúng
nguồn canonical trước khi thay đổi code.

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `specs/` | Yêu cầu sản phẩm và quyết định nghiệp vụ canonical |
| `plans/` | Implementation plan đang hoặc sẽ được thực thi |
| `phases/` | Báo cáo, inventory và runbook gắn với Phase 0–10 |
| `audits/` | Audit codebase và contract xuyên lớp |
| `architecture/` | Thiết kế hạ tầng hoặc kiến trúc dùng lâu dài |
| `operations/` | Release checklist, production, staging và runbook vận hành |
| `reports/` | Báo cáo kỹ thuật không thuộc riêng một phase |
| `handoffs/` | Bàn giao context giữa các đợt làm việc |

## Điểm vào chính

- [Implementation plans](./plans/README.md)
- [Bài học rút từ quá trình làm (/improve)](./lessons.md)
- [HLV chính mặc định và effective coach](./specs/default-lead-coach.md)
- [Rollout HLV chính mặc định](./operations/runbooks/default-lead-coach.md)
- [Bàn giao resolver HLV chính — Plan089](./reports/089-effective-coach-delivery.md)
- [Session Governor cho Codex (đã ngừng — chuyển sang Claude Code)](./specs/codex-session-governor.md)
- [Today Dashboard spec](./specs/today-dashboard.md)
- [Wellness targets spec](./specs/wellness-targets.md)
- [Đánh giá bản thân cho HT Fitness+ spec (draft)](./specs/fitness-plus-self-assessment.md)
- [Trainer client workspace spec](./specs/trainer-client-workspace.md)
- [Workspace navigation spec](./specs/workspace-navigation.md)
- [Wallet/Account Query migration spec](./specs/wallet-account-query-migration.md)
- [Meal Scan spec](./specs/meal-scan.md)
- [App so với web: phần còn thiếu và phần ở lại web](./specs/app-web-parity.md)
- [Recipe community và nutrition mở rộng spec](./specs/recipe-community-and-nutrition.md)
- [Đồng bộ một chiều tài khoản kiểm thử giữa môi trường](./specs/single-account-environment-sync.md)
- [Value-first public journey spec](./specs/value-first-public-journey.md)
- [SEO & Conversion Analytics spec](./specs/seo-conversion-analytics.md)
- [Meal Plan personalization and safety spec](./specs/meal-plan-personalization-and-safety.md)
- [Home section media management spec](./specs/home-section-media-management.md)
- [Agent workflow modernization spec](./specs/agent-workflow-modernization.md)
- [Agent harness reliability và Search quality spec](./specs/agent-harness-reliability-and-search-quality.md)
- [Agent harness supervision và Search pilot spec](./specs/agent-harness-supervision-and-search-pilot.md)
- [Upstream Skill Radar spec](./specs/upstream-skill-radar.md)
- [Serverless incident response và Radar reliability](./specs/serverless-incident-response-and-radar-reliability.md)
- [Sitewide AI Assistant context and guest access spec](./specs/sitewide-ai-assistant.md)
- [Explicit AI Memory pilot spec](./specs/ai-explicit-memory.md)
- [HT Assistant hardening và scale readiness spec](./specs/ai-assistant-hardening-and-scale-readiness.md)
- [Vibi + Brave production profile](./specs/vibi-production-profile.md)
- [Thử DeepSeek cho HT Assistant trên staging — spec approved](./specs/deepseek-staging-provider-trial.md)
- [HT Assistant fitness-first và Knowledge Base có bằng chứng](./specs/fitness-first-ai-and-knowledge-quality.md)
- [Rollout embedding Knowledge Base trên staging](./specs/knowledge-base-embedding-staging-rollout.md)
- [Service access policy spec](./specs/service-access-policy.md)
- [Containerized backend runtime spec](./specs/containerized-backend-runtime.md)
- [TDEE, độ phức tạp bài tập và Tiến trình cơ thể spec](./specs/tdee-exercise-body-progress.md)
- [Báo cáo coaching, điều hướng tiến trình và thông báo đúng ngữ cảnh](./specs/coaching-reports-progress-and-notifications.md)
- [Biểu đồ Tiến trình cơ thể theo báo cáo tuần](./specs/body-progress-chart.md)
- [Biểu đồ Mức độ thực hiện và Sức khỏe trung bình](./specs/progress-compliance-wellness-charts.md)
- [Ảnh chữ ký Bên A và kỳ báo cáo tuần linh hoạt](./specs/contract-signature-upload-and-reporting-periods.md)
- [Promotion release và acceptance staging có ghi dữ liệu an toàn](./specs/release-promotion-and-staging-acceptance.md)
- [Sửa lỗi publish Knowledge Entry draft](./specs/knowledge-draft-publication-repair.md)
- [GitHub Actions runtime và release closure](./specs/github-actions-runtime-and-release-closure.md)
- [Tự động đối soát chuyển khoản và cộng ví qua SePay spec](./specs/automatic-wallet-deposit-settlement.md)
- [Thưởng nạp ví theo bậc và thiết kế lại Profile HLV](./specs/wallet-deposit-bonus-and-trainer-profile-redesign.md)
- [P1 security hardening và nghiệp vụ HLV](./specs/security-hardening-and-trainer-operations.md)
- [Refresh-session security hardening](./specs/refresh-session-security.md)
- [Provider-independent security and operations hardening](./specs/provider-independent-security-and-operations-hardening.md)
- [Chuẩn hóa pattern kỹ thuật upstream đã xác minh](./specs/upstream-engineering-pattern-adoption.md)
- [Catalog tính năng, phản hồi thao tác và nhóm Mục tiêu sức khỏe](./specs/customer-feature-catalog-submit-feedback-and-health-goals.md)
- [Email buổi sáng nhắc cập nhật Mục tiêu sức khỏe](./specs/morning-health-email-reminder.md)
- [Email thông báo khách hàng và Dashboard tự quản lý](./specs/customer-notifications-and-fitness-dashboard.md)
- [Nhận diện HTCOACHING và kết quả đo thành phần cơ thể](./specs/brand-system-and-body-assessments.md)
- [Bàn giao Plan 087: nhận diện và kết quả đo](./reports/087-brand-body-assessment-delivery.md)
- [Rollout index kết quả đo thành phần cơ thể](./operations/runbooks/body-assessment-indexes.md)
- [Service access and quota matrix 2026-08-07](./reports/service-access-matrix-2026-08-07.md)
- [SEO indexing remediation evidence 2026-08-10](./reports/seo-indexing-remediation-2026-08-10.md)
- [Architecture Decision Records](./architecture/adr/README.md)
- [AI Technology Radar](./architecture/ai-technology-radar.md)
- [Release checklist](./operations/release-checklist.md)
- [Production release report 2026-09-16](./operations/production/production-release-report-2026-09-16.md)
- [Cập nhật tính năng khi upgrade dịch vụ](./operations/provider-upgrade-playbook.md)
- [Quy định JSON hướng dẫn và độ phức tạp bài tập](./operations/exercise-setup-json-rules.md)
- [Danh sách bài tập và mô tả trên production](./operations/production-exercises-for-setup.md)
- [Quy định JSON dinh dưỡng công thức](./operations/recipe-nutrition-json-rules.md)
- [Danh sách công thức và nguyên liệu trên production](./operations/production-recipes-for-nutrition.md)
- [Incident runbook](./operations/runbooks/incident-runbook.md)
- [Serverless incident response runbook](./operations/runbooks/serverless-incident-response.md)
- [SePay wallet settlement runbook](./operations/runbooks/sepay-wallet-deposit-settlement.md)
- [Single-account environment sync runbook](./operations/runbooks/single-account-environment-sync.md)
- [Trainer showcase data sync runbook](./operations/runbooks/showcase-data-sync.md)
- [Today Dashboard Release B runbook](./operations/runbooks/today-dashboard-release-b.md)
- [Today Dashboard Phase 5–6 runbook](./operations/runbooks/today-dashboard-phase5-6.md)
- [Wellness targets runbook](./operations/runbooks/wellness-targets.md)
- [Today Dashboard completion audit 2026-07-29](./audits/today-dashboard-completion-audit-2026-07-29.md)
- [Security audit 2026-08-02](./audits/security-audit-2026-08-02.md)
- [Security coverage ledger 2026-08-02](./audits/security-coverage-ledger-2026-08-02.md)
- [Render chạy Node trực tiếp](./operations/runbooks/render-native-runtime.md)
- [Docker backend runtime runbook](./operations/runbooks/docker-runtime.md)
- [Security workflow skill drift audit 2026-08-02](./audits/2026-08-02-security-workflow-skill-drift.md)
- [Audit phản hồi submit/mutation 2026-08-29](./audits/2026-08-29-submit-feedback-audit.md)
- [Backend foundations and advanced concepts audit 2026-08-13](./audits/backend-foundations-and-advanced-concepts-2026-08-13.md)
- [Skill Radar audit 2026-08](./audits/2026-08-skill-radar.md)
- [Production rollback](./operations/runbooks/production-rollback-runbook.md)
- [Release promotion và live staging acceptance](./operations/runbooks/release-promotion.md)
- [Refresh-session cutover (Plan 082)](./operations/runbooks/refresh-session-cutover.md)
- [Provider usage monitoring](./operations/runbooks/provider-usage-monitoring.md)
- [Staging Knowledge Base re-embed và rollback](./operations/runbooks/staging-knowledge-base-reembed.md)
- [Production Knowledge Base source review](./operations/runbooks/production-knowledge-base-source-review.md)

## Quy ước

- File mới thuộc một phase phải đặt trong `phases/phase-XX/`.
- Spec và plan không đặt trong phase report; chúng có lifecycle riêng trong
  `specs/` và `plans/`.
- Khi di chuyển tài liệu, phải cập nhật cả Markdown links lẫn path được nhúng
  trong code, runbook hoặc output observability.
- Không lưu secret, dữ liệu production hoặc bản export database trong `docs/`.
