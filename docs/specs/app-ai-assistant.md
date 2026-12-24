# HT Assistant trên ứng dụng

## Quyền và vòng đời

Dành cho tài khoản khách có vai trò `user` ở lần đọc cơ sở dữ liệu hiện tại. Chỉ chuỗi `true` của
`APP_AI_CHAT_ENABLED` mở quyền. App gửi `X-App-Assistant: 1` khi lấy `/coach-capabilities` để
nhận `assistantEnabled`. Bản app cũ nhận cấu trúc cũ. Mục **Trò chuyện với HT Assistant** nằm ở
**Hôm nay**. Mở thẳng màn hình cũng phải kiểm tra quyền. Server kiểm lại khi gửi, báo cáo và đọc lịch sử.

Tất cả đường dẫn dưới đây có tiền tố `/api/v1`, dùng Bearer, `apiLimiter`, `validateV1` và phản hồi riêng tư.
Hợp đồng chặt trong `packages/contracts/src/assistant.ts`. Danh sách đường dẫn và kiểu sự kiện có trong OpenAPI.

| Thao tác | Dữ liệu cho app |
| --- | --- |
| GET /ai-chat-capabilities | Quyền, chi phí một câu hỏi và phần tăng thêm khi chọn Tìm kiếm thông minh |
| GET /ai-conversations | Tối đa 30 hội thoại của tài khoản, tiêu đề và ngày cập nhật |
| GET /ai-conversations/:id | Tối đa 40 tin gần nhất, chữ, thẻ, mã câu trả lời và trạng thái báo cáo |
| DELETE /ai-conversations/:id | Xóa một cuộc của chính khách. Mã lạ hoặc của người khác trả 404 |
| DELETE /ai-conversations | Xóa mọi cuộc của chính khách, kể cả cuộc cũ ngoài danh sách 30 cuộc |
| POST /ai-messages | Câu hỏi, UUID v4, lựa chọn tra cứu, đồng ý xử lý và mã hội thoại nếu có. Trả dòng sự kiện SSE |
| POST /ai-conversations/:id/reports | Chỉ nhận mã câu trả lời của chính chủ. Dùng hàng đợi phản hồi tiêu cực của web |

| GET, PUT, DELETE /ai-memories/me | Đọc, bật hoặc tắt (`{ enabled }`), xóa toàn bộ Trí nhớ AI của chính khách |
| PUT, DELETE /ai-memories/me/:kind | Chọn hoặc bỏ một trong năm loại, chỉ nhận giá trị có sẵn. Mọi thao tác trả lại trạng thái mới |

**Trí nhớ AI** mở từ màn Lịch sử, dùng chung `aiMemory.service.js` và dữ liệu với web theo
[đặc tả gốc](ai-explicit-memory.md). Mặc định tắt. Chat trên app vốn đã đọc trí nhớ khách bật trên web, nên khách
xem, tắt và xóa được ngay trong app. Màn hình nói rõ các lựa chọn được gửi cho DeepSeek và Google Gemini. Tắt thì dừng dùng ngay nhưng
vẫn giữ lựa chọn, xóa toàn bộ thì bỏ cả lựa chọn và quyền. Mỗi lựa chọn hết hạn sau 180 ngày. **Tải bản sao về máy** viết các lựa chọn đang lưu
thành tệp chữ tiếng Việt ngay trên máy (web tải tệp JSON), mở bảng chia sẻ rồi xóa tệp tạm. Không có đường API riêng.

**Xóa cuộc trò chuyện** nằm ở màn Lịch sử, dùng chung `removeOwnedConversation` và `clearOwnedConversations` với web, nên xóa ở
một nơi là mất ở cả hai. App luôn hỏi lại và nói rõ không lấy lại được. Trợ lý đang trả lời thì server trả 409 `AI_CHAT_BUSY`. Dấu
đang trả lời cũ hơn mười phút được xem là máy chủ đã dừng giữa chừng và không chặn xóa. App coi 404 là đã xóa xong, vì cuộc đó
đã mất từ web hoặc từ lần gửi trước bị mất phản hồi. Trí nhớ AI không bị xóa theo. Cuộc không nhắn thêm tự xóa sau 30 ngày.

