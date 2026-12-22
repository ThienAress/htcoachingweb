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

`#` hoặc `#overview` mở 26 màn theo 10 nhóm luồng với đủ 103 trạng thái của T1–T6. Tổng cộng có 28 khung vì Hôm nay và Tôi cũng xuất hiện trong F-C3. Bấm vào khung để xem trạng thái chính hoặc chọn tên trạng thái dưới khung. **Bắt đầu luồng** ở Tổng quan mở màn đầu với loại tài khoản của màn đó.

Địa chỉ có dạng `#<màn>-<trạng thái>[--<biến thể>]…`. Mở địa chỉ mới dùng loại tài khoản mặc định của trạng thái đó.

- `#a03-data--panel` bắt đầu với Lan Anh, khách coaching. Lúc giả lập là 12:30, Thứ Hai, 15/12. Chạm **Chụp**, chạm nút chụp ảnh rồi **Gửi cho HLV**. Mặc định là bữa trưa. Sau khoảng 1,5 giây, Hôm nay hiện bữa vừa gửi.
- `#a04-system-dialog--android` mở hộp thoại quyền Android.
- `#a05-offline--dark--android` mở bản tối của màn lưu bữa ăn khi mất mạng.
- `#a05-meal--tx2` phóng chữ lên 200%. Có thể kết hợp `dark`, `android`, `tx2` và `panel`.

Từ 900 px, thanh công cụ cho chọn trạng thái bằng chuột hoặc phím mũi tên, Enter và Esc. **Sao chép** lấy phần địa chỉ bắt đầu bằng `#`. Dưới 900 px, màn app dùng toàn bộ chiều cao trình duyệt. Nút Quay lại của trình duyệt bỏ qua bước tự chuyển. Trên W01 và W02, thanh công cụ chỉ hiện công tắc **Tối**.

Mũi tên **Quay lại** trên app lùi về mục đã mở màn hiện tại, bỏ qua các biến thể cùng màn và giữ các công tắc đang bật. Khi mở thẳng, màn đích thay thế mục hiện tại. Chuyển tab vẫn thêm mục lịch sử.

## Xem nhận xét của HLV (F-C2)

Trong Tổng quan, chọn **Bắt đầu luồng** ở F-C2 hoặc mở `#lock-review`. Chạm thông báo để xem nhận xét bữa trưa. Mục này vẫn chưa đọc trong **Thông báo**. Nếu app yêu cầu cập nhật, chọn **Mới** để tiếp tục xem bữa đó. Bấm **Quay lại** để về Hôm nay.

- **Thông báo** (`#a10-data`) có hai mục chưa đọc theo bảng M-A10. Mở thông báo bữa ăn để xem chi tiết hoặc mở xác nhận gói để về Hôm nay. Đọc từng mục hoặc chọn **Đánh dấu đã đọc** để xóa chấm trên tab.
- **Bữa ăn** (`#a07-data`) nhóm các bữa theo ngày. Lần đầu mở chi tiết từ lịch sử, nội dung hiện trước ảnh khoảng 0,8 giây. Bấm **Quay lại** để về danh sách. Mở thẳng `#a08-photo-loading` hoặc `#a08-photo-reload` để xem trạng thái tải.
- Thẻ đầu Hôm nay mở bữa có nhận xét mới nhất của HLV. Thẻ bữa ăn và **Xem** sau khi gửi mở đúng bữa đã chọn. Thử `#a08-reviewed--tx2` để xem nhận xét chữ lớn.
- Khi mất mạng, tab **Thông báo** hiện các mục đã lưu tại `#a17-offline` và tab **Bữa ăn** mở `#a07-offline`.

## Xem buổi tập (F-C3, A09)

