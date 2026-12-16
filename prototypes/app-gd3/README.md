# HTCOACHING · Prototype app GĐ3

## Chạy thử

Ở thư mục gốc repo, dùng Node.js 22.23.1. Mở bản thử trên máy bằng lệnh sau rồi vào [Tổng quan](http://127.0.0.1:4179/).

```sh
node prototypes/app-gd3/serve.mjs
```

Để thử trên điện thoại, kết nối cùng Wi-Fi với máy tính, chạy lệnh dưới và mở địa chỉ LAN mà máy in ra. Thay `4179` bằng cổng khác nếu cần. Nhấn Ctrl+C khi xong.

```sh
node prototypes/app-gd3/serve.mjs --lan --port 4179
```

## Chọn màn

`#` hoặc `#overview` mở 25 màn theo 9 nhóm luồng. Bấm vào khung để xem trạng thái chính hoặc chọn tên trạng thái dưới khung. T1 đến T3 đã dựng 61 trạng thái trên 17 màn. 8 màn tiếp theo hiện “Chưa dựng”.

Địa chỉ có dạng `#<màn>-<trạng thái>[--<biến thể>]…`. Tài khoản lấy theo trạng thái. Ví dụ:

- `#a03-data--panel` bắt đầu với Lan Anh, khách coaching. Lúc giả lập là 12:30, Thứ Hai, 15/12. Chạm **Chụp**, chạm nút chụp ảnh rồi **Gửi cho HLV**. Mặc định là bữa trưa. Sau khoảng 1,5 giây, Hôm nay hiện bữa vừa gửi.
- `#a04-system-dialog--android` mở hộp thoại quyền Android.
- `#a05-offline--dark--android` mở bản tối của màn lưu bữa ăn khi mất mạng.
- `#a05-meal--tx2` phóng chữ lên 200%. Có thể kết hợp `dark`, `android`, `tx2` và `panel`.

Từ 900 px, thanh công cụ cho chọn trạng thái bằng chuột hoặc phím mũi tên, Enter và Esc. **Sao chép** lấy phần địa chỉ bắt đầu bằng `#`. Dưới 900 px, màn app dùng toàn bộ chiều cao trình duyệt. Nút Quay lại của trình duyệt bỏ qua bước tự chuyển.

## Xem nhận xét của HLV (F-C2)

Trong Tổng quan, chọn **Bắt đầu luồng** ở F-C2 hoặc mở `#lock-review`. Chạm thông báo để xem nhận xét bữa trưa. Bấm **Quay lại** để về Hôm nay.

- **Thông báo** (`#a10-data`) có hai mục chưa đọc theo bảng M-A10. Mở thông báo bữa ăn để xem chi tiết hoặc mở xác nhận gói để về Hôm nay. Đọc từng mục hoặc chọn **Đánh dấu đã đọc** để xóa chấm trên tab.
- **Bữa ăn** (`#a07-data`) nhóm các bữa theo ngày. Lần đầu mở chi tiết từ lịch sử, nội dung hiện trước ảnh khoảng 0,8 giây. Bấm **Quay lại** để về danh sách. Mở thẳng `#a08-photo-loading` hoặc `#a08-photo-reload` để xem trạng thái tải.
- Thẻ nhận xét, thẻ bữa ăn ở Hôm nay và **Xem** sau khi gửi mở đúng bữa đã chọn. Thử `#a08-reviewed--tx2` để xem nhận xét chữ lớn.
- Khi mất mạng, tab **Thông báo** hiện các mục đã lưu tại `#a17-offline` và tab **Bữa ăn** mở `#a07-offline`.

## Đăng nhập và đồng ý (F-C4)

Mở `#a01-default--panel` hoặc bắt đầu F-C4 từ Tổng quan. Chọn Google hoặc Apple để thử đăng nhập. Tích mục gửi ảnh để bật **Đồng ý và tiếp tục**. Mục nhắc chụp là tùy chọn. Chọn **Để sau** để xem Hôm nay và thử bật lại quyền khi chụp.

Đổi **Kết quả đăng nhập** trong bảng điều khiển để thử từng nhánh. Khi chọn **Apple chưa liên kết**, nút Google vẫn đăng nhập thành công. Đăng nhập và đăng nhập lại đều là mô phỏng.

## Tôi và xóa tài khoản (F-C5)

Mở tab **Tôi** hoặc `#a11-default--panel`.

- **Thiết bị đăng nhập** cho phép đăng xuất từng máy khác hoặc tất cả máy khác. Dùng **Đăng xuất thiết bị** trong bảng điều khiển để thử lỗi.
- Trong **Quyền riêng tư và đồng ý**, tắt quyền gửi ảnh rồi chọn **Rút đồng ý**. Ảnh trong hàng đợi sẽ bị hủy. Bấm **Chụp** từ Hôm nay để thử **Bật lại và chụp**.
- **Xóa tài khoản** mở phần giải thích hậu quả, yêu cầu đăng nhập lại và xác nhận lần cuối. Thời hạn trên mẫu là `[SỐ NGÀY]`. Để thử gửi lại, chọn **Lỗi** trong nhóm **Xóa tài khoản**, đi đến màn lỗi rồi chuyển về **Thành công** và bấm **Thử lại**.
- **Buổi tập** hiện thông báo chờ bản thử sau. Cuộn đến cuối danh sách để xem phiên bản.

## Cập nhật app (A15)

Trong **Phiên bản app**, chọn **Khuyến nghị cập nhật** để hiện lời nhắc một lần khi mở Hôm nay. Chọn **Bắt buộc cập nhật** để chặn thao tác trong app. Dùng bảng điều khiển chuyển về **Mới** để tiếp tục với bản nháp và hàng đợi. Nút cập nhật chỉ hiện thông báo mô phỏng.

## Điều phối buổi thử

Mở **Bảng điều khiển** trên thanh công cụ, hoặc thêm `--panel` để hiện nút bánh răng trên điện thoại. Đổi mạng, giao diện, thiết bị và cỡ chữ ngay trên màn đang xem. Chọn quyền và khả năng của camera trước khi chạm **Chụp**, chọn tình trạng ảnh trước khi bấm máy, đặt phiên hết hạn trước khi gửi. Bật mạng lại sau khi lưu bữa vào hàng đợi để xem ảnh tự gửi. **Đặt lại dữ liệu** về đầu F-C1. **Bắt đầu luồng** mở dữ liệu ban đầu của luồng đã chọn.

Bản thử giữ dữ liệu trong bộ nhớ trang. Tải lại hoặc mở thẳng địa chỉ sẽ dùng dữ liệu mẫu của trạng thái đó. Mở thẳng `#a05-sending` hoặc `#a06-uploading` giữ hình tiến độ để xem. Khi đi theo luồng, các bước này tự chuyển. A05 hiển thị tiến độ 64% trên ảnh theo bảng M-A05. Đăng nhập mô phỏng ở A16 tự gửi tiếp nháp như luồng F-C1.

Camera và thư viện ảnh luân phiên bốn hình minh họa. Các nút đăng nhập, gửi ảnh và mở Cài đặt đều là mô phỏng. Trang chỉ dùng tài nguyên tại đây và Google Fonts.

## Kiểm tra

Dùng các gói và trình duyệt Playwright đã có sẵn. Tắt máy chủ thử ở cổng 4179 trước khi chạy. Chạy từng lệnh dưới đây từ gốc repo.

```sh
node prototypes/app-gd3/tools/check.mjs
node node_modules/@playwright/test/cli.js test -c prototypes/app-gd3/playwright.config.mjs
node scripts/check-secrets.mjs
```

Playwright tự mở và dừng máy chủ. Ba cấu hình Chromium mô phỏng iOS 390×844, Android 360×800 và web 1440×1040. Các ca bổ sung kiểm bố cục ở 390×664, 420×664 và 1280×1040. Trình duyệt dùng phông chữ dự phòng khi kiểm ngoại tuyến. Kết quả nằm trong `os.tmpdir()/htcoaching-gd3-playwright`. Đặt `GD3_SCREENSHOTS=1` khi chạy lệnh thứ hai để lưu 34 ảnh tại `os.tmpdir()/htcoaching-gd3-primary/{ios,android}-<route>.png`.

SHA-256 của `data/routes.json` là `0625b94a58bfaaf67324e8a2e3dc4db67ddebca06c305e3a7280616628fd9572`. File này, `assets/ht-canvas.css`, bốn logo và bốn ảnh bữa ăn được chép nguyên từ bộ thiết kế GĐ2.

## Chữ bổ sung ngoài bảng thiết kế

- Khung xem dùng “Tổng quan”, “Không tìm thấy màn này.”, “Chưa dựng”, “Bắt đầu luồng”, “Trạng thái”, “Địa chỉ màn”, “Sao chép”, “Đã sao chép”, “Hãy chọn địa chỉ để sao chép.”, “Tối”, “Android”, “Chữ 200%”, “Bảng điều khiển”, “Đóng”, “Đặt lại dữ liệu”. Tên trạng thái và mã, tên luồng đi kèm lấy từ `data/routes.json`.
- Bảng điều khiển dùng “Mạng” (Mất mạng, Có mạng), “Phiên đăng nhập” (Hết hạn, Còn hiệu lực), “Quyền camera” (Chưa hỏi, Đã cho, Đã từ chối), “Máy có camera” (Không, Có), “Ảnh vừa chụp” (Bình thường, Quá lớn, Sai định dạng), “Giao diện” (Sáng, Tối), “Thiết bị” (iPhone, Android), “Cỡ chữ” (Thường, 200%).
- Thông báo mô phỏng dùng “Màn này có ở bản thử sau.” và “Trong bản thử, bạn có thể đổi quyền camera ở bảng điều khiển.”
- Số liệu thay theo thao tác với các mẫu “{n} bữa”, “{n} bữa ăn chờ gửi”, “{n} ảnh đang gửi lần lượt.”, “Đã gửi {n} ảnh trong hàng đợi”, “{n}/200”.
- Tên bữa thay theo lựa chọn trong “Bữa {tên} · {giờ}”, “Đang gửi bữa {tên}”, “Đã lưu bữa {tên} vào hàng đợi”, “Đã gửi bữa {tên} cho HLV”, “Bữa {tên} bạn đang soạn vẫn được giữ trên máy. Đăng nhập lại để gửi.” và “Bữa {tên} đang chờ gửi”.
- T2 dùng giờ “14:05” và ngày “Thứ Hai, 15/12” trên màn khóa. Chi tiết từng bữa dùng các nhãn động “Ảnh bữa {sáng, trưa, tối, phụ} đã gửi”, “Hôm nay, 09:20”, “Thứ Bảy, 13/12”, “Thứ Bảy, 13/12 · 12:10”, “Chủ Nhật, 14/12 · {giờ}”, “HLV: {nhận xét}”.
- T3 thêm “Kết quả đăng nhập” (Thành công, Hủy, Lỗi mạng, Apple chưa liên kết, Tài khoản HLV), “Phiên bản app” (Mới, Khuyến nghị cập nhật, Bắt buộc cập nhật), “Xóa tài khoản” và “Đăng xuất thiết bị” (Thành công, Lỗi).
- Tùy theo lựa chọn, A11 và A14 dùng “Khách của HLV Khoa · Đăng nhập bằng Apple”, “Đăng nhập lại bằng tài khoản Apple đang dùng để tiếp tục.” Số máy dùng “{n} thiết bị”.
- A12 dùng “Đã đăng xuất {thiết bị}”, “Chưa đăng xuất được {thiết bị}”, “Thử lại đăng xuất {thiết bị}” cho cả “Trình duyệt trên máy tính” và “mọi thiết bị khác”. Khi đăng xuất nhiều máy gặp lỗi, app hiện “Các thiết bị khác vẫn đang đăng nhập. Kiểm tra mạng rồi thử lại.”
- A13 dùng “Đang bật”, “Đồng ý ngày 15/12. Cần mục này để gửi bữa ăn.” và “Ảnh chờ gửi sẽ bị hủy.” A15 dùng “Đây là bản thử. Bạn đang xem mô phỏng cập nhật app.”
