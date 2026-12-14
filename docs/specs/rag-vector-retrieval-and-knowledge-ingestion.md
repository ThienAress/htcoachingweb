# Spec: Truy xuất vector và nạp tri thức cho HT Assistant

Trạng thái: **owner đã duyệt hướng và hai quyết định mở rộng (semantic chunking, thêm thư viện PDF) ngày
2026-10-27**; chưa có code. Plan thực thi: [113](../plans/113-restore-vector-retrieval-and-open-knowledge-ingestion.md).
Liên quan: [Fitness-first AI và Knowledge quality](./fitness-first-ai-and-knowledge-quality.md),
[Knowledge base embedding staging rollout](./knowledge-base-embedding-staging-rollout.md),
[Vibi production profile](./vibi-production-profile.md).

## Assumptions

1. Cổng `assertDeepseekProfile()` (`server/src/config/deepseekProfile.js:5`) chỉ xét
   `AI_PRODUCTION_PROVIDER_PROFILE` có giá trị hay không, không xét tên; `PRODUCTION_PROFILES` nhận cả
   `vibi` lẫn `official` (`server/src/config/deepseekProduction.js:19`). Production hiện dùng `official`.
2. Cấu hình production bắt buộc `AI_KB_RETRIEVAL_MODE === "llm_selection"`
   (`server/src/config/deepseekProduction.js:34`), nên `searchAssistantKnowledgeBase` luôn đi nhánh
   `searchDeepseekKnowledgeBase`, không đi nhánh vector.
3. Nhánh đó nạp toàn bộ corpus vào prompt và ném `KB_TRIAL_CORPUS_LIMIT` khi vượt `MAX_CANDIDATES = 64`
   (`server/src/services/ai/deepseekKnowledgeSelection.service.js:15,132`).
4. KB chỉ embed `question` và `variants[].text`, không embed `answer`
   (`server/src/controllers/knowledgeBase.controller.js:277,282,1013`); `prepareEmbeddingInput` chặn text
   trên 1000 ký tự (`server/src/services/ai/embedding.service.js:60`) trong khi `answer` cho phép 5000.
5. Tri thức chỉ vào KB qua admin nhập tay và `suggestFromConversations`; không có đường nạp tài liệu.
6. Việc nối ngữ cảnh cho câu hỏi follow-up hiện do `buildStandaloneRetrievalQuery`
   (`server/src/services/ai/requestRouter.js:245`) làm bằng danh sách regex cứng
   (`CONTEXTUAL_FOLLOW_UP_PATTERN`, dòng 173), chỉ khớp khi câu hỏi bắt đầu bằng một trong khoảng 12
   cụm từ; những follow-up khác mất chủ đề khi vào truy xuất.
6. Mọi invariant hiện có về evidence, review, privacy và citation giữ nguyên; spec này không nới cổng nào.

## Objective

HT Assistant trả lời được từ một kho tri thức **lớn hơn 64 mục**, truy xuất theo **nội dung** chứ không chỉ
theo câu hỏi, và nhận tri thức mới từ **tài liệu** (Markdown, text, PDF) qua một đường có kiểm duyệt. Thành
công khi: KB vượt 64 mục mà chat không fail-closed; câu hỏi diễn đạt khác câu hỏi gốc nhưng trùng nội dung
câu trả lời vẫn hit; admin upload một giáo trình và nhận về bản nháp có nguồn và vị trí trích dẫn; không mục
nào được xuất bản mà bỏ qua người duyệt.

## Boundaries

- Always: mọi mục sinh tự động ở `status: "draft"` + `reviewStatus: "needs_review"`;
  `validateKnowledgeEntryPrivacy` chạy trên từng chunk; `KB_TRIAL_*` giữ nguyên tính fail-closed;
  `snapshotForRaceCheck` giữ nguyên; log chỉ metadata allowlist qua `safeLog`, không bao giờ nội dung tài liệu.