Chọn **Bắt đầu luồng** ở F-C3 hoặc mở `#a03-data--panel`. Chạm **Xem lịch sử điểm danh** dưới các bữa ăn, hoặc mở **Tôi** rồi chạm **Buổi tập**. Lần đầu A09 tải khoảng 0,8 giây. Những lần sau, lịch sử mở ngay. Nút **Quay lại** và Back của trình duyệt đưa bạn về màn vừa mở lịch sử.

- `#a09-data` hiển thị gói PT 1 kèm 1 của Lan Anh. Còn 7 trong 24 buổi. Cuộn để xem đủ 17 lượt từ ngày 15/12 về 08/11/2026. Lượt Ngực, Tay lúc 07:05 dùng chung bản ghi với thẻ Điểm danh và lịch sử của HLV. Khách chỉ xem, HLV ghi buổi tập.
- Chọn **Mất mạng** để xem bản lưu lúc 07:42 (`#a09-offline`), rồi chọn **Có mạng**. Nếu còn bữa chờ gửi, app mở hàng đợi, gửi ảnh và báo kết quả. Mở `#a09-error` và bấm **Thử lại** để thử tải lại. Mở thẳng `#a09-loading` để xem khung chờ.
- Tab **Tôi** mở được ở cả năm trạng thái của khách chưa có gói. **Đang phân công HLV** và **Vừa được xác nhận** mở `#a09-empty` với đủ 24 buổi. **Không hoạt động** mở `#a09-ended` với 12 lượt đã tập. Mở thẳng trạng thái này rồi chạm **Quay lại** để về `#a03-inactive`. Các địa chỉ A09 khác về `#a03-data`.
- Dòng **Buổi tập** ẩn với người tự theo dõi và hai trạng thái **Chưa có gói**, **Chờ xác nhận**.

## Đăng nhập và đồng ý (F-C4)

Mở `#a01-default--panel` hoặc bắt đầu F-C4 từ Tổng quan. Chọn Google hoặc Apple để thử đăng nhập. Tích mục gửi ảnh để bật **Đồng ý và tiếp tục**. Mục nhắc chụp là tùy chọn. Chọn **Để sau** để xem Hôm nay và thử bật lại quyền khi chụp.

Đổi **Kết quả đăng nhập** trong bảng điều khiển để thử từng nhánh. Khi chọn **Apple chưa liên kết**, nút Google vẫn đăng nhập thành công. Đăng nhập và đăng nhập lại đều là mô phỏng.

## Tôi và xóa tài khoản (F-C5)

Mở tab **Tôi** hoặc `#a11-default--panel`.

- **Thiết bị đăng nhập** cho phép đăng xuất từng máy khác hoặc tất cả máy khác. Dùng **Đăng xuất thiết bị** trong bảng điều khiển để thử lỗi.
- Trong **Quyền riêng tư và đồng ý**, tắt quyền gửi ảnh rồi chọn **Rút đồng ý**. Ảnh trong hàng đợi sẽ bị hủy. Bấm **Chụp** từ Hôm nay để thử **Bật lại và chụp**.
- **Xóa tài khoản** mở phần giải thích hậu quả, yêu cầu đăng nhập lại và xác nhận lần cuối. Thời hạn trên mẫu là `[SỐ NGÀY]`. Để thử gửi lại, chọn **Lỗi** trong nhóm **Xóa tài khoản**, đi đến màn lỗi rồi chuyển về **Thành công** và bấm **Thử lại**.
- **Buổi tập** mở A09 theo trạng thái gói. Cuộn đến cuối danh sách để xem phiên bản.

## Cập nhật app (A15)

Trong **Phiên bản app**, chọn **Khuyến nghị cập nhật** để hiện lời nhắc một lần khi mở Hôm nay. Chọn **Bắt buộc cập nhật** để chặn thao tác trong app. Dùng bảng điều khiển chuyển về **Mới** để tiếp tục với bản nháp và hàng đợi. Nút cập nhật chỉ hiện thông báo mô phỏng.

## HLV nhận xét trên web (F-T1)

