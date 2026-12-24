# Khách F1 trên app

HLV có gói mở khu F1 vào **Khách của tôi**, bấm **Khách F1** để thêm khách, làm khảo sát ngay trước mặt khách, quyết định cho khách
đánh giá thể chất, làm phiếu đánh giá, xem phân tích tự động, dự đoán kết quả rồi đánh giá cuối từng giai đoạn. Theo trang Khách F1 trên web, dùng chung bản ghi `F1Customer`, `F1Intake`,
`F1Assessment`, `F1AiReport` và `F1ResultPrediction`, không đổi cấu trúc.

Bản này gồm danh sách, thêm, hồ sơ, xóa và khôi phục, khảo sát sáu bước, quyết định của HLV, ảnh tư thế, đánh giá thể chất, phân tích tự động,
dự đoán kết quả do hệ thống dựng và đánh giá cuối giai đoạn. HLV tự thiết kế giai đoạn, ảnh chụp cuối giai đoạn và tạo ảnh dự đoán vẫn làm trên web.

## Hợp đồng dưới `/api/v1`

| Đường dẫn | Đầu vào | Kết quả |
| --- | --- | --- |
| GET `/f1-customers` | Phiên | `f1CustomersResponse`, tối đa 200, chỉ tên, mã, bước và mức sẵn sàng |
| POST `/f1-customers` | `f1CustomerRequest` | `f1CustomerResponse`, 201 |
| GET `/deleted-f1-customers` | Phiên | `deletedF1CustomersResponse` |
| GET `/f1-customers/:id` | `workoutParams` | `f1CustomerResponse` |
| DELETE `/f1-customers/:id` | `workoutParams` | `f1CustomerRemovedResponse` |
| POST `/f1-customers/:id/restore` | `workoutParams` | `f1CustomerResponse` |
| GET `/f1-customers/:id/intake` | `workoutParams` | `f1IntakeResponse` |
| PATCH `/f1-customers/:id/intake` | `f1IntakeDraftRequest`, đúng một phần của một bước | `f1IntakeResponse` |
| POST `/f1-customers/:id/intake/submit` | `f1IntakeRequest` | `f1CustomerResponse` |
| PUT `/f1-customers/:id/test-permission` | `f1TestPermissionRequest` | `f1CustomerResponse` |
| GET `/f1-customers/:id/assessment` | `workoutParams` | `f1AssessmentResponse`: gợi ý bài, lưu ý, phiếu đã lưu hoặc `null` |
| PUT `/f1-customers/:id/assessment` | `f1AssessmentRequest` | `f1AssessmentResponse` |
| GET `/f1-customers/:id/photos` | `workoutParams` | `f1PhotosResponse`: khách đã đồng ý lưu ảnh chưa, mỗi góc một ảnh mới nhất |
| PUT `/f1-customers/:id/photos/:view` | `f1PhotoParams`, một tệp `photo` tối đa 5 MB | `f1PhotosResponse` |
| DELETE `/f1-customers/:id/photos/:view` | `f1PhotoParams` | `f1PhotosResponse` |
| GET `/f1-customers/:id/photos/:view/url` | `f1PhotoParams` | `mealPhotoUrlResponse`, đường dẫn tạm 5 phút |
| GET `/f1-customers/:id/prediction` | `workoutParams` | `f1PredictionResponse`: bước còn thiếu, lộ trình mới nhất hoặc `null` |
| POST `/f1-customers/:id/prediction` | `f1PredictionRequest` | `f1PredictionResponse` |
| GET `/f1-customers/:id/phase-reviews` | `workoutParams` | `f1PhaseReviewsResponse`: bước còn thiếu, các lần đã đánh giá, phiếu kế tiếp, phiếu sửa được, mục tiêu |
| PUT `/f1-customers/:id/phase-reviews/:stage` | `f1PhaseReviewParams`, `f1PhaseReviewRequest` | `f1PhaseReviewsResponse` |
| PUT `/f1-customers/:id/phase-reviews/:stage/goals` | `f1PhaseReviewParams`, `f1StageGoalsRequest` | `f1PhaseReviewsResponse` |
| GET `/f1-customers/:id/report` | `workoutParams` | `f1ReportResponse`: khách đã đồng ý phân tích chưa, bản mới nhất hoặc `null` |
| POST `/f1-customers/:id/report` | `f1ReportRequest` | `f1ReportResponse` |

- Cổng: cờ Khách của tôi (`APP_COACH_CLIENTS_ENABLED`, danh sách HLV), rồi gói còn hạn có quyền `f1CrmAi`. Kiểm lại ở từng lần gọi. Thiếu gói trả 403
  `TRAINER_ENTITLEMENT_REQUIRED`, không kèm lời mời mua gói. Quản trị viên không cần gói và không bị
  tính hạn mức số khách, như trên web, nhưng trên app chỉ thấy khách F1 được giao cho chính tài khoản đó.
