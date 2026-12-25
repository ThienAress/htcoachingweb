# Hợp đồng API v1 và ứng dụng HT Coaching

Gói `@htcoaching/contracts` cung cấp schema cho 213 thao tác v1. Tên thao tác, tham số, xác thực
và schema có trong [OpenAPI v1](../../packages/contracts/openapi/v1.json).

| Nhóm thao tác v1 | Số thao tác | Điểm gọi trên app |
| --- | ---: | --- |
| Xác thực, quản lý phiên, hồ sơ và ảnh đại diện | 13 | `Session`, `/auth`, `GET /me`, `GET` và `PATCH /me/profile`, `PUT /me/avatar`. [`POST /auth/browser`](app-browser-login-staging.md) chỉ mở trên staging |
| [Hôm nay, tập luyện, thông báo và tự xoá](app-customer-data-and-self-deletion.md) | 11 | `Session.customer`, `Session.reauthenticate`, `Session.deleteAccount` |
| [Bữa ăn, nhận xét, ảnh riêng tư và thiết bị nhận thông báo đẩy](app-meals-photos-push.md) | 15 | `Session.meals` và `MobileDevice` |
| [Hạn mức và phân tích ảnh món ăn](app-meal-scan.md) | 2 | `Session.mealScans` gọi `quota`, `analyze` |
| [Nhật ký ngày và mục tiêu](app-journal-progress.md) | 6 | `Session.journal` gọi `day`, `save`, `submit`, `correct`, `timeline`, `target` |
| [Thói quen](app-journal-progress.md) | 4 | `Session.journal` gọi `habits`, `createHabit`, `updateHabit`, `changeStatus` |
| [Báo cáo tuần và số đo tuần](app-journal-progress.md) | 6 | `Session.progress` gọi `periods`, `week`, `save`, `submit`, `correct`, `history` |
| [Tiến trình và đánh giá đã công bố](app-journal-progress.md) | 2 | `Session.progress` gọi `summary`, `assessments` |
| [Quyền HLV, chọn gói, tạo, xem, sửa, xóa check-in và xác thực lại](app-coach-checkin.md) | 7 | `Session.checkins` và `Session.reauthenticate` cho quản trị viên |
| [Bữa ăn khách trong chế độ HLV](app-coach-meal-feed.md) | 6 | `Session.coachMeals` gọi `feed`, `detail`, `link`, `comments`, `comment`, `markRead` |
| [Giáo án, lịch tập và thư viện bài tập](app-workout-plans.md) | 9 | `Session.workouts` mở từ Tập luyện và Hôm nay |
| [Thực đơn, TDEE và công thức](app-nutrition-tools.md) | 11 | Bữa ăn, điều kiện ăn, tạo, lưu, sửa và bỏ lưu, danh mục công thức |
| [HT Assistant](app-ai-assistant.md) | 13 | Hôm nay → Trò chuyện với HT Assistant, lịch sử, xóa cuộc trò chuyện, phản hồi SSE, đánh giá, báo cáo nội dung và Trí nhớ AI |
| [Trung tâm thực hành](app-coach-practice-center.md) | 2 | HLV: Tài khoản → Thực hành, gửi thử email cho chính mình |
| [Khách của tôi và lịch dạy](app-coach-clients.md) | 8 | `Session.coachClients` đọc danh sách, hồ sơ, mục cần chú ý, ảnh, giáo án, số đo và lịch của HLV |
| [HLV thêm khách và quản lý gói tập](app-coach-packages.md) | 4 | `Session.coachPackages` mở từ Khách của tôi |
| [Hợp đồng của HLV và khách](app-contracts.md) | 13 | `Session.coachContracts` mở từ Khách của tôi, `Session.contracts` mở từ Hôm nay và Gói của tôi |
| [HLV soạn và đánh giá giáo án](app-coach-workout-plans.md) | 9 | `Session.coachPlans` mở từ Khách của tôi và hồ sơ khách |
| [HLV đặt mục tiêu và giao thói quen](app-coach-goals.md) | 6 | `Session.coachGoals` mở từ mục Nhật ký và Thói quen của hồ sơ khách |
| [HLV nhập số đo cơ thể](app-coach-body-assessments.md) | 3 | `Session.coachAssessments` mở từ Tiến trình của hồ sơ khách |
| [HLV soạn bài tập trực tuyến](app-coach-online-workouts.md) | 7 | `Session.coachOnline` mở từ Giáo án của hồ sơ khách |
| [Khách F1](app-f1-customers.md) | 23 | `Session.f1Customers` mở từ Khách của tôi khi gói của HLV có khu F1 |
| [Khách tập trực tuyến](app-online-workouts.md) | 5 | `Session.onlineWorkouts` mở từ Tập luyện |
| [Đánh giá bản thân](app-self-assessments.md) | 4 | `Session.selfAssessments` mở từ Hôm nay và Tập luyện |

