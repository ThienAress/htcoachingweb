# App HT Coaching (`mobile/`)

Luật riêng của app. Luật chung ở `CLAUDE.md` gốc vẫn áp dụng; khác nhau thì trong `mobile/` theo file này. Codex không tự nạp file này, nên plan
giao việc app phải ghi "đọc `mobile/CLAUDE.md` trước".

## Hướng sản phẩm

- App là nơi khách và HLV làm việc hằng ngày. Về lâu dài web giữ trang giới thiệu, quản trị, ký hợp đồng và thanh toán.
- Web cho mỗi loại tài khoản thấy gì thì app cho thấy như vậy. Chưa rõ hành vi thì đọc code web trước, sau đó tới spec `docs/specs/app-*.md`.
- Tính năng đã sang app chỉ được gỡ khỏi web khi chủ dự án yêu cầu. Riêng check-in còn phải qua cổng trong ADR 0004.
- Một app cho mọi vai trò. Server quyết định vai trò và quyền; app chỉ ẩn hoặc hiện lối vào.
- Thêm màn mới hoặc đưa tính năng web xuống app thì theo skill `app-feature`: chủ dự án duyệt bảng vẽ rồi mới code giao diện.
- Câu chữ về đau, chấn thương hay bệnh khuyên người dùng gặp bác sĩ. HLV không chữa bệnh.

## Không bán trong app

- Không có ví, nạp tiền, mua hay gia hạn gói, mua credit, cũng không có nút hoặc link tới trang mua (ADR 0004 mục 5).
- Thiếu quyền hoặc hết lượt: chỉ hiện trạng thái và ngày làm mới, không mời mua.
- Tính năng dùng credit hoặc mở cho HLV nằm sau cờ `APP_*` ở server, mặc định tắt. Server kiểm cờ trên từng route.

## Phiên và dữ liệu nhạy cảm

- App chỉ gọi `/api/v1` qua `src/api/client.ts` và `Session` (`src/auth/session.ts`). Màn hình không gọi `fetch` trực tiếp.
- Request gửi `credentials: "omit"` và Bearer; không dùng cookie, không gọi `/api` cũ. Ngoại lệ duy nhất là bản xem thử `src/staging/`: chỉ đọc API
  công khai, không gửi tài khoản.
- Access token chỉ ở bộ nhớ, refresh token chỉ trong SecureStore. Không ghi token, hồ sơ hay dữ liệu sức khỏe vào AsyncStorage, log hoặc URL.
- Làm mới phiên gom về một luồng. Lỗi mạng, 429 hay 5xx giữ phiên; chỉ kết thúc phiên khi server từ chối.
- Mỗi phiên có QueryClient riêng và query key chứa id tài khoản, để đổi tài khoản không lộ dữ liệu người trước.
- Hàng đợi bữa ăn gắn với tài khoản. Hết phiên thì giữ lại chờ đăng nhập; đăng xuất, đổi tài khoản hoặc tự xóa thì dọn.
- Ảnh gửi đi phải qua bước mã hóa lại để bỏ EXIF (`src/meals/pickPhoto.ts`, `src/mealScan/preparePhoto.ts`).
- Thao tác ghi có `clientRequestId` hoặc `Idempotency-Key`; thử lại dùng đúng mã cũ.
- Biến `EXPO_PUBLIC_*` và `extra` đọc được từ app đã đóng gói: chỉ đặt giá trị công khai.

## Hợp đồng với server

- Schema request và response đặt ở `packages/contracts`, server và app cùng dùng. Cách thêm thao tác v1: `docs/specs/contracts-and-mobile-wiring.md`.
- Bản app đã cài sống lâu: `/api/v1` chỉ thay đổi kiểu cộng thêm. Thêm field vào DTO strict sẽ làm bản cũ lỗi, nên trả sau header tính năng như
  `X-App-Assistant`.
- Đổi schema thì build lại contracts trước khi chạy Metro, Jest hoặc server.
- Route v1 gọi cùng service với web, giới hạn lượt bằng hoặc chặt hơn route web tương ứng và trả mã `RATE_LIMITED`.
  Giới hạn riêng của route ghi trong `server/src/routes/v1/__tests__/v1Policy.contract.test.js`.
- Khu HLV: `coachInput` truyền role `trainer` cho cả quản trị viên, để mỗi tài khoản chỉ thấy khách được giao cho mình.

## Giao diện