- Tạo dự đoán, tạo phân tích, lưu thiết kế, lưu mục tiêu và xóa giai đoạn mới nhất dùng chung 20 lượt mỗi giờ cho mỗi tài khoản như web. Quá lượt trả 429
  `RATE_LIMITED`. Tải ảnh và xem trước lộ trình có giới hạn riêng.
- App gửi `X-App-F1-Customers: 1` trên `GET /coach-capabilities` để nhận `f1Enabled`. Thiếu hoặc sai thì ẩn lối vào.
- Chỉ đọc và ghi khách do chính HLV phụ trách. Khách của HLV khác và khách không tồn tại cùng trả 404 `F1_CUSTOMER_NOT_FOUND`.
- Danh sách không nhận từ khóa tìm, để tên và số điện thoại không nằm trên đường dẫn. App tự lọc, không phân biệt dấu.
- Hạn mức đếm mọi khách HLV đã tạo, kể cả đã xóa. Hết hạn mức trả 403 `F1_QUOTA_EXCEEDED`.
- Xóa giữ 7 ngày. Khách đang ở mục đã xóa trả 409 `F1_CUSTOMER_SOFT_DELETED`, quá hạn khôi phục trả 410 `F1_RESTORE_EXPIRED`. Xóa và khôi phục có nhật ký kiểm toán.
- Mức sẵn sàng, lý do hoãn và lưu ý do máy chủ tính khi hoàn tất khảo sát. App không gửi và không tự tính các mục này.
- Đánh giá thể chất: app chỉ gửi kết quả thô của từng bài, máy chủ tự chấm điểm, mức từng mục và mức chung bằng `f1Scoring` trong contracts
  (`f1Scoring.parity` so với cách tính của web). Chưa khảo sát xong trả `F1_INTAKE_REQUIRED`, đang hoãn trả `F1_ASSESSMENT_ON_HOLD`, mục không có bài nào
  có kết quả trả `F1_ASSESSMENT_INCOMPLETE`. Mục cũ chỉ có mức, không có bài thì giữ nguyên khi app gửi danh sách rỗng.
- `revision` là thời điểm lưu gần nhất. Gửi lại đúng nội dung vừa lưu thì trả bản đó, khác nội dung thì trả 409 `F1_ASSESSMENT_CHANGED`.
- Lưu đánh giá đưa khách sang `assessment_completed`, trừ khách đã qua bước sau.
- Ảnh tư thế dùng chung kho riêng tư và hàng đợi xóa với web (`f1MediaLifecycle.service`). Khách chưa đồng ý lưu ảnh trả 403 `F1_PHOTO_CONSENT_REQUIRED`,
  tệp hỏng hoặc quá lớn trả 400 `INVALID_F1_PHOTO`. Mỗi lần mở ảnh ghi nhật ký kiểm toán `read_f1_media`.
- Mặt trước và mặt bên lưu thêm bản `before_` như web, để phần dự đoán kết quả có ảnh gốc. Ảnh mới thay ảnh cũ của cùng góc, web thì giữ tối đa ba ảnh.
- Dự đoán kết quả dùng chung `f1Prediction.service` với web nên hai nơi cho cùng một lộ trình. Thiếu bước nào thì `blocker` ghi bước đó. Phân tích
  đang chờ xem xét trả 409 `F1_REPORT_NEEDS_REVIEW`. Lộ trình HLV tự thiết kế, đã đổi cách dựng hoặc đã có đánh giá cuối giai đoạn thì
  `locked`, app chỉ xem và POST trả 409 `F1_PREDICTION_LOCKED`, vì bản mới sẽ bỏ rơi các đánh giá đã lưu.
- Đánh giá cuối giai đoạn dùng chung `f1PhaseReview.service` với web nên hai nơi cho cùng điểm, quyết định và giai đoạn kế tiếp. App chỉ gửi số đo,
  mức tuân thủ và kết quả thô, máy chủ chấm mức của bài test lại. Bài hệ thống không tự chấm được thì HLV chọn mức.
- Chỉ sửa được lần đánh giá gần nhất. Giai đoạn kế tiếp mở sau khi lưu mục tiêu (`profileConfirmedAt`). Khảo sát ban đầu giữ nguyên.
- `revision` của phiếu là thời điểm lưu gần nhất. Gửi lại đúng nội dung vừa lưu thì trả bản đó, khác nội dung thì trả 409 `F1_PHASE_REVIEW_CHANGED`.
  Giai đoạn kế tiếp đã do HLV tự thiết kế trên web thì trả 409 `F1_STAGE_DESIGNED`, để không ghi đè thiết kế đó. Web hiện vẫn ghi đè.
- Phân tích tự động chạy bộ luật NASM trên máy chủ (`f1ReportEngine.service`, dùng chung với web), không gọi AI. Thiếu khảo sát trả `F1_INTAKE_REQUIRED`,
  thiếu đánh giá trả `F1_ASSESSMENT_REQUIRED`, khách chưa đồng ý trả 403 `F1_ANALYSIS_CONSENT_REQUIRED`.
