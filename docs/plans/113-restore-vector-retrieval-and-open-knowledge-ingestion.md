# Plan 113: Restore vector retrieval and open knowledge ingestion for HT Assistant

> **Hướng dẫn thực thi**: Follow plan step by step. Chạy mọi verification command
> và confirm expected result trước khi chuyển step. Nếu gặp STOP condition → dừng
> và báo cáo, KHÔNG improvise.
>
> **Drift check (chạy đầu tiên)**: Kiểm tra các file in-scope có thay đổi kể từ
> khi plan được viết không. Nếu code không khớp "Current state" excerpts → STOP.

## Status

- **Priority**: P1
- **Complexity**: COMPLEX
- **Effort**: L (nhiều ngày, nên tách release 113a–113g theo Step)
- **Risk**: HIGH (chạm retrieval path của chat production, schema KB, provider cost, thêm parser cho
  file do admin upload)
- **Depends on**: 095 (DeepSeek staging trial), 096a (Vibi production profile), 090a (guarded KB embeddings)
- **Category**: tech-debt | perf
- **Planned at**: 2026-10-27
- **Lifecycle**: IN PROGRESS (Step 1–7 đã code; chưa verify trên staging, chưa rollout)
- **Verification**: FOCUSED
- **Rollout**: NOT STARTED
- **Owner**: plan-113-rag-architecture
- **Updated at**: 2026-10-27

### Quyết định của owner (2026-10-27)

- **Semantic chunking: làm, ngay trong plan này** (Step 4) — không để deferred. Đổi lại phải có trần
  chi phí, bước xác nhận ước tính trước khi chạy, và degrade về recursive khi embedding lỗi.
- **PDF: thêm thư viện** — `unpdf` (MIT, zero dependency). Đây là dependency mới duy nhất của plan.
- Hai hồ sơ chunking sống song song (`recursive-v1`, `semantic-v1`); mặc định chốt theo số liệu eval,
  không chốt theo cảm tính.
- **Thêm bước viết lại câu hỏi follow-up** (Step 7), thay danh sách regex cứng hiện tại bằng một lượt
  gọi model ngắn. Đây là step duy nhất cộng độ trễ vào luồng chat, nên bắt buộc fail-open về hành vi
  cũ và không được dùng kết quả viết lại cho định tuyến.

## Why This Matters

Knowledge Base hiện tại không thể lớn hơn **64 entry**: trên mọi production profile đã duyệt
(`official` hiện tại, `vibi` trước đây), chat không dùng vector search mà nạp toàn bộ corpus vào
prompt để LLM chọn ref, và ném `KB_TRIAL_CORPUS_LIMIT` khi vượt 64
(`deepseekKnowledgeSelection.service.js:124`). Đồng thời KB chỉ embed **câu hỏi**, không
embed nội dung câu trả lời, nên retrieval thực chất là so khớp câu hỏi với câu hỏi (FAQ matching)
chứ không phải truy xuất theo nội dung. Cuối cùng, tri thức chỉ vào KB qua admin nhập tay và gợi ý
từ hội thoại cũ — không có đường nạp tài liệu.

Hệ quả: muốn bổ sung tri thức chuyên môn (giáo trình, nghiên cứu, tài liệu nội bộ) thì hoặc là
không nạp được, hoặc nạp vào sẽ làm chat fail-closed. Plan này gỡ trần corpus, đưa retrieval về
đúng chuẩn RAG (nội dung được chunk và embed, truy xuất bằng vector + từ khóa), và mở kênh nạp
tài liệu có kiểm duyệt — mà vẫn giữ nguyên các invariant evidence/review/privacy hiện có.

## Current State

### Retrieval path

- `server/src/services/ai/knowledgeRetrieval.service.js` — dispatch duy nhất cho chat và Admin
  Search Test. Toàn bộ file:

  ```js
  export async function searchAssistantKnowledgeBase(query, options = {}) {
    const trial = assertDeepseekProfile();
    if (trial.active) return searchDeepseekKnowledgeBase(query, options);
    return { results: await searchKnowledgeBase(query, options), retrieval: { method: "vector" } };
  }
  ```

  `assertDeepseekProfile()` không phụ thuộc tên profile: chỉ cần `AI_PRODUCTION_PROVIDER_PROFILE`
  khác rỗng là đi nhánh production (`config/deepseekProfile.js:5`), và
  `PRODUCTION_PROFILES = new Set(["vibi", "official"])` (`config/deepseekProduction.js:19`) nên
  `official` cũng cho `active === true`. Mạnh hơn nữa: cấu hình production **bắt buộc**
  `AI_KB_RETRIEVAL_MODE === "llm_selection"`, nếu khác thì ném
  `DEEPSEEK_PRODUCTION_PROFILE_MISMATCH` (`config/deepseekProduction.js:34`).
  → **nhánh vector không chạy trên production, với bất kỳ profile nào.**

- `server/src/services/ai/deepseekKnowledgeSelection.service.js` — nhánh đang chạy production.
  Hằng số và cổng chặn:

  ```js
  const MAX_CANDIDATES = 64;        // dòng 15
  const MAX_SAFE_BYTES = 64 * 1024; // dòng 16
  ...
  }).select(projection).sort({ _id: 1 }).limit(MAX_CANDIDATES + 1).lean();
  if (entries.length > MAX_CANDIDATES) throw failure("KB_TRIAL_CORPUS_LIMIT");
  ```

  Không có embedding, không có similarity; toàn bộ candidate được JSON-hóa vào prompt và một lượt
  LLM trả `{"refs":["kb_1"]}`. Sau khi chọn, service re-read từng entry và so `snapshotForRaceCheck`
  để chống stale — cơ chế này phải giữ nguyên.

- `server/src/services/ai/embedding.service.js` — nhánh vector (hiện chỉ chạy khi profile tắt).
  Có Atlas `$vectorSearch` (`atlasVectorSearch`, dòng ~287) đọc index từ `KB_VECTOR_INDEX` /
  `KB_VARIANT_VECTOR_INDEX`, và `boundedFallbackSearch` quét tối đa `KB_MAX_SCAN_ENTRIES` (mặc định
  500) rồi tính `cosineSimilarity` trong Node.

- `server/src/services/ai/retrievalRuntime.js` — `buildKnowledgeRetrievalFilter` và
  `rankKnowledgeCandidates(candidates, { embeddingVersion, limit = 3, threshold = 0.75 })`. Đây là
  nơi duy nhất quyết định entry nào đủ điều kiện trả về; mọi nhánh retrieval phải đi qua nó.

### Embedding

- `server/src/services/ai/embeddingProfile.js` — `EMBEDDING_MODEL = "gemini-embedding-2"`,
  `EMBEDDING_DIMENSION = 768`, profile `question-answering-v1` tạo prompt bất đối xứng
  (`task: question answering | query: …` vs `title: none | text: …`).

- `server/src/services/ai/embedding.service.js:60-62` — giới hạn cứng:

  ```js
  if (cleanText.length > 1000) {
    throw new Error("Text embedding vượt quá 1000 ký tự");
  }
  ```

- Chỉ **question** và **variants[].text** được embed, không bao giờ embed `answer`:
  - `server/src/controllers/knowledgeBase.controller.js:277` — `generateEmbedding(prepared.question)`
  - `server/src/controllers/knowledgeBase.controller.js:282` — `generateEmbedding(prepared.variants[index])`
  - `server/src/controllers/knowledgeBase.controller.js:1013` — regenerate cũng dùng question
  - `server/src/scripts/stagingKnowledgeBaseReembed.state.js:194,202` — re-embed cũng vậy

### Schema và ingestion

- `server/src/models/KnowledgeEntry.js` — một entry = `question` (≤500 ký tự) + `answer` (≤5000 ký tự)
  + `variants` (≤20) + `sources` (≤10, mỗi source có `evidenceTier`) + vòng đời
  `evidenceLevel` / `reviewStatus` / `freshnessClass` / `reviewDueAt` / `revision`. `pre("validate")`
  chặn publish khi embedding chưa ready hoặc chưa có reviewer. Không có khái niệm document hay chunk.

- `server/src/routes/knowledgeBase.routes.js` — toàn bộ router sau `protect, requireRoles("admin")`.
  Đường vào tri thức duy nhất: `POST /` (nhập tay), `POST /from-conversation`, `POST /ai-suggest`
  (`suggestFromConversations`, đọc `ChatConversation` 7–90 ngày, chỉ lấy cặp Q/A có
  `routeDomain ∈ {fitness, ht_service}`). Không có loader file, URL hay feed.

