# Thực đơn, nhu cầu năng lượng và công thức nấu ăn trên app

Từ **Bữa ăn**, khách mở **Thực đơn**, **Tính TDEE** hoặc **Công thức nấu ăn**.
Thực đơn áp dụng cho từng ngày hiện ngay trong Bữa ăn. Khách chọn ngày rồi dùng
**Chọn thực đơn đã lưu** để áp dụng bản đã tạo. Mỗi thao tác cần phiên Bearer.

## Tính năng và tác động

| Phần | Nguồn xử lý | Phạm vi, kiểm chứng |
| --- | --- | --- |
| Nhu cầu năng lượng | `packages/contracts/src/tdee.ts`, trang TDEE web và `mobile/app/tdee.tsx` | Hai công thức BMR, năm mức vận động, năm mục tiêu, giới hạn điều chỉnh, ba tỉ lệ và tự nhập. Kiểm bằng `tdee.helpers`, `tdee.test.ts` và Jest |
| Lọc dị ứng | `mealPlanPreference.service.js`, hàm thuần trong `mealPlanConstraints.ts`, `mealPlanAllergenInput.ts` | Đọc, lưu, xóa có xác nhận. Chặn khi chưa xác nhận, chưa chắc, dị ứng khác chưa đối chiếu được hoặc dữ liệu đã thay đổi |
| Gợi ý | `mealGenerator.ts`, `foodCategory.ts`, `mealPlanUsage.service.js` | Web và app chung thuật toán, chính sách `meal_plan`, bộ đếm tài khoản và điều kiện còn lượt. Kiểm tranh chấp, đổi quyền và thiếu nhóm thực phẩm |
| Lưu | `savedMealPlan.service.js`, `savedMealPlanSnapshot.service.js` | Kiểm chủ cho cả danh sách và chi tiết, dò lệnh lặp trước khi ghi, lọc thực phẩm và tính lại trong cùng giao dịch. Kiểm bằng `nutritionTools.integration` |
| Công thức | `recipeCatalog.service.js`, `recipeNutrition.service.js` | Web và app chỉ lấy bản công khai. Tìm hai ngôn ngữ, nhóm món, quốc gia, chuẩn hóa Việt Nam, đơn vị và dinh dưỡng cả món |
| App | `mobile/src/api/nutrition.ts`, `mobile/src/nutrition/` | Xác nhận trước tạo có hạn mức và trước lưu, chặn bấm đôi, thử lại, dữ liệu theo phiên. Jest giả lập 360, 390, 420 px |

## Hợp đồng v1

Các route dùng `defineRoute`, `platformInput`, `protectBearer` và `respond`. Dữ liệu riêng có
`Cache-Control: private, no-store`. Không nhận chủ tài khoản, vai trò, tier hay tổng dinh dưỡng
tự khai cho từng món. [OpenAPI](../../packages/contracts/openapi/v1.json)

| Thao tác dưới /api/v1 | Hợp đồng | Quyền |
| --- | --- | --- |
| GET, PUT, DELETE `/meal-plan-preferences/me` | `mealPreferencesRequest` khi ghi, `mealSettingsResponse` | Điều kiện và lượt của chính tài khoản |
| POST `/meal-plan-suggestions` | `mealSuggestionRequest`, `mealSuggestionResponse` | Xác nhận còn hiệu lực, đủ nhóm và còn lượt |
| GET `/saved-meal-plans/:id` | `savedPlanParams`, `savedPlanResponse` | Tìm với `ownerId`, ngoài quyền trả 404 |
| POST `/saved-meal-plans` | `savedPlanRequest`, `savedPlanResponse` | Cờ ghi của web, mới 201, lặp 200 |
| PATCH `/saved-meal-plans/:id` | `savedPlanRenameRequest`, `savedPlanResponse` | Đổi tên, trả bản mới kèm mã mới |
| POST `/saved-meal-plans/:id/revisions` | `savedPlanReviseRequest`, `savedPlanResponse` | Sửa món, kiểm dị ứng như khi lưu mới, mới 201, lặp 200 |
| POST `/saved-meal-plans/:id/archive` | `savedPlanArchiveRequest`, `savedPlanArchiveResponse` | Bỏ lưu, những ngày đã chọn vẫn giữ nguyên |
| GET `/recipes/filters` | `recipeFiltersResponse` | Nhóm và vùng của bản đã công bố |
| GET `/recipes/:slug` | `recipeParams`, `recipeDetailResponse` | Nguyên liệu, bước nấu, macro, đường, muối và thành phần bổ sung |

