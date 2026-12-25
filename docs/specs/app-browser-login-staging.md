# Đăng nhập app qua trình duyệt trên staging

Expo Go không có SDK Google native, nên bản thử trong Expo Go đăng nhập bằng trình duyệt của máy.
Bản cài thật vẫn dùng nút Google và Apple native. Production luôn tắt cách này.

## Điều kiện mở

- Máy chủ: `APP_ENV=staging` và `APP_BROWSER_LOGIN_ENABLED=true`. Thiếu một trong hai thì cả hai endpoint
  trả 404. Kiểm tra cấu hình báo lỗi `APP_BROWSER_LOGIN_STAGING_ONLY` nếu bật cờ ở môi trường khác.
- App: chạy `node mobile/start-staging.cjs app` từ gốc repo. Chỉ chế độ này đặt `extra.browserLogin`.
  Các module native mà Expo Go thiếu được thay bằng module rỗng trong `mobile/metro.config.js`.
- Điện thoại và máy tính dùng chung mạng nội bộ. Google dùng lại địa chỉ callback của web, không cần khai báo thêm.

## Luồng

1. App tạo chuỗi đối chiếu ngẫu nhiên, giữ trong SecureStore, rồi mở
   `GET /api/auth/google/app?challenge=…&redirect=exp://…/--/`. Chỉ mã băm SHA-256 rời khỏi máy.
2. Máy chủ ký `state` kèm mã băm và địa chỉ quay về, gắn với cookie nonce như đăng nhập web.
3. Google trả về `/api/auth/google/callback`. Máy chủ không cấp cookie đăng nhập cho trình duyệt.
   Trang kết quả mở lại app kèm `login_code`.
4. App gọi `POST /api/v1/auth/browser` với mã và chuỗi đối chiếu để nhận phiên app như đăng nhập Google native.

## Ràng buộc bảo mật

- Mã ngẫu nhiên 256 bit, dùng một lần, hết hạn sau 60 giây. Đổi sai chuỗi đối chiếu cũng huỷ mã.
- Máy chủ chỉ giữ mã băm trong bộ nhớ tiến trình, tối đa 200 lượt chờ. Khởi động lại thì người dùng đăng nhập lại.
  Cách lưu này chỉ hợp với một tiến trình staging, không mang sang production.
- Địa chỉ quay về chỉ nhận `exp://` với IPv4 mạng nội bộ, có cổng và kết thúc bằng `/--/`.
- Hai endpoint dùng chung giới hạn tần suất và chế độ bảo trì của `/api/auth`, `/api/v1/auth`.

## Giới hạn của bản thử

- Quản trị viên chưa xác nhận lại được để xóa check-in. App hướng dẫn làm trên web.
- Thông báo đẩy và đăng nhập Apple không hoạt động trong Expo Go.