Trong Tổng quan, bấm **Bắt đầu luồng** ở F-T1 hoặc mở `#w01-data`. Từ `#a01-staff-account`, chọn **Mở bản web**. W01 và W02 dùng toàn bộ chiều rộng trang.

- W01 mở với **Trạng thái** ở **Tất cả** theo bảng thiết kế. Ba bữa chờ có chấm cam. Bấm chuông để chọn một bữa hoặc mở trực tiếp thẻ trong danh sách. Esc hoặc bấm ra ngoài để đóng danh sách thông báo.
- Chọn **Khách** và **Trạng thái** bằng chuột hoặc phím mũi tên, Enter và Esc. Khoảng thời gian cố định là 7 ngày. Thử Thảo Vy và Chờ nhận xét, sau đó **Xóa bộ lọc**. Từ W02, bấm **Bữa ăn của khách** để quay lại với bộ lọc đã chọn.
- W02 giữ bản nháp riêng cho từng bữa. Bấm câu nhanh để chèn vào cuối nội dung, tối đa 500 ký tự. Bản nháp mẫu của Lan Phạm có một khoảng trắng cuối câu để sẵn sàng chèn tiếp và khớp bộ đếm 68/500. Khi gửi, W02 bỏ khoảng trắng ở hai đầu. Mở lại bữa đã nhận xét để xem lời nhắn và giờ gửi ở chế độ chỉ đọc. **Bữa trước** dừng ở đầu danh sách. **Bữa chờ tiếp theo** đưa đến bữa cần nhận xét.
- Chọn **Lỗi** trong nhóm **Gửi nhận xét** rồi gửi. Khi thấy lỗi, đổi sang **Thành công** và bấm **Gửi lại**. Sau khoảng 1,5 giây, nhận xét hiện với giờ 14:05 và số bữa chờ giảm. Mở thẳng `#w02-sending` để xem trạng thái đang gửi.

### Thử cả hai vai trong một thẻ trình duyệt

1. Trên màn hình rộng từ 900 px, mở `#a03-data`, chụp và gửi bữa ăn của Lan Anh. Chờ báo đã gửi rồi bấm **Xem phía HLV** trên thanh công cụ.
2. Bữa của Lan Anh đứng đầu W01. Số trên chuông tăng từ 3 lên 4. Bữa còn trong hàng đợi chỉ xuất hiện sau khi gửi thành công.
3. Mở bữa của Lan Anh, viết và gửi nhận xét. Bấm **Xem phía khách** ở màn đã gửi rồi chạm thông báo trên màn khóa. Kiểm tra nội dung tại A08, quay lại và mở **Thông báo** để đọc mục mới ở A10.

Hai liên kết đổi vai dùng chung dữ liệu trong trang. Chọn trạng thái trên thanh công cụ, mở liên kết từ Tổng quan hoặc tải lại trang sẽ khởi tạo dữ liệu mẫu.

## Tự theo dõi (F-S1)

Mở `#a03-fitness--panel` hoặc chọn **Tự theo dõi** trong **Loại tài khoản**. Minh Thư dùng HT Fitness+ Smart. Chạm **Chụp**, chụp ảnh, ghi chú rồi chọn **Lưu vào nhật ký**. Bữa vừa lưu đứng đầu Hôm nay và Bữa ăn, kể cả khi mất mạng. Chạm thẻ để xem ảnh và ghi chú riêng. Trong **Tôi**, bật hoặc tắt **Nhắc chụp bữa ăn**.

Để thử quyền lưu ảnh, đăng xuất từ Tôi rồi đăng nhập lại. Chọn **Để sau** tại A02 và thử chụp để xem lại câu hỏi đồng ý.

## Chưa có gói (F-N1)