Trước khi gửi, khách đọc thông báo nêu tên DeepSeek, Google Gemini và Brave Search, có liên kết tới trang Quyền riêng tư, rồi chủ động đồng ý
một lần trên máy đó. Tra cứu bổ sung mặc định tắt. Màn hình hiện chi phí lấy từ server và hạn mức còn lại khi
có sự kiện. Tìm kiếm có thể được hoàn phụ phí nếu lượt đó không cần tra cứu. Khi hết lượt, app hiển thị
lời giải thích của server. Giữ bản nháp khi bị từ chối trước luồng.

`mobile/src/api/assistant.ts` đọc `expo/fetch` qua client phiên chung, làm mới Bearer tối đa một lần,
giữ nguyên UUID. Trình đọc ghép trọn dòng UTF-8, giới hạn 64 KiB mỗi dòng, 1 MiB mỗi luồng và 20.000 ký tự
cho phần trả lời. Đóng màn hình hoặc bấm Dừng sẽ hủy yêu cầu và bỏ qua phản hồi muộn. Server quyết toán
theo phần đã xử lý. Gửi lại sau gián đoạn giữ khóa cũ. Khi server trả trùng, app đọc bản lưu. Khi hoàn tác
chưa được xác nhận, app hướng khách kiểm tra lịch sử. Chat nằm trong bộ nhớ phiên và cần mạng để gửi.

Câu trả lời giữ dấu Markdown của tiêu đề, chữ đậm, danh sách và bảng. Server vẫn bỏ liên kết, HTML và lọc từng dòng
trên chữ đã bỏ hết dấu. App đọc các dấu này trong `mobile/src/assistant/readAnswer.ts` rồi hiện bằng Text: đầu mục to và đậm,
danh sách thụt đầu dòng, bảng thành từng dòng. Tên thẻ và tiêu đề hội thoại luôn là chữ thường.

Thẻ gồm nhu cầu năng lượng, biểu mẫu tính năng lượng, bài tập, bữa ăn, giáo án, lịch tập, điểm danh, HLV,
phòng tập, bài viết và nguồn tham khảo. Mỗi thẻ có tối đa 16 hàng. Nút tính năng lượng chỉ mở trang TDEE
nội bộ. Thẻ lạ có bản chữ. Lịch sử lọc nội dung nội bộ của công cụ, đường dẫn và lời mời giao dịch như luồng mới.
Khách có thể chọn **Báo cáo nội dung không phù hợp** cả sau khi nhận phản hồi và khi xem lại hội thoại.

## Ma trận tác động

