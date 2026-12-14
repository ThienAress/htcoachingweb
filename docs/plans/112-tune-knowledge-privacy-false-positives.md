# Plan 112: Giảm nhận diện nhầm của bộ lọc quyền riêng tư Knowledge Base

> **Hướng dẫn thực thi**: Làm tuần tự từng step. Chạy mọi verification và xác nhận kết quả trước khi sang step kế. Gặp STOP condition thì dừng
> và báo cáo, không improvise.
>
> **Drift check (chạy đầu tiên)**: `git log -5 --oneline -- server/src/services/ai/knowledgePrivacy.js server/src/services/ai/personalHealthData.js`
> và so excerpt trong "Current State". Không khớp thì STOP.

Spec canonical: [`docs/specs/knowledge-privacy-false-positive-tuning.md`](../specs/knowledge-privacy-false-positive-tuning.md).

## Status

- **Priority**: P1
- **Complexity**: COMPLEX
- **Effort**: M
- **Risk**: HIGH (bộ lọc quyền riêng tư; sai theo hướng nới có thể để lọt dữ liệu cá nhân vào kho kiến thức)
- **Depends on**: Plan 096C (cùng nhóm 28 bản nháp)
- **Category**: security
- **Planned at**: 2026-10-22
- **Lifecycle**: IN PROGRESS
- **Verification**: FOCUSED
- **Rollout**: NOT STARTED
- **Owner**: root
- **Updated at**: 2026-10-22

## Why This Matters

Admin bấm "Cập nhật" mục kiến thức production (ví dụ "Skinny Fat") và nhận lỗi chung "không được chứa dữ liệu sức khỏe hoặc định danh cá nhân" dù đã có nguồn.
Chạy bộ lọc offline cho thấy nguyên nhân là nhận diện nhầm: thuật ngữ thể hình viết hoa bị coi là tên người, dòng dẫn nguồn có chữ "Sports Medicine"
bị coi là sức khỏe cá nhân, DOI/PMID trong tiêu đề nguồn bị coi là mã định danh. Cùng bộ lọc còn chặn các câu khách hay hỏi ("Em bị béo bụng thì nên tập gì?")
ở bước tìm kiếm nội bộ. 28/28 bản nháp production đang không xuất bản được (Plan 096C). Mục tiêu: nới đúng chỗ nhận diện nhầm, giữ chặn mọi định danh và dữ liệu y tế
cụ thể gắn với một người.

## Current State

- `server/src/services/ai/knowledgePrivacy.js` (1797 dòng): `validateKnowledgeEntryPrivacy` (dòng 1637) ghép question, matchedQuestion, answer, variants, tags thành một khối rồi kiểm
  `containsSensitivePersonalHealth` (1191) → `hasDirectKnowledgeIdentifier` trên nội dung và metadata nguồn → `extractContextualPrivateNames` / `extractUnboundPrivateNames`
  (tên riêng viết hoa) → heuristic metadata nguồn → `sourceUrlPrivateRecordRisk`. Lý do trả về: `sensitive_personal_health`, `direct_identifier`, `ambiguous_person_identity`.
- `prepareKnowledgeRetrievalQuery` (1579) và `prepareExternalKnowledgeQuery` (1525): lọc truy vấn tìm kiếm nội bộ và gửi ra ngoài; có trường `eligible`, `redacted`.
- `server/src/services/ai/personalHealthData.js` (365 dòng): nhận diện dữ liệu sức khỏe cá nhân.
- `server/src/controllers/knowledgeBase.controller.js`: `validateFullKnowledgeEntry` (260) gọi validator ở `createEntry` (~433), `updateEntry` (~534), tạo từ cuộc trò chuyện và gợi ý AI; trả 400 `KNOWLEDGE_QUERY_SENSITIVE`
  với thông báo chung.
- Test hiện có: `server/src/services/ai/__tests__/knowledgePrivacy.test.js`, `.generalSyntax`, `.generalTerms`, `.organizationAcronym`, `.publicFigureLookup`, `.publicRole`, và `personalHealthData.test.js`.
- Bằng chứng offline (2026-10-22, mục "Skinny Fat", chỉ đọc):
  - tiêu đề nguồn có `(DOI: … ) (PMID: …)` → `direct_identifier`;
  - câu "Ưu tiên … Body Recomposition (Tăng cơ, giảm mỡ cùng lúc)." và "…(Progressive Overload) — …" → `ambiguous_person_identity`;
  - "Cardio: …hỗ trợ tim mạch." và "Nguồn tham khảo: NASM (National Academy of Sports Medicine)…" → `sensitive_personal_health`;
  - "Em bị béo bụng…", "Mình bị thừa cân 10kg…", "Tôi bị đau lưng…", "Tôi bị tiểu đường type 2…" → bị chặn cả ở mục kiến thức lẫn truy vấn nội bộ.
- Production: 67 mục (28 nháp, 39 đã xuất bản). Không commit nội dung KB production vào repo (Plan 096C).

## Commands You Will Need

| Mục đích | Lệnh (PowerShell, tại root repo) | Mong đợi |
|---|---|---|
| Test bộ lọc | `fnm exec --using=22.23.1 cmd /c "cd server && npx vitest run src/services/ai/__tests__/knowledgePrivacy.test.js src/services/ai/__tests__/knowledgePrivacy.generalSyntax.test.js src/services/ai/__tests__/knowledgePrivacy.generalTerms.test.js src/services/ai/__tests__/knowledgePrivacy.organizationAcronym.test.js src/services/ai/__tests__/knowledgePrivacy.publicFigureLookup.test.js src/services/ai/__tests__/knowledgePrivacy.publicRole.test.js src/services/ai/__tests__/personalHealthData.test.js"` | pass |
| Server unit | `npm run test:unit:server` | pass |
| Cấu hình agent | `npm run agents:validate` | ALL PASS |
| Inventory | `npm run agents:inventory` rồi `npm run agents:inventory:check` | đồng bộ |
| Secret | `npm run security:secrets` | pass |

## Scope

**In scope**
- `server/src/services/ai/knowledgePrivacy.js`, `server/src/services/ai/personalHealthData.js`, module hằng số thuật ngữ mới trong `server/src/services/ai/` (nếu cần).
- Test tương ứng trong `server/src/services/ai/__tests__/`.
- Docs: spec này, `docs/specs/fitness-first-ai-and-knowledge-quality.md` (mục chính sách), `docs/plans/README.md`, `plan-state.json`, `traceability/112.json`.
- Quy tắc lưu ý bác sĩ trong prompt trợ lý chỉ khi Step 6 chứng minh còn thiếu (dùng skill `ai-chat-system`).