Mở `#a03-no-package--panel`. Trong **Gói của khách chưa có gói**, lần lượt chọn **Chưa có gói**, **Chờ xác nhận**, **Đang phân công HLV**, **Không hoạt động**, **Vừa được xác nhận**. Hai trạng thái chờ cho biết tiến độ theo ba bước. Gói không hoạt động cho xem lại bữa ăn và nhận xét cũ. Khi gói được xác nhận, Hôm nay hiện HLV phụ trách, tab Chụp và chấm trên tab Thông báo. Thử gửi ảnh như F-C1. Hôm nay, Bữa ăn và Thông báo chỉ hiện dữ liệu của khách vừa được xác nhận.

## HLV check-in trong app (F-T2, Phase 4A)

Mở `#h01-data--panel`. Chạm **Check-in** cạnh Minh Quân, chọn **Chân**, chạm **Check-in**. Minh Quân còn 2 buổi. Chọn **Sửa** trên thông báo hoặc mở **Lịch sử** và chọn dòng 09:32 để sửa nhóm cơ và ghi chú. Mở trực tiếp `#h04-data` để thử lịch sử đã có buổi mẫu này.

- Tìm “ngoc” để thử buổi cuối của Ngọc Mai. Sau khi ghi, tìm lại để xem lý do gói hết buổi. Tìm “Mai” để thấy cả Thanh Mai đang chờ xác nhận. Chạm dòng Lan Anh để thử ghi buổi thứ hai.
- Chọn **Mất mạng** khi đang ở H01, ghi một buổi rồi bật **Có mạng**. App tự gửi yêu cầu đang chờ. Số buổi chỉ giảm khi ghi thành công. Để thử lỗi, chọn **Máy chủ từ chối** trong **Gửi check-in**.
- Từ chi tiết lượt tập, lưu hoặc đóng **Sửa check-in** để trở lại đúng lượt. Khi mất mạng, chi tiết và lịch sử hiện bản sửa với nhãn **Chờ mạng**. App tự lưu khi có mạng lại và báo “Đã lưu thay đổi check-in của {tên}”.
- Chọn **Admin** trong **Loại tài khoản**, ghi một buổi rồi mở dòng tương ứng ở Lịch sử. Chọn **Xóa check-in**, thử **Giữ lại** hoặc **Đăng nhập lại để xóa**. Bản thử mô phỏng xác nhận và hoàn một buổi. Mở thẳng `#h05-admin-delete` để xem hộp thoại.
- HLV Khoa và Admin Quốc Huy dùng chung danh sách khách mẫu. Mỗi lần đổi loại tài khoản, dữ liệu trở về mẫu ban đầu. Tôi của Admin có thêm **Trang quản trị**. Giờ ghi mặc định là 09:32 ngày 15/12, lịch sử dùng tháng 12/2026. H04 nhóm các lượt theo ngày, mới nhất ở trên. Chạm lượt 06:58 của Lan Anh ngày 11/12 để xem thời gian và nhóm cơ trong H05.

## Điều phối buổi thử

Mở **Bảng điều khiển** trên thanh công cụ, hoặc thêm `--panel` để hiện nút bánh răng trên điện thoại. Đổi mạng, giao diện, thiết bị và cỡ chữ ngay trên màn đang xem. Chọn quyền và khả năng của camera trước khi chạm **Chụp**, chọn tình trạng ảnh trước khi bấm máy, đặt phiên hết hạn trước khi gửi. Bật mạng lại sau khi lưu bữa vào hàng đợi để xem ảnh tự gửi. **Đặt lại dữ liệu** về đầu F-C1. **Bắt đầu luồng** mở dữ liệu ban đầu của luồng đã chọn.

**Loại tài khoản** đổi màn đầu và thanh tab theo loại đã chọn. Loại này được giữ khi đi qua màn dùng chung. Để thử đăng nhập với loại và trạng thái gói đang chọn, dùng lối tắt **Bắt đầu luồng F-C4** trong bảng điều khiển. Đăng nhập mở màn đồng ý cho khách coaching, khách vừa được xác nhận và người tự theo dõi. Khách đang chờ gói vào Hôm nay. HLV và Admin vào Check-in. Riêng **Kết quả đăng nhập** đặt thành **Tài khoản HLV** vẫn mô phỏng bản đầu hướng HLV sang web.

