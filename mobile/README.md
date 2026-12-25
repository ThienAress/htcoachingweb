# HT Coaching cho iOS và Android

Ứng dụng dùng Expo SDK 58, Expo Router và development build có mã native của Google, Apple và SecureStore.
Khách hàng dùng Hôm nay, Tập luyện, Bữa ăn, nhật ký, tiến trình, giáo án, công cụ dinh dưỡng, công thức, thư viện
bài tập, Meal Scan và HT Assistant. Huấn luyện viên và quản trị viên xem khách và check-in buổi tập khi máy chủ
bật cờ cho tài khoản đó. Hành vi từng phần nằm ở các file `docs/specs/app-*.md`.

Luật khi sửa app: [CLAUDE.md](CLAUDE.md).

## Cài đặt

Dùng Node 22.23.1 theo `.node-version`. Từ thư mục gốc repo, chạy từng lệnh sau.

```sh
npm ci --prefix packages/contracts
npm run build --prefix packages/contracts
cd mobile
npm ci
```

Metro và Jest cùng đọc bản ESM đã biên dịch. Sau khi thay đổi schema, chạy lại
`npm run build --prefix ../packages/contracts` từ `mobile/`.

## Cấu hình công khai

Đặt biến trong môi trường chạy Expo. Các giá trị có thể đọc được từ ứng dụng đã đóng gói.
Chỉ dùng định danh OAuth công khai. Giữ khóa riêng và client secret ở máy chủ.

| Biến | Cách dùng |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | Origin HTTPS của API, ví dụ `https://api.example.invalid`. App tự thêm `/api/v1`. Trong development, HTTP chỉ dùng với `localhost`, `127.0.0.1` hoặc `10.0.2.2` kèm cổng tùy chọn. |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Web OAuth client ID được server chấp nhận, dùng làm `webClientId` trên Android và iOS. |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | OAuth client ID iOS ứng với bundle ID. Config plugin tự đảo các phần của ID thành URL scheme. |
| `EXPO_PUBLIC_IOS_APP_ID` | Mã số của app trong App Store Connect, để màn cập nhật mở đúng trang. Bỏ trống thì app chỉ hướng dẫn tự tìm. |
| `EXPO_PUBLIC_IOS_BUNDLE_ID` | Bundle ID đã bật Sign in with Apple, mặc định giả `com.example.htcoaching`. |
| `EXPO_PUBLIC_ANDROID_PACKAGE` | Package Android, mặc định giả `com.example.htcoaching`. |

Android Credential Manager nhận diện ứng dụng qua package và SHA-1 của chứng chỉ ký đã đăng ký với Google.
Cấu hình phía Android truyền web client ID vào SDK. Trên thiết bị thật, dùng địa chỉ HTTPS mà máy truy cập được.
Máy ảo Android có thể dùng `http://10.0.2.2:5000` cho API development chạy trên máy chủ cục bộ.

## Chạy development build

Từ `mobile/`, chạy `npx expo run:android` khi đã có Android SDK và máy ảo hoặc thiết bị.
Trên macOS với Xcode, chạy `npx expo run:ios`. Cài lại bản native khi đổi plugin, định danh hoặc URL scheme.
Khi đã có development build, dùng `npm start` để chạy Metro rồi mở app đã cài. Expo Go thiếu module Google native.

Xem nhanh bằng Expo Go: từ gốc repo chạy `node mobile/start-staging.cjs`. Bản này chỉ mở thư viện bài tập và công thức
đọc từ API công khai của staging, không đăng nhập.

Thử cả app bằng Expo Go: chạy `node mobile/start-staging.cjs app`. Bản này đăng nhập Google qua trình duyệt và dùng
dữ liệu thật của staging. Xem [điều kiện và giới hạn](../docs/specs/app-browser-login-staging.md).

`eas.json` khai báo ba profile development, preview và production. Phiên bản runtime theo phiên bản app
trong `package.json`. Các bước kiểm tra dưới đây chạy cục bộ.

## Kiểm tra

```sh
npx tsc --noEmit
npx expo lint
npm test
npx expo-doctor
npm audit --audit-level=high
npx expo export --platform android --output-dir <thu-muc-tam>
```

Thay `<thu-muc-tam>` bằng một đường dẫn trống riêng rồi dọn thư mục đó sau khi kiểm tra.
Test Jest dùng dữ liệu giả, mock các SDK đăng nhập và SecureStore. Xem cách thêm endpoint trong
[spec nối hợp đồng](../docs/specs/contracts-and-mobile-wiring.md).