**Out of scope**
- Schema, route, auth, quota, client, thông báo lỗi chung (đề xuất hiển thị lý do cụ thể là follow-up).
- Tiểu sử VĐV công khai có năm sinh và chuyện gia đình (Plan 096C).
- Sửa, xuất bản hay xóa mục nào trên production; chạy migration hoặc script ghi dữ liệu.

## Steps

### Step 1: Đo baseline trên 67 mục production (chỉ đọc, chỉ ghi số đếm)

Đọc 67 mục qua phiên admin (`GET /api/knowledge-base` và `/:id/variants`), chạy `validateKnowledgeEntryPrivacy` offline và ghi: số mục theo lý do, số câu/cụm gây lỗi theo nhóm
(thuật ngữ viết hoa, dẫn nguồn, từ y khoa, DOI/PMID, tự mô tả, định danh thật). Bản chụp chỉ nằm trong scratchpad, bị xóa sau khi đo; báo cáo chỉ có số đếm và id rút gọn.

**Behavior**: có bảng baseline "mục × lý do" và danh sách nhóm nhận diện nhầm xếp theo số mục ảnh hưởng.
**Blast radius**: không có file repo nào đổi (kết quả ghi vào plan này).
**Depends on**: owner cho phép đường chuyển dữ liệu từ trình duyệt về máy (cần máy nhận cục bộ hoặc chuyển theo từng đoạn).
**Verify**: bảng baseline được dán vào mục "Kết quả đo" cuối plan; `git status` không có file dữ liệu KB.

### Step 2: Viết test đỏ cho từng nhóm (RED)

Thêm test tổng hợp (câu tự viết, không dùng nội dung production) cho: thuật ngữ viết hoa, dẫn nguồn, từ y khoa ngữ cảnh chung, DOI/PMID trong tiêu đề nguồn, tự mô tả tình trạng thông thường (cả ở truy vấn nội bộ), **và** các ca phải vẫn bị chặn
(số điện thoại, email, ngày sinh, địa chỉ, "Tôi tên là … bị …", kết quả xét nghiệm, thuốc kèm liều, URL bản ghi riêng tư).

**Behavior**: bộ test mới đỏ đúng chỗ nhận diện nhầm, xanh ở các ca chặn.
**Blast radius**: `server/src/services/ai/__tests__/knowledgePrivacy.falsePositives.test.js` (mới).
**Depends on**: Step 1 (danh sách thuật ngữ).
**Verify**: chạy file test mới → chỉ các ca nhận diện nhầm đỏ; các test hiện có vẫn xanh.

### Step 3: Thuật ngữ viết hoa, dẫn nguồn và từ y khoa ngữ cảnh chung

Bổ sung danh sách thuật ngữ thể hình/dinh dưỡng và tổ chức nổi tiếng cho nhánh tên riêng; chỉ coi từ y khoa là sức khỏe cá nhân khi có dấu hiệu ngôi thứ nhất hoặc đối tượng cụ thể.
Sửa nhỏ nhất ở `extractUnboundPrivateNames`, `extractContextualPrivateNames`, `containsSensitivePersonalHealth`.

**Behavior**: câu giáo dục có thuật ngữ viết hoa và dòng dẫn nguồn qua; ca "vẫn chặn" của Step 2 vẫn chặn.
**Blast radius**: `knowledgePrivacy.js`, `personalHealthData.js`, module hằng số.
**Depends on**: Step 2.
**Verify**: toàn bộ lệnh "Test bộ lọc" → pass; không kỳ vọng cũ nào bị đổi (nếu đổi, ghi lý do vào plan).

### Step 4: DOI/PMID trong tiêu đề nguồn

Cho phép đúng mẫu `DOI: 10.\d{4,9}/…` và `PMID: \d{6,9}` chỉ trong tiêu đề nguồn (`sourceMetadataFields`); các trường khác giữ nguyên chặn mã định danh.

**Behavior**: nguồn PubMed giữ nguyên tiêu đề có DOI/PMID mà không bị chặn; cùng chuỗi trong câu trả lời vẫn bị chặn.
**Blast radius**: `knowledgePrivacy.js` (`hasDirectKnowledgeIdentifier` theo ngữ cảnh trường).
**Depends on**: Step 2.
**Verify**: test AC-004 hai chiều pass; test hiện có pass.

### Step 5: Tự mô tả tình trạng thông thường (bậc 2)

Cho phép xưng ngôi thứ nhất kèm tình trạng thông thường khi không có định danh, ở `validateKnowledgeEntryPrivacy` và `prepareKnowledgeRetrievalQuery`; giữ chặn khi có định danh hoặc dữ liệu y tế cụ thể (bậc 1).

**Behavior**: "Tôi bị skinny fat…", "Em bị béo bụng…", "Tôi bị đau lưng…", "Tôi bị tiểu đường type 2…" được chấp nhận; cùng câu kèm tên, số điện thoại hoặc kết quả xét nghiệm vẫn bị chặn.
**Blast radius**: `knowledgePrivacy.js`, `personalHealthData.js`.
**Depends on**: Step 3.
**Verify**: test AC-005, AC-006, AC-007 pass; `npm run test:unit:server` pass.

### Step 6: Truy vấn gửi ra ngoài và lưu ý bác sĩ

(a) Xác nhận bằng test rằng `prepareExternalKnowledgeQuery` không để mô tả bệnh cá nhân hoặc định danh ra ngoài; nếu bậc 2 làm hở thì chặn lại hoặc cắt phần mô tả (`redacted: true`).
(b) Kiểm trợ lý có nói lưu ý tham khảo bác sĩ khi khách nêu bệnh lý nặng (đọc system prompt và chạy bộ AI eval hiện có theo skill `ai-chat-system`); chỉ thêm một dòng quy tắc nếu thiếu.

**Behavior**: truy vấn gửi ra ngoài giữ mức chặt hiện tại; trả lời cho bệnh lý nặng có lưu ý bác sĩ.
**Blast radius**: `knowledgePrivacy.js` (truy vấn ngoài), có thể một dòng trong prompt ở `server/src/services/ai/`.
**Depends on**: Step 5.
**Verify**: test AC-008, AC-009 pass; nếu sửa prompt thì `npm run test:ai-eval` pass.

### Step 7: Đo lại, rà bảo mật, cập nhật tài liệu

