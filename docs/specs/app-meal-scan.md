# Quét món ăn trên ứng dụng

Quyết định ngày 19/12/2026 bổ sung vào [ADR 0004](../architecture/adr/0004-mobile-app-with-react-native-and-expo.md).
Khách đăng nhập chọn một ảnh, khai báo nguyên liệu nếu cần, xác nhận chi phí và nhận ước tính trên màn hình.
Ảnh và kết quả chỉ phục vụ lần phân tích đó.

## Rà soát phân phối ngày 19/12/2026

Credit hiện là đơn vị hạn mức `ai_credits` do hệ thống cấp theo quyền tài khoản. HT Assistant và Quét món ăn
dùng chung hạn mức. Khách thường còn có cổng dùng thử theo tài khoản. Cần phân biệt lượt miễn phí,
hạn mức đi kèm gói dịch vụ đã trả phí trên web và giả định bán riêng credit trên web trong tương lai.
Xem [từ vựng nghiệp vụ](../../CONTEXT.md) và [quyền dịch vụ](service-access-policy.md).

| Trường hợp | App Store | Google Play |
|---|---|---|
| Lượt thử do hệ thống cấp miễn phí | Có thể đề xuất dùng thử miễn phí nếu quyền đó thực sự độc lập với giao dịch và app mô tả trung thực giới hạn. Hết lượt thì dừng. | Lượt miễn phí do hệ thống cấp có thể dùng mà không cần giao dịch. Google cũng phân biệt điểm được tặng với điểm bán. |
| Quyền số kèm gói đã mua trên web | 3.1.1 yêu cầu In-App Purchase (IAP) khi bán quyền mở tính năng số. 3.1.3(b) Multiplatform Services cho phép dùng quyền đã mua ở nền tảng khác với điều kiện quyền đó cũng được bán qua IAP trong app. App này cấm IAP, nên chưa đủ căn cứ bật theo ngoại lệ đó. | Google cho phép ứng dụng chỉ tiêu dùng (consumption-only) truy cập dịch vụ đã trả tiền ở nơi khác sau đăng nhập nếu toàn app không bán bất kỳ sản phẩm, dịch vụ nào. Tránh mọi luồng điều hướng thanh toán ngoài, kể cả trang đăng ký và thông điệp hết lượt. |
| Credit bán rời trên web | Rủi ro cao nếu dùng để mở lượt phân tích. Ví dụ vật phẩm tiêu hao trong trò chơi đa nền tảng ở 3.1.3(b) không bảo đảm ngoại lệ cho dịch vụ AI. Nếu sau này bán credit qua IAP, 3.1.1 cấm cho số credit đã mua đó hết hạn. | Google yêu cầu Play Billing khi bán tính năng số hoặc tiền ảo trong app, trừ trường hợp đủ điều kiện cụ thể. Tiền ảo phải dùng trong đúng sản phẩm đã mua. Cần xác nhận riêng việc dùng đơn vị tiêu hao mua ngoài với Google trước khi cho phép. |