Tính năng web chưa có trên app và phần ở lại web: [App so với web](app-web-parity.md).

Các quyết định nền tảng nằm trong
[ADR 0004](../architecture/adr/0004-mobile-app-with-react-native-and-expo.md),
[ADR 0005](../architecture/adr/0005-per-device-sessions-provider-identities-and-app-bearer-tokens.md),
[ADR 0006](../architecture/adr/0006-single-repo-with-shared-contracts-package.md)
và [ADR 0007](../architecture/adr/0007-api-v1-namespace-for-shared-web-and-app-contract.md).

## Cài đặt và đường dẫn module

Dùng Node 22.23.1. Mỗi thư mục có lockfile riêng. Từ gốc repo, chạy lần lượt các lệnh sau.

```sh
npm ci --prefix packages/contracts
npm run build --prefix packages/contracts
npm ci --prefix server
npm ci --prefix mobile
```

Server và app khai báo `file:../packages/contracts`. Node đọc `exports` trỏ tới `dist/index.js`, TypeScript đọc
`dist/index.d.ts`. Cài Zod tại gói contracts để Node tìm được phụ thuộc khi lần theo liên kết của npm.
Thư mục `dist/` được sinh cục bộ. Khi chỉnh schema, build lại gói trước khi dùng Metro hoặc Jest.

| Nơi dùng | Cách nạp |
| --- | --- |
| Vitest của server | `server/vitest.config.js` dùng alias tuyệt đối tới `packages/contracts/src/index.ts`. Chỉ cần cài phụ thuộc contracts và server để kiểm thử từ checkout mới. |
| Server local | `npm start` và `npm run dev` trong `server/` tự build contracts qua `prestart` và `predev`. Khi chạy trực tiếp `node server.js`, build contracts trước. |
| App | `mobile/metro.config.js` thêm đường dẫn thật của gói vào `watchFolders` vì gói nằm ngoài thư mục app. Metro và Jest dùng cùng bản ESM. |
| CI | Job contracts kiểm schema, ranh giới import, build, audit và OpenAPI. Job mobile build gói trước khi cài và kiểm thử app. Job server cài gói cho alias. |

## Kiểm tra đầu vào và đầu ra

`validateV1` kiểm params trước body và query. ID phiên gồm 24 ký tự hex. ID phiên sai trả 400
`SESSION_ID_INVALID`. Các route ngày và thông báo có mã lỗi tham số riêng. Body hoặc query sai
trả 400 `VALIDATION_FAILED`. Chỉ thao tác khai báo schema truy vấn mới nhận các tham số tương ứng.
Khi body vắng, adapter kiểm object rỗng. Các schema chỉ nhận trường đã khai báo.
Tải ảnh bữa ăn và quét món ăn dùng `multipart/form-data` với một tệp `photo` và `Idempotency-Key` là UUID.
Quét món ăn nhận thêm `providerDataUseAccepted=true` và `declaredIngredients` dạng chuỗi JSON tùy chọn.
Máy chủ kiểm ảnh trước khi giữ hạn mức. Lỗi hạn mức quét có thể kèm `meta` theo `mealScanLimitError`.
Ứng dụng để thư viện mạng tự tạo ranh giới multipart, máy chủ kiểm header trước khi đọc tệp.
Giới hạn chuỗi đếm điểm mã Unicode theo JSON Schema.
Route Apple kiểm cấu hình trước khi xác thực body. Middleware xác thực, CSRF và giới hạn tần suất do server quản lý.