Chạy lại phép đo Step 1 với code mới. Yêu cầu: số mục bị chặn giảm, 0 mục đã xuất bản bị chặn thêm, các ca định danh thật vẫn bị chặn. Cho `security-reviewer` rà diff; cập nhật spec chất lượng kiến thức và `traceability/112.json`.

**Behavior**: có bảng trước/sau và kết luận review.
**Blast radius**: docs; không đổi code ngoài sửa theo review.
**Depends on**: Step 6.
**Verify**: `npm run test:unit:server`, `npm run agents:validate`, `npm run agents:inventory:check`, `npm run security:secrets` đều pass; review không có finding chặn.

### Step 8: PR vào staging và kiểm lại bằng tay

Mở PR vào `staging`; sau khi merge và deploy (theo skill `staging-verify`), admin thử lại thao tác "Cập nhật" trên mục kiến thức tương tự ở staging. Production chỉ nhận thay đổi qua quy trình release thông thường (`.claude/rules/release-promotion.md`), không bấm "Cập nhật" hay xuất bản thay owner.

**Behavior**: mục từng bị chặn lưu được trên staging.
**Blast radius**: không.
**Depends on**: Step 7.
**Verify**: bảng `PASS | FAIL | NOT RUN` của `staging-verify`.

## Test Plan

- Test tổng hợp mới `knowledgePrivacy.falsePositives.test.js` (Step 2) chia theo AC-001 … AC-009, mỗi nhóm có ca "cho qua" và ca "vẫn chặn".
- Giữ nguyên các test `knowledgePrivacy*` và `personalHealthData` hiện có; mô hình cấu trúc theo `knowledgePrivacy.generalTerms.test.js`.
- Expected value viết tay từ ví dụ, không tính lại bằng chính regex của code.
- `npm run test:unit:server` toàn bộ trước khi mở PR.

## Done Criteria

- [ ] Bảng baseline (Step 1) và bảng sau khi sửa (Step 7) nằm trong plan; 0 mục đã xuất bản bị chặn thêm.
- [ ] Mọi ca "vẫn chặn" (số điện thoại, email, ngày sinh, địa chỉ, tên + thông tin cá nhân, xét nghiệm, thuốc kèm liều, URL riêng tư) pass.
- [ ] Test `knowledgePrivacy*` và `personalHealthData` hiện có pass; kỳ vọng đổi (nếu có) có lý do.
- [ ] `security-reviewer` không có finding chặn.
- [ ] Không có nội dung Knowledge Base production trong repo hoặc log; scratchpad đã xóa bản chụp.
- [ ] Không có thao tác ghi nào lên production.
- [ ] `docs/plans/README.md`, `plan-state.json`, `traceability/112.json` cập nhật.

## STOP Conditions

- Code ở "Current State" không khớp (validator đã đổi cấu trúc).
- Một ca "vẫn chặn" trở thành cho qua và không sửa được mà không làm hở thêm ca khác.
- Cần đổi hành vi truy vấn gửi ra ngoài ngoài mức đã mô tả, hoặc sửa prompt ngoài một dòng lưu ý.
- Số đo cho thấy mục đã xuất bản bị chặn thêm sau thay đổi.
- Cần ghi, sửa, xuất bản hoặc xóa mục trên production để kiểm chứng.
- Verification thất bại hai lần sau sửa có căn cứ.

## Maintenance Notes

- Mọi thuật ngữ thêm vào danh sách cho qua phải có test "vẫn chặn" tương ứng cho cùng dạng câu có định danh.
- Reviewer soi: nhánh cho qua không dựa vào vai trò admin; không có đường cho dữ liệu từ cuộc trò chuyện vượt qua bậc 1; không log nội dung.
- Follow-up deferred: hiển thị lý do cụ thể (không lộ nội dung) trong lỗi cho admin; quyết định riêng cho tiểu sử VĐV công khai (Plan 096C).

## Kết quả đo

(điền ở Step 1 và Step 7)

### Baseline (Step 1, 2026-10-22, từ file xuất của nút "Tải toàn bộ": 67 mục, 28 nháp và 39 đã xuất bản)

- Bộ lọc hiện tại chặn **62/67** mục (28/28 nháp, 34/39 đã xuất bản): `sensitive_personal_health` 50, `ambiguous_person_identity` 12.
- Phần gây chặn theo thành phần: câu trả lời (sức khỏe 45, tên người 15), biến thể câu hỏi (tên người 44, sức khỏe 27), câu hỏi (tên người 22), nguồn (DOI/PMID 5).
- Nhóm nhận diện nhầm xác định bằng cách đo từng hàm: thuật ngữ thể hình viết hoa (Body Recomposition, Fat Burner, Mass Gainer...), địa danh/tổ chức (Việt Nam, Hoa Kỳ, NASM...), từ chức năng đầu câu (Nếu, Không, Khi...), tiêu đề tài liệu chứa từ y khoa, DOI/PMID trong nguồn, mô tả tình trạng thông thường (bậc 2). Tên vận động viên công khai (tiểu sử) thuộc Plan 096C, không đổi ở đây.

### Step 3 (2026-10-22)

- Thêm `server/src/services/ai/knowledgeGeneralTerms.js` (từ vựng khái niệm chung, tiêu đề tài liệu) và 8 từ chức năng vào `NON_NAME_CAPITALIZED_STARTS`.
- Đo lại: **53/67** mục còn bị chặn (từ 62); 14 mục hợp lệ (11 đã xuất bản, 3 nháp). 0 mục hợp lệ trước đó bị chặn thêm.
- Test bộ lọc cũ 657/657 pass; test mới AC-001/002/003 và các ca "vẫn chặn" pass; AC-004 (Step 4) và AC-005 (Step 5) còn đỏ theo kế hoạch.

### Step 4 (2026-10-22)

- Thêm `stripBibliographicIdentifiers` trong `knowledgePrivacy.js`: bỏ qua DOI (có nhãn `DOI:` hoặc `doi.org/`) và PMID (có nhãn) chỉ ở tiêu đề/nhà xuất bản và URL nguồn; hậu tố DOI có dạng số điện thoại Việt Nam vẫn bị chặn.
- Đo lại 67 mục: nguồn bị chặn vì mã định danh giảm từ 5 xuống **0**. Số mục bị chặn toàn bộ vẫn 53 vì các phần khác (biến thể "Tôi bị...", nội dung "khách hàng bị...", tiểu sử vận động viên) còn lại thuộc Step 5 và Plan 096C.
- Còn lại ngoài phạm vi: 3 câu trả lời chứa số điện thoại và email liên hệ của HTCOACHING (thông tin liên hệ doanh nghiệp) bị chặn đúng theo bậc 1; cần quyết định riêng nếu muốn cho phép liên hệ doanh nghiệp đã đăng ký.
- Test bộ lọc: 666/666 pass; nhóm test Knowledge: 26 file / 833 test pass. Test AC-005 (tự mô tả tình trạng) chưa đưa vào commit, thêm ở Step 5.