Apple 3.1.3(a) nói về nội dung đọc, nghe, xem. 3.1.3(d) áp dụng cho dịch vụ trực tiếp giữa hai người,
chẳng hạn một buổi huấn luyện. Phân tích ảnh tự động là tính năng số. Ngoại lệ ứng dụng đồng hành
miễn phí ở 3.1.3(f) cần thẩm định khả năng áp dụng cho sản phẩm này, kể cả khi đã gỡ mọi lời mời mua.
Quy tắc đặc thù từng storefront về liên kết ngoài không tự cấp quyền sử dụng tính năng trả phí.
[Apple App Review Guidelines, phần 3.1](https://developer.apple.com/app-store/review/guidelines/#payments)

Google nêu rõ dịch vụ thể hình dạng đăng ký và phần mềm đám mây là ví dụ dịch vụ số. Phân biệt với
dịch vụ thể chất tại phòng tập. Áp dụng mặc định toàn cầu, chưa dựa vào chương trình thanh toán
thay thế hoặc ngoại lệ theo khu vực.
[Google Play Payments](https://support.google.com/googleplay/android-developer/answer/9858738?hl=en)
và [giải thích về consumption-only và điểm thưởng](https://support.google.com/googleplay/android-developer/answer/10281818?hl=en).

**Cấu hình phát hành đề xuất** — giữ `APP_MEAL_SCAN_ENABLED=false` trên cả hai hệ điều hành.
Cờ hiện tại áp dụng chung cho mọi khách, gồm cả khách có quyền từ gói trên web. Trước khi mở cần
chủ dự án duyệt mô hình quyền và chính sách từng kho tại thời điểm nộp. Nếu chỉ duyệt Android hoặc
chỉ lượt thử miễn phí, giữ cờ tắt cho tới khi có kiểm soát riêng phía máy chủ. Rà cả nội dung mô tả
kho, luồng tài khoản, đồng ý gửi ảnh cho bên thứ ba và khai báo dữ liệu.

## Bật thử và thu hồi

- Dùng môi trường thử cô lập với `MEAL_SCAN_PROVIDER=mock`. Đặt `APP_MEAL_SCAN_ENABLED=true`
  ở máy chủ và nạp lại cấu hình. Cờ thiếu, rỗng hoặc khác `true` đều đóng. Cổng sẵn sàng sản xuất
  báo `APP_MEAL_SCAN_ENABLED_INVALID` khi nhập giá trị ngoài tập boolean.
- `GET /api/v1/coach-capabilities` với `X-App-Meal-Features: 1` trả `mealScanEnabled` cho app mới.
  Thiếu trường được hiểu là tắt. Header chỉ chọn dạng DTO tương thích với app cũ. Cả hai đường
  dưới đây đều tự kiểm cờ và vai trò `user` trong DB qua Bearer trên từng yêu cầu.
- Tắt cờ và nạp lại cấu hình để dừng yêu cầu mới. App đọc lại quyền khi trở về từ nền. Vai trò HLV,
  admin thuần và phiên khách vãng lai không có lối vào.

## Đường dẫn dưới `/api/v1`

| Thao tác | Xác thực và giới hạn | Dịch vụ và DTO |
|---|---|---|
| `GET /meal-scan-quotas/me` | Bearer, `apiLimiter` | `resolveRequestServicePolicy`, `getServiceUsageQuota` → `mealScanQuotaResponse` |
| `POST /meal-scans` | Bearer, `apiLimiter`, `mealScanLimiter` theo cùng tài khoản với web | `mealScanKey`, `mealScanRequest` → `analyzeMealImage` → `mealScanResponse` |

`apiLimiter` đứng trước xác thực. POST dùng `multipart/form-data` với đúng một `photo` JPEG/PNG/WebP
tối đa 300 KiB, một khung hình, tối đa 20 triệu điểm ảnh, `providerDataUseAccepted=true` và
`declaredIngredients` tùy chọn dưới dạng chuỗi JSON. Tối đa 8 phần tử `{ name, grams }`, tên dài
1–80 ký tự, khối lượng 1–3.000 g, làm tròn một chữ số thập phân. Máy chủ kiểm nội dung thật của tệp,
dùng lại `validateMealScanImage` của web với tiếng Việt rồi mới phân giải quyền. Bộ nhớ tạm chỉ dùng
trong yêu cầu. Mọi phản hồi đều cấm lưu đệm.

1. `resolveServiceAccessTierMiddleware` giải quyền từ tài khoản. `mealScanLimiter` giới hạn tốc độ.
2. `enforceMealScanTrial` giữ lượt nếu policy có quota. `enforceAiCredits("meal_scan")` giữ credit
   theo `AI_CREDIT_COSTS`. Thiếu credit thì trả lại lượt vừa giữ.
3. `meterAiUsage("meal_scan")` ghi chi phí khi có gọi nhà cung cấp. `analyzeMealImage` dùng chung
   nhận diện, phân loại ảnh và đối chiếu thành phần với web. Lỗi dịch vụ 5xx hoàn cả hai khoản.
   Ảnh không có thức ăn hoặc cần chụp lại trả 422 sau lần phân tích, theo cách tính của web.
4. Header `Idempotency-Key` là UUID của lần xác nhận. Chuẩn hóa chữ thường, thêm tiền tố `meal_scan/`
   rồi dùng thao tác nguyên tử trên ledger theo dịch vụ, nhóm quyền và tài khoản. Cùng mã còn trong
   cửa sổ ledger bị chặn 409, kể cả khi đổi nội dung. Lượt đã hoàn có thể thử lại. Khóa không phải
   kho lưu kết quả. Qua cửa sổ hoặc đổi nhóm quyền thì không dựa vào mã cũ để phát lại.
5. Hạn mức gồm `creditCost`, `remainingScans`, `credits` và `trial` (có thể null), với dịch vụ,
   tier, giới hạn, số còn lại và mốc làm mới từng cửa sổ. Số lượt theo cửa sổ chặt nhất và chi phí
   của từng cổng. Thành công trả `quota` và `result` chỉ gồm tên món, bối cảnh và số phần,
   tổng khoảng dinh dưỡng, thành phần ước tính, thành phần khai báo, lưu ý ước tính và dị ứng.
   Nhật ký vận hành dùng metadata an toàn, tránh dữ liệu ảnh, kết quả, định danh và nội dung khai báo.

| Tình huống | Trạng thái và mã tiêu biểu |
|---|---|
| Thiếu phiên, chỉ có cookie, hoặc trộn hai loại | 401 `SESSION_INVALID`, 400 `AUTH_MIXED_CREDENTIALS` |
| Tắt hoặc sai vai trò | 403 `APP_MEAL_SCAN_DISABLED` |
| Khóa, tệp, đồng ý, thành phần | 400 `INVALID_IDEMPOTENCY_KEY`, `MEAL_SCAN_IMAGE_TYPE_INVALID`, `MEAL_SCAN_DATA_USE_CONSENT_REQUIRED`, `MEAL_SCAN_DECLARED_INGREDIENTS_INVALID`, 413 `MEAL_SCAN_IMAGE_TOO_LARGE` |
| Gửi lại hoặc vượt giới hạn | 409 `SERVICE_USAGE_REQUEST_REPLAYED`, 429 `RATE_LIMITED`, `MEAL_SCAN_ABUSE_RATE_LIMITED`, `MEAL_SCAN_TRIAL_EXHAUSTED` hoặc `MEAL_SCAN_CREDITS_INSUFFICIENT` |
| Nhận diện | 422 `MEAL_SCAN_NO_FOOD` hoặc `MEAL_SCAN_RETAKE_REQUIRED` |
| Hạn mức hoặc phân tích tạm gián đoạn | 5xx `SERVICE_USAGE_UNAVAILABLE`, `MEAL_SCAN_PROVIDER_BUSY`, `MEAL_SCAN_PROVIDER_NOT_CONFIGURED`, `MEAL_SCAN_TIMEOUT`, `MEAL_SCAN_INVALID_OUTPUT`, `MEAL_SCAN_FAILED` |

Lỗi theo `errorEnvelope`. Lỗi 409/429 từ ledger dùng thêm `mealScanLimitError` chứa `meta.quota`
và có thể có `meta.credits`. App đọc lại hạn mức sau lỗi. Thông báo v1 bằng tiếng Việt, không điều
hướng đăng ký, mua hoặc nạp.

## Trên điện thoại

Từ Hôm nay mở Quét món ăn như công cụ trên trang chủ web. Màn hiện trạng thái đang tải, lỗi có
thử lại, hết lượt, mất mạng và số credit. Chụp hoặc chọn ảnh qua quy trình bữa ăn, loại EXIF và
thu cạnh dài về tối đa 1.600 điểm ảnh. `jpeg-js` chỉ giải mã mẫu JPEG cục bộ tối đa 160 điểm ảnh.
Đo độ chói, độ lệch chuẩn tương phản và phương sai Laplace với ngưỡng web. Chặn cạnh ngắn dưới
320 điểm ảnh, quá tối hoặc cháy sáng. Cảnh báo ảnh hơi tối, sáng, mờ hay thiếu tương phản. Nén
tiếp tới giới hạn tải lên. Mẫu JPEG có thể khác vài giá trị biên so với canvas của trình duyệt.

Mỗi lần đổi ảnh hoặc khai báo phải xác nhận lại. Khóa thao tác trong lúc gửi, không xếp hàng ngầm.
Sau lỗi mạng, giữ ảnh trên màn và dùng lại mã khi thử lại cùng nội dung. Xem khoảng năng lượng,
đạm, tinh bột, béo, điểm cân đối, thành phần đã tính hoặc chưa xác định. Chỉnh khẩu phần tại chỗ
không phát sinh lần phân tích mới. Rời màn, đổi ảnh hoặc nhận kết quả sẽ dọn ảnh tạm.
Web chỉ trình bày kết quả nên app cũng không ghi vào nhật ký bữa ăn.