### Đã có và phải giữ nguyên

- Privacy gate: `prepareKnowledgeRetrievalQuery` và `validateKnowledgeEntryPrivacy`
  (`server/src/services/ai/knowledgePrivacy.js`) chạy ở cả hai nhánh retrieval.
- Citation gate: `selectCitationKnowledgeEntries` chỉ trích dẫn khi câu hỏi khớp chuẩn hóa, và
  `stripUnselectedKnowledgeCitations` xóa URL model tự viết (`answerSourcePolicy.js`).
- Retrieval eval: `server/src/services/ai/evals/retrievalQualityEvaluator.js` với metric bắt buộc
  `top1Accuracy`, `top3Recall`, `noHitAccuracy`, `variantCoverage`, `staleExclusionRate`,
  `legacyExclusionRate`; corpus ở `server/src/services/ai/evals/corpus/ai-eval-corpus.v1.json`.
- Routing: `routeAiRequest` quyết định `knowledgeBaseEligible` trước khi retrieval chạy
  (`server/src/services/ai/requestRouter.js:607`).

### Conventions phải follow

- Layering route → controller → service → model (`.claude/rules/backend.md`).
- Response `{ success, data }` / `{ success, code, message }`; lỗi qua `sendApiError`.
- Log bằng `safeLog` với metadata allowlist; không log raw question/answer/payload.
- Schema change dùng skill `schema-change`; thay đổi chạm AI tool/retrieval dùng skill `impact-check`
  trước khi sửa (`CLAUDE.md`).
- Upload mới cần middleware riêng, validate type và size (`.claude/rules/security.md`).

## Commands You Will Need

| Purpose | Command | Expected on success |
|---|---|---|
| Server unit/integration | `npm run test:unit:server` | exit 0 |
| Client unit | `npm run test:unit:client` | exit 0 |
| Toàn bộ unit | `npm run test:unit` | exit 0 |
| Lint client | `npm run lint --prefix client` | exit 0 |
| Release build client | `npm run build --prefix client` | exit 0 |
| Secret scan | `npm run security:secrets` | exit 0 |
| Repository boundary scan | `npm run security:data-boundaries` | exit 0 |
| Cấu hình Claude | `npm run agents:validate` | exit 0 |
| Agents inventory (khi thêm/xóa test/script) | `npm run agents:inventory` | exit 0 |

Node theo `.node-version`: `fnm exec --using=22.23.1 cmd /c "npm run ..."` trên PowerShell.

## Scope

**In scope**

Step 1:
- `server/src/services/ai/deepseekKnowledgeSelection.service.js`
- `server/src/services/ai/embedding.service.js` (thêm `searchKnowledgeBaseDetailed`, nâng trần limit)
- `server/src/services/ai/retrievalRuntime.js` (`KNOWLEDGE_RETRIEVAL_MAX_LIMIT`)
- `server/src/models/ChatConversation.js` (nới enum `method`/`coverage` của trace — additive)
- `server/src/services/ai/__tests__/deepseekKnowledgeSelection.test.js`
- `server/src/controllers/__tests__/aiDeepseekTrial.integration.test.js`

Phát sinh khi chạy `impact-check`, không có trong bản plan đầu: trace schema khoá cứng
`method ∈ {vector, llm_selection}` và `coverage ∈ {full, privacy_blocked, unknown}`, nên đổi
`retrieval.method` mà không nới enum sẽ làm `ChatConversation.save()` ném validation. Hai consumer
đọc `"llm_selection"` (`systemPrompt.js:284`, `client/src/pages/admin/knowledgeBaseAdmin.js:70`) →
giữ nguyên `retrievalMethod` của từng kết quả, chỉ đổi `method` ở cấp envelope.
`knowledgeRetrieval.service.js` không cần sửa.

Step 2:
- `server/src/services/ai/embeddingProfile.js`
- `server/src/services/ai/embedding.service.js`
- `server/src/services/ai/retrievalRuntime.js` (`matchSource: "content"`, `requireContentEmbeddings`)
- `server/src/models/KnowledgeEntry.js`
- `server/src/utils/knowledgeBase.js` (`MAX_CONTENT_EMBEDDINGS`)
- `server/src/observability/metrics.js` (đăng ký 2 counter mới)
- `server/src/controllers/knowledgeBase.controller.js`
- `server/src/scripts/stagingKnowledgeBaseReembed.state.js` + `.js` (inject `buildContentEmbeddings`)
- tests tương ứng trong `server/src/services/ai/__tests__/`

**Lệch thiết kế so với bản plan, có chủ đích**: bản plan nói thêm content match vào *cả*
`boundedFallbackSearch` lẫn `atlasVectorSearch`. Khi làm, một tầng content chạy trên **mọi** truy vấn
làm hỏng 14 test hiện có vì đổi số lần gọi `find`/`aggregate` mà chúng khẳng định. Cách đã chọn:
- Không có Atlas index nào → `boundedFallbackSearch` chấm điểm content **inline** trong lượt quét
  primary (không thêm truy vấn nào). Đây là đường chạy ở local, test và deployment không Atlas.
- Có `KB_CONTENT_VECTOR_INDEX` → chạy tầng content riêng qua `$vectorSearch`.
- **Hệ quả phải biết**: deployment dùng Atlas nhưng *chưa tạo* `KB_CONTENT_VECTOR_INDEX` thì
  **không có truy xuất theo nội dung**. Đây là việc vận hành bắt buộc trước khi tính Step 2 là live,
  đã ghi ở Maintenance Notes.

Step 3:
- `server/package.json` (thêm đúng một dependency: `unpdf@1.9.1`, pin chính xác, zero transitive dep)
- `server/src/models/KnowledgeEntry.js` (export `sourceSchema`; thêm `source.documentId`/`documentOffset`)
- `server/src/observability/metrics.js` (`kb.ingest_privacy_rejections`)
- `server/src/middlewares/validation.js` (4 validator ở cuối file)
- `client/src/services/knowledgeBase.service.js` (4 hàm gọi API)
- `client/src/pages/admin/KnowledgeDocumentsPanel.jsx` (mới — panel tách riêng, giữ file 1788 dòng
  gần như không đổi: chỉ thêm 1 tab và 1 dòng mount)
- `server/src/models/KnowledgeDocument.js` (mới)
- `server/src/services/ai/knowledgeChunking.service.js` (mới)
- `server/src/services/ai/knowledgeDocumentText.service.js` (mới — trích text, gồm PDF)
- `server/src/services/ai/knowledgeIngestion.service.js` (mới)
- `server/src/controllers/knowledgeIngestion.controller.js` (mới)
- `server/src/routes/knowledgeBase.routes.js`
- `server/src/middlewares/knowledgeDocumentUpload.js` (mới)
- `server/src/middlewares/validation.js` (thêm validator vào cuối file)
- `client/src/pages/admin/KnowledgeBase.jsx` (chỉ thêm tab/panel ingestion, không refactor)

Step 4:
- `server/src/services/ai/embedding.service.js` (thêm `generateEmbeddingsBatch`)
- `server/src/services/ai/knowledgeSemanticChunking.service.js` (mới)
- `server/src/services/ai/knowledgeChunking.service.js` (export `buildHeadingIndex`, `headingPathAt`)
- `server/src/services/ai/knowledgeIngestion.service.js` (chọn profile + cổng xác nhận chi phí)
- `server/src/controllers/knowledgeIngestion.controller.js` (trả 409 kèm ước tính)
- `server/src/middlewares/validation.js` (`chunkingProfile`, `confirmedEmbeddingCalls`)
- `client/src/pages/admin/KnowledgeDocumentUploadForm.jsx` (mới — tách khỏi panel để cả hai
  file dưới 300 dòng)

**Quyết định khi thực thi:**
- **Batch endpoint chưa xác minh.** Owner chọn phương án an toàn: `generateEmbeddingsBatch` chạy
  **song song có giới hạn** (`KB_EMBEDDING_CONCURRENCY`, mặc định 4) qua đúng `generateEmbedding`
  hiện có, nên cache, dedup và metric giữ nguyên. Gemini `:batchEmbedContents` vẫn là tối ưu để
  xác minh sau; không thêm code chưa chạy được sau cờ env.