| Khu vực | Biện pháp và bằng chứng |
| --- | --- |
| Phiên và quyền | `assistant.v1.routes.js`, `config/appAiChat.js` và `ownedConversations.js` giới hạn theo người dùng. `assistant.integration.test.js` kiểm cookie, đổi vai trò, cờ sai, đọc và gửi chéo tài khoản |
| Quyền dịch vụ | Dùng chung `prepareAiChatRequest`, phân tầng, `aiChatLimiter`, `enforceAiCredits("chat")`, `meterAiUsage("ai_chat")` và `chatStream`. `aiCredits.integration`, `aiUsageMeter.integration` và kiểm thử v1 đối chiếu lượt, hoàn lượt, khóa và đo chi phí |
| Web | `ai.controller.js` dùng cùng cơ chế sở hữu, sổ lượt và lưu hội thoại. `appChatPresentation.js` chỉ được gắn trên route app. `aiGuestAccess.integration` và `aiFeedbackTrace.integration` kiểm luồng cũ |
| Trí nhớ AI | `aiMemories.integration` kiểm cookie, trường thừa, vai trò, cờ tắt, chéo tài khoản, đủ giá trị của web và việc chat ngừng đọc khi tắt. `assistantMemory.test.tsx` kiểm màn app |
| Xóa cuộc trò chuyện | `assistantRemoval.integration` kiểm cookie, trường thừa, vai trò, cờ tắt, chéo tài khoản, đang trả lời và cuộc bị treo. `phase2.ai-kb.integration` kiểm đường web. `assistantHistory.test.tsx` kiểm hỏi lại, bấm chồng, mất mạng và cuộc đang mở |
| Kiểm duyệt | `contentModeration.js` trả trạng thái cảnh báo, khóa hoặc cấm. `recordAssistantFeedback` ghi theo chủ và vai trò tin, đưa báo cáo vào hàng đợi. `assistantReports.integration` kiểm báo cáo đồng thời và gửi lại sau xử lý |
| Phát hành | Tắt cờ để thu hồi truy cập ở yêu cầu kế tiếp. Kiểm tra luồng đang chạy và đối chiếu sổ lượt trước khi mở lại. Thay đổi dùng các trường hiện có của ChatConversation |

## Rủi ro mô hình và công cụ

| Mã | Phạm vi và bằng chứng |
| --- | --- |
| LLM01 | Cấm truyền ngữ cảnh và công cụ tùy ý qua `assistantRequest`. `contextEnricher.js` và `pageContext.integration` xử lý nội dung ngoài luồng tin cậy |
| LLM02 | Bộ lọc chủ sở hữu và DTO lịch sử. Trí nhớ AI chỉ nhận lựa chọn có sẵn, không có chữ tự do. `assistant.integration` kiểm log bằng nội dung đánh dấu ở đầu vào và đầu ra. Lỗi phân tích SSE dùng thông báo cố định |
| LLM03 | Dùng registry nhà cung cấp của web và thư viện Expo đã cài. `validate-tools.mjs` đối chiếu registry. `aiDeepseekTrial.integration` kiểm lựa chọn cấu hình bằng mô phỏng |
| LLM04 | Ngoài phạm vi ghi kho tri thức, CMS và nhập dữ liệu. App chỉ đọc qua cơ chế tra cứu hiện hành |
| LLM05 | `assistantOutput.js`, `appChatPresentation.js` và schema chặt lọc thẻ, liên kết và metadata. Hiển thị bằng Text. `assistantOutput.test`, `assistant.test.tsx` và kiểm thử v1 |
| LLM06 | Giao của danh sách công cụ do web chọn với 10 công cụ đọc cho app. Loại ví và mọi công cụ mới cho tới khi được xét duyệt. `toolEngine.test` và `toolConfirmation.test` kiểm luật thực thi. Mọi mở rộng ghi cần xác nhận, quyền tại lần thực thi và khóa chống trùng |
| LLM07 | Đầu ra bỏ thông tin mô hình, đối số, dấu vết và nội dung nội bộ. Kiểm bằng schema sự kiện và thử thẻ lạ. Cần tiếp tục kiểm tra câu trả lời tự do khi đánh giá mô hình |
| LLM08 | Web quản lý giới hạn truy vấn và tài liệu trong `embedding.service.js`. `phase2.ai-kb.integration` và `aiSourcePolicy.integration` kiểm luồng tra cứu. Chất lượng chỉ mục thật cần đánh giá riêng |
| LLM09 | Cảnh báo tham khảo, kết quả có cấu trúc và bộ lọc nguồn chung. `aiWorkoutConstraints.integration`, `aiResponseProvenance.integration` và `aiRequiredFoods.integration` kiểm ràng buộc |
| LLM10 | Giới hạn đầu vào, vòng gọi công cụ, thời hạn server, hủy yêu cầu app sau 90 giây, sổ lượt và khóa trùng. Kiểm thử luồng ngắt, dừng, hạn mức và UUID trong bộ v1 và Jest |

