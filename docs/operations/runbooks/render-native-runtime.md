# Chạy API trên Render bằng Node

Cả staging và production dùng Node trực tiếp. `server/Dockerfile` phục vụ CI và pilot.
Chủ dịch vụ cần đặt lệnh trong cấu hình Render của từng môi trường.

## Cấu hình dịch vụ

| Mục | Giá trị |
| --- | --- |
| Runtime | Node, phiên bản theo `.node-version` ở gốc repo |
| Root Directory | `server` |
| Build Command | `npm ci && npm run build:render --if-present` |
| Start Command | `node server.js` |
| Auto-Deploy trên production | Giữ tắt như chủ dự án đã đặt ngày 22/12/2026 |

Thư mục build cần có cả `server` và `packages/contracts` từ cùng một commit. Từ `server`,
`npm ci` tạo liên kết đến `../packages/contracts`. Script `build:render` cài các gói
của contracts theo lockfile, gồm Zod và TypeScript với `--include=dev` ngay cả khi
`NODE_ENV=production`, rồi biên dịch sang `packages/contracts/dist`. Lệnh khởi động
trực tiếp bỏ qua hook `prestart` của npm.

Giữ `--if-present` trong lệnh. Bản trước PR 385, gồm bản production đang chạy `472f832a` (PR 384), chưa có script
`build:render`. Thiếu cờ này thì dựng lại bản cũ để quay lui sẽ dừng với mã lỗi 1. Test
`scripts/native-server-build.test.mjs` chặn việc bản mới bỏ mất script.

## Thứ tự triển khai và kiểm tra

1. Ghi lại cấu hình, SHA và ID bản triển khai tốt gần nhất của từng dịch vụ. Kiểm tra CI
   của SHA ứng viên, gồm bước `Verify native Render build` trong job `server`.
2. **Staging trước.** Chọn bản có script `build:render`, đặt lệnh như bảng rồi triển khai
   bản đó. Nếu staging còn dùng mã cũ, đồng bộ phiên bản ứng viên trước khi dùng lệnh mới.
   Kiểm tra log build có bước `@htcoaching/contracts` chạy `tsc` thành công và log khởi động
   đi tới bước lắng nghe kết nối.
3. Trên đúng API và đúng phiên bản vừa triển khai, gọi lần lượt
   `GET /api/ops/health/live` và `GET /api/ops/health/ready`. Cả hai phải trả HTTP 200.
   Lần gọi đầu khi dịch vụ ngủ đông có thể chậm. Nếu chỉ liveness đạt, kiểm tra kết nối
   và trạng thái các phụ thuộc trước khi tiếp tục.
4. **Production sau.** Hoàn thành [kiểm tra và phê duyệt phát hành](release-promotion.md)
   cho cùng SHA. Chủ dự án đặt lệnh trên dịch vụ production và triển khai thủ công bản đã
   duyệt. Lặp lại bước 3, đối chiếu ID triển khai và SHA, theo dõi lỗi khởi động, HTTP 5xx
   và tình trạng sẵn sàng ít nhất 30 phút.

## Nhận diện lỗi và khôi phục

Nếu log có `ERR_MODULE_NOT_FOUND` trỏ đến `@htcoaching/contracts/dist/index.js`, kiểm tra
Root Directory, liên kết tới thư mục contracts, phiên bản mã và bước biên dịch. Nếu lỗi
nhắc `zod`, kiểm tra bước cài phụ thuộc của chính contracts và việc giữ thư mục này
trong môi trường chạy. Có thể kiểm tra trên bản sao sạch từ `server` bằng Build Command
ở trên rồi chạy `node src/routes/v1/index.js` với `NODE_ENV=production` và `AI_PROVIDER=mock`.

### Chọn cách quay lui trên gói miễn phí

Dịch vụ web miễn phí của Render chỉ giữ sản phẩm dựng trong 7 ngày, trừ bản đang chạy
([tài liệu Render](https://render.com/docs/rollbacks), đọc ngày 25/12/2026). Bản đang chạy lâu ngày có thể hết hạn
ngay khi bản mới thay chỗ. Trước khi triển khai, ghi lại SHA đang chạy, không chỉ ID bản triển khai.

1. Nếu danh sách Deploys còn nút **Rollback** ở bản tốt gần nhất thì dùng nút đó. Render dùng lại sản phẩm đã dựng.
2. Nếu không còn nút, chọn **Manual Deploy → Deploy a specific commit** rồi dán SHA tốt gần nhất. Render dựng lại từ
   đầu bằng Build Command hiện tại, nên lệnh phải có `--if-present`.
3. Hai cách này đều tắt Auto-Deploy. Kiểm tra lại mục đó sau khi quay lui.

### Các bước

Khi build lỗi, tiến trình khởi động lại liên tục hoặc một trong hai kiểm tra sức khỏe
không đạt, dừng triển khai tiếp. Trên dịch vụ bị ảnh hưởng, dùng ID đã ghi để quay về
bản tốt gần nhất và đối chiếu lại cấu hình tương thích với bản đó. Chạy lại cả hai
kiểm tra, xác minh SHA đã khôi phục và làm theo [quy trình rollback](production-rollback-runbook.md).
Giữ Auto-Deploy production ở trạng thái tắt.

Sự cố từ đêm 18/12 đến 22/12/2026 chỉ ảnh hưởng API production. Staging còn ở bản 14/12
chưa dùng contracts, trả HTTP 200 ngày 22/12 sau khoảng 38 giây khởi động lại.
Bản mới cần bước build trên cả hai môi trường.