- **Xác nhận chi phí không cần lưu text tài liệu.** Lần gửi đầu với `semantic-v1` bị từ chối bằng
  409 kèm `estimate`, **không tạo document, không gọi provider**. Client giữ tệp trong trình duyệt
  và gửi lại đúng tệp đó kèm `confirmedEmbeddingCalls`. Tránh phải lưu toàn văn tài liệu trong
  Mongo chỉ để nhớ một lượt upload dở dang.
- `KB_SEMANTIC_MAX_SENTENCES = 1000` theo trần owner chốt 2026-10-27.

Step 5:
- `server/src/services/ai/knowledgeLexicalSearch.service.js` (mới)
- `server/src/services/ai/retrievalRuntime.js` (RRF trong `rankKnowledgeCandidates`, `"lexical"`)
- `server/src/services/ai/embedding.service.js` (chạy kênh từ khóa song song)
- `server/src/models/KnowledgeEntry.js` (text index)

**Ràng buộc phải giữ khi đổi sang RRF**: `similarity` trả ra ngoài vẫn là điểm tương đồng gốc, không
phải điểm RRF. Hai nơi đang đọc nó — `aiLogger.kbMatch` và nhãn "% khớp" trong Admin
(`knowledgeBaseAdmin.js`) — sẽ hiển thị sai nếu ghi đè. RRF chỉ quyết định **thứ tự**.
Với một nguồn duy nhất, thứ tự RRF trùng khớp thứ tự theo similarity, nên hành vi hiện tại không đổi.

**Sàn điểm thô cho kênh từ khóa (`KB_LEXICAL_MIN_SCORE`, mặc định 1)**: không có sàn thì kênh này
nguy hiểm hơn là hữu ích. Truy vấn tiếng Việt chia sẻ token phổ biến ("cách", "tập", "bài") với phần
lớn corpus; mọi mục khớp yếu đều trả về, rồi chuẩn hóa min–max đẩy mục tốt nhất trong đám nhiễu lên
1.0 và nó vượt qua mọi ngưỡng ở hạ nguồn. Trọng số index (question 10, tags 5, answer 1) làm khớp ở
câu hỏi ăn điểm cao hơn hẳn một từ thoáng qua trong thân câu trả lời, nên sàn quanh 1 giữ cái trước
và bỏ cái sau. **Giá trị này là tạm**: con số đúng phải lấy từ phép so trên eval corpus ở bước
verify, không phải từ cảm tính.

**Text index dùng `default_language: "none"`**: MongoDB không có bộ phân tích tiếng Việt, áp bộ tiếng
Anh sẽ cắt gốc từ sai và loại bỏ các token ngắn có nghĩa.

Step 6:
- `server/src/services/ai/knowledgeSourceRefresh.service.js` (mới)
- `server/src/controllers/knowledgeBase.controller.js` (`getReviewQueue`, tín hiệu KB miss)
- `server/src/routes/knowledgeBase.routes.js`
- `server/src/services/ai/evals/retrievalQualityEvaluator.js` (dùng chung allowlist match source)
- `server/src/services/ai/evals/corpus/ai-eval-corpus.v1.json` (case lexical rescue, nâng sàn top1)
- `docs/operations/runbooks/knowledge-ingestion.md` (mới)

**Hai bản sao allowlist đã gộp lại một**: `retrievalQualityEvaluator.js` giữ riêng
`MATCH_SOURCES = {primary, variant}` và `assertEnum` sẽ **ném lỗi** với `content` (Step 2) hoặc
`lexical` (Step 5) — nghĩa là không viết nổi eval case cho hai kênh mới. Giờ allowlist export từ
`retrievalRuntime.js` (`KNOWLEDGE_MATCH_SOURCES`), hai nơi không thể lệch nhau nữa.

Step 7:
- `server/src/services/ai/knowledgeQueryRewrite.service.js` (mới)
- `server/src/controllers/ai.controller.js` (chỉ chỗ gọi KB, dòng ~1401)
- `server/src/services/ai/knowledgeSelectionPolicy.js` (`QUERY_REWRITE_TIMEOUT_MS`, trần cứng 1500)
- `server/src/services/ai/requestRouter.js` (export 3 hằng số giới hạn, không đổi hành vi)
- Surface DeepSeek mới `query_rewrite`, phải thêm đủ 4 nơi vì mỗi nơi là một allowlist cứng:
  `providers/deepseek.provider.js` (trần 120 token, timeout riêng), `observability/providerUsageMetrics.js`,
  `observability/deepseekRequestTelemetry.js`, `observability/metrics.js` (6 counter provider + 3 counter `kb.query_rewrite*`)

**Lệch so với bản plan khi thực thi:**
- **Không ghi `queryRewrite` vào trace `kbRetrieval`.** Schema trace trong `ChatConversation.js` là strict,
  thêm trường là một thay đổi schema nữa. Thay bằng `safeLog.info("ai.kb_query_rewrite", { applied, reason })`
  và ba counter. Đủ để đo tỷ lệ kích hoạt và lỗi; chưa đủ để soi từng hội thoại.
- **Không thêm kịch bản follow-up vào eval corpus.** `retrievalQualityEvaluator` chấm trên danh sách
  candidate có sẵn, còn bước viết lại xảy ra *trước* khi có candidate và cần model thật. Các tính chất
  tất định (khi nào gọi, gửi gì, rơi về khi nào, không đổi routing) đã có test unit và integration;
  **chất lượng câu viết lại và p95 độ trễ chỉ đo được trên staging với provider thật**.
- **Phát hiện lỗi có sẵn ở cổng privacy, ngoài phạm vi plan này**: `prepareKnowledgeRetrievalQuery` coi
  tên bài tập tiếng Anh viết hoa nhiều từ là tên người và che đi — `"Goblet Squat nên tập mấy set"` →
  `"[đã ẩn tên] nên tập mấy set"`, tương tự `Bulgarian Split Squat`, `Romanian Deadlift`. Tên một từ
  (`Lunge`) thì giữ. Hệ quả: trên luồng chat thật, tên bài tập bị xóa **trước** khi tới vector lẫn kênh
  từ khóa, nên lợi ích Step 5 đo trên eval (case `english-exercise-name-lexical-rescue`, chấm thẳng ở
  `rankKnowledgeCandidates`, không đi qua cổng) **chưa tới được người dùng**. Thuộc phạm vi Plan 112
  (giảm nhận diện nhầm của bộ lọc quyền riêng tư); plan này không sửa `knowledgePrivacy.js`.
  **Đã sửa trong Plan 112 (2026-10-27)** cho riêng tìm kiếm KB nội bộ, qua 2 vòng rà soát bảo mật;
  truy vấn gửi ra ngoài và AI Suggest giữ nguyên. Xem mục "Tên bài tập tiếng Anh ở tìm kiếm nội bộ"
  trong Plan 112.
  Vì lỗi này, Step 7 chỉ bỏ câu viết lại khi cổng che **định danh trực tiếp** (điện thoại, email, mã,
  địa chỉ, URL, thông tin xác thực), không bỏ khi chỉ che tên.

**Out of scope** (KHÔNG chạm, dù trông liên quan)

- `client/src/utils/api.js` — CSRF + refresh interceptor.
- `server/src/middlewares/auth.middleware.js`, `csrf.js`, `rateLimit.js`, `securityHeaders.js`.
- `server/src/services/ai/knowledgePrivacy.js` và các file `knowledge*Terms/Syntax/Privacy*` — privacy
  gate giữ nguyên hành vi; chỉ gọi lại, không sửa luật.
- `server/src/services/ai/tools/searchKnowledge.tool.js` — đây là web grounding, không phải KB.
- `server/src/services/ai/answerSourcePolicy.js` — citation gate giữ nguyên.
- Mọi thay đổi provider/model mặc định, quota thương mại, pricing.
- Chạy migration, re-embed hoặc ghi dữ liệu production.

## Steps

### Step 1: Cho LLM selection chọn trên top-N vector thay vì toàn corpus

Gỡ trần 64 entry mà vẫn giữ nguyên hợp đồng fail-closed của nhánh production. Thay vì nạp toàn bộ
corpus, `searchDeepseekKnowledgeBase` lấy candidate từ vector search trước:

1. Trong `searchDeepseekKnowledgeBase`, sau `prepareKnowledgeRetrievalQuery`, gọi
   `searchKnowledgeBase(prepared.query, { limit: KB_SELECTION_CANDIDATES, threshold: KB_SELECTION_THRESHOLD, signal, category })`
   để lấy candidate thay cho `KnowledgeEntry.find(...).limit(MAX_CANDIDATES + 1)`.