Các route Bearer dùng giới hạn chung của v1 có hai lớp trong mỗi 15 phút. Trước khi kiểm tra
token, `v1IpLimiter` tính tối đa 300 yêu cầu mỗi IP, kể cả khi thiếu hoặc sai token. Sau xác thực,
mỗi tài khoản có 120 lượt đọc và 50 lượt ghi với hai bộ đếm riêng. Hai đường web `/api/orders`
và `/api/check-ins` dùng chung 50 lượt mỗi IP. Trên production, `globalLimiter` vẫn đặt trần
300 yêu cầu mỗi IP trong 15 phút cho cả mạng dùng chung web và app.

Ứng dụng gửi `credentials: "omit"`, `x-app-version` và `x-app-platform`, thêm Bearer cho thao tác cần phiên.
Client kiểm cả envelope thành công lẫn lỗi. Lỗi máy chủ dùng thông báo tiếng Việt từ v1. Dữ liệu sai
hợp đồng trả thông báo chung. Các thao tác dùng cookie trên web vẫn qua kiểm tra CSRF khi ghi.

### Phiên bản app tối thiểu

`requireSupportedApp` nằm trong `defineRoute`, nên mọi route v1 đều đối chiếu `x-app-platform` và `x-app-version` với
`APP_MINIMUM_VERSION_IOS`, `APP_MINIMUM_VERSION_ANDROID` (dạng `1.2.0`). Bản thấp hơn nhận 426 `APP_UPDATE_REQUIRED` trước khi
đọc phiên hay dữ liệu. Biến để trống hoặc sai dạng, và yêu cầu không nói rõ nền tảng (web, bản dựng cũ hơn thay đổi này) thì được
cho qua: đây là cổng tương thích, không phải lớp bảo mật. `auth.refresh` và `auth.logout` luôn mở để bản cũ vẫn thu hồi được phiên.

App nhận mã này ở bất kỳ yêu cầu nào thì `Session` chuyển sang trạng thái `outdated`, dừng gửi nền, giữ nguyên bữa đang chờ và hiện
`UpdateScreen`. Theo [ADR 0007](../architecture/adr/0007-api-v1-namespace-for-shared-web-and-app-contract.md), chỉ nâng mức tối thiểu khi
bản mới đã có trên cửa hàng. Đường cấu hình công khai và lời mời cập nhật không bắt buộc trong ADR chưa làm vì chưa màn nào dùng.

Access token ở bộ nhớ, refresh token trong SecureStore với `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`.
Khi khôi phục phiên hoặc sau đăng nhập, app lấy hồ sơ từ `GET /api/v1/me` và quyền từ
`GET /api/v1/coach-capabilities`. App mới gửi riêng cho đường dẫn này `X-App-Meal-Features: 1`
để nhận `mealScanEnabled` và `mealFeedEnabled`, `X-App-Assistant: 1` để nhận `assistantEnabled`,
`X-App-Coach-Clients: 1` để nhận `clientsEnabled`, `X-App-F1-Customers: 1` để nhận `f1Enabled`. Thiếu trường tương ứng
thì app ẩn lối vào. Bản cũ dùng DTO strict tiếp tục nhận đúng các trường đã biết. Máy chủ
kiểm quyền từ DB và cờ độc lập trên từng route nghiệp vụ.

Khách dùng bốn tab và mở Quét món ăn từ Hôm nay khi được cấp quyền. HLV và quản trị viên
có tab Tài khoản, thêm Check-in và Lịch sử khi bật `checkinEnabled`, thêm Bữa ăn khách
khi bật `mealFeedEnabled`. HLV có `clientsEnabled` mở được Khách của tôi và lịch dạy.
Khi cả ba quyền HLV đều tắt, app hướng dẫn dùng web.
Người có cả hai quyền chuyển khu vực ở Tài khoản. Mỗi phiên có QueryClient riêng.
[Đặc tả check-in](app-coach-checkin.md) mô tả cờ, giới hạn phiên và luồng xác thực lại khi xóa.

`Session.customer` dùng cùng cơ chế gửi và làm mới phiên cho các thao tác dữ liệu khách.
Chuông trên Hôm nay mở màn thông báo. `Session.reauthenticate` đối chiếu tài khoản đăng nhập lại
trước khi thay phiên. `Session.deleteAccount` chỉ dọn phiên sau khi kiểm tra phản hồi xoá thành công.
Web dùng axios và cookie để xem trước, tự xoá và lấy liên kết ảnh từ router nhật ký.

