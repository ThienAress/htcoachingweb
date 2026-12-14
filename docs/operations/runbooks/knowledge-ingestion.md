# Runbook: nạp tài liệu vào Knowledge Base

Quy trình vận hành cho đường nạp tri thức chủ động (Plan 113, Step 3–6). Liên quan:
[Re-embed Knowledge Base trên staging](./staging-knowledge-base-reembed.md),
[Rà soát nguồn Knowledge Base production](./production-knowledge-base-source-review.md).

## Nguyên tắc không đổi

- **Không có đường nào tự xuất bản.** Mọi đoạn cắt ra đều là bản nháp `status: "draft"`,
  `reviewStatus: "needs_review"`, không có embedding, nên bộ lọc truy xuất không nhìn thấy. Trợ lý
  chỉ dùng được sau khi một người duyệt.
- **Đoạn vi phạm quyền riêng tư bị bỏ, không lưu lại.** Hệ thống chỉ đếm vào `rejectedChunkCount`;
  ghi nội dung đó vào một trường lỗi chính là lưu đúng thứ vừa bị từ chối.
- **Tệp tải lên là dữ liệu không tin cậy.** Chỉ trích text, không render, không tải tài nguyên ngoài,
  không chạy JavaScript nhúng trong PDF.

## Chuẩn bị môi trường

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `KB_CONTENT_VECTOR_INDEX` | *(trống)* | **Bắt buộc trên Atlas.** Thiếu biến này thì không có truy xuất theo nội dung — chạy bình thường, chỉ mất tính năng trong im lặng. |
| `KB_PDF_MAX_PAGES` | 300 | Trần số trang mỗi tệp PDF |
| `KB_PDF_TIMEOUT_MS` | 30000 | Trần thời gian trích text |
| `KB_SEMANTIC_MAX_SENTENCES` | 1000 | Trần số câu cho cắt theo ngữ nghĩa |
| `KB_LEXICAL_MIN_SCORE` | 1 | Sàn điểm thô cho kênh từ khóa; **tạm**, chốt lại theo eval |
| `KB_EMBEDDING_CONCURRENCY` | 4 | Số lượt embedding song song khi ingest |

Index cần tạo trên MongoDB:

- Text index `knowledge_lexical_text` — Mongoose tự tạo theo khai báo trong `KnowledgeEntry.js`.
- Atlas vector index trên `contentEmbeddings.embedding`, rồi đặt `KB_CONTENT_VECTOR_INDEX`.

## Nguồn tài liệu được phép

- Giáo trình, sách chuyên môn, hướng dẫn tổ chức nghề nghiệp (NASM, ACSM, ISSN...), tài liệu nội bộ
  do HTCOACHING sở hữu.
- **Không nạp**: nội dung có bản quyền mà mình không có quyền sử dụng, hồ sơ khách hàng, ảnh chụp
  tin nhắn, bất kỳ tệp nào chứa thông tin định danh.
- Mỗi tài liệu phải khai nguồn (`sources`) trước khi nạp. Tài liệu không có nguồn sinh bản nháp ở
  mức `legacy_unverified` và sẽ khó qua cổng xuất bản.

## Quy trình nạp

1. Admin mở **Knowledge Base → Tài liệu**, chọn tệp `.md`, `.txt` hoặc `.pdf` (tối đa 10 MB).
2. Chọn cách cắt:
   - **Theo cấu trúc** (`recursive-v1`) — mặc định, không tốn lượt tạo vector.
   - **Theo ngữ nghĩa** (`semantic-v1`) — cắt đúng chỗ đổi ý, tốn một lượt tạo vector cho **mỗi câu**.
     Hệ thống từ chối lần gửi đầu và trả về ước tính; bấm xác nhận mới chạy. Chi phí này tính **một
     lần cho mỗi tài liệu**, không tính theo mỗi câu hỏi của khách.
3. Hệ thống trích text, cắt đoạn, tạo bản nháp. Kết quả báo: số đoạn tạo ra, số đoạn bị bỏ vì quyền
   riêng tư, số đoạn trùng câu hỏi đã có.
4. Admin mở từng bản nháp, đối chiếu với vị trí trong tài liệu gốc (`documentOffset`), sửa câu hỏi và
   câu trả lời cho đúng giọng nghiệp vụ, rồi mới xuất bản.

## Khi có sự cố

| Hiện tượng | Nguyên nhân thường gặp | Xử lý |
|---|---|---|
| `KB_DOCUMENT_TEXT_UNAVAILABLE` | PDF chỉ có ảnh, có mật khẩu, hoặc hỏng | Dùng bản có chữ, hoặc chuyển sang `.md`/`.txt`. Không có OCR. |
| `KB_SEMANTIC_DOCUMENT_TOO_LARGE` | Tài liệu vượt `KB_SEMANTIC_MAX_SENTENCES` | Tách tài liệu, hoặc dùng cắt theo cấu trúc |
| Tài liệu báo `chunkingProfile: recursive-v1` dù chọn ngữ nghĩa | Provider embedding lỗi giữa chừng, hệ thống đã degrade | Kiểm `kb.content_embedding_failures`, nạp lại khi provider ổn |
| `kb.ingest_privacy_rejections` tăng bất thường | Tài liệu chứa dữ liệu khách hàng | Dừng nạp nguồn đó, rà lại tệp |
| Nạp xong nhưng chat không dùng tới | Bản nháp chưa được duyệt, hoặc thiếu `KB_CONTENT_VECTOR_INDEX` | Duyệt bản nháp; kiểm biến môi trường |

## Nhịp bảo trì

- **Hàng tuần**: mở `GET /knowledge-base/review-queue`, xử lý từ trên xuống. Hàng đợi ưu tiên mục
  được dùng nhiều mà đã quá hạn review — đó là những mục đang định hình câu trả lời bằng bằng chứng cũ.
- **Hàng tuần**: xem danh sách gợi ý từ hội thoại; câu hỏi được đánh dấu **KB miss** là chỗ kho thật
  sự thiếu, không phải phỏng đoán.
- **Khi đổi embedding profile**: chạy lại theo
  [staging-knowledge-base-reembed](./staging-knowledge-base-reembed.md). Lượt re-embed đó dựng lại cả
  vector nội dung, nên không để lại mục mang vector của profile cũ.
- **Theo dõi**: `kb.vector_fallbacks`, `kb.vector_content_fallbacks`, `kb.content_embedding_failures`,
  `kb.ingest_privacy_rejections`, `kb.search_no_hits`.