2. Thêm hằng số `KB_SELECTION_CANDIDATES = Number(process.env.KB_SELECTION_CANDIDATES) || 24`
   (bound 5–40) và `KB_SELECTION_THRESHOLD = 0.6` (thấp hơn ngưỡng trả lời vì LLM sẽ lọc tiếp).
   `searchKnowledgeBase` đã bound `limit` ở 10 (`embedding.service.js:457`) → nâng trần đó lên 40
   trong cùng step, giữ mặc định 3 cho caller khác.
3. Giữ nguyên: `validateKnowledgeEntryPrivacy` lọc candidate, `MAX_SAFE_BYTES` chặn prompt quá lớn,
   `byRef` map, re-read theo `_id`, `snapshotForRaceCheck`, mọi mã lỗi `KB_TRIAL_*`.
4. `KB_TRIAL_CORPUS_LIMIT` chỉ còn ném khi prompt vượt `MAX_SAFE_BYTES` sau khi đã cắt theo
   `KB_SELECTION_CANDIDATES` — không còn phụ thuộc tổng số entry trong KB.
5. `retrieval.method` đổi thành `"vector_llm_selection"`; thêm `candidateCount` vào envelope.
   `ai.controller.js:1417` đang đọc `retrieval.method || "llm_selection"` — cập nhật kỳ vọng trong
   test, không đổi shape.
6. Nếu embedding provider lỗi, `searchKnowledgeBase` trả `[]` (đã có `catch` tại
   `embedding.service.js:481`). Khi đó trả envelope rỗng với `coverage: "retrieval_unavailable"`
   thay vì fallback quét toàn corpus — giữ fail-closed.

**Behavior**: KB có 500 entry published; hỏi HT Assistant một câu thuộc entry thứ 300 → trả lời đúng
và `answerTrace` ghi `method: "vector_llm_selection"`. Trước step này cùng dữ liệu đó ném
`KB_TRIAL_CORPUS_LIMIT` và chat fail-closed.

**Blast radius**: 1 service retrieval + dispatch + tests. Không chạm schema, không chạm chat
controller ngoài kỳ vọng `method`.

**Depends on**: none

**Verify**: `npm run test:unit:server` → exit 0, gồm test mới "selects from vector candidates when
corpus exceeds 64 entries" và "fails closed when embedding provider is unavailable".

### Step 2: Embed nội dung câu trả lời, không chỉ câu hỏi

Hiện retrieval chỉ so khớp câu hỏi, nên câu hỏi diễn đạt khác hoàn toàn nội dung sẽ miss dù answer
chứa đúng thông tin. Thêm một vector thứ hai cho nội dung:

1. `embeddingProfile.js`: thêm profile `content-retrieval-v1` với `format: "content"`, version
   `${LEGACY_EMBEDDING_VERSION}:content-retrieval-v1`. `prepareEmbeddingInput` với format này tạo
   `title: <question> | text: <answer segment>` cho document và giữ nguyên dạng query cho query.
2. `embedding.service.js`: nâng trần input từ 1000 lên 2000 ký tự cho format `content` (giữ 1000 cho
   các format cũ để không đổi hành vi question embedding). Answer dài hơn trần được cắt thành tối đa
   3 segment theo ranh giới câu bằng hàm mới `splitAnswerForEmbedding(answer)` trong cùng file.
3. `KnowledgeEntry.js`: thêm field additive `contentEmbeddings: [{ text, embedding }]` (`select: false`,
   tối đa 3 phần tử, mỗi embedding đúng `EMBEDDING_DIMENSION`), `contentEmbeddingVersion`,
   `contentEmbeddingStatus`. **Không** thêm vào điều kiện publish ở `pre("validate")` — entry cũ chưa
   có content embedding vẫn publish và retrieve được như trước.
4. `knowledgeBase.controller.js` (3 call site đã liệt kê) và `stagingKnowledgeBaseReembed.state.js`:
   sinh thêm content embedding cạnh question embedding, bọc trong try/catch riêng để lỗi content
   embedding không chặn việc tạo entry.
5. `embedding.service.js`: trong `boundedFallbackSearch` và `atlasVectorSearch`, tính thêm similarity
   trên `contentEmbeddings` với `matchSource: "content"`; thêm `"content"` vào `MATCH_SOURCES` của
   `retrievalRuntime.js`. Điểm content bị nhân hệ số `KB_CONTENT_MATCH_WEIGHT = 0.95` để question
   match vẫn được ưu tiên khi hòa.
6. Citation không đổi: `selectCitationKnowledgeEntries` vẫn chỉ trích dẫn khi câu hỏi khớp chuẩn hóa,
   nên `matchSource: "content"` không tự tạo trích dẫn mới.

**Behavior**: entry có `question: "Creatine có cần nạp tải không?"` và answer mô tả giai đoạn nạp tải.
Người dùng hỏi "uống 20g creatine mỗi ngày trong tuần đầu có đúng không" → trước step này miss
(không khớp câu hỏi), sau step này hit với `matchSource: "content"`.

**Blast radius**: schema additive + 2 nơi ghi embedding + ranking. Chạm `KnowledgeEntry.js` nên phải
chạy skill `schema-change` trước khi sửa.

**Depends on**: Step 1 (để candidate pool đủ rộng cho content match phát huy).

**Verify**: `npm run test:unit:server` → exit 0, gồm test "retrieves by answer content when question
wording differs" và "entry without content embedding stays retrievable".

### Step 3: Nạp tài liệu có chunking và kiểm duyệt

Mở đường tri thức chủ động. Tài liệu đi qua chunking rồi thành **draft** entry, người duyệt vẫn là
cổng cuối cùng — không có đường nào tự publish.

1. `KnowledgeDocument.js` (mới): `title`, `sourceType` (`upload` | `url`), `originUrl` (HTTPS, không
   credential — dùng lại validator của `sourceSchema`), `mimeType`, `checksum` (sha256), `category`,
   `sources` (tái dùng `sourceSchema`), `status` (`uploaded` | `chunked` | `reviewed` | `archived`),
   `chunkCount`, `uploadedBy`, `chunkingProfile`. Giữ file < 300 dòng.
2. `knowledgeChunking.service.js` (mới): `chunkDocument(text, { maxChars = 1200, overlapChars = 200 })`
   cắt đệ quy theo thứ tự separator giảm dần — heading markdown (`\n#{1,6} `), code fence, `\n\n`,
   `\n`, `. `, ` ` — đúng mô hình recursive character splitting; mỗi chunk trả
   `{ text, startIndex, headingPath }`. `startIndex` là bắt buộc để trích dẫn được vị trí trong tài
   liệu gốc. Thuần hàm, không I/O, dễ test.
3. `knowledgeDocumentText.service.js` (mới): `extractDocumentText(buffer, mimeType)` →
   `{ text, pageCount }`.
   - `text/markdown`, `text/plain`: decode UTF-8, chuẩn hóa EOL về `\n`.
   - `application/pdf`: dùng **`unpdf`** (MIT, zero dependency, bản dựng pdf.js không cần canvas và
     không bật `eval`) — `getDocumentProxy` + `extractText(doc, { mergePages: false })` để giữ ranh
     giới trang, rồi ghép lại kèm marker trang cho `headingPath`.
     Đây là dependency **mới duy nhất** của plan: thêm `unpdf` vào `server/package.json`, pin theo
     range caret giống các dep khác, chạy `npm install --prefix server` và commit lockfile.
   - PDF là input không tin cậy nên bắt buộc: giới hạn kích thước ở middleware (mặc định 10 MB),
     trần số trang `KB_PDF_MAX_PAGES` (mặc định 300), timeout trích xuất `KB_PDF_TIMEOUT_MS` (mặc
     định 30000) và **chỉ lấy text** — không render, không tải tài nguyên ngoài, không thực thi
     JavaScript nhúng trong PDF. PDF có mật khẩu, hỏng, hoặc chỉ ảnh (text rỗng) → trả lỗi nghiệp vụ
     `KB_DOCUMENT_TEXT_UNAVAILABLE` với `expose: true`, message tiếng Việt gợi ý dùng file text;
     không OCR (ngoài scope).
   - Lỗi parse chỉ log qua `safeLog` với metadata allowlist (`mimeType`, `byteLength`, `pageCount`),
     **không log nội dung tài liệu**.