Bản thử giữ dữ liệu trong bộ nhớ trang. Tải lại trang khởi tạo lại dữ liệu mẫu và giữ loại tài khoản cùng trạng thái gói đã chọn trong mục lịch sử hiện tại. Mở thẳng `#a05-sending` hoặc `#a06-uploading` giữ hình tiến độ để xem. Khi đi theo luồng, các bước này tự chuyển. A05 hiển thị tiến độ 64% trên ảnh theo bảng M-A05. Đăng nhập mô phỏng ở A16 tự gửi tiếp nháp như luồng F-C1.

Camera và thư viện ảnh luân phiên bốn hình minh họa. Các nút đăng nhập, gửi ảnh, gửi nhận xét và mở Cài đặt đều là mô phỏng. Trang chỉ dùng tài nguyên tại đây và Google Fonts.

## Kiểm tra

Dùng các gói và trình duyệt Playwright đã có sẵn. Tắt máy chủ thử ở cổng 4179 trước khi chạy. Chạy từng lệnh dưới đây từ gốc repo.

```sh
node prototypes/app-gd3/tools/check.mjs
node node_modules/@playwright/test/cli.js test -c prototypes/app-gd3/playwright.config.mjs
node scripts/check-secrets.mjs
```

Playwright tự mở và dừng máy chủ. Ba cấu hình Chromium mô phỏng iOS 390×844, Android 360×800 và web 1440×1040. Các ca bổ sung kiểm bố cục ở 390×664, 420×664, 1280×1040 và web rộng 360, 420, 1280 px. Trình duyệt dùng phông chữ dự phòng khi kiểm ngoại tuyến. Kết quả nằm trong `os.tmpdir()/htcoaching-gd3-playwright`. Đặt `GD3_SCREENSHOTS=1` khi chạy lệnh thứ hai để lưu 57 ảnh tại `os.tmpdir()/htcoaching-gd3-primary/{ios,android,web}-<route>.png`, gồm các trạng thái chính, A09 đã kết thúc trên cả hai thiết bị, A03 tự theo dõi và chờ xác nhận trên iOS, cùng ba ảnh iOS chữ 200% của `a03-data`, `a09-data` và `a09-ended`. Lệnh này cũng in thời gian từ lúc mở W01 đến khi giải mã xong ảnh.

`tests/board.spec.mjs` so tên nút và dấu vân icon với từng cột bảng. Khi đã vẽ lại bảng và xuất lại `routes.json`, xóa ngoại lệ tương ứng trong `data/board-exceptions.json`. Từ T9 (17/12/2026) danh sách ngoại lệ rỗng: mọi route khớp bảng.
`tests/one-record.spec.mjs` theo dõi cùng một bữa ăn và một lượt check-in qua các màn để kiểm tra trạng thái từ lúc chờ mạng đến khi đồng bộ.

