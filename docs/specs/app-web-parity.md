# App so với web: phần còn thiếu và phần ở lại web

Rà ngày 24/12/2026 trên `staging` (`af957b50`): đối chiếu route web, `client/src/pages` với các thao tác `/api/v1` và màn app.
Hướng sản phẩm: app là nơi khách và HLV làm việc hằng ngày, web dần chỉ còn trang giới thiệu và phần ở lại bên dưới.
Khi làm xong một dòng thì sửa trạng thái tại đây. Cách làm theo skill `app-feature`.

## Còn thiếu trên app

| Tính năng web | Hiện trạng app | Trạng thái |
| --- | --- | --- |
| HT Assistant: xóa một cuộc trò chuyện, xóa toàn bộ (`DELETE /api/ai/conversations/:id`, `DELETE /api/ai/history`) | Nút xóa ở màn Lịch sử, dùng chung logic với web | Đã có |
| HT Assistant: tải Trí nhớ AI (`GET /api/ai/memory/export`) | Nút tải bản sao, máy tự viết tệp chữ rồi mở bảng chia sẻ | Đã có |
| Tài khoản: danh sách gói tập, HT Fitness+ và gói HLV kèm hạn dùng | Tài khoản, Gói của tôi: chỉ hiện trạng thái và hạn dùng, không có giá hay cách mua | Đã có |
| HLV tải video mẫu cho bài tập trực tuyến (`POST /api/coaching/trainer/upload-demo`) | Quay hoặc chọn video trong máy, hoặc dán liên kết | Đã có |
| HLV thêm khách, xem và sửa gói tập (`/trainer/orders`) | Khách của tôi, Thêm khách và Gói tập, xem [chi tiết](app-coach-packages.md) | Đã có |
| Trang Quyền riêng tư và Xóa tài khoản (`/quyen-rieng-tu/`, `/xoa-tai-khoan/`) | Liên kết ở màn đăng nhập, Tài khoản và phần xin đồng ý của HT Assistant; HLV có màn gửi yêu cầu xóa | Đã có |
| Hợp đồng: HLV soạn, gửi, hủy, tải; khách đọc, ký, tải (`/contracts/:id`) | Khách của tôi, Hợp đồng và thẻ chờ ký ở Hôm nay, xem [chi tiết](app-contracts.md) | Đã có |
| HT Assistant: tách nhánh cuộc trò chuyện | Không có | Ưu tiên thấp |

## Cần chủ dự án quyết trước khi web chỉ còn trang giới thiệu

- Khách F1 do quản trị viên tạo trên web chưa gắn HLV nào (`assignedTrainerId: null`) nên không hiện trong app.

## Ở lại web

Trang giới thiệu, blog, câu chuyện khách hàng, hồ sơ HLV, tìm phòng tập, đăng ký tư vấn, đăng nhập web, ví, nạp tiền, mua gói và mọi trang `/admin`.
App không bán hàng theo [ADR 0004](../architecture/adr/0004-mobile-app-with-react-native-and-expo.md).

## Lớp bảo vệ: web và app

App gọi cùng service với web nên quyền sở hữu, kiểm ảnh và nhật ký kiểm toán dùng chung. Khác biệt theo từng lớp:

| Lớp | Web | App |
| --- | --- | --- |
| Phiên | Cookie httpOnly và CSRF | Bearer 15 phút trong bộ nhớ, refresh token trong SecureStore. Đường `/api` cũ từ chối Bearer |
| Giới hạn lượt | Theo route, phần lớn tính theo IP hoặc tài khoản | 300 yêu cầu mỗi IP, 120 đọc và 50 ghi mỗi tài khoản trong 15 phút, thêm giới hạn riêng bằng hoặc chặt hơn web |
| Tạo kế hoạch F1 | 20 lượt mỗi giờ | 20 lượt mỗi giờ mỗi tài khoản |
| Quyền quản trị trong khu HLV | Thấy mọi khách | Chỉ thấy khách được giao cho tài khoản đó |
| Dữ liệu trên máy | Trình duyệt | Bữa đang chờ gửi trong SQLite và thư mục riêng của app; Android tắt sao lưu ra ngoài máy |

Còn theo dõi: thư mục ảnh bữa ăn đang chờ trên iPhone vẫn nằm trong bản sao lưu iCloud của máy; giới hạn 300 yêu cầu mỗi IP có thể chạm trần
khi nhiều người dùng chung một mạng ở phòng tập. Đo trên nhóm thử rồi mới đề xuất đổi, vì nới giới hạn cần chủ dự án duyệt.