4. `knowledgeIngestion.service.js` (mới): nhận document đã lưu → `extractDocumentText` →
   `chunkDocument` → với mỗi chunk tạo `KnowledgeEntry` ở `status: "draft"`,
   `evidenceLevel: "source_backed"`, `reviewStatus: "needs_review"`, `sources` kế thừa từ document,
   `question` = headingPath hoặc câu đầu chunk (≤500 ký tự), `answer` = nội dung chunk (≤5000 ký tự).
   Chạy `validateKnowledgeEntryPrivacy` trên từng chunk; chunk không đạt bị bỏ và chỉ đếm vào
   `rejectedCount`, không log nội dung.
5. `knowledgeDocumentUpload.js` (mới): middleware upload riêng, allowlist mimetype
   (`text/markdown`, `text/plain`, `application/pdf`), giới hạn kích thước 10 MB, kiểm cả phần mở
   rộng lẫn magic bytes (`%PDF-` cho PDF) thay vì tin `req.file.mimetype` do client gửi, không gộp
   với upload entity khác.
6. `knowledgeBase.routes.js`: thêm sau router hiện có —
   `POST /documents` (upload + ingest), `GET /documents`, `GET /documents/:id/chunks`,
   `DELETE /documents/:id`. Tất cả giữ `protect, requireRoles("admin")` và `csrfProtection` cho
   mutating. Đặt tên theo `.claude/rules/api-design.md`; contract test
   `server/src/routes/__tests__/apiNaming.contract.test.js` phải xanh.
7. `validation.js`: thêm validator cho body/params của các route trên vào **cuối file**, theo pattern
   sẵn có.
8. `client/src/pages/admin/KnowledgeBase.jsx`: chỉ **thêm** một panel "Tài liệu" (upload, danh sách,
   số chunk, nút tạo draft). Không refactor file. Mọi chuỗi hiển thị tiếng Việt; ô chọn dùng
   `client/src/components/F1/assessment/RoundedSelect.jsx`; sau khi sửa chạy
   `grep -rn "<select" client/src/pages/admin/KnowledgeBase.jsx` và kết quả phải rỗng.

**Behavior**: admin upload một giáo trình PDF 20 trang (hoặc `.md`) → hệ thống trích text, chunk, tạo
N draft entry, mỗi draft có nguồn và vị trí trong tài liệu; admin duyệt 5 draft → 5 entry published
và trả lời được câu hỏi liên quan. Draft chưa duyệt không bao giờ xuất hiện trong chat
(`buildKnowledgeRetrievalFilter` yêu cầu `status: "published"` và `reviewStatus: "reviewed"`).

**Blast radius**: 1 dependency mới + model mới + 3 service mới + routes + validation + 1 panel admin.
Chạm `validation.js` và `KnowledgeBase.jsx` (cả hai là file lớn đã biết) — chỉ thêm, không tách file.
`unpdf` chạy trên input do admin upload: đây là trust boundary mới, phải chạy skill `impact-check`
và cho `security-reviewer` đọc diff trước khi merge.

**Depends on**: Step 2 (chunk dựa vào content embedding mới có giá trị truy xuất).

**Verify**: `npm run test:unit:server` → exit 0 với test chunking (giữ heading nguyên vẹn, overlap
đúng, `startIndex` liên tục), test ingestion (draft không lọt vào retrieval filter) và test trích
xuất PDF (PDF hợp lệ ra text; PDF chỉ ảnh → `KB_DOCUMENT_TEXT_UNAVAILABLE`; PDF vượt
`KB_PDF_MAX_PAGES` → từ chối; không log nội dung). Dùng fixture PDF tự sinh bằng `pdf-lib` đã có
trong repo, đặt tại `server/src/services/ai/__tests__/fixtures/`.
`npm run lint --prefix client` → exit 0. `npm run build --prefix client` → exit 0.
`npm run security:data-boundaries` → exit 0. `npm run agents:inventory` → exit 0 (vì thêm file test
mới).

### Step 4: Chunking theo ngữ nghĩa

Recursive chunking ở Step 3 cắt theo ký tự: đúng cú pháp nhưng có thể cắt ngang một ý. Semantic
chunking cắt ở chỗ **nội dung đổi chủ đề** — đo bằng khoảng cách embedding giữa các câu liền kề.
Step này thêm profile thứ hai, **không thay thế** recursive.

1. `embedding.service.js`: thêm `generateEmbeddingsBatch(texts, options)`.
   - Gemini REST có `:batchEmbedContents` nhận tối đa 100 request một lần. **Xác minh trước khi
     code**: gọi thử endpoint với `EMBEDDING_MODEL` hiện tại (`gemini-embedding-2`). Nếu model không
     hỗ trợ batch → fallback là chạy `generateEmbedding` với concurrency giới hạn (mặc định 4),
     không đổi model.
   - Dùng lại nguyên si `prepareEmbeddingInput`, cache key, dedup in-flight, `recordGeminiRequest`/
     `recordGeminiResult`, `incrementMetric("kb.embedding_failures")` của đường đơn lẻ. Lỗi một phần
     trả `{ index, error }` cho đúng phần tử đó, không làm hỏng cả batch.
2. `knowledgeSemanticChunking.service.js` (mới):
   `semanticChunkDocument(text, { breakpointPercentile = 80, maxChars = 1200, minChars = 200 })`.
   - Tách câu (ranh giới `.`, `?`, `!`, `\n`, có xử lý viết tắt và số thập phân tiếng Việt).
   - Với mỗi câu `i`, ghép cửa sổ `i-1 + i + i+1` rồi embed cửa sổ đó (buffer size 1 — giảm nhiễu do
     câu ngắn), bằng `generateEmbeddingsBatch`.
   - Tính `distance[i] = 1 - cosineSimilarity(v[i], v[i+1])` bằng `cosineSimilarity` đã có; cắt tại
     mọi `i` có `distance[i] >= percentile(distances, breakpointPercentile)`.
   - Hậu xử lý bắt buộc: nhóm vượt `maxChars` được đưa tiếp qua `chunkDocument` của Step 3; nhóm
     dưới `minChars` gộp vào nhóm kế. Giữ nguyên hợp đồng trả về của Step 3:
     `{ text, startIndex, headingPath }`, `startIndex` vẫn trỏ đúng vị trí trong text gốc.
   - Thuần hàm trừ lời gọi embedding: nhận hàm embed qua tham số để test không chạm mạng.
3. **Chặn chi phí** (bắt buộc, vì đây là điểm đắt nhất của plan):
   - `KB_SEMANTIC_MAX_SENTENCES` (mặc định 1200). Vượt trần → từ chối với lỗi nghiệp vụ
     `KB_SEMANTIC_DOCUMENT_TOO_LARGE`, gợi ý tách tài liệu hoặc dùng profile recursive. Không âm
     thầm cắt bớt.
   - Trước khi chạy, API trả **ước tính**: số câu và số lần gọi embedding, để admin bấm xác nhận.
     Ingest chỉ chạy sau xác nhận (`POST /documents/:id/chunk-preview` → `POST /documents/:id/chunk`).
   - Embedding lỗi giữa chừng → **degrade về recursive** cho toàn tài liệu và ghi
     `chunkingProfile: "recursive-v1"` thật sự đã dùng, không ghi nhãn sai.
4. `KnowledgeDocument.js`: `chunkingProfile` là enum `["recursive-v1", "semantic-v1"]`, mặc định
   `recursive-v1`; thêm `chunkingStats` (`sentenceCount`, `embeddingCalls`, `degradedFrom`).
5. `knowledgeIngestion.service.js`: chọn splitter theo `chunkingProfile`. Phần còn lại (privacy gate,
   tạo draft, kế thừa `sources`) không đổi.
6. `client/src/pages/admin/KnowledgeBase.jsx`: thêm ô chọn "Cách cắt tài liệu" trong panel Tài liệu —
   "Theo cấu trúc (Recursive)" / "Theo ngữ nghĩa (Semantic)" — kèm dòng ước tính số lần gọi embedding
   trước khi xác nhận. Dùng `RoundedSelect`, **không** `<select>`.

**Behavior**: cùng một giáo trình, cắt bằng `semantic-v1` cho ra các chunk mà mỗi chunk là một ý
trọn vẹn (ví dụ toàn bộ phần "nguyên tắc tăng tiến tải" nằm trong một chunk thay vì bị cắt ở ký tự
thứ 1200); admin thấy trước số lần gọi embedding và bấm xác nhận mới chạy.