### Rà soát bảo mật độc lập (Step 3 và 4, 2026-10-22)

- `security-reviewer`: 0 BLOCK/HIGH. 1 MED đã sửa: pattern DOI nuốt toàn bộ phần đuôi nên email, số điện thoại hoặc token sau `doi.org/10.x/...?email=...` lọt qua; nay DOI chỉ gồm ký tự hợp lệ, phần dư vẫn được kiểm định danh, và DOI có đoạn số giống số điện thoại Việt Nam vẫn bị chặn. 1 LOW đã sửa: địa danh/danh hiệu trong từ vựng không còn bị hạ chữ thường khi đứng sau từ xưng hô (Chị/Ông/Ms...), nên "Chị Thanh Hóa" vẫn bị coi là tên.
- Rủi ro còn lại đã biết: CCCD 12 chữ số nằm trong hậu tố DOI không phân biệt được với DOI số thật (ví dụ 201010050); chấp nhận vì chỉ áp ở tiêu đề/URL nguồn do admin nhập.
- Ngoài phạm vi review: `sourceUrlPrivateRecordRisk`, phía controller (ai được tạo entry kèm nguồn).

### Step 5 (2026-10-22): nêu bệnh thông thường không kèm danh tính

Chính sách chủ sở hữu chốt: khách xưng "tôi" hoặc nói "khách hàng bị cao huyết áp" là bình thường; chỉ chặn khi kèm họ tên, số điện thoại, email, ngày sinh hoặc số đo/thuốc cụ thể.

- `containsPersonalHealthData(value, { allowCommonConditions })` và `containsSensitivePersonalHealth` có tùy chọn mới, bật ở `validateKnowledgeEntryPrivacy` (mục kiến thức) và `prepareKnowledgeRetrievalQuery` (tìm kiếm nội bộ). **Không** bật ở `prepareExternalKnowledgeQuery` (truy vấn gửi ra ngoài) và `prepareKnowledgeSuggestionPair` (gợi ý từ cuộc trò chuyện).
- Vẫn chặn khi bật: chủ thể có tên riêng, số đo hoặc giá trị xét nghiệm, tên thuốc cụ thể, tự khai chẩn đoán ("được chẩn đoán", "bác sĩ chẩn đoán tôi"), bệnh của người thân, biến cố lâm sàng (phẫu thuật, điều trị, ngất), triệu chứng cấp (đau ngực, khó thở), ý định tự hại, sốt kèm số đo.
- Bổ sung tên chung khiến bộ dò tên nhầm: từ vựng dinh dưỡng/bài tập, tiền tố tổ chức (Báo, Viện, Hội, Journal of...), "Chỉ nên", "an toàn", "bình thường" viết thường, "hệ thần kinh".
- Đo lại 67 mục production sau rà soát bảo mật: **23 hợp lệ** (trước đó 5), 44 còn bị chặn, **0 mục hợp lệ trước đó bị chặn thêm**. Phần còn lại chủ yếu là tiểu sử vận động viên (Plan 096C), số điện thoại/email liên hệ của HTCOACHING (bậc 1) và đuôi dài các câu tiếng Việt cần tinh chỉnh tiếp.
- Test cũ đổi kỳ vọng có lý do: các ca "Tôi bị PCOS", "I have migraine/eczema/Crohn/MS/narcolepsy", "I have a fever after training", "Khách hàng mọi người bị tiểu đường" từ "luôn chặn" sang "cho qua ở mục kiến thức và tìm kiếm nội bộ, vẫn chặn ở truy vấn gửi ra ngoài và AI Suggest"; test tích hợp Search Test đổi sang truy vấn có tên thuốc ("I take prednisone...") để giữ mục đích chặn trước nhà cung cấp embedding.

### Rà soát bảo mật độc lập (Step 5, 2026-10-22)

Lần rà đầu tìm ra 2 BLOCK, 3 HIGH, 1 MED trên bản nháp đầu của bước 5; toàn bộ đã sửa kèm test hồi quy trước khi mở PR:
- Che theo tiền tố tổ chức ("Viện/Hội/Bộ + tên") làm lọt tên người cạnh bệnh và làm lỏng truy vấn gửi ra ngoài: bỏ cơ chế đó, chỉ giữ cụm tên tổ chức/ấn phẩm cụ thể; thuật ngữ đứng liền sau một từ viết hoa ("Hùng Deadlift") không còn bị hạ chữ thường.
- Chế độ nêu bệnh thông thường quá lỏng (người thân, tự khai chẩn đoán, phẫu thuật/nhập viện/điều trị, ung thư/HIV/suy thận/thai kỳ/tự kỷ, số đo, thuốc có tên, tự giới thiệu tên): đổi sang chặn khi đi cùng chủ thể cá nhân hoặc vai trò chung.
- Quy tắc "chủ ngữ có dấu" và "Minh" làm lọt tên riêng: chỉ áp cho cụm 4 từ trở lên; "minh" là đại từ chỉ khi viết "mình".
- Truy vấn tìm kiếm nội bộ cho qua khi có số điện thoại, email, mã, tên: dùng mức chặn đầy đủ khi truy vấn mang danh tính.
- Lần rà thứ hai còn 1 HIGH và 1 MED, đã sửa: ngày sinh đứng cạnh bệnh, thuốc bôi/dán có tên (Salonpas, Voltaren gel).
- Còn lại, chấp nhận hoặc chờ chủ sở hữu: "Tôi bị đau lưng, ở Hà Nội" và "bác sĩ bảo nghỉ" cho qua; "sau sinh" cho qua; "Sinh ngày ..." đứng một mình ở câu hỏi cho qua (có sẵn từ trước, do ngày sinh người nổi tiếng đã được xác minh); câu ngắn "Khách hàng bị huyết áp cao" đứng riêng vẫn bị chặn (an toàn hơn, lệch chính sách).

### Thông tin liên hệ doanh nghiệp và thông tin nhạy cảm (2026-10-22)