- Ask first: đổi `EMBEDDING_MODEL` hoặc `EMBEDDING_DIMENSION`; thêm dependency ngoài `unpdf`; đổi profile
  chunking mặc định; mọi mức chi phí embedding vượt dự toán đã duyệt.
- Never: bỏ qua người duyệt; chạy migration, re-embed hoặc ghi dữ liệu production; cập nhật baseline eval chỉ
  để CI xanh; render hoặc thực thi nội dung PDF do admin upload; OCR (ngoài scope).

## Quyết định của owner (2026-10-27)

- **Semantic chunking làm ngay**, không để deferred, kèm trần chi phí và bước xác nhận ước tính.
- **PDF: thêm `unpdf`** (MIT, zero dependency) — dependency mới duy nhất.
- Hai profile chunking (`recursive-v1`, `semantic-v1`) sống song song; mặc định chốt theo số liệu eval.

## Cấu trúc file bị ảnh hưởng (dự kiến)

`server/src/services/ai/` (`knowledgeRetrieval.service.js`, `deepseekKnowledgeSelection.service.js`,
`embedding.service.js`, `embeddingProfile.js`, `retrievalRuntime.js`, và các service mới cho chunking,
trích text, ingestion, lexical search, review queue), `server/src/models/KnowledgeEntry.js` +
`KnowledgeDocument.js` (mới), `server/src/controllers/knowledgeBase.controller.js`,
`server/src/routes/knowledgeBase.routes.js`, `server/src/middlewares/validation.js` (thêm cuối file) và
`knowledgeDocumentUpload.js` (mới), `server/package.json`, `client/src/pages/admin/KnowledgeBase.jsx`
(chỉ thêm panel). Không đổi auth, CSRF, rate limit, pricing, quota.

## Requirements và Acceptance Criteria

### REQ-001 — Kho tri thức không còn trần 64 mục

- AC-001: Corpus 200 mục đã xuất bản không còn ném `KB_TRIAL_CORPUS_LIMIT`; LLM selection chỉ nhận top-N ứng
  viên lấy từ truy xuất vector.
- AC-002: Mọi hành vi fail-closed hiện có giữ nguyên — embedding provider lỗi trả envelope rỗng, prompt vượt
  `MAX_SAFE_BYTES` vẫn ném `KB_TRIAL_CORPUS_LIMIT`, `snapshotForRaceCheck` vẫn bắt được mục đã đổi.

### REQ-002 — Truy xuất theo nội dung câu trả lời

- AC-003: Nội dung `answer` được embed thành một hoặc nhiều đoạn, cắt theo ranh giới câu, không vi phạm giới
  hạn độ dài đầu vào của profile embedding đang dùng.
- AC-004: Câu hỏi diễn đạt khác câu hỏi gốc nhưng trùng nội dung câu trả lời thì hit; mục chưa có content
  embedding vẫn truy xuất được như trước (thay đổi là additive).

### REQ-003 — Nạp tài liệu có chunking và kiểm duyệt

- AC-005: Chunking giữ heading nguyên vẹn, code fence không bị cắt đôi, overlap đúng cấu hình, và mỗi chunk
  mang `startIndex` trỏ đúng vị trí trong tài liệu gốc.
- AC-006: Mỗi chunk sinh ra một mục `status: "draft"`, `reviewStatus: "needs_review"`, kế thừa `sources` của
  tài liệu; chunk vi phạm privacy bị loại và chỉ đếm vào `rejectedCount`, không ghi log nội dung; bản nháp
  không lọt qua `buildKnowledgeRetrievalFilter`.
- AC-007: Route tài liệu mới tuân thủ danh pháp endpoint và qua được contract test; mutating route giữ
  `protect`, `requireRoles("admin")` và `csrfProtection`.

### REQ-004 — Trích xuất text từ PDF an toàn