**Blast radius**: `embedding.service.js` là file dùng chung cho mọi retrieval — thêm hàm mới, không
sửa `generateEmbedding`/`searchKnowledgeBase`. Nếu phải sửa đường đơn lẻ thì dừng và báo cáo.

**Depends on**: Step 3.

**Verify**: `npm run test:unit:server` → exit 0 với test: breakpoint rơi đúng chỗ đổi chủ đề trên
fixture có 2 chủ đề rõ rệt; nhóm vượt `maxChars` bị chẻ tiếp; `startIndex` vẫn trỏ đúng vị trí;
vượt `KB_SEMANTIC_MAX_SENTENCES` → ném `KB_SEMANTIC_DOCUMENT_TOO_LARGE`; embedding lỗi → degrade về
recursive và `degradedFrom` được ghi. Test dùng hàm embed giả lập, **không gọi mạng**.
So sánh hai profile trên eval corpus và ghi số vào plan này; nếu semantic không hơn recursive thì
giữ recursive làm mặc định.

**Hai hành vi đã phát hiện khi làm, đã ghi vào code:**
1. Ngưỡng percentile phải so sánh **nghiêm ngặt** (`>`), không phải `>=`. Tài liệu có phần lớn
   khoảng cách bằng nhau (các câu giống nhau cho khoảng cách 0) sẽ có ngưỡng bằng chính giá trị đó,
   và `>=` thì cắt sau **mọi** câu — ngược hẳn mục đích cắt theo nghĩa.
2. Cửa sổ ba câu làm ranh giới **lệch sớm một câu**: cửa sổ `i` đã chứa câu `i+1`, nên đỉnh khoảng
   cách xuất hiện trước khi chủ đề thực sự đổi, và câu cuối của chủ đề cũ mở đầu chunk mới. Đọc như
   một phần overlap nhỏ; đây là cái giá của việc khử nhiễu, bỏ cửa sổ thì mọi câu ngắn đều trông
   như một điểm đổi chủ đề.

### Step 5: Bổ sung truy xuất từ khóa và rerank

Vector thuần hay miss tên riêng và thuật ngữ tiếng Anh (tên bài tập luôn giữ tiếng Anh theo
`CLAUDE.md`). Thêm một kênh từ khóa và gộp điểm:

1. `knowledgeLexicalSearch.service.js` (mới): dùng MongoDB text index trên
   `question`, `answer`, `tags` (thêm index trong `KnowledgeEntry.js`), chạy qua đúng
   `buildKnowledgeRetrievalFilter`, trả candidate có `matchSource: "lexical"` và `similarity` chuẩn
   hóa từ `textScore` về [0,1] bằng min–max trên chính tập kết quả.
2. `retrievalRuntime.js`: thêm `"lexical"` vào `MATCH_SOURCES`; trong `rankKnowledgeCandidates`, khi
   một entry xuất hiện ở nhiều nguồn, dùng Reciprocal Rank Fusion
   (`score = Σ 1 / (60 + rank_i)`) thay vì chỉ lấy max similarity. Giữ nguyên mọi điều kiện loại trừ
   (eligibility, privacy, stale, threshold) — RRF chỉ đổi thứ tự, không nới cổng.
3. `embedding.service.js`: `searchKnowledgeBaseInternal` chạy song song vector và lexical rồi đưa cả
   hai vào `rankKnowledgeCandidates`.

**Behavior**: hỏi "Bulgarian Split Squat có thay được Lunge không" khi entry dùng đúng tên bài tập
tiếng Anh nhưng diễn đạt khác → trước step này có thể miss do vector, sau step này hit qua kênh
lexical và được xếp hạng bằng RRF.

**Blast radius**: ranking dùng chung cho mọi nhánh retrieval → rủi ro hồi quy cao nhất trong plan.
Bắt buộc chạy lại eval corpus trước/sau và so sánh.

**Depends on**: Step 2.

**Verify**: `npm run test:unit:server` → exit 0. Chạy retrieval eval và so với baseline:
`top1Accuracy` và `top3Recall` **không giảm**, `noHitAccuracy` không giảm. Ghi số trước/sau vào plan
này trước khi đóng step.

### Step 6: Giữ tri thức tươi và thu thập liên tục

1. `knowledgeSourceRefresh.service.js` (mới): hàm thuần tính danh sách entry cần xem lại từ
   `reviewDueAt`, `freshnessClass`, `lastUsedAt`, `usageCount` — ưu tiên entry được dùng nhiều nhưng
   sắp hết hạn review. Không tự sửa dữ liệu.
2. `knowledgeBase.controller.js`: thêm `GET /knowledge-base/review-queue` trả danh sách đó (đọc,
   phân trang, bound limit). Dùng lại `sendApiError`.
3. Mở rộng `suggestFromConversations`: thêm tín hiệu **KB miss** — câu hỏi thuộc
   `routeDomain ∈ {fitness, ht_service}` mà `answerTrace` ghi KB no-hit là ứng viên tri thức còn
   thiếu, xếp trước trong danh sách gợi ý. Đây là vòng lặp biến câu hỏi thật của người dùng thành
   backlog tri thức, thay vì chờ admin nghĩ ra.
4. `docs/operations/runbooks/knowledge-ingestion.md` (mới): quy trình nạp tài liệu định kỳ — nguồn
   được phép, ai duyệt, nhịp review, cách xử lý entry stale, cách re-embed sau khi đổi profile
   (trỏ về `docs/operations/runbooks/staging-knowledge-base-reembed.md`).

**Behavior**: admin mở Knowledge Base thấy hai danh sách có thật — "cần xem lại" và "người dùng hỏi
mà KB chưa có" — và biết chính xác việc tiếp theo phải làm.

**Blast radius**: 1 service mới + 2 thay đổi controller + 1 runbook. Không chạm retrieval path.

**Depends on**: Step 3 (Step 4 và 5 không chặn step này).

**Verify**: `npm run test:unit:server` → exit 0 với test "review queue prioritises high-usage entries
near review deadline" và "KB miss questions surface in suggestions".

### Step 7: Viết lại câu hỏi follow-up thành câu độc lập

Hôm nay việc nối ngữ cảnh do `buildStandaloneRetrievalQuery`
(`server/src/services/ai/requestRouter.js:245`) làm, bằng một danh sách regex cứng khoảng 12 cụm từ
(`CONTEXTUAL_FOLLOW_UP_PATTERN`, dòng 173) và chỉ khớp khi câu hỏi **bắt đầu** bằng một trong số đó.
"thế còn squat?" thì khớp; "mấy set?", "bài đó tập sao?" thì không, và câu hỏi đi vào truy xuất mất
sạch chủ đề. Step này thay bằng một lượt gọi model ngắn.

1. `knowledgeQueryRewrite.service.js` (mới):
   `rewriteFollowUpQuery({ message, priorUserTurns, signal, deadlineAt })` →
   `{ query, rewritten, reason }`.
   - Prompt một nhiệm vụ duy nhất: biến câu hỏi hiện tại thành câu hỏi độc lập, dựa vào các lượt
     **user** gần nhất. Không trả lời, không thêm thông tin mới, giữ nguyên tên bài tập tiếng Anh.
     `temperature: 0`, trần output ngắn (mặc định 80 token).
   - Chỉ gửi nội dung lượt **user** (tối đa `MAX_PRIOR_MESSAGES_FOR_PERSON_REFERENCE = 6` lượt, mỗi
     lượt cắt theo `MAX_CONTEXTUAL_QUERY_CHARACTERS = 500`). Không gửi lượt assistant, không gửi
     system prompt, không gửi dữ liệu hồ sơ người dùng.
2. **Chỉ chạy khi cần**, để không cộng độ trễ vào mọi câu hỏi:
   - bỏ qua nếu là lượt đầu (không có lượt user trước),
   - bỏ qua nếu câu hỏi dài hơn `MAX_FOLLOW_UP_CHARACTERS = 240` (câu dài đã tự đủ ngữ cảnh),
   - bỏ qua nếu routing nói câu hỏi không thuộc KB.
3. **Thứ tự bắt buộc**: viết lại chạy **sau** `routeAiRequest` và kết quả chỉ dùng cho truy xuất KB —
   không dùng cho routing, không dùng cho truy vấn web. Lý do: output của model là dữ liệu không tin
   cậy; nếu cho nó quay ngược lại quyết định routing thì một prompt injection trong lịch sử hội thoại
   có thể lái hệ thống sang nhánh khác. Ranh giới này là bắt buộc, không phải tùy chọn.