- Câu chữ trong phân tích là tiếng Việt viết sẵn từ máy chủ. Mã chưa có tên tiếng Việt thì bỏ, không trả xuống app.
- Tạo phân tích khi dữ liệu chưa đổi thì trả bản đã có. `regenerate: true` tạo bản mới. Gửi lại cùng `requestId` trả đúng bản cũ, mã đã dùng cho khách khác trả 409
  `REQUEST_ID_REUSED`. `outdated` là đã hoàn tất lại khảo sát, đổi quyết định hoặc lưu lại đánh giá
  sau lần phân tích. Thêm ảnh tư thế không tính.
- Phân tích lại đưa khách sang `ai_report_generated`, trừ khách đã vào lộ trình hoặc đã lưu trữ. Web luôn đổi trạng thái.
- Web và app dùng chung `f1Customers.service`, `f1Intake.service`, `f1IntakeRules.service` và `f1Access.service`.

## Trên app

- Khảo sát đang làm, form thêm khách và ghi chú quyết định nằm trong bộ nhớ của phiên đăng nhập (`F1WorkProvider`), không ghi xuống máy. Khóa màn hình
  vẫn còn, đăng xuất hoặc hệ thống đóng app thì mất. Màn trống khi app chạy nền.
- Bấm **Tiếp tục** thì lưu nháp bước đó. **Lưu nháp và để sau** lưu mọi bước còn thay đổi. Lần sau mở lại đúng bước còn dở.
- Khảo sát đã hoàn tất mở lại thì chỉ xem. Sửa xong phải hoàn tất lại mới gửi, vì lưu nháp trên bản đã hoàn tất làm khách quay về bước khảo sát.
- Ba mục đồng ý để tắt sẵn, HLV hỏi khách rồi mới bật. Web bật sẵn.
- Mất phản hồi khi tạo khách thì lần bấm sau dò lại danh sách trước, không tạo thêm để khỏi tốn hạn mức.
- Khách bị tạm hoãn thì HLV phải tự chọn quyết định, app không chọn sẵn.
- Đánh giá thể chất gồm sáu bước, đi tới lui tự do, chỉ số sai mới chặn. Mỗi mục tối đa ba bài, chọn từ gợi ý hoặc nhập bài riêng, điểm hiện ngay khi gõ.
  Bước cuối liệt kê mục còn thiếu, chạm để mở đúng bước. Chỉ lưu một lần ở bước cuối, phần đang làm nằm trong bộ nhớ như khảo sát.
- Đánh giá cuối giai đoạn gồm bốn bước, mục tiêu giai đoạn mới gồm ba bước. Bài chưa test lại thì để trống, không tính điểm. Hai phiếu chỉ lưu ở bước cuối.

## Kiểm chứng

`f1Customers.integration` kiểm Bearer, cờ, gói, IDOR ở mọi thao tác, trường thừa, hạn mức, lưu nháp, hoàn tất, quyết định, xóa và khôi phục. Các bộ F1 của web chạy
lại nguyên vẹn sau khi chuyển phần xử lý sang service. Jest `f1Customers` kiểm mọi khổ màn, sáu bước, mất mạng, app xuống nền, mất phản hồi và mất quyền giữa chừng.

`f1Assessments.integration` kiểm quyền, IDOR, tạm hoãn, thiếu kết quả, bản cũ, gửi lại, hai máy lưu cùng lúc và dữ liệu cũ của web. Jest `f1Assessment` kiểm mọi khổ màn,
điểm tại chỗ, bài riêng, đổi khối lượng, số sai, mất mạng và bản đã đổi ở nơi khác.

`f1Photos.integration` kiểm quyền, IDOR, đồng ý, tệp sai, kho lỗi, gửi lại, đổi và xóa ảnh, nhật ký xem. Jest `f1Photos` kiểm mọi khổ màn, chưa đồng ý, bỏ chọn và
lưu lỗi.

`f1Predictions.integration` kiểm quyền, IDOR, từng bước còn thiếu, gửi lại, mã của khách khác, lỗi thời và các trường hợp khóa. Jest `f1Prediction`
kiểm mọi khổ màn, gửi lại, khóa nút và lộ trình chỉ xem.

`f1PhaseReviews.integration` kiểm quyền, IDOR, thiếu dự đoán, chấm điểm, bản cũ, gửi lại, mục tiêu và giai đoạn HLV tự thiết kế. Jest `f1Stages` kiểm mọi khổ
màn, mục bắt buộc, bài bỏ trống, lưu lỗi, bản đã đổi và sửa lần gần nhất.

`f1Reports.integration` kiểm quyền, IDOR, thiếu dữ liệu, thiếu đồng ý, gửi lại, mã của khách khác, không lộ mã kỹ thuật và bản cũ thiếu tóm tắt. Jest `f1Report` kiểm mọi
khổ màn, mất phản hồi, phân tích lại, dữ liệu đã đổi và khách chưa đồng ý.