`Session.meals` dùng chung cơ chế làm mới phiên. `MobileDevice` nối hàng đợi SQLite và đăng ký
thông báo đẩy với hồ sơ khách. Nếu phiên hết hạn, ứng dụng dừng gửi và giữ bữa đang chờ
cho đến khi khách đăng nhập lại. Đăng xuất chủ động, tự xoá và đổi tài khoản sẽ dọn hàng cũ.
`app.config.ts` kết hợp cấu hình động với các plugin native và câu xin quyền trong `app.json`.

`Session.mealScans` gửi ảnh trực tuyến sau khi khách đồng ý. Kết quả chỉ hiện trên màn quét.
`Session.coachMeals` lấy báo cáo dinh dưỡng đã gửi và dùng chung luồng nhận xét `daily_journal`
với khách. Ảnh của HLV cần cả ID nhật ký và ID ảnh. Trạng thái đã xem thuộc về thông báo
`nutrition_submitted` của người đang đăng nhập.

Theo [sửa đổi ADR 0004 ngày 19/12/2026](../architecture/adr/0004-mobile-app-with-react-native-and-expo.md),
khi thiếu quyền hoặc hết hạn mức app chỉ hiển thị trạng thái. Quyết định này thay hướng dẫn
mở trang gói tập trong đặc tả nhật ký và tiến trình trước đây. Hai cờ mới mặc định tắt.

`Session.journal` và `Session.progress` dùng cùng phiên Bearer và kiểm DTO trước khi đưa dữ liệu
vào TanStack Query. Hai màn `/journal` và `/progress` mở từ Hôm nay hoặc từ thông báo đẩy.
Ứng dụng giữ mã yêu cầu khi thử lại. Các quy tắc về phiên bản, quyền theo gói và cập nhật cùng
ngày với hàng đợi bữa ăn nằm trong [đặc tả nhật ký và tiến trình](app-journal-progress.md).

Các yêu cầu cùng gặp 401 dùng chung một lần làm mới. Nếu 401 về muộn sau khi access đã đổi, yêu cầu
thử lại bằng access hiện tại. Khi chạy nền, body làm mới gửi `reason: "background"`. Nếu làm mới
gặp lỗi mạng, hết thời gian chờ, 429, 5xx hoặc dữ liệu sai hợp đồng, app giữ phiên và refresh token
trong SecureStore. Các yêu cầu đã dùng cùng access nhận chung lỗi đó, kể cả khi 401 về muộn.
Lần gọi mới đi thẳng vào làm mới. Nếu đã xoay thành công mà lần thử lại gặp lỗi tạm thời,
app giữ cặp token mới. Khởi động lúc mất mạng thì app tự kiểm tra lại khi có mạng,
người dùng cũng có thể bấm **Thử lại**.

`REFRESH_INVALID`, 401 từ máy chủ khi làm mới hoặc 401 khi thử lại đều kết thúc phiên.
Đăng xuất gọi server khi có thể và luôn xóa kho trong `finally`. Nếu đang chờ làm mới,
app đăng xuất ngay trên máy và bỏ qua kết quả đến sau. Nếu xóa thất bại, app khóa giao diện và cho thử xóa lại.
Kết quả đến muộn của phiên cũ bị loại trước khi cập nhật phiên mới.

## Đăng nhập native