4. **Xử lý output như dữ liệu bẩn**: cắt về `MAX_CONTEXTUAL_QUERY_CHARACTERS`, bỏ ký tự điều khiển,
   bỏ xuống dòng; nếu rỗng, quá dài, hoặc chứa định danh thì **bỏ kết quả viết lại**. Câu đã viết lại
   vẫn phải đi qua `prepareKnowledgeRetrievalQuery` lần nữa — viết lại có thể vô tình kéo định danh từ
   lượt trước vào.
5. **Fail-open, không bao giờ chặn chat**: lỗi, quá hạn (`KB_QUERY_REWRITE_TIMEOUT_MS`, mặc định
   1200ms, nằm trong `CHAT_DEADLINE_MS`), hoặc output không hợp lệ → rơi về đúng
   `buildStandaloneRetrievalQuery` hiện tại. Hành vi cũ là lưới an toàn, **không xóa hàm regex**.
6. `ai.controller.js`: chèn đúng một chỗ, giữa routing và `prepareKnowledgeRetrievalQuery`
   (dòng ~1401). Ghi `queryRewrite: { applied, reason }` vào `kbRetrieval` trace đã có.
7. Metric: `kb.query_rewrites`, `kb.query_rewrite_failures`, `kb.query_rewrite_timeouts`. Log chỉ
   metadata allowlist qua `safeLog` — **không log câu hỏi gốc lẫn câu đã viết lại**.
8. Eval: thêm kịch bản follow-up vào `ai-eval-corpus.v1.json` (ví dụ lượt 1 hỏi về Goblet Squat, lượt
   2 chỉ hỏi "mấy set?"). Ghi `top1Accuracy` và `top3Recall` riêng cho nhóm follow-up, trước/sau.

**Behavior**: khách hỏi "Goblet Squat tập sao cho đúng?" rồi hỏi tiếp "mấy set?" → câu thứ hai được
viết lại thành "Goblet Squat nên tập mấy set" trước khi truy xuất, nên vẫn trúng mục KB về Goblet
Squat thay vì trượt. Khi model viết lại lỗi hoặc chậm, hành vi y hệt hôm nay.

**Blast radius**: 1 service mới + 1 chỗ chèn trong `ai.controller.js`. Thêm một lượt gọi model trên
**câu hỏi follow-up** (không phải mọi câu hỏi) → tăng độ trễ và chi phí ở nhánh đó; phải đo và ghi số.
Đây là thay đổi chạm luồng chat production nên bắt buộc chạy skill `impact-check` và
`ai-chat-system` trước khi sửa.

**Depends on**: Step 2 (viết lại chỉ có giá trị khi truy xuất đã khớp theo nội dung). Không phụ thuộc
Step 3–6, nên có thể tách release riêng và làm sớm nếu owner muốn thấy kết quả hội thoại trước.

**Verify**: `npm run test:unit:server` → exit 0 với test: follow-up ngắn được viết lại và trúng mục
đúng; lượt đầu không gọi model; câu dài quá `MAX_FOLLOW_UP_CHARACTERS` không gọi model; model lỗi
hoặc quá hạn → rơi về regex cũ và chat vẫn trả lời; output chứa định danh bị bỏ; output không bao
giờ đổi được quyết định routing. Test dùng provider giả lập, không gọi mạng.
Eval: nhóm follow-up trong corpus cải thiện, nhóm còn lại không giảm; ghi số vào plan này.

## Kết quả thực thi

| Mốc | Lệnh | Kết quả |
|---|---|---|
| Sau Step 1 + 2 | `npm run test:unit:server` | PASS — 391 files / 4540 tests |
| Sau Step 3 | `npm run test:unit:server` | PASS — 394 files / 4570 tests |
| Sau Step 3 | `npm run test:unit:client` | PASS — 223 files / 1169 tests |
| Sau Step 3 | `npm run lint --prefix client` | exit 0 (1 warning có sẵn, file khác) |
| Sau Step 3 | `npm run security:secrets` | PASS |
| Sau Step 3 | `npm run security:data-boundaries` | PASS |
| Sau Step 3 | `npm run agents:validate` | ALL PASS, 0 warning |
| Sau Step 4 | `npm run test:unit:server` | PASS — 395 files / 4591 tests |
| Sau Step 5 | `npm run test:ai-eval` | PASS — 73/73, `retrieval-golden-quality-gate` xanh |

**Số liệu eval của Step 5** (đo bằng `evaluateRetrievalGoldenQueries` trên golden corpus):

| | `top1Accuracy` | `top3Recall` | `noHitAccuracy` |
|---|---|---|---|
| Không có case lexical | 0,8000 (4/5) | 1 | 1 |
| Có case lexical | **0,8333 (5/6)** | 1 | 1 |

Case mới `english-exercise-name-lexical-rescue` **đỗ**: vector xếp "Lunge" (0,88) trên
"Bulgarian Split Squat" (0,79), chỉ kênh từ khóa khớp đúng tên riêng, và RRF đưa mục đúng lên #1.
Sàn `top1Accuracy` nâng 0,80 → 0,83 để khóa phần cải thiện; không metric nào giảm.

**Chưa chạy**: `npm run build --prefix client`, `npm run ui:audit`, `npm run test:e2e`,
`npm run agents:inventory` (đếm theo git index nên chỉ đúng sau khi `git add` các file mới).

**Lệch so với plan khi thực thi, đã ghi tại từng Step**: Step 1 phải nới enum trace trong
`ChatConversation.js` (phát hiện qua `impact-check`); Step 2 giới hạn tầng content ở deployment có
`KB_CONTENT_VECTOR_INDEX`; Step 3 tách panel admin thành component riêng thay vì thêm vào
`KnowledgeBase.jsx`.

## Test Plan

Tests mới, theo structural pattern của `server/src/services/ai/__tests__/knowledgeRetrieval.test.js`
và `server/src/services/ai/__tests__/deepseekKnowledgeSelection.test.js`:

- `deepseekKnowledgeSelection.test.js` (mở rộng): corpus 200 entry không còn ném
  `KB_TRIAL_CORPUS_LIMIT`; embedding provider lỗi → envelope rỗng fail-closed; prompt vượt
  `MAX_SAFE_BYTES` vẫn ném `KB_TRIAL_CORPUS_LIMIT`; `snapshotForRaceCheck` vẫn bắt được stale entry.
- `embedding.service.test.js` (mở rộng): content embedding sinh đúng số segment; answer > 2000 ký tự
  cắt theo ranh giới câu; entry thiếu content embedding vẫn retrieve được.
- `knowledgeChunking.test.js` (mới): heading không bị cắt đôi; code fence nằm trọn một chunk; overlap
  đúng 200 ký tự; `startIndex` tăng đơn điệu và trỏ đúng vị trí trong text gốc.
- `knowledgeIngestion.test.js` (mới): chunk vi phạm privacy bị loại và không ghi log nội dung; draft
  không lọt qua `buildKnowledgeRetrievalFilter`; chọn `chunkingProfile` gọi đúng splitter.
- `knowledgeDocumentText.test.js` (mới): PDF hợp lệ → text + `pageCount`; PDF chỉ ảnh → ném
  `KB_DOCUMENT_TEXT_UNAVAILABLE`; PDF vượt `KB_PDF_MAX_PAGES` → từ chối; mimetype không nằm trong
  allowlist hoặc magic bytes không khớp → từ chối; log không chứa nội dung tài liệu. Fixture PDF
  sinh bằng `pdf-lib`, không dùng file tải từ ngoài.
- `knowledgeSemanticChunking.test.js` (mới): breakpoint rơi đúng ranh giới chủ đề; nhóm quá dài được
  chẻ tiếp bằng `chunkDocument`; nhóm quá ngắn được gộp; `startIndex` trỏ đúng; vượt
  `KB_SEMANTIC_MAX_SENTENCES` → ném; embedding lỗi → degrade về recursive. Dùng hàm embed giả lập.
- `embedding.service.test.js` (mở rộng): `generateEmbeddingsBatch` dùng lại cache và dedup; lỗi một
  phần tử không làm hỏng cả batch; không gọi mạng trong test.
- `retrievalRuntime.test.js` (mở rộng): RRF không đưa entry dưới threshold hoặc fail privacy lên
  kết quả; `matchSource` ngoài allowlist bị loại.
