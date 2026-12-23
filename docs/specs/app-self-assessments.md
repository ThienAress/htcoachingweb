# Đánh giá bản thân trên app

Khách HT Fitness+ tự sàng lọc sức khỏe, nhập số đo, làm vài bài kiểm tra rồi nhận mức thể lực cùng gợi ý tập, ăn và nghỉ. Luật tính
điểm, luật an toàn và dữ liệu giữ nguyên theo [đặc tả trên web](fitness-plus-self-assessment.md): app gọi chung
`fitnessSelfAssessment.service.js`, không đổi cấu trúc và không tự tính gì.

## Hợp đồng dưới `/api/v1`

| Đường dẫn | Đầu vào | Kết quả |
| --- | --- | --- |
| GET `/self-assessments` | `selfAssessmentQuery` (trang) | `selfAssessmentsResponse` |
| GET `/self-assessments/me` | không có | `selfAssessmentResponse`: quyền, bản làm dở, kết quả gần nhất, ngày nên làm lại |
| PUT `/self-assessments/me/draft` | `selfAssessmentDraftRequest` theo `step` 1, 2 hoặc 3 | `selfAssessmentDraftResponse` |
| POST `/self-assessments/:id/submit` | `selfAssessmentParams` | `selfAssessmentCompletedResponse` |

- Bearer, Zod strict, `v1IpLimiter`, `v1ReadLimiter` và `v1WriteLimiter`, cùng cổng mở tính năng với web.
- Mọi truy vấn lọc theo người đăng nhập. Bản của người khác trả 404, HLV và quản trị viên không đọc được.
- App không gửi được cờ an toàn, điểm hay quyền: trường thừa bị từ chối, máy chủ tính lại từ bản đã lưu.
- `plan` là `null` khi phần sàng lọc cho thấy khách nên đi khám trước. Đường dẫn chỉ có trên web bị bỏ khỏi kết quả.
- Thông báo lỗi không nhắc mua hay gia hạn gói.

## Trên app

- Lối vào ở Hôm nay cho khách tự theo dõi, và ở Tập luyện khi đang có HT Fitness+ hoặc đã hết gói nhưng còn kết quả cũ. Khách tập với
  HLV không thấy, như web. Tập luyện dùng lại quyền mà Hôm nay đã tải, chưa có thì mới hỏi `/today/prompt-eligibility`.
- Mỗi bước lưu lên máy chủ khi bấm **Tiếp tục**, mở lại thì vào đúng bước còn dở. Phần đang gõ chỉ nằm trong bộ nhớ của phiên, không ghi
  xuống máy, nên khóa màn hình lúc đi bộ 1,6 km không mất chữ. Tắt hẳn app thì mất phần chưa bấm tiếp.
- Có dấu hiệu cần khám thì bước ba thay bằng lời khuyên an toàn. Cần thận trọng thì chỉ còn các cách làm nhẹ.
- Lưu ý an toàn luôn nằm trước điểm số. Bài chưa có bảng chuẩn hiện "Lưu làm mốc" thay cho mức.
- Hết gói thì chỉ xem lại. Làm lại trước 28 ngày thì hỏi trước.
- App chưa có đồng hồ bấm giờ cho các bài kiểm tra, giống web.

## Kiểm chứng

`selfAssessments.integration` kiểm Bearer, dữ liệu sai, cả luồng, trường hợp tạm dừng và thận trọng, IDOR, hết gói. Jest
`selfAssessment` kiểm cả luồng ở mọi khổ với chữ to, lỗi từng bước, xung đột, mất mạng, mất quyền, làm lại sớm và các lần trước.
`selfAssessmentEntry` kiểm lối vào theo từng loại quyền. Chưa kiểm trên máy thật và chưa kiểm với dữ liệu staging.
