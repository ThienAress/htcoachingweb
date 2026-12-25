# Kế hoạch đưa staging lên production

Ngày lập: 25/12/2026
Phạm vi: từ `e0f581b2` (`main`, 19/12) tới `staging` sau PR #448, 269 commit
Trạng thái: mã đã rà, đã sửa theo lượt soát độc lập và tập dượt lại. **Chưa được triển khai** cho tới khi xong mục 2

## 1. Production hiện nay

| Phần | Bản đang chạy | Ghi chú |
| --- | --- | --- |
| API trên Render | `472f832a` (PR #384) | Quay lui ngày 22/12, Auto-Deploy tắt |
| Web trên Netlify | `55bb3407`, deploy `6ada3f3b5284a1971da20854` ngày 22/10 | Đang khóa, bản dựng mới không tự lên |

Gộp vào `main` không tự đổi production khi hai khóa này còn giữ. Netlify vẫn dựng bản mới của `main` nhưng để đó.
Các bản dựng `main` trước đây báo lỗi đều là lượt không đổi `client/` nên Netlify bỏ qua, đối chiếu khớp 24 trên 24 bản.

## 2. Việc phải xong trước khi triển khai

- [ ] Sao lưu production mới. Bản xác minh gần nhất là ngày 22/10, chính sách yêu cầu không quá 24 giờ.
- [ ] Chủ dự án chọn: chạy [cổng phát hành đầy đủ](../runbooks/release-promotion.md) cho đúng SHA, hoặc quyết định bỏ qua
      cho lần này. Thiếu bằng chứng của cổng thì kết luận theo luật repo là `NO-GO FOR PRODUCTION`.
      Bằng chứng và phê duyệt gắn với đúng một SHA. Commit gộp vào `main` có SHA khác staging, nên cổng phải chạy trên SHA sẽ triển khai,
      nếu không sẽ báo `EXPECTED_RELEASE_SHA_MISMATCH`.
- [ ] Chọn giờ không có khách tập, còn ít nhất một giờ để theo dõi.

## 3. Các bước triển khai

Máy chủ trước, web sau. Web mới gọi `/api/v1/me/deletion-preview`, đường dẫn này máy chủ cũ chưa có.

1. Render, dịch vụ `htcoachingweb` (không phải bản staging), mục Settings: xác nhận Auto-Deploy là **Off**. Chưa Off thì dừng.
2. Gộp PR `staging` vào `main`. Ghi lại SHA của commit gộp.
3. Ở cùng mục Settings, đặt Build Command `npm ci && npm run build:render --if-present`, Start Command `node server.js`,
   Root Directory `server`. Không thêm biến môi trường nào. Không đặt `APP_BROWSER_LOGIN_ENABLED` trên production.
4. **Manual Deploy → Deploy a specific commit**, dán SHA ở bước 2.
5. Đọc log dựng: phải có dòng `@htcoaching/contracts` chạy `tsc`. Đọc log chạy: phải có `server.started`.
   Thấy `ERR_MODULE_NOT_FOUND` thì quay lui ngay theo mục 4.
6. Mở `https://api.htcoachingweb.io.vn/api/ops/health/live` rồi `/api/ops/health/ready`. Cả hai phải trả `success: true`.
7. Dùng web đang chạy để đăng nhập, mở trang check-in và check-in buổi thật kế tiếp. Ghi lại số buổi trước, số buổi sau và giờ check-in
   để đối chiếu nếu phải quay lui. Số buổi phải giảm đúng 1.
8. Netlify, mục Deploys: mở bản dựng `main` có đúng SHA, xem trước trang chủ và `/quyen-rieng-tu/`, rồi bấm **Publish deploy**.
   Giữ khóa tự động đăng.
9. Mở web chính, thử lại đăng nhập, check-in, HT Assistant. Theo dõi ít nhất 30 phút.

## 4. Đường lùi

Quay lui khi đăng nhập hoặc check-in lỗi, một trong hai địa chỉ ở bước 6 không đạt, hoặc log lỗi lặp lại.

| Phần | Cách lùi |
| --- | --- |
| Web | Netlify → Deploys → `6ada3f3b5284a1971da20854` → **Publish deploy** |
| API | Render → Deploys → bản `472f832a` → **Rollback** |
| API, khi không còn nút Rollback | **Manual Deploy → Deploy a specific commit** → `472f832a`, giữ nguyên Build Command ở bước 3 |

Đã đổi web thì lùi web trước, API sau. Không cần khôi phục cơ sở dữ liệu: không có migration, và các bước đăng nhập, check-in, gói tập,
hợp đồng ở mục 5 chạy tiếp được trên máy chủ cũ. Ngoại lệ: máy chủ cũ không xử lý được việc xóa ảnh bữa ăn đang chờ. Việc này chỉ phát sinh
khi đã bật tính năng app, nên không ảnh hưởng lần triển khai này. Lùi xong thì kiểm lại theo mục 6 và 7 của
[runbook quay lui](../runbooks/production-rollback-runbook.md). Render gói miễn phí chỉ giữ sản phẩm dựng 7 ngày nên nút Rollback của `472f832a` có thể không còn
([runbook](../runbooks/render-native-runtime.md)).

## 5. Đã tập dượt gì

Chạy trên máy phát triển ngày 25/12/2026 với `NODE_ENV=production`, cơ sở dữ liệu riêng và dữ liệu giả. Buổi sáng chạy đủ bảng dưới. Buổi chiều, sau khi
sửa lỗi, chạy lại 46 màn ở hai cách ghép với máy chủ mới, 32 bước ghi ở bốn cách ghép và các ca trên trình duyệt cho những lỗi vừa sửa.

Một lệnh thử `POST /api/check-ins` đi nhầm ra API production lúc khoảng 13:49 vì công cụ thử tự tra tên miền thật. Lệnh mang phiên và mã gói giả
nên không thể ghi dữ liệu. Kịch bản đã sửa để chỉ gọi `127.0.0.1`; hai địa chỉ `live` và `ready` của production sau đó đều trả 200.

| Nội dung | Kết quả |
| --- | --- |
| Dựng máy chủ mới từ bản sao sạch bằng Build Command ở bước 3, chạy `node server.js` không có cờ `APP_*` | Khởi động, `ready` trả 200 |
| Tái hiện sự cố 18/12: bỏ bước dựng gói contracts | Dừng ngay với `ERR_MODULE_NOT_FOUND`, đúng lỗi cũ |
| Dựng lại `472f832a` bằng Build Command mới | Đạt. Lệnh cũ trong runbook không có `--if-present` thì lỗi mã 1 |
| 46 màn web với khách vãng lai, khách, HLV, quản trị, qua năm lượt ghép web và máy chủ cũ, mới, lượt cuối là lùi về bản cũ | Không có lỗi mới so với bản đang chạy |
| Check-in trên giao diện, gửi trùng, sửa, xóa hoàn buổi, thiếu mã CSRF | Giống nhau ở cả năm lượt |
| Tạo gói, sửa, duyệt, hai người cùng check-in buổi cuối, soạn hợp đồng, ký, tải PDF, nhật ký, đăng xuất | 32 bước giống nhau trên hai máy chủ, kể cả đổi máy chủ giữa chừng. Khác một chỗ có chủ ý: sửa số buổi của gói đang chờ thì tổng số buổi đổi theo |
| Tài khoản kiểu cũ thiếu trường, hơn 10 phiên đăng nhập | Web mới đọc được hết |
| Bộ nhớ sau khi chạy thử | 251 MB bản cũ, 252 MB bản mới |

### Lượt soát độc lập

Codex soát phần máy chủ và web đã đổi từ 23/12, báo 28 lỗi (22 lỗi có từ trước). Đã sửa 24 lỗi kèm test. Lỗi thứ 25 là quyền lợi đổi
trong lúc khách đang xác nhận xóa tài khoản: máy chủ đã kiểm được, web và app chưa gửi kèm quyền lợi khách đã xem. Ba lỗi còn lại đều cần một yêu cầu gửi trùng
đến rất muộn mới xảy ra, trong đó một lỗi cần thêm bảng dữ liệu. Lượt soát chưa phủ phần phân quyền theo ID, ảnh riêng tư, phiên đăng nhập và giới hạn lượt gọi.

## 6. Chưa kiểm được

- Dữ liệu thật của production. Tập dượt chỉ dùng dữ liệu giả.
- Cấu hình đang đặt trên Render production. Chủ dự án tự đối chiếu ở bước 1 và 3.
- Thanh toán SePay, gửi email và nhà cung cấp AI thật. Mã trừ ví và SePay không đổi so với `472f832a`.
- Cổng phát hành chính thức: staging live acceptance, candidate manifest, bằng chứng khôi phục còn hạn.

Phần dành cho app (chỉ mục của thiết bị nhận thông báo, ảnh bữa ăn, phiên đăng nhập và các cờ `APP_*`) chưa cần cho lần này. Làm trước khi
mở app cho khách, theo [checklist app](../app-pilot-checklist.md).