- `knowledgeQueryRewrite.test.js` (mới): lượt đầu không gọi model; câu dài không gọi model; câu hỏi
  không thuộc KB không gọi model; follow-up ngắn được viết lại đúng; model lỗi/quá hạn → rơi về
  `buildStandaloneRetrievalQuery`; output rỗng, quá dài, có ký tự điều khiển hoặc có định danh đều bị
  bỏ; câu đã viết lại vẫn đi qua privacy gate; kết quả viết lại không đổi được routing. Provider giả
  lập, không gọi mạng.
- Contract: `server/src/routes/__tests__/apiNaming.contract.test.js` phải xanh với route mới.

Verify tổng: `npm run test:unit` → all pass, gồm các test mới ở trên.

## Done Criteria

- [ ] `npm run test:unit` exits 0
- [ ] `npm run lint --prefix client` exits 0
- [ ] `npm run build --prefix client` exits 0
- [ ] `npm run security:secrets` exits 0
- [ ] `npm run security:data-boundaries` exits 0
- [ ] `npm run agents:inventory` exits 0
- [ ] KB chứa > 64 entry published mà chat vẫn trả lời đúng (reproduce bằng integration test, không
      chạy trên dữ liệu thật)
- [ ] Retrieval eval: `top1Accuracy`, `top3Recall`, `noHitAccuracy` không thấp hơn baseline ghi ở
      Step 5; số liệu trước/sau được ghi vào plan này
- [ ] Số liệu so sánh `recursive-v1` và `semantic-v1` trên eval corpus được ghi vào plan này, kèm
      quyết định profile mặc định
- [ ] Ingest semantic không chạy khi chưa có xác nhận ước tính chi phí
- [ ] Nhóm follow-up trong eval corpus cải thiện, nhóm còn lại không giảm; số liệu ghi vào plan này
- [ ] Viết lại câu hỏi không bao giờ chặn chat: model lỗi hoặc quá hạn vẫn trả lời như hôm nay
- [ ] `buildStandaloneRetrievalQuery` còn nguyên làm lưới an toàn
- [ ] `unpdf` là dependency mới **duy nhất**; `npm ls --prefix server unpdf` cho đúng một bản
- [ ] Không có đường nào tạo entry `status: "published"` mà bỏ qua reviewer
- [ ] `grep -rn "<select" client/src/pages/admin/KnowledgeBase.jsx` trả rỗng
- [ ] Không có file ngoài in-scope list bị modified
- [ ] `docs/plans/README.md` và `docs/plans/plan-state.json` đã cập nhật

## STOP Conditions

Dừng và báo cáo, KHÔNG improvise, nếu:

- `knowledgeRetrieval.service.js` hoặc `deepseekKnowledgeSelection.service.js` không còn khớp excerpt
  ở "Current state" (code đã đổi kể từ 2026-10-27).
- `PRODUCTION_PROFILES` trong `config/deepseekProduction.js` không còn chứa profile production đang
  dùng, hoặc production không còn bắt buộc `AI_KB_RETRIEVAL_MODE === "llm_selection"` → tiền đề của
  Step 1 đã đổi, thiết kế lại trước khi code. (Tên profile cụ thể — `vibi` hay `official` — **không**
  ảnh hưởng: cổng chỉ xét biến có giá trị hay không.)
- Step 1 làm `KB_TRIAL_*` mất tính fail-closed ở bất kỳ test nào.
- Step 2 đòi đổi `EMBEDDING_MODEL` hoặc `EMBEDDING_DIMENSION` → đó là re-embed toàn bộ KB, phải có
  plan và rollout riêng.
- `unpdf` kéo theo dependency bắc cầu, yêu cầu native binary, hoặc không chạy trên Node trong
  `.node-version` → dừng phần PDF, giữ `.md`/`.txt`, báo cáo trước khi tìm thư viện khác.
- Step 4 cần sửa `generateEmbedding` hoặc `searchKnowledgeBase` hiện có (không chỉ thêm hàm mới) →
  dừng, vì đó là đường retrieval đang chạy production.
- Ước tính chi phí embedding của semantic chunking trên tài liệu thật vượt quá mức owner đã duyệt →
  dừng Step 4, giữ recursive, báo cáo con số.
- Step 5 làm bất kỳ metric eval nào giảm → revert ranking change, không chỉnh baseline để qua cổng
  (`CLAUDE.md`: không cập nhật baseline chỉ để CI xanh).
- Step 7 đòi dùng kết quả viết lại cho routing hoặc cho truy vấn web → dừng, đó là mở đường cho
  prompt injection từ lịch sử hội thoại lái hệ thống.
- Step 7 làm độ trễ p95 của lượt chat follow-up tăng quá 1500ms so với baseline → dừng, đo lại, cân
  nhắc model rẻ hơn hoặc hạ `KB_QUERY_REWRITE_TIMEOUT_MS`.
- Step 7 đòi xóa hoặc vô hiệu `buildStandaloneRetrievalQuery` → dừng, hàm đó là lưới an toàn.
- Bất kỳ step nào cần chạy migration, re-embed hoặc ghi dữ liệu production.
- Chi phí embedding dự kiến tăng đáng kể so với hiện tại mà owner chưa duyệt.

## Maintenance Notes

- **Chi phí**: Step 2 và Step 3 tăng số lần gọi embedding (mỗi entry thêm tối đa 3 vector; mỗi
  document sinh nhiều entry). Step 4 là bậc tốn nhất: semantic chunking embed **mỗi câu** khi
  ingest, nên một tài liệu 20 trang (~600 câu) tốn ~600 lần gọi chỉ để cắt, trước khi embed nội
  dung chunk. Đây là chi phí **một lần cho mỗi tài liệu**, không phải mỗi truy vấn. Theo dõi
  `recordGeminiRequest("embedding")` và `kb.embedding_failures` sau rollout; nếu chi phí vượt dự
  kiến, hạ `KB_SEMANTIC_MAX_SENTENCES` hoặc chuyển mặc định về `recursive-v1` — không cần revert
  code vì hai profile sống song song.
- **Atlas index (việc vận hành bắt buộc của Step 2)**: tạo index Atlas trên
  `contentEmbeddings.embedding` và đặt `KB_CONTENT_VECTOR_INDEX`. Trên deployment Atlas, **không có
  biến này nghĩa là không có truy xuất theo nội dung** — code chạy bình thường, chỉ là mất tính năng
  trong im lặng. Theo dõi `kb.vector_content_fallbacks`: khác 0 nghĩa là index có tên nhưng không
  trả kết quả. Trần ẩn thứ hai vẫn là `KB_MAX_SCAN_ENTRIES` ở `boundedFallbackSearch`, theo dõi
  `kb.vector_fallbacks`.
- **Chất lượng content embedding**: `kb.content_embedding_failures` khác 0 nghĩa là có entry lưu với
  `contentEmbeddingStatus: "failed"` — những entry đó vẫn published và vẫn truy xuất được bằng câu
  hỏi, nhưng mất đường khớp theo nội dung. Chạy lại re-embed cho chúng.
- **Reviewer nên soi**: mọi đường tạo entry trong Step 3 phải giữ `status: "draft"` và
  `reviewStatus: "needs_review"`; `rankKnowledgeCandidates` sau Step 5 vẫn phải gọi
  `validateKnowledgeEntryPrivacy` trước khi trả `_id`; PDF upload ở Step 3 là trust boundary mới nên
  soi kỹ phần kiểm mimetype/magic bytes, trần trang, timeout và việc không log nội dung tài liệu.
- **`unpdf`**: pin version và theo dõi advisory của pdf.js. Chỉ dùng để lấy text — nếu có lúc nào
  cần render hoặc trích ảnh thì đó là trust boundary khác, phải đánh giá lại.
- **Viết lại câu hỏi (Step 7)**: đây là chỗ duy nhất trong plan cộng độ trễ vào luồng chat. Theo dõi
  `kb.query_rewrites` so với tổng lượt chat để biết tỷ lệ kích hoạt thật, và
  `kb.query_rewrite_timeouts` để biết trần 1200ms có quá chặt không. Nếu độ trễ thành vấn đề, hạ trần
  hoặc tắt hẳn — hành vi rơi về regex hiện tại, không cần revert code.
- **Deferred có chủ ý**: cross-encoder rerank bằng LLM (tốn thêm một lượt gọi model mỗi truy vấn) —
  chỉ đáng làm sau khi có số liệu eval từ Step 5. OCR cho PDF chỉ chứa ảnh, và multimodal (ảnh,
  video) nằm ngoài plan này.