- Dùng token trong `src/theme.ts` và thành phần trong `src/ui/`. Component web (DOM, Tailwind, GSAP) không dùng được ở đây.
- Mọi màn có đủ trạng thái: đang tải, rỗng, lỗi kèm thử lại, mất mạng, bị khóa.
- Nút ghi dữ liệu chặn bấm hai lần bằng `useRef`; `isPending` chỉ đổi ở lần vẽ sau nên lần chạm thứ hai vẫn lọt.
- Màu phải đọc được ở cả nền sáng và nền tối. Trên thẻ đen dùng `c.stair` cho nút và ô, vì `c.ink3` trùng màu thẻ ở nền tối.
  Cặp chữ và nền mới thêm vào danh sách tương phản 4,5 trong `tests/__tests__/darkTheme.test.tsx`.
- Nhãn trợ năng bằng tiếng Việt, vùng chạm tối thiểu `size.touch` (48). Cho chữ co hoặc xuống dòng, thử cả cỡ chữ hệ thống 1,3×.
- Test bố cục lấy `screenWidths`, `setViewport` và `restoreViewport` từ `mobile/tests/viewports.ts`. Bộ cỡ chung gồm
  320, 360, 390, 430, 744, 820, 1024 và 1180 px. Dùng `it.each(screenWidths)` cho màn có bố cục riêng.
- Căn giữa nội dung với `width: "100%"`, `maxWidth: 620` trên máy tính bảng dọc và ngang. Đọc kích thước từ
  `useWindowDimensions` hoặc `onLayout`.
- Phần đang nhập còn nguyên khi xoay, chia màn hình, khóa máy hoặc sang app khác: giữ trong bộ nhớ phiên như `src/coach/formWork.tsx`.
  Mất quyền xem khách thì đóng bảng và bỏ phần đang nhập.
- Hàng ngang: ô con cũng là hàng ngang thì đặt `width` hoặc `flex: 1`, không chỉ `flexGrow: 1`. Trên iPhone và Android, hai `flexGrow` lồng nhau
  làm ô đầu chiếm hết hàng; trình duyệt và Jest không lộ lỗi này (menu dưới từng chỉ còn hiện ngôi nhà).
- Kiểm tra vùng an toàn, bàn phím và nút chính trên máy thật theo [checklist](../docs/operations/app-pilot-checklist.md).
- Lỗi hiện cho người dùng lấy từ `userMessage`; gửi hoặc lưu biểu mẫu hỏng thì dùng `keptMessage`. Tên bài tập giữ tiếng Anh.
- Báo lỗi dùng khung chung, không tự vẽ. Tải hỏng: `LoadFailure` (hoặc `QueryContent`, `TrackingResult`, `ReadStatus`), thêm `part` khi phần
  còn lại của màn vẫn dùng được. Thông báo: `Notice` với `offline` (mất mạng, vàng), `warning` (điều cần biết, vàng), mặc định đỏ (việc vừa
  bấm chưa xong), `success` (đã xong). Ô nhập sai: `Input wrong` và `Problem` ngay dưới ô. Nút luôn ghi "Thử lại".
- Có mạng lại thì `useCapabilities` tự tải lại phần đang mở. Màn mới dùng `useQuery` là được tự tải, không cần viết thêm.
- Trạng thái của một bản ghi do một hàm dùng chung tính ra, mọi màn gọi hàm đó.
- Quay lại đi theo lịch sử. Có mạng lại hoặc mở từ thông báo thì giữ nguyên màn và đích người dùng đang ở.
- Ngày giờ theo `Asia/Ho_Chi_Minh`, dùng hàm trong contracts và `src/ui/dates.ts`.

## Kiểm chứng

Chạy lần lượt từ gốc repo:

1. `npm --prefix packages/contracts run build`
2. `npm --prefix mobile run typecheck`
3. `npm --prefix mobile run lint`
4. `npm --prefix mobile test`. Lệnh này đã có `--runInBand`; thêm `--maxWorkers` thì Jest báo lỗi tham số.
5. Trong `mobile/`: `npx expo-doctor`, khi đổi thư viện hoặc cấu hình.

- Test bấm nút bằng `tap` trong `tests/tap.ts`, hàm này chờ nút mở khóa. Cố ý bấm nút đang khóa thì dùng `tapLocked`. Sau thao tác làm màn tải lại,
  đọc kết quả bằng `findBy…` hoặc `waitFor`; máy CI chậm hơn máy phát triển.
- Test dùng dữ liệu giả và mock SDK native. Phần chưa thử trên máy thật (đăng nhập Google/Apple, thông báo đẩy, camera) ghi rõ `NOT RUN`.
- Chạy `node mobile/start-staging.cjs` với Expo Go để xem thư viện bài tập, công thức, TDEE và soạn buổi tập.
  Thêm `app` để chạy cả app với staging, đăng nhập Google qua [trình duyệt](../docs/specs/app-browser-login-staging.md).
  Nút Google, Apple native và thông báo đẩy vẫn cần development build.
- Đổi `packages/contracts` hoặc `server/` là đổi cả bản web: đưa qua staging trước, theo `docs/operations/runbooks/render-native-runtime.md`.