- Quyết định chủ sở hữu: 3 câu trả lời có số điện thoại/email của HTCOACHING được viết lại thành "liên hệ qua form" (không thêm danh sách liên hệ được phép, giữ chặn bậc 1). Nội dung thay thế do admin dán vào Knowledge Base production; plan không ghi gì lên production.
- System prompt thêm quy tắc: bệnh thông thường user tự nêu thì trả lời bình thường kèm nhắc bác sĩ; khi user gửi định danh hoặc hồ sơ nhạy cảm (số điện thoại, email, CCCD, ngày sinh, xét nghiệm, đơn thuốc) thì không lặp lại, không báo lỗi kỹ thuật, nói nhẹ nhàng đây là thông tin nhạy cảm và đề nghị gửi qua [Form liên hệ](/#contact) để HLV kiểm tra. `AI_PROMPT_CONTRACT_VERSION` tăng lên `2026-10-22.v1`.
- Từ vựng chung thêm "HTCOACHING", "HLV", "Gói PT".

### Đổi chính sách: chỉ chặn danh tính (2026-10-22, chủ sở hữu)

Chủ sở hữu thấy mức chặn bước 5 còn gắt (ví dụ "Mẹ tôi bị tiểu đường" bị chặn dù chỉ mô tả): trợ lý không đưa nhận định, luôn khuyên hỏi bác sĩ, và các trợ lý AI phổ biến không chặn nội dung kiểu này. Chính sách mới: **chỉ chặn danh tính** (tên riêng, số điện thoại, email, ngày sinh, số định danh, địa chỉ, giới thiệu tên); bệnh, thuốc, số đo, bệnh của người thân, chẩn đoán, sự kiện lâm sàng và triệu chứng được cho qua.

- Tùy chọn đổi tên thành `identityOnly` (`containsPersonalHealthData`, `containsSensitivePersonalHealth`); bản mã nháp dài của bước 5 (người thân, chẩn đoán, sự kiện lâm sàng, nhóm bệnh nhạy cảm, số đo, thuốc) được gỡ, `personalHealthData.js` quay về bản trước bước 5 cộng nhánh `identityOnly` ngắn. Vẫn chặn: chủ thể có tên riêng, ngày sinh, tự giới thiệu tên, ý định tự hại.
- Truy vấn tìm kiếm nội bộ có số điện thoại, email, mã hoặc tên dùng mức chặn đầy đủ. **Truy vấn gửi ra ngoài và AI Suggest giữ nguyên mức chặt.**
- System prompt: bệnh, thuốc, số đo của bản thân hoặc người thân được trả lời bình thường kèm nhắc bác sĩ, không đưa nhận định chẩn đoán; chỉ thông tin định danh mới hướng dẫn gửi qua Form liên hệ. `AI_PROMPT_CONTRACT_VERSION` lên `2026-10-22.v2`.
- Test cũ đổi kỳ vọng có lý do: các ca nội dung sức khỏe không định danh từ "luôn chặn" sang "cho qua ở mục kiến thức và tìm kiếm nội bộ, vẫn chặn ở truy vấn ngoài"; ca Search Test dùng truy vấn có tên và số điện thoại.
- Đo lại 67 mục production: **28 hợp lệ** (trước đó 5), 0 mục bị chặn thêm.

### Chính sách cuối: chỉ chặn số điện thoại, CCCD, địa chỉ nhà, link web đen và mã script (2026-10-22, chủ sở hữu)

Chủ sở hữu quyết định tiếp: **cho phép cả tên riêng**; chỉ không cho phép số điện thoại, CCCD/số định danh, địa chỉ nhà, đường dẫn web đen/cá cược và đoạn mã script. Mọi thứ khác (bệnh, thuốc, số đo, người thân, chẩn đoán, tên riêng) được cho qua ở mục kiến thức và tìm kiếm nội bộ.

- `validateKnowledgeEntryPrivacy` bỏ hẳn chặn tên riêng; nguồn dùng chế độ `identityOnly`; thêm kiểm `forbidden_content` mới (`knowledgeForbiddenContent.js`: link cá cược/người lớn/rút gọn link trong URL hoặc tên miền, và mã script như `<script>`, `javascript:`, `onerror=`, `eval(`, `document.cookie`, PHP, SQL phá hoại). `prepareKnowledgeRetrievalQuery` cũng chặn nội dung bị cấm và vẫn che số điện thoại, email, mã, địa chỉ; tên riêng không còn bị chặn hay làm ngưng tìm kiếm nội bộ.
- Địa chỉ nhà không cần nhãn: thêm `STREET_ADDRESS_PATTERN` (số nhà, ngõ/hẻm/phố/đường + tên riêng, "25 Nguyễn Huệ, quận 1", "123 Main Street"); "100 đường huyết" không bị nhầm.
- **Cập nhật cùng ngày:** ngày sinh và tuổi được cho qua. Email và ý định tự hại: vẫn bị chặn ở mục kiến thức (email là định danh trực tiếp, tự hại bị chặn ở tìm kiếm nội bộ), còn trợ lý chat khuyên trước, và nếu người dùng cố tình tiếp tục thì từ chối trả lời (system prompt). Truy vấn gửi ra ngoài và AI Suggest vẫn giữ mức chặt cũ (có chặn tên).
- Thông báo lỗi khi lưu Knowledge Entry đổi thành câu tiếng Việt nêu đúng các thứ bị chặn (số điện thoại, email, số định danh, địa chỉ nhà, ngày sinh, đường dẫn không phù hợp, đoạn mã). System prompt: tên riêng bình thường; `AI_PROMPT_CONTRACT_VERSION` lên `2026-10-22.v4`.
- Test cũ về tên riêng và sức khỏe của `validateKnowledgeEntryPrivacy` đổi kỳ vọng theo chính sách mới (mỗi test ghi "accepted under the identity-only policy"); các test mã đăng nhập, định danh trực tiếp, ngày sinh và URL hồ sơ riêng tư giữ nguyên.
- Đo lại 67 mục production: **64 hợp lệ** (trước đó 5), 0 mục bị chặn thêm. 3 mục còn lại là 3 mục HTCOACHING có số điện thoại/email (admin thay bằng "liên hệ qua form").
- Rà soát bảo mật độc lập hai lần: 0 BLOCK/HIGH; truy vấn gửi ra ngoài và AI Suggest không nới (0 khác biệt trên 869 chuỗi). Đã sửa 2 MED và 3 LOW: địa chỉ thiếu số nhà hoặc viết thường/không dấu, link cá cược che dấu (ký tự rộng bằng 0, `[.]`, đuôi lạ, %-encode, link rút gọn), biến thể script, báo nhầm (`slots-training`, `let x = 3 sets`, "100 Đường Huyết"), giới hạn độ dài chống tốn thời gian regex, và thông báo cũ của Search Test.

### Tên bài tập tiếng Anh ở tìm kiếm nội bộ (2026-10-27, phát hiện từ Plan 113)

Plan 113 (kênh từ khóa và viết lại câu hỏi) phát hiện bộ dò tên coi cụm viết hoa nhiều từ của tên bài tập là họ tên: `prepareKnowledgeRetrievalQuery("Goblet Squat nên tập mấy set")` trả `"[đã ẩn tên] nên tập mấy set"`; tương tự `Bulgarian Split Squat`, `Romanian Deadlift`, `Hip Thrust`. Tên một từ (`Lunge`) không bị. Vì repo bắt giữ tên bài tập bằng tiếng Anh, tên bài tập bị xóa trước khi tới cả kênh vector lẫn kênh từ khóa.

- `knowledgeGeneralTerms.js`: nhận tên bài tập theo cấu trúc (1–3 từ bổ nghĩa + một danh từ động tác, cả hai là danh sách đóng) thay vì thêm từng tên vào `GENERAL_TERMS`. Không có từ vốn là họ hoặc địa danh (Arnold, Pendlay, Zercher, Copenhagen).
- **Chỉ bật cho tìm kiếm nội bộ**: `maskGeneralKnowledgeTerms(value, { exerciseNames })`, chỉ bước che tên của `prepareKnowledgeRetrievalQuery` truyền `true`. Truy vấn gửi ra ngoài, AI Suggest và mọi đường khác giữ hành vi cũ.
- Guard riêng cho tên bài tập, chặt hơn cụm chung: từ viết hoa đứng trước cách bởi dấu câu/ngoặc/gạch/NBSP/ZWSP, hoặc từ viết hoa đứng ngay sau cụm, đều giữ nguyên cụm là có thể là tên. Không dùng cửa sổ độ dài cố định.
- Test: `knowledgePrivacy.exerciseNames.test.js` (47 ca); test bộ lọc 865/865 pass. Phép so mặt nạ mặc định với HEAD trên 5309 chuỗi từ test và eval corpus: **0 khác biệt**, tức đường ngoài và AI Suggest không đổi.

#### Rà soát bảo mật độc lập (2 vòng)

- Vòng 1 trên bản đầu (quy tắc áp cho mọi đường): 1 HIGH, 2 MED, 1 LOW. Gốc chung: tên bài tập viết hoa từng **vô tình chặn luôn tên người đứng cạnh** ở đường ngoài; gỡ nhận diện nhầm thì lộ ra các lỗ có sẵn của bộ dò tên — `"Tuấn tiểu đường tập Goblet Squat"` (tên kèm bệnh), `"Goblet Squat Mai 09xxxxxxxx"` (tên đứng sau), `"Hùng, Goblet Squat"` (tên cách bởi dấu câu). Phép so 5286 chuỗi không bắt được vì tập test không có chuỗi nào ghép tên người với tên bài tập viết hoa. Sửa bằng cách giới hạn quy tắc vào tìm kiếm nội bộ, không vá từng lỗ.
- Vòng 2 trên thiết kế mới: 0 BLOCK/HIGH/MED; đường ngoài và AI Suggest giống HEAD (87 input của reviewer + fuzz 200k chuỗi). 1 LOW đã sửa: cửa sổ guard cố định bị vượt bằng nhiều khoảng trắng/tab (`"Goblet Squat    Mai"`). ReDoS: tuyến tính; độ dài chuỗi không lệch.
- Hệ quả chấp nhận: câu hỏi **tìm web** có tên bài tập viết hoa vẫn bị chặn như trước.
- Giới hạn có sẵn, không đổi: tên một từ đứng riêng không có ngữ cảnh (`"Goblet Squat (Hùng)"`, `"Hùng, Goblet Squat"` ở đường nội bộ) không được bộ dò tên bắt, kể cả trước thay đổi này. Theo chính sách, tên được phép ở đường nội bộ.
- **Lỗ có sẵn ở đường ngoài, chờ chủ sở hữu quyết**: `prepareExternalKnowledgeQuery("Tuấn tiểu đường tập squat được không")` (viết thường) được cho qua ở cả HEAD lẫn sau thay đổi — một từ viết hoa đứng ngay trước tên bệnh không được coi là chủ thể. Sửa sẽ làm chặn nhầm câu bắt đầu bằng từ viết hoa đầu câu (`"Người tiểu đường nên tập gì"`) trên đường tìm web.
- `knowledgeEditorialRepair.service.js:104` cũng gọi `prepareKnowledgeRetrievalQuery`, và từ chối (`KNOWLEDGE_QUERY_SENSITIVE`) nếu câu hỏi có bất kỳ phần nào bị che; sink là `generateEmbedding` nội bộ. Trước thay đổi, bản nháp có câu hỏi `"Goblet Squat là gì?"` không sửa được vì tên bài tập bị che; nay được nhận. Tên người đứng cạnh tên bài tập vẫn bị che nên vẫn bị từ chối — không có hồi quy.

### Tìm web chỉ che giấy tờ (2026-10-27/28, chủ sở hữu) — ĐANG LÀM

Quyết định chủ sở hữu:
- Tìm web chỉ che giấy tờ và định danh trực tiếp: số điện thoại, **email (vẫn chặn)**, CCCD/CMND, địa chỉ nhà, STK ngân hàng, bằng lái, hộ chiếu, biển số xe, mã giấy tờ khác, thông tin xác thực. Tên, bệnh, thuốc, số đo, ngày sinh được hỏi. Vẫn chặn nội dung bị cấm và ý định tự hại.
- **AI Suggest giữ nguyên** mức chặt cũ.
- **Giữ luật không tìm web để tra thông tin về người thường** (`missingRequiredPublicPersonBinding` ở `ai.controller.js`: câu có `public_person_claim` mà không có người công khai đã xác minh thì không tìm web).

Thiết kế (sau khi phát hiện cổng cũ bị dùng làm bộ dò nhạy cảm ở nơi khác):
- `prepareExternalKnowledgeQuery` **khôi phục y như HEAD** (chặt), chỉ thêm giấy tờ mới qua `redactDirectIdentifiers` và chốt chặn credential (`hasDirectKnowledgeIdentifier` sau khi che). Lý do giữ: `requestRouter.js:471` đọc lý do `ambiguous_person_identity` để nhận ra tra ngày sinh người thường; `knowledgeBase.controller.js:148-160` dùng nó để ẩn nội dung ở trang admin xem feedback và tiêu đề hội thoại.
- Hàm mới `prepareWebSearchQuery` mang chính sách mới, chỉ dùng ở 3 nơi gửi lên web: `ai.controller.js` (2 chỗ), `tools/braveSearch.adapter.js`, `tools/searchKnowledge.tool.js`.
- Pattern mới trong `knowledgePrivacy.js`: `BANK_ACCOUNT_PATTERN`, `PASSPORT_PATTERN`, `DRIVER_LICENSE_PATTERN`, `LICENSE_PLATE_PATTERN`, đều dùng nhãn `[đã ẩn mã định danh]`; thêm vào `redactDirectIdentifiers` và `hasDirectKnowledgeIdentifier`. `redactDirectIdentifiers(value, names, { redactNames })`.
- Test mới: `knowledgePrivacy.documentIdentifiers.test.js`; `knowledgePrivacy.exerciseNames.test.js` đổi khẳng định tìm web sang `prepareWebSearchQuery`. Bốn file test cũ (`knowledgePrivacy.test.js`, `.falsePositives`, `.organizationAcronym`, `.publicFigureLookup`) đã đưa về đúng nội dung HEAD.

Phát hiện trong lúc làm (đã sửa): `accessToken=invalid-token` từng lọt qua bước che → chốt chặn credential; lớp `containsTimeSensitivePrivatePersonRequest` chặn cả khách hỏi về chính mình ("I am on methotrexate, latest research?") nên không dùng ở `prepareWebSearchQuery`.

**Rà soát bảo mật vòng 1 (2026-10-28) và cách xử lý:**
- HIGH1 (đã sửa): câu tra người mà router không gắn `public_person_claim` vẫn ra web ("Trần Thị Bình là ai? cho mình nguồn", "tin tức mới nhất về Trần Thị Bình", "tìm facebook Trần Thị Bình nguồn", "Nguyen Van An linkedin source"). `isUnboundPersonLookup` thêm nhánh: có dấu hiệu tra người (`PERSON_LOOKUP_CUE_PATTERN`: là ai, who is, mạng xã hội, tiểu sử, profile, tin tức về, sống ở đâu) **và** cổng chặt trả `ambiguous_person_identity` → chặn, bất kể mã của router. Không chặn chỉ theo lý do của cổng chặt vì nó cũng báo `ambiguous_person_identity` cho "Goblet Squat có tốt không, cho nguồn" và "Send workout to John Smith". Regression ở cả 3 nơi gửi web: `searchKnowledge.tool.test.js`, `braveSearch.tool.test.js`, `aiFeedbackTrace.integration.test.js` (qua `/api/ai/chat`).
- HIGH3 (đã sửa, chỉ ở `prepareWebSearchQuery`): biến thể định danh lọt qua. Thêm `normalizeWebSearchText` (NFKC, bỏ ký tự vô hình, khoảng trắng Unicode → dấu cách), `SPACED_NATIONAL_ID_PATTERN` chạy trước bước che chung (pattern nhãn CCCD chung ăn "cccd 0790" rồi bỏ sót phần còn lại), `WEB_IDENTIFIER_PATTERNS` (STK nhãn lỏng/nhãn đứng sau, email `[at]`/`at … dot`, hộ chiếu và GPLX có dấu cách, biển số chữ thường/có dấu cách, mã BHXH/BHYT/khách hàng/hợp đồng/hồ sơ/thẻ), `SPACED_DIGIT_RUN_PATTERN` (9–16 chữ số có phân cách, bỏ qua số tiền nhóm nghìn), `WEB_HOME_ADDRESS_PATTERN` ("nha toi o 25 …"). Cố ý không đưa vào bộ dò chung: mục KB có "100.000.000 đồng" sẽ bị từ chối mới. 19 biến thể che + 5 câu thường không bị che trong `knowledgePrivacy.documentIdentifiers.test.js`. Hệ quả: NBSP trong câu gửi web thành dấu cách thường (1 kỳ vọng ở `knowledgePrivacy.exerciseNames.test.js` đổi theo).
- HIGH2 (chờ chủ sở hữu): "Cristiano Ronaldo và khách hàng Nguyễn Văn An tập gì?" gửi nguyên "khách hàng Nguyễn Văn An" lên web. Đúng chính sách "kể cả tên", nhưng lỏng hơn HEAD (HEAD che tên đó). Chưa đổi code.
- LOW4 (chấp nhận): "20A 1234", "12B 12345 squat" bị che nhầm thành biển số.
- Không làm lỏng cổng chặt; không có ReDoS (vòng 1).

**Rà soát bảo mật vòng 2 (2026-10-28) và cách xử lý:**
- HIGH (đã sửa): danh sách dấu hiệu tra người thiếu ("làm nghề gì", "sinh năm", "quê ở đâu", "có vợ chưa", "youtube"...) và câu có bệnh ("Trần Thị Bình bị tiểu đường là ai?") lọt vì cổng chặt trả `sensitive_personal_health` trước khi xét tên. `isUnboundPersonLookup` không dựa vào lý do của cổng chặt nữa mà dò tên trực tiếp qua `findUnboundPersonNames` (export mới trong `knowledgePrivacy.js`, bọc `extractUnboundPrivateNames` có bật `exerciseNames`, nên tên bài tập không bị coi là tên người). Hai mức: `PERSON_IDENTITY_CUE_PATTERN` (là ai, tiểu sử, lý lịch, biography, "who is" đầu câu) chặn cả tên viết thường/một chữ trừ khi caller có người công khai và không còn tên lạ; `PERSON_LOOKUP_CUE_PATTERN` (mạng xã hội, tin tức, nghề nghiệp, tuổi, quê, nơi sống, công ty, vợ/chồng...) chỉ chặn khi có tên lạ.
- MED (đã sửa): CCCD tách bằng `/`, `,`, nhiều dấu cách; email `an @ gmail . com`, `(a còng) … chấm com`; địa chỉ sau "nhà ở", "sống tại"; credential tiếng Việt (mật khẩu, OTP); biển số viết liền có nhãn; hộ chiếu tách nhóm; dãy số bắt đầu bằng 0. Pattern có nhãn và dãy số chạy **trước** bước che chung (pattern nhãn chung từng ăn mất nửa đầu rồi bỏ sót phần đuôi).
- MED false positive (đã sửa): dãy số tập luyện ("nhịp tim 120 140 160 175 190", "calo 2000 2200 2400 2600", "bước chân 10000 12000 15000") không còn bị che: dãy số không nhãn chỉ tính là định danh khi bắt đầu bằng 0 hoặc là số thẻ 13–19 chữ số hợp lệ Luhn; bỏ qua số tiền nhóm nghìn và dạng số điện thoại (để pattern chung gắn nhãn số điện thoại).
- LOW (đã sửa): "Romanian Deadlift profile", "tin tức về Bulgarian Split Squat", "tìm kênh tiktok dạy Goblet Squat" không còn bị chặn. Còn lại có chủ đích: "Goblet Squat là ai" bị chặn.
- Ghi chú kỹ thuật: công cụ Edit/Write và heredoc của Bash trên máy này đổi `\uXXXX` thành ký tự thật (heredoc còn nuốt `\\`); regex mới dùng `\xa0`, `\u{200b}` và regex literal thay `new RegExp` chuỗi.
- Proof gap reviewer nêu: luồng classifier ở `ai.controller.js` (~1545-1570) và follow-up rewrite chưa được review riêng.

**Rà soát bảo mật vòng 3 (2026-10-28), verdict ban đầu: chặn deploy staging; đã xử lý:**
- HIGH (đã sửa): danh sách cue không bao giờ đủ ("Tin mới nhất về Nguyễn Văn Bình", "… có tiền án không", "What happened to … recently", "Nguyễn.Văn.Bình mới nhất", tên lạ đi kèm người công khai được phép). Đảo logic trong `isUnboundPersonLookup`: câu còn tên chưa duyệt **mặc định là tra người**, trừ khi câu về tập luyện, ăn uống, sức khỏe (`FITNESS_TOPIC_PATTERN` hoặc `containsPersonalHealthData`). Tên tự giới thiệu ("tôi tên …", "mình là …", "my name is …", `SELF_INTRODUCTION_PATTERN`) được tách ra trước khi dò; sau khi tự giới thiệu, cụm như "sống ở", "bao nhiêu tuổi" coi là nói về người hỏi. Dấu chấm giữa các chữ đọc là dấu cách. Hệ quả có chủ đích: tên trơn không kèm câu hỏi ("MAI...", "nguyễn văn a...") nay bị chặn.
- MED (đã sửa): `mk:`, `pass là …`; "địa chỉ: 25 …" (pattern chung dùng `\b` nên không bắt trước chữ "đ"), "tôi ở 25 …", "nhà tôi ở hẻm 25/3 …" (pattern địa chỉ web chạy trước pattern chung); mã đơn hàng, mã học viên, mã số sinh viên, nhân viên, vé; biển số viết liền không nhãn.
- LOW (đã sửa): câu tự giới thiệu không còn bị chặn nhầm.
- Rewrite câu nối tiếp chỉ vào tìm nội bộ (có `prepareKnowledgeRetrievalQuery`), không ra web. Classifier: sink công cụ kiểm lại với allowlist cuối; việc model xác nhận nhầm người thường là công khai là proof gap (không gọi được provider).
- Cần chủ sở hữu xác nhận: `prepareKnowledgeRetrievalQuery` dùng `exerciseNames: true` (Plan 113) nên tên trùng tên bài tập tiếng Anh không bị che khi tìm nội bộ.
- Còn lại có chủ đích: tên viết thường không có cụm hỏi danh tính ("nguyễn văn bình mới nhất") không nhận ra được là tên; router vẫn gắn `public_person_claim` cho mọi tên viết hoa nên "Nguyễn Văn Bình nên ăn bao nhiêu protein, nguồn" vẫn bị chặn (lỗi có sẵn).
- Chưa review: `buildStandaloneRetrievalQuery` (ghép tên từ tin nhắn cũ), `buildPublicFigureSearchQuery`, hành vi thật của classifier.

**Kiểm chứng sau vòng 2 (2026-10-28):** `npm run test:unit:server` PASS 400 file / 4796 test; unit privacy + tools + router + rewrite 1279/1279; tích hợp chat (`aiFeedbackTrace`, `aiDeepseekTrial`, `aiBraveGrounding`) 149/149; `test:ai-eval` 73/73; audit đầu ra tìm web 0 rò rỉ / 5401 câu; `security:secrets`, `security:data-boundaries`, `agents:validate` pass. Chưa chạy: vòng review thứ 3, E2E, staging.

**Đã làm (trước vòng 1):**
1. Luật không tra người thường áp ở cả 3 nơi gửi web qua `isUnboundPersonLookup(query, allowedPublicPersonNames)` (cuối `requestRouter.js`): chặn khi có `private_person_dob_lookup`; khi `public_person_claim` mà không có người công khai được phép; khi có danh sách nhưng cổng chặt vẫn báo `ambiguous_person_identity` (đóng chỗ hở `Lisa học viên của tôi tập gì?` với bí danh "Lisa"); và nhánh dấu hiệu tra người thêm ở vòng 1. Controller dùng chung hàm này cho `missingRequiredPublicPersonBinding`.
2. Test công cụ: các ca bệnh, ngày sinh của chính mình, tên chỉ là người nhận (`routine cho mai`, `Send workout to John Smith`, `ronaldo routine sources for bob`) đổi sang được gửi; các ca tra về một người vẫn chặn; ca có email khẳng định email bị che. Ca `keeps a private Lisa DOB away from web search despite an allowed alias` (câu *nêu* ngày sinh học viên, caller cho phép "Lisa") đổi sang được gửi: **đổi hành vi theo chính sách, cần chủ sở hữu biết.**
3. `aiFeedbackTrace.integration.test.js`: test canonical query giữ tên; `current workout recommendation for bob` bỏ khỏi danh sách riêng tư (xin lịch tập CHO người khác, không phải tra VỀ người đó); `Ronaldo routine cho zoraqx` và `My friend Lisa Brown was born when?` vẫn chặn.

**Lỗi có sẵn cần chủ sở hữu biết:** router gắn `public_person_claim` cho mọi câu có tên viết hoa ("Tuấn tiểu đường tập squat"), nên luật giữ lại cũng chặn tìm web cho câu khách tự hỏi về mình kèm tên. Chưa sửa (ngoài phạm vi).