Ngày 18/12/2026, thẻ `latest` trên npm và template TypeScript của Expo cùng trỏ tới SDK 58.1.4.
App dùng development build vì cần module native. Expo giới thiệu `react-native-nitro-google-signin`
với hỗ trợ Android Credential Manager. Google hướng dẫn dùng Credential Manager để đăng nhập trên Android.
Bản 2.3.1 hỗ trợ thiết lập nonce và mở giao diện chọn tài khoản rõ ràng bằng `presentExplicitSignIn()`.
[Cấu hình Google của Expo](https://docs.expo.dev/guides/google-authentication/) ·
[Android Credential Manager](https://developers.google.com/identity/android-credential-manager)

SDK Google dùng web client ID và iOS client ID. Config plugin đăng ký URL scheme đảo từ iOS client ID.
Trên Android, package và chứng chỉ ký xác định ứng dụng. Mỗi lần đăng nhập tạo thử thách mới bằng
`expo-crypto`. Google nhận cùng nonce SHA-256 hex mà app chuyển cho server để đối chiếu claim.
Với Apple, app kiểm tra khả dụng trên iOS, gửi SHA-256 hex cho Apple và giá trị gốc cho server.
Người dùng đã đăng nhập có thể liên kết Apple trong Tài khoản.
[Apple Authentication](https://docs.expo.dev/versions/latest/sdk/apple-authentication/) ·
[Crypto](https://docs.expo.dev/versions/latest/sdk/crypto/) ·
[SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/)

Biến cấu hình công khai, định danh mặc định và cách chạy development build ở
[mobile/README.md](../../mobile/README.md).

## Docker

Build từ gốc repo. `.dockerignore` chỉ đưa manifest, lockfile, tsconfig và mã nguồn TypeScript cần thiết
của contracts vào context. Stage `contracts-build` chạy `npm ci` và `npm run build` trên nền Node đã ghim.
Stage `production-dependencies` cài riêng Zod bằng `npm ci --omit=dev` trong `/app/packages/contracts`,
chép `dist` rồi cài phụ thuộc server ở `/app/server`. Stage runtime nhận đúng `package.json`, `dist` và
`node_modules` production của gói tại đích liên kết. Tiến trình chạy bằng user `node`.

## Thêm một thao tác v1

1. Chọn schema trong `packages/contracts/src/`, thêm request strict, DTO công khai, envelope và kiểu
   suy ra từ Zod. Xuất qua `index.ts`. Chỉ import Zod và module nội bộ. Đối chiếu ADR 0007 trước khi
   mở rộng DTO, kiểm tra tương thích với phiên bản app đã phát hành.
2. Viết test biên cho trường bắt buộc, trường tùy chọn, kiểu, độ dài và trường lạ. Kiểm tra cả dữ liệu
   lồng nhau để tránh vô tình trả trường nội bộ.
3. Khai báo phương thức, path, operationId, chính sách xác thực và schema trong
   `scripts/generate-openapi.mjs` của gói. Cập nhật bảng kỳ vọng trong `tests/openapi.test.ts`.
   Chạy `npm run openapi`, xem diff và commit `openapi/v1.json` cùng mã nguồn.
4. Đăng ký bằng `defineRoute`, đặt chính sách xác thực và `validateV1`. Viết test HTTP cho cả nhánh
   được phép và bị từ chối. Dùng `schema.safeParse(response.body).success` để kiểm DTO mà tránh in dữ liệu.
5. Nối app qua API client, dùng phiên cho thao tác Bearer và thêm test với fetch giả.

## Kiểm chứng

| Thư mục | Các lệnh chạy lần lượt |
| --- | --- |
| `packages/contracts` | `npm run typecheck`, `npm test`, `npm run check:boundaries`, `npm run build`, `npm run openapi:check`, `npm audit --omit=dev --audit-level=high` |
| `server` | `npx vitest run src/routes/v1/__tests__ src/routes/__tests__/prefixCoverage.contract.test.js src/routes/__tests__/csrfCoverage.contract.test.js src/routes/__tests__/apiNaming.contract.test.js` |
| `mobile` | `npx tsc --noEmit`, `npx expo lint`, `npm test`, `npx expo-doctor`, `npx expo export --platform android --output-dir <thu-muc-tam>` |
| Gốc repo | `npm run agents:validate`, `npm run test:docker-contract` |

Dọn thư mục export sau khi kiểm tra. Ví dụ smoke test trong shell POSIX với tên dự án Compose riêng,
image tạm và Mongo cục bộ, chạy tại gốc repo.

```sh
export COMPOSE_PROJECT_NAME=htcoaching-contracts-smoke
export COMPOSE_DISABLE_ENV_FILE=1
export HTCOACHING_API_IMAGE=htcoaching-api:task-local
docker build --platform linux/amd64 --file server/Dockerfile --tag "$HTCOACHING_API_IMAGE" .
docker compose config --quiet
docker compose up --detach --no-build --wait
docker compose ps
docker compose down --volumes --remove-orphans
docker image rm "$HTCOACHING_API_IMAGE"
```

API và Mongo phải cùng báo healthy. Chạy hai lệnh dọn cuối cả khi kiểm tra thất bại.