## Rà chính sách cửa hàng ngày 19/12/2026

Theo [ADR 0004](../architecture/adr/0004-mobile-app-with-react-native-and-expo.md) và
[Meal Scan](app-meal-scan.md), cờ vẫn tắt khi chưa duyệt nguồn lượt và phạm vi từng cửa hàng.
Đã đối chiếu trực tiếp các trang chính thức dưới đây.

| Nguồn lượt | App Store | Google Play |
| --- | --- | --- |
| Lượt thử miễn phí | Xác minh việc cấp hoàn toàn độc lập với giao dịch và giải thích giới hạn trong hồ sơ duyệt | Xác minh nguồn lượt cấp miễn phí và điều kiện sử dụng thực tế |
| Kèm quyền đã trả trên web | Mục 3.1.1 và 3.1.3(b) đặt điều kiện đối với tính năng số dùng đa nền tảng, bao gồm khả năng mua trong app. Trợ lý tự động nằm ngoài ví dụ huấn luyện trực tiếp giữa hai người ở 3.1.3(d) | Đánh giá toàn bộ app theo mô hình chỉ sử dụng dịch vụ đã có (consumption-only), bao gồm cả luồng đăng ký và điều hướng |
| Lượt tiêu hao bán riêng | Cần thẩm định riêng cho quyền số. Chưa có căn cứ áp dụng ngoại lệ của trò chơi cho chat AI | Cần xác nhận cách phân loại lượt và quy tắc tiền ảo. Mua dịch vụ số trong ứng dụng thuộc chính sách thanh toán của Google |

Apple yêu cầu thông báo rõ nơi chia sẻ dữ liệu cá nhân và xin phép trước khi chuyển sang AI bên thứ ba.
Đối chiếu thêm nội dung khai báo quyền riêng tư và thực tế sử dụng dữ liệu sức khỏe trước khi nộp.
[Apple App Review Guidelines, mục 3.1 và 5.1](https://developer.apple.com/app-store/review/guidelines/)

Google yêu cầu người dùng báo cáo nội dung do AI tạo ngay trong app. Quản trị viên cần theo dõi hàng đợi và dùng
các báo cáo để điều chỉnh kiểm duyệt. [Google Play Payments](https://support.google.com/googleplay/android-developer/answer/9858738?hl=en),
[giải thích chính sách thanh toán](https://support.google.com/googleplay/android-developer/answer/10281818?hl=en),
[nội dung do AI tạo](https://support.google.com/googleplay/android-developer/answer/13985936?hl=en).

## Kiểm chứng

- Kiểm thử dùng nhà cung cấp mô phỏng và cơ sở dữ liệu bộ nhớ. Jest mô phỏng khung 360, 390, 420 px.
  Cần thử bàn phím, cuộn, đường truyền dài, hủy và làm mới phiên trên thiết bị thật. Bản dựng web ngoại tuyến nằm trong gói 14.

## Cần chủ dự án quyết

- Duyệt phạm vi tài khoản khách, nguồn lượt, phụ phí tra cứu và từng cửa hàng. Cờ hiện áp dụng chung cho các khách.
  Nếu chỉ cho phép lượt miễn phí hoặc một nền tảng thì cần thêm điều kiện phía server trước khi bật.
- Duyệt lời xin phép theo nhà cung cấp được chọn, loại dữ liệu được chia sẻ và thời hạn lưu. Phân công người trực
  hàng đợi phản hồi tiêu cực chung cho web và app, gồm báo cáo nội dung vi phạm.
- Duyệt giới hạn 30 hội thoại, 40 tin gần nhất, thẻ chữ và các công cụ chỉ đọc. Lịch sử cũ có thể chứa nội dung
  bị bộ lọc thương mại ẩn. Kiểm tra mẫu hội thoại thực tế đã khử định danh trước khi mở rộng.