- Dùng lại danh sách `/saved-meal-plans`, `/foods`, `/recipes` và luồng áp dụng thực đơn của gói 6.
  Chế độ `view=builder` lọc thực phẩm theo điều kiện trước phân trang và trả dinh dưỡng trên 100 g.
  Chế độ `view=catalog` trả thêm slug, ảnh và thông tin món. Bộ chọn cũ nhận DTO ngắn.
- Cổng đọc mới dùng `apiLimiter`, cổng ghi dùng `savedMealPlanMutationLimiter`.
  Cờ `TODAY_MEAL_PLAN_WRITES_ENABLED` chi phối việc lưu. Chỉ bật khi cấu hình rõ giá trị true.
  Tính lượt theo registry trên máy chủ, trả số còn lại hoặc null cho quyền không giới hạn.
  Đối chiếu `reviewedAt` và số còn lại khi trừ lượt thử nguyên tử, sau khi dựng được bản gợi ý hợp lệ.
- Gợi ý từ 3 đến 6 bữa, tùy chọn danh sách yêu thích. Tự chọn từ 1 đến 6 bữa, mỗi bữa 1 đến 8 món,
  tối đa 30 món, mỗi món 1 đến 1.000 g. Máy chủ đọc Food để tính lại macro và năng lượng.
  Khi thử lưu lại cùng nội dung, app dùng lại UUID `requestId`. Thực đơn đã lưu có thể xem khi hết lượt.
- Mỗi lần đổi tên hoặc sửa món tạo một bản ghi mới, mã cũ hết hiệu lực. Vì mã app đang xem đã chỉ đúng một phiên bản,
  app không gửi số phiên bản. Bản vừa đổi ở nơi khác trả 409 `SAVED_MEAL_PLAN_VERSION_CONFLICT`, app giữ nội dung đang sửa.
  Màn chỉnh sửa mở sẵn món và khối lượng đang lưu, giữ mục tiêu cũ. Dinh dưỡng xem trước quy từ khẩu phần đã lưu,
  máy chủ tính lại theo Food khi lưu.
- Công thức dùng danh sách ảo hóa, kéo làm mới. Ảnh công khai HTTPS từ các nguồn cho phép được
  Expo Image lưu đệm. Dữ liệu tài khoản nằm trong bộ nhớ theo phiên. Lỗi quyền ẩn bản cũ.

## Cần chủ dự án quyết

- Web dùng thuật toán cân chỉnh khẩu phần tại trang Meal Plan, tính lượt riêng với `meal_plan`.
  Luồng này không dùng AI hoặc credit nên chưa cần `APP_MEAL_PLAN_AI_ENABLED`. Nếu bổ sung tạo
  bằng AI, yêu cầu cờ riêng mặc định tắt trước khi mở trên app.
- `/wellness-targets/me` chứa nước, bước chân, thời gian ngủ và ghi chú. Web TDEE lưu trên trình
  duyệt. App tính ngoại tuyến và chuyển mục tiêu qua bộ nhớ riêng của phiên. Cần chốt nếu muốn
  đồng bộ mục tiêu năng lượng lâu dài vào hồ sơ.
- Mô hình hiện có một thư viện theo chủ và thực đơn đã áp dụng theo ngày. App hiển thị hai nguồn
  này. Quyền gán thực đơn mới của HLV cần chốt riêng sau pilot.
- App tạm chặn cả mục dị ứng khác chưa ghép được với danh mục. Khách cần kiểm tra nhãn thực phẩm.
  Ngân sách là thông tin tham khảo như web. Cần duyệt quy tắc nếu muốn áp trần chi phí.
- Nếu mất phản hồi ngay sau khi máy chủ ghi lượt gợi ý, app đọc lại hạn mức. Hiện chưa có sổ
  lưu bản gợi ý dùng một lần. Khôi phục bản gợi ý đó qua khởi động lại cần thêm chính sách lưu.