SHA-256 của `data/routes.json` là `b040cc39deebff152603cd0579fffcdb3cbe9de5ac1242fda16625b185dfb5dd`. File này, `assets/ht-canvas.css`, bốn logo và bốn ảnh bữa ăn được chép nguyên từ bộ thiết kế GĐ2.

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
- T4 thêm “Xem phía HLV”, “Xem phía khách” và nhóm điều khiển thứ 13 “Gửi nhận xét” (Thành công, Lỗi). Chuông theo WF-FT1 dùng “Bữa ăn chờ nhận xét”, “{khách} gửi bữa {tên}”, “Xem tất cả bữa ăn” và giờ trên thẻ W01.
- Bộ lọc dùng “Tất cả khách ({n})”, “{n} bữa · {m} chờ nhận xét”, “{n} bữa · đã nhận xét hết”, “{khách} chưa gửi bữa mới trong 7 ngày gần nhất.”, “Chưa có bữa nào được nhận xét” và “Không có bữa ăn phù hợp với bộ lọc trong 7 ngày gần nhất.”
- Thông tin gói giả lập của Lan Anh là “Gói 12 buổi, còn 7 buổi”. Nhãn thay theo bữa gồm “{khách} · Bữa {tên}”, “Ảnh bữa {tên} {khách} gửi”, “Bữa khác hôm nay của {khách}”, “Bạn: {nhận xét}”, “{n}/500”, “Đã gửi cho {khách}”, “Bữa chờ tiếp theo: {khách}, {tên} {giờ}” và “HLV đã nhận xét bữa {tên}”.
- T5 thêm “Loại tài khoản” (Khách coaching, Tự theo dõi, Chưa có gói, HLV, Admin), “Gói của khách chưa có gói” (Chưa có gói, Chờ xác nhận, Đang phân công HLV, Không hoạt động, Vừa được xác nhận) và “Gửi check-in” (Thành công, Máy chủ từ chối).
- Nhật ký dùng “Đã lưu vào nhật ký.”, “Để chụp và lưu bữa ăn vào nhật ký của bạn.”, “Bạn vẫn lưu được bữa ăn bằng ảnh có sẵn trong máy.”, “Tuần này: {n} bữa đã lưu” và “Hội viên HT Fitness+ Smart · Đăng nhập bằng Apple”.
- Nút xem gói báo “Bạn có thể xem gói huấn luyện trên website. Bản thử chỉ mô phỏng bước này.” Hai thẻ cũ dùng ngày “28/11” và “27/11” khi xem chi tiết.
- Check-in dùng “Không tìm thấy khách nào.”, “Gói đã hết buổi. Liên hệ admin.”, “Lưu thay đổi”, “Đã xóa check-in. {tên} được hoàn lại 1 buổi.”, “Thứ Hai, 15/12 · Quốc Huy”, “Khoa”, “Huấn luyện viên · Đăng nhập bằng Google” và “Bạn thực hiện các việc quản trị trên website HTCOACHING.”
- Các mẫu động gồm “{n} khách”, “{n} buổi”, “Gói {n} buổi · đang còn {m} buổi”, “{giờ hoặc gói} · còn {n} buổi”, “{giờ} · {nhóm cơ} · còn {n} buổi”, “Check-in cho {tên}”, “{tên} đã check-in lúc {giờ} hôm nay. Chỉ check-in thêm nếu khách tập buổi thứ hai.”, “Chưa check-in được cho {tên}”, “Đã check-in cho {tên} · còn {n} buổi”, “{tên} được hoàn lại 1 buổi. Không hoàn tác được. Bạn cần đăng nhập lại để xác nhận.” và “Thứ Bảy, 13/12 · {giờ}”. Gói của Thu Hà dùng 12 buổi trong dữ liệu mẫu, còn 10 buổi theo bảng.
- T6 bổ sung bốn dòng hồ sơ A11 cho khách chưa có gói. Tên Google đổi thành Apple khi đăng nhập bằng Apple.

  - “Chưa có gói huấn luyện · Đăng nhập bằng Google”
  - “Gói huấn luyện đang chờ xác nhận · Đăng nhập bằng Google”
  - “Đang phân công huấn luyện viên · Đăng nhập bằng Google”
  - “Gói huấn luyện không hoạt động · Đăng nhập bằng Google”

- Các lượt cũ dùng “{ngày/tháng/năm} · {giờ}”, “Còn {n} buổi”. H04 dùng “{thứ} · {ngày/tháng}”, H05 dùng “{thứ}, {ngày/tháng} · {giờ}”, H02 dùng “{thứ}, {ngày/tháng}, {giờ}”. Lịch giả lập bổ sung Thứ Năm 11/12 và 04/12, Thứ Ba 09/12 và 02/12, Thứ Bảy 06/12.