- AC-008: PDF text hợp lệ ra đúng nội dung kèm số trang; PDF chỉ chứa ảnh, hỏng hoặc có mật khẩu trả lỗi
  nghiệp vụ `KB_DOCUMENT_TEXT_UNAVAILABLE` với thông báo tiếng Việt, không lộ chi tiết thư viện.
- AC-009: Upload bị chặn khi vượt giới hạn kích thước, vượt trần số trang, hoặc magic bytes không khớp
  mimetype khai báo; quá trình trích xuất có timeout, chỉ lấy text, không render, không tải tài nguyên ngoài,
  và log không chứa nội dung tài liệu.

### REQ-005 — Chunking theo ngữ nghĩa

- AC-010: Có hàm embedding theo lô dùng lại cache, dedup in-flight và metric của đường đơn lẻ; lỗi một phần tử
  không làm hỏng cả lô; test không gọi mạng.
- AC-011: Trên tài liệu có hai chủ đề rõ rệt, điểm cắt rơi đúng ranh giới chủ đề; nhóm vượt giới hạn độ dài
  được chẻ tiếp bằng chunking theo cấu trúc; nhóm quá ngắn được gộp; `startIndex` vẫn trỏ đúng.
- AC-012: Vượt trần số câu thì từ chối với lỗi nghiệp vụ thay vì âm thầm cắt bớt; ingest chỉ chạy sau khi
  admin xác nhận ước tính số lần gọi embedding; embedding lỗi thì degrade về chunking theo cấu trúc và ghi
  đúng profile đã dùng.

### REQ-006 — Truy xuất lai và xếp hạng

- AC-013: Kênh từ khóa trả ứng viên qua đúng bộ lọc truy xuất hiện có, điểm được chuẩn hóa về [0,1]; hợp nhất
  thứ hạng không đưa mục dưới ngưỡng, mục vi phạm privacy hay `matchSource` ngoài allowlist lên kết quả.
- AC-014: `top1Accuracy`, `top3Recall` và `noHitAccuracy` trên eval corpus không thấp hơn baseline; số liệu
  trước/sau được ghi vào plan.

### REQ-007 — Thu thập tri thức liên tục

- AC-015: Admin thấy hai danh sách có thật — mục cần xem lại (ưu tiên mục dùng nhiều, sắp hết hạn review) và
  câu hỏi người dùng mà KB chưa trả lời được; cả hai chỉ đọc, có phân trang và giới hạn.

### REQ-008 — Hỏi qua hỏi lại giữ được chủ đề

- AC-016: Câu hỏi follow-up ngắn được viết lại thành câu độc lập trước khi truy xuất và trúng đúng mục
  tri thức của chủ đề đang nói; lượt đầu, câu hỏi dài và câu hỏi không thuộc kho đều không gọi model.
- AC-017: Kết quả viết lại chỉ dùng cho truy xuất kho tri thức — không dùng cho định tuyến, không dùng
  cho truy vấn web; output được xử lý như dữ liệu không tin cậy (giới hạn độ dài, bỏ ký tự điều khiển)
  và vẫn phải đi qua bộ lọc quyền riêng tư; log không chứa câu hỏi gốc lẫn câu đã viết lại.
- AC-018: Model lỗi, quá hạn hoặc trả output không hợp lệ thì rơi về cơ chế nối ngữ cảnh hiện có và
  cuộc trò chuyện vẫn trả lời bình thường; cơ chế cũ không bị xóa.

## Open Questions

- Profile chunking mặc định: chốt sau khi có số liệu eval so sánh `recursive-v1` và `semantic-v1`.
- ~~Trần độ trễ cho lượt chat follow-up~~ — owner chốt 2026-10-27: **p95 không tăng quá 1500ms**.
- `gemini-embedding-2` có hỗ trợ `:batchEmbedContents` hay không — xác minh trước khi code REQ-005.
- Trần chi phí embedding cho mỗi tài liệu: cần owner cho một con số trần trước khi bật semantic ở production.
