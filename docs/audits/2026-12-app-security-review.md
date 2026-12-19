# Gói 15 · Rà soát ứng dụng và API v1

Ngày 19/12/2026 · Nhánh `codex/goi-15-ra-soat` · Nền `codex/goi-14-ky-thuat-pilot` tại `3107d8a6`.

**Gói 15 đã sửa 6 lỗi chức năng mức major và ghi nhận 10 mục minor. Lượt kiểm tra bổ sung đạt 629/629 ca trong 80 tệp.** Bảng phân quyền đối chiếu đủ 96 thao tác API v1 với 132 tổ hợp thao tác và vai trò có kết quả riêng.

## Phạm vi và phương pháp

- Mốc so sánh `git diff 472f832a^1..codex/goi-14-ky-thuat-pilot` từ `f945af22` đến `3107d8a6` gồm 468 tệp, thêm 55.258 dòng và bỏ 2.517 dòng. Đặc tả OpenAPI có 96 thao tác.
- Đối chiếu mã giao diện của 24 màn trong `mobile/app`, bố cục và màn đăng nhập với web, ADR 0004, 0005, 0007 và các đặc tả ứng dụng. Dùng dữ liệu giả theo vai trò khách coaching, khách tự theo dõi, HLV và quản trị. Kiểm thử điều hướng bằng Expo Router, kiểm thử dịch vụ qua API v1 và MongoDB tạm.
- Mức major áp dụng khi luồng chính bị chặn, có thể mất dữ liệu đã nhập, đưa bữa hết hạn vào hàng đợi hoặc xác nhận tác vụ cho sai buổi. Mỗi lỗi có ca kiểm thử tái hiện thất bại trước khi sửa. Các số dòng bên dưới trỏ tới mã sau sửa ở `97e3e355`, đường dẫn tính từ gốc repo.
- Kiểm tra bảo mật theo các ca hồi quy có sẵn trên dữ liệu giả. Thử xâm nhập độc lập, tài khoản thật, nhà cung cấp thật và thiết bị thật nằm ngoài lượt kiểm tra này.
- Codex thực hiện phần rà soát này trong một phiên duy nhất do thiếu công cụ gọi trực tiếp `collaboration.spawn_agent`.

## Kiểm tra bảo mật bằng các bộ hồi quy ngoại tuyến

Ngày 19/12/2026, kiểm tra tại `0a3774d7` trên Node 22.23.1. Cả 10 mục của Gói 15 đều có bằng chứng từ ca kiểm thử hiện có. Kết quả xác nhận các tình huống dưới đây với dữ liệu giả, thiết bị mô phỏng và MongoDB tạm. Phạm vi gồm cả các ca chức năng chạy cùng tệp.

| Bộ đã chạy lại | Tệp | Ca đạt | Thời gian |
| --- | ---: | ---: | ---: |
| Server, nhóm v1 và các chính sách dùng chung | 30 | 257/257 | 199,42 giây |
| Contracts, `npm --prefix packages/contracts test` | 15 | 77/77 | 5,19 giây |
| Mobile, `npx jest --clearCache` rồi `npm test` trong `mobile` | 35 | 295/295 | 162,15 giây |
| **Tổng lượt bổ sung** | **80** | **629/629** | |

Trong 257 ca server, toàn bộ 20 tệp tại `server/src/routes/v1/__tests__/` đạt 161/161 ca. Mười tệp về định tuyến, ghi log, lượt dùng và phiên đạt 96/96 ca.

Đã đối chiếu kết quả JSON của Vitest và Jest theo từng tệp. Cả 629 ca đều đạt, 0 ca bỏ qua. Các ca này thuộc bộ 6.933 ca đã chạy ở lượt trước. Từ `97e3e355` đến `0a3774d7` chỉ thay đổi báo cáo.

`npm run security:data-boundaries` ghi nhận 0 vi phạm trong các tệp Git theo dõi. `node scripts/check-secrets.mjs` cũng đạt.

### Bằng chứng theo 10 mục

Các tên tệp `.integration.test.js` và `v1Policy.contract.test.js` viết ngắn trong bảng nằm dưới `server/src/routes/v1/__tests__/`. Các đường dẫn còn lại tính từ gốc repo. Số dòng trỏ tới ca kiểm thử hoặc điều kiện kiểm chứng.

| Mục | Kết quả quan sát trong hồi quy | Bằng chứng tiêu biểu |
| --- | --- | --- |
| 1. Phạm vi dữ liệu theo chủ và vai trò | Các ca kiểm tra danh sách và chi tiết giáo án, gói cá nhân, lịch tập và thực đơn đều đạt. Các ca HLV kiểm tra lại phân công, quyền hiện tại và trạng thái hết buổi. | `workouts.integration.test.js:36`, `workouts.integration.test.js:114`, `customer.integration.test.js:86`, `meals.integration.test.js:120`, `coachClientsAccess.integration.test.js:77`, `coachMeals.integration.test.js:173` |
| 2. Chính sách route, Bearer, cookie và giới hạn | Ca kiểm tra đối chiếu bảng route thực với khai báo, phương thức và middleware. Các ca phân biệt phiên web và ứng dụng, áp dụng giới hạn và kiểm tra tiền tố đều đạt. Bốn tệp v1Policy, csrfCoverage, prefixCoverage và apiNaming đạt lần lượt 4, 26, 10 và 6 ca. | `v1Policy.contract.test.js:142`, `v1Policy.contract.test.js:230`, `v1Auth.integration.test.js:120`, `server/src/routes/__tests__/prefixCoverage.contract.test.js:31` |
| 3. Cờ tính năng | Khi thiếu cờ hoặc cấu hình sai trong các tình huống đã thử, check-in và danh sách khách HLV bị khóa. Trợ lý và quét món ăn kiểm tra điều kiện sử dụng trước các bước tính lượt hoặc xử lý ảnh. | `checkins.integration.test.js:120`, `coachClientsAccess.integration.test.js:44`, `assistant.integration.test.js:56`, `mealScans.integration.test.js:64` |
| 4. Trừ và hoàn buổi, credit | Web và app gửi cùng một lần check-in chỉ trừ một buổi. Ca cạnh tranh buổi cuối và hoàn buổi lặp đều đạt. Sổ lượt dùng kiểm tra ghi nhận một lần và hoàn một lần. Quét món ăn và trợ lý kiểm tra hoàn lượt khi nhà cung cấp giả gặp lỗi. | `checkins.integration.test.js:257`, `checkins.integration.test.js:273`, `server/src/services/__tests__/serviceUsageLedger.test.js:166` và `:190`, `mealScans.integration.test.js:146`, `assistant.integration.test.js:159` |
| 5. Trường dữ liệu trong DTO | Hồ sơ khách trong màn hình HLV giới hạn ở các chỉ số được công bố. Các ca về thông tin liên hệ, lịch sử, trường nội bộ và mã thiết bị đều đạt. | `packages/contracts/tests/coachClients.test.ts:4`, `packages/contracts/tests/responses.test.ts:54`, `coachMeals.integration.test.js:165`, `pushDevices.integration.test.js:66` |
| 6. Dữ liệu ghi log | Năm ca của bộ ghi log kiểm tra việc che dữ liệu lồng nhau, số điện thoại, thông tin định danh và chuỗi truy vấn đã ký. Ca trợ lý kiểm nội dung hội thoại. Ca xác thực lại giới hạn thông tin ghi khi từ chối. | `server/src/utils/__tests__/safeLogger.test.js:6`, `:38` và `:79`, `assistant.integration.test.js:110`, `coachReauthentication.integration.test.js:191` |
| 7. Ảnh và URL có hạn | Đã kiểm số lượng, dung lượng, định dạng thực, mã hóa lại ảnh và loại EXIF/GPS. Hợp đồng chấp nhận thời hạn 300 giây, từ chối 301 giây. Ứng dụng yêu cầu lại liên kết khi mở ảnh lỗi. | `mealPhotos.integration.test.js:70` và `:87`, `coachMeals.integration.test.js:203`, `packages/contracts/tests/mealPhotos.test.ts:12`, `mobile/tests/__tests__/meals.test.tsx:146` |
| 8. Vòng đời phiên và xác thực lại | Các ca về thời hạn theo vai trò, hết hạn chờ, thu hồi, xử lý dùng lại mã làm mới và xác thực lại trước thao tác cần xác nhận đều đạt. Ca giao dịch thất bại kiểm việc giữ trạng thái ban đầu. | `server/src/services/__tests__/authSessionApp.service.test.js:74`, `:125` và `:134`, `v1Auth.integration.test.js:154`, `coachReauthentication.integration.test.js:88` và `:233` |
| 9. Nội dung trả phí | Các màn chào, nhật ký, báo cáo tuần, tiến trình và quét món ăn đã qua các ca kiểm tra ẩn liên kết giá hoặc lời mời thanh toán. Phần đối chiếu màn hình bên dưới ghi riêng các chuỗi liên quan tới quyền lợi. | `mobile/tests/__tests__/journalNavigation.test.tsx:30`, `mobile/tests/__tests__/journal.test.tsx:64`, `mobile/tests/__tests__/weekly.test.tsx:142`, `mobile/tests/__tests__/progress.test.tsx:43`, `mobile/tests/__tests__/mealScan.test.tsx:150` |
| 10. SecureStore và dữ liệu cục bộ | Các ca kiểm tra chỉ ghi mã làm mới vào SecureStore, dọn kho khi đăng xuất kể cả khi mất mạng, xóa hàng đợi bữa và đưa người dùng về màn chào. Ca ảnh kiểm tra bộ nhớ đệm trong RAM. | `mobile/src/auth/__tests__/tokenStore.test.ts:11`, `mobile/src/auth/__tests__/session.test.ts:213`, `mobile/src/meals/__tests__/queue.test.ts:166`, `mobile/tests/__tests__/router.test.tsx:35`, `mobile/tests/__tests__/meals.test.tsx:146` |

### Độ bao phủ phân quyền của 96 thao tác API v1

Đối chiếu ngày 20/12/2026 trên nhánh Gói 15 tại `20f8c819`. So với lần chạy tại `0a3774d7`, chỉ có báo cáo thay đổi. Cả **96/96 thao tác** trong [OpenAPI](../../packages/contracts/openapi/v1.json) đều có ít nhất một ca tích hợp xác nhận kết quả theo tài khoản. **132/288 tổ hợp** thao tác và vai trò có kết quả riêng. Một tổ hợp khác chỉ có kết quả chung khi chạy đồng thời. Mẫu số 288 là 96 thao tác nhân ba vai trò, gồm cả các vai trò ngoài đối tượng sử dụng của từng tính năng.

| Vai trò lưu trong cơ sở dữ liệu | Chỉ thành công | Chỉ từ chối | Có cả hai | Kết quả riêng | Chỉ kiểm chung | Chưa có bằng chứng trực tiếp |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Khách hàng (`user`) | 36 | 5 | 45 | 86/96 | 0 | 10 |
| Huấn luyện viên (`trainer`) | 6 | 9 | 17 | 32/96 | 0 | 64 |
| Quản trị viên (`admin`) | 5 | 4 | 5 | 14/96 | 1 | 81 |
| **Tổng** | **47** | **18** | **67** | **132/288** | **1** | **155** |

- **Đ** là ca thành công. **T** là ca bị từ chối theo quyền, phạm vi dữ liệu, điều kiện gói, hạn mức, cờ tính năng hoặc yêu cầu xác thực lại. **Đ/T** có cả hai kết quả ở các điều kiện khác nhau. Mỗi ô chỉ tính một lần.
- **Đ*/T** ở dòng 79, 86, 87 và 94 có ca thành công nhờ thuê bao HLV của tài khoản `user`. Dòng 80 có ca thuê bao hết hạn. Dòng 91 có ca quản trị được phân công làm HLV mặc định. Ở dòng 94, **G** là ca HLV và quản trị cùng ghi buổi cuối, test chỉ đối chiếu cặp mã phản hồi chung.
- **·** là chưa tìm thấy bằng chứng trực tiếp cho ô đó. Bảng mô tả những gì bộ test xác nhận. Quyền thực tế còn phụ thuộc tài khoản, gói, phân công và dữ liệu tại thời điểm gọi.
- Chỉ tính lệnh gọi API v1 của ứng dụng có kiểm tra phản hồi hoặc tác động. Với đăng nhập, dùng vai trò tài khoản nhận được. Với thay đổi vai trò, dùng vai trò tại lần gọi. Ca chỉ kiểm cookie web, thiếu xác thực, dữ liệu sai, xung đột phiên bản, gọi thẳng service, kiểm schema và mô phỏng ở app nằm ngoài số đếm. Chỉ tính 404 khi ca kiểm một tài nguyên đã tồn tại nhưng nằm ngoài phạm vi được xem.
- Mỗi dòng dùng phương thức và đường dẫn dưới `/api/v1` cùng `operationId`. Cột cuối ghi tên tệp rút gọn và số dòng trong [19 tệp tích hợp](../../server/src/routes/v1/__tests__/). Liên kết mở dòng đầu tiên được dẫn. Tệp hợp đồng `v1Policy` kiểm chính sách chung của route.

| STT | Phương thức và đường dẫn | operationId | Khách | HLV | Quản trị | Bằng chứng trong test |
| ---: | --- | --- | :---: | :---: | :---: | --- |
| 1 | `POST /auth/google` | `auth.google` | Đ | Đ | · | [appLogin:112,138](../../server/src/routes/v1/__tests__/appLogin.integration.test.js#L112) |
| 2 | `POST /auth/apple` | `auth.apple` | Đ | · | · | [appLogin:191](../../server/src/routes/v1/__tests__/appLogin.integration.test.js#L191) |
| 3 | `POST /auth/identities/apple` | `auth.apple.link` | Đ | · | · | [appLogin:211](../../server/src/routes/v1/__tests__/appLogin.integration.test.js#L211) |
| 4 | `POST /auth/refresh` | `auth.refresh` | Đ | · | · | [appLogin:158](../../server/src/routes/v1/__tests__/appLogin.integration.test.js#L158) [selfDeletion:147](../../server/src/routes/v1/__tests__/selfDeletion.integration.test.js#L147) |
| 5 | `POST /auth/reauthentications` | `auth.reauthenticate` | · | T | Đ/T | [coachReauthentication:95,215,218](../../server/src/routes/v1/__tests__/coachReauthentication.integration.test.js#L95) |
| 6 | `POST /auth/logout` | `auth.logout` | Đ | Đ | · | [appLogin:180](../../server/src/routes/v1/__tests__/appLogin.integration.test.js#L180) [pushDevices:113](../../server/src/routes/v1/__tests__/pushDevices.integration.test.js#L113) |
| 7 | `GET /auth/sessions` | `auth.sessions.list` | Đ | · | · | [v1Auth:156](../../server/src/routes/v1/__tests__/v1Auth.integration.test.js#L156) |
| 8 | `DELETE /auth/sessions` | `auth.sessions.revoke_others` | Đ | · | · | [v1Auth:170](../../server/src/routes/v1/__tests__/v1Auth.integration.test.js#L170) |
| 9 | `DELETE /auth/sessions/{id}` | `auth.sessions.revoke` | Đ/T | · | · | [v1Auth:169](../../server/src/routes/v1/__tests__/v1Auth.integration.test.js#L169) [pushDevices:105](../../server/src/routes/v1/__tests__/pushDevices.integration.test.js#L105) |
| 10 | `GET /me` | `me.read` | Đ | Đ | Đ | [appLogin:122](../../server/src/routes/v1/__tests__/appLogin.integration.test.js#L122) [v1Auth:81](../../server/src/routes/v1/__tests__/v1Auth.integration.test.js#L81) [coachReauthentication:103](../../server/src/routes/v1/__tests__/coachReauthentication.integration.test.js#L103) |
| 11 | `DELETE /me` | `me.delete` | Đ/T | T | T | [selfDeletion:134,151,206](../../server/src/routes/v1/__tests__/selfDeletion.integration.test.js#L134) |
| 12 | `GET /me/deletion-preview` | `me.deletion_preview` | Đ | T | T | [selfDeletion:134,199](../../server/src/routes/v1/__tests__/selfDeletion.integration.test.js#L134) |
| 13 | `GET /today/prompt-eligibility` | `today_dashboard.prompt_eligibility` | Đ | · | · | [customer:83](../../server/src/routes/v1/__tests__/customer.integration.test.js#L83) |
| 14 | `GET /today/{dateKey}` | `today_dashboard.day` | Đ | · | · | [customer:69,80](../../server/src/routes/v1/__tests__/customer.integration.test.js#L69) |
| 15 | `GET /me/training` | `checkin.me` | Đ | · | · | [customer:99](../../server/src/routes/v1/__tests__/customer.integration.test.js#L99) |
| 16 | `GET /notifications` | `notification.list` | Đ | · | · | [customer:115,124](../../server/src/routes/v1/__tests__/customer.integration.test.js#L115) |
| 17 | `POST /notifications/{notificationId}/read` | `notification.read` | Đ/T | · | · | [customer:119,120](../../server/src/routes/v1/__tests__/customer.integration.test.js#L119) |
| 18 | `POST /notifications/read-all` | `notification.read_all` | Đ | · | · | [customer:121](../../server/src/routes/v1/__tests__/customer.integration.test.js#L121) |
| 19 | `GET /notifications/preferences` | `notification.preference_read` | Đ | · | · | [customer:129](../../server/src/routes/v1/__tests__/customer.integration.test.js#L129) |
| 20 | `PUT /notifications/preferences` | `notification.preference_update` | Đ/T | · | · | [customer:133,134](../../server/src/routes/v1/__tests__/customer.integration.test.js#L133) |
| 21 | `GET /daily-journals/{dateKey}/nutrition` | `daily_journal.read` | Đ | · | · | [meals:83](../../server/src/routes/v1/__tests__/meals.integration.test.js#L83) |
| 22 | `PUT /daily-journals/{dateKey}/meals/{entryId}` | `daily_journal.save` | Đ/T | · | · | [meals:85](../../server/src/routes/v1/__tests__/meals.integration.test.js#L85) [mealPhotos:122](../../server/src/routes/v1/__tests__/mealPhotos.integration.test.js#L122) |
| 23 | `PUT /daily-journals/{dateKey}/nutrition/assignment` | `daily_journal.assign` | Đ/T | · | · | [meals:133,134](../../server/src/routes/v1/__tests__/meals.integration.test.js#L133) |
| 24 | `POST /daily-journals/{dateKey}/nutrition/submit` | `daily_journal.nutrition_submit` | Đ | · | · | [meals:111](../../server/src/routes/v1/__tests__/meals.integration.test.js#L111) |
| 25 | `GET /saved-meal-plans` | `saved_meal_plan.list` | Đ | · | · | [meals:130](../../server/src/routes/v1/__tests__/meals.integration.test.js#L130) [nutritionTools:118](../../server/src/routes/v1/__tests__/nutritionTools.integration.test.js#L118) |
| 26 | `POST /saved-meal-plans` | `saved_meal_plan.create` | Đ | · | · | [nutritionTools:109](../../server/src/routes/v1/__tests__/nutritionTools.integration.test.js#L109) |
| 27 | `GET /foods` | `food.list` | Đ | · | · | [meals:131](../../server/src/routes/v1/__tests__/meals.integration.test.js#L131) [nutritionTools:81](../../server/src/routes/v1/__tests__/nutritionTools.integration.test.js#L81) |
| 28 | `GET /recipes` | `recipe.public.list` | Đ | · | · | [meals:132](../../server/src/routes/v1/__tests__/meals.integration.test.js#L132) [nutritionTools:49](../../server/src/routes/v1/__tests__/nutritionTools.integration.test.js#L49) |
| 29 | `GET /coaching-comments/{targetType}/{targetId}` | `coaching_comment.list` | Đ/T | · | · | [meals:193,199](../../server/src/routes/v1/__tests__/meals.integration.test.js#L193) |
| 30 | `POST /coaching-comments` | `coaching_comment.create` | Đ/T | · | · | [meals:194,197](../../server/src/routes/v1/__tests__/meals.integration.test.js#L194) |
| 31 | `PATCH /coaching-comments/{commentId}` | `coaching_comment.edit` | Đ/T | · | · | [meals:206,209](../../server/src/routes/v1/__tests__/meals.integration.test.js#L206) |
| 32 | `DELETE /coaching-comments/{commentId}` | `coaching_comment.remove` | Đ/T | · | · | [meals:207,215](../../server/src/routes/v1/__tests__/meals.integration.test.js#L207) |
| 33 | `POST /meal-photos` | `meal_photo.upload` | Đ | · | · | [mealPhotos:89,107](../../server/src/routes/v1/__tests__/mealPhotos.integration.test.js#L89) |
| 34 | `GET /meal-photos/{photoId}/url` | `meal_photo.read` | Đ/T | T | · | [mealPhotos:129,137](../../server/src/routes/v1/__tests__/mealPhotos.integration.test.js#L129) [coachMeals:206](../../server/src/routes/v1/__tests__/coachMeals.integration.test.js#L206) |
| 35 | `GET /meal-scan-quotas/me` | `meal_scan.quota` | Đ/T | T | · | [mealScans:76,84,106](../../server/src/routes/v1/__tests__/mealScans.integration.test.js#L76) |
| 36 | `POST /meal-scans` | `meal_scan` | Đ/T | T | · | [mealScans:76,85,111](../../server/src/routes/v1/__tests__/mealScans.integration.test.js#L76) |
| 37 | `PUT /push-devices/current` | `push_device.register` | Đ | Đ | · | [pushDevices:75,82](../../server/src/routes/v1/__tests__/pushDevices.integration.test.js#L75) |
| 38 | `DELETE /push-devices/current` | `push_device.unregister` | Đ | Đ | · | [pushDevices:85](../../server/src/routes/v1/__tests__/pushDevices.integration.test.js#L85) |
| 39 | `GET /daily-journals/{dateKey}` | `daily_journal.day` | Đ/T | · | · | [journal:52,165](../../server/src/routes/v1/__tests__/journal.integration.test.js#L52) |
| 40 | `PUT /daily-journals/{dateKey}` | `daily_journal.update` | Đ/T | · | · | [journal:57,121,166](../../server/src/routes/v1/__tests__/journal.integration.test.js#L57) |
| 41 | `POST /daily-journals/{dateKey}/submit` | `daily_journal.submit` | Đ/T | · | · | [journal:68,162](../../server/src/routes/v1/__tests__/journal.integration.test.js#L68) |
| 42 | `POST /daily-journals/{dateKey}/corrections` | `daily_journal.correct` | Đ | · | · | [journal:74](../../server/src/routes/v1/__tests__/journal.integration.test.js#L74) |
| 43 | `GET /daily-journals/{dateKey}/timeline` | `daily_journal.timeline` | Đ/T | · | · | [journal:84,163](../../server/src/routes/v1/__tests__/journal.integration.test.js#L84) |
| 44 | `GET /wellness-targets/me` | `wellness_target.read` | Đ/T | · | · | [journal:95,163](../../server/src/routes/v1/__tests__/journal.integration.test.js#L95) |
| 45 | `GET /coaching-habits/me` | `coaching_habit.list` | Đ/T | · | · | [journal:30,103,165](../../server/src/routes/v1/__tests__/journal.integration.test.js#L30) |
| 46 | `POST /coaching-habits` | `coaching_habit.create` | Đ | · | · | [journal:110](../../server/src/routes/v1/__tests__/journal.integration.test.js#L110) |
| 47 | `PUT /coaching-habits/{id}` | `coaching_habit.update` | Đ/T | · | · | [journal:117,122](../../server/src/routes/v1/__tests__/journal.integration.test.js#L117) |
| 48 | `POST /coaching-habits/{id}/status` | `coaching_habit.status` | Đ/T | · | · | [journal:118,128](../../server/src/routes/v1/__tests__/journal.integration.test.js#L118) |
| 49 | `GET /weekly-checkins/me` | `weekly_checkin.periods` | Đ/T | · | · | [progress:49,120](../../server/src/routes/v1/__tests__/progress.integration.test.js#L49) |
| 50 | `GET /weekly-checkins/{weekStartDateKey}` | `weekly_checkin.read` | Đ/T | · | · | [progress:62,120](../../server/src/routes/v1/__tests__/progress.integration.test.js#L62) |
| 51 | `PUT /weekly-checkins/{weekStartDateKey}` | `weekly_checkin.save` | Đ/T | · | · | [progress:67,126,128](../../server/src/routes/v1/__tests__/progress.integration.test.js#L67) |
| 52 | `POST /weekly-checkins/{weekStartDateKey}/submit` | `weekly_checkin.submit` | Đ/T | · | · | [progress:73,131](../../server/src/routes/v1/__tests__/progress.integration.test.js#L73) |
| 53 | `POST /weekly-checkins/{weekStartDateKey}/corrections` | `weekly_checkin.correct` | Đ/T | · | · | [progress:88,132](../../server/src/routes/v1/__tests__/progress.integration.test.js#L88) |
| 54 | `GET /weekly-checkins/{weekStartDateKey}/revisions` | `weekly_checkin.revisions` | Đ/T | · | · | [progress:93,120](../../server/src/routes/v1/__tests__/progress.integration.test.js#L93) |
| 55 | `GET /progress` | `progress.read` | Đ/T | · | · | [progress:99,120,137](../../server/src/routes/v1/__tests__/progress.integration.test.js#L99) |
| 56 | `GET /body-assessments` | `body_assessment.list` | Đ/T | · | · | [progress:120,133,156](../../server/src/routes/v1/__tests__/progress.integration.test.js#L120) |
| 57 | `GET /workout-plans/me` | `workout_plan.list` | Đ | T | · | [workouts:32,49](../../server/src/routes/v1/__tests__/workouts.integration.test.js#L32) |
| 58 | `GET /workout-plans/{id}` | `workout_plan.detail` | Đ/T | · | · | [workouts:53,57,59](../../server/src/routes/v1/__tests__/workouts.integration.test.js#L53) |
| 59 | `GET /exercises` | `exercise.list` | Đ | · | · | [workouts:69](../../server/src/routes/v1/__tests__/workouts.integration.test.js#L69) |
| 60 | `GET /exercises/{id}` | `exercise.detail` | Đ | · | · | [workouts:75](../../server/src/routes/v1/__tests__/workouts.integration.test.js#L75) |
| 61 | `GET /training-bookings/me` | `training_booking.week` | Đ | · | · | [workouts:89](../../server/src/routes/v1/__tests__/workouts.integration.test.js#L89) |
| 62 | `GET /training-bookings/busy-times` | `training_booking.busy_times` | Đ/T | · | · | [workouts:91,128](../../server/src/routes/v1/__tests__/workouts.integration.test.js#L91) |
| 63 | `POST /training-bookings` | `training_booking.create` | Đ/T | · | · | [workouts:84,127](../../server/src/routes/v1/__tests__/workouts.integration.test.js#L84) |
| 64 | `PUT /training-bookings/{id}` | `training_booking.update` | Đ/T | · | · | [workouts:95,121](../../server/src/routes/v1/__tests__/workouts.integration.test.js#L95) |
| 65 | `DELETE /training-bookings/{id}` | `training_booking.cancel` | Đ/T | · | · | [workouts:100,122](../../server/src/routes/v1/__tests__/workouts.integration.test.js#L100) |
| 66 | `GET /meal-plan-preferences/me` | `meal_plan.settings` | Đ | · | · | [nutritionTools:62](../../server/src/routes/v1/__tests__/nutritionTools.integration.test.js#L62) |
| 67 | `PUT /meal-plan-preferences/me` | `meal_plan.preferences` | Đ | · | · | [nutritionTools:27,67](../../server/src/routes/v1/__tests__/nutritionTools.integration.test.js#L27) |
| 68 | `DELETE /meal-plan-preferences/me` | `meal_plan.clear_preferences` | Đ | · | · | [nutritionTools:72](../../server/src/routes/v1/__tests__/nutritionTools.integration.test.js#L72) |
| 69 | `POST /meal-plan-suggestions` | `meal_plan.suggest` | Đ/T | · | · | [nutritionTools:86,93](../../server/src/routes/v1/__tests__/nutritionTools.integration.test.js#L86) |
| 70 | `GET /saved-meal-plans/{id}` | `saved_meal_plan.detail` | Đ/T | · | · | [nutritionTools:114,117](../../server/src/routes/v1/__tests__/nutritionTools.integration.test.js#L114) |
| 71 | `GET /recipes/filters` | `recipe.public.filters` | Đ | · | · | [nutritionTools:47](../../server/src/routes/v1/__tests__/nutritionTools.integration.test.js#L47) |
| 72 | `GET /recipes/{slug}` | `recipe.public.detail` | Đ/T | · | · | [nutritionTools:53,57](../../server/src/routes/v1/__tests__/nutritionTools.integration.test.js#L53) |
| 73 | `GET /ai-chat-capabilities` | `ai_chat.capabilities` | Đ | · | · | [assistant:62,70](../../server/src/routes/v1/__tests__/assistant.integration.test.js#L62) |
| 74 | `GET /ai-conversations` | `ai_chat.list` | Đ/T | · | · | [assistant:72,95](../../server/src/routes/v1/__tests__/assistant.integration.test.js#L72) |
| 75 | `GET /ai-conversations/{id}` | `ai_chat.detail` | Đ/T | · | · | [assistant:73,96,103](../../server/src/routes/v1/__tests__/assistant.integration.test.js#L73) |
| 76 | `POST /ai-messages` | `ai_chat.send` | Đ/T | T | · | [assistant:80,104,114](../../server/src/routes/v1/__tests__/assistant.integration.test.js#L80) |
| 77 | `POST /ai-conversations/{id}/reports` | `ai_chat.report` | Đ/T | · | · | [assistantReports:23,26,30](../../server/src/routes/v1/__tests__/assistantReports.integration.test.js#L23) |
| 78 | `GET /coach-capabilities` | `coach.capabilities` | Đ | Đ | Đ | [checkins:111,112,114,179](../../server/src/routes/v1/__tests__/checkins.integration.test.js#L111) |
| 79 | `GET /coach-clients` | `coach_client.list` | Đ*/T | Đ/T | T | [coachClientsAccess:52,56,65,72,87](../../server/src/routes/v1/__tests__/coachClientsAccess.integration.test.js#L52) |
| 80 | `GET /coach-clients/{clientId}` | `coach_client.detail` | T | Đ/T | · | [coachClientsAccess:74,80](../../server/src/routes/v1/__tests__/coachClientsAccess.integration.test.js#L74) [coachClients:69](../../server/src/routes/v1/__tests__/coachClients.integration.test.js#L69) |
| 81 | `GET /coach-clients/{clientId}/photos/{photoId}/url` | `coach_client.photo` | · | Đ/T | · | [coachClients:121,127,130](../../server/src/routes/v1/__tests__/coachClients.integration.test.js#L121) |
| 82 | `GET /coach-clients/{clientId}/workout-plans` | `coach_client.workouts` | · | Đ/T | · | [coachClients:145](../../server/src/routes/v1/__tests__/coachClients.integration.test.js#L145) [coachClientsAccess:90](../../server/src/routes/v1/__tests__/coachClientsAccess.integration.test.js#L90) |
| 83 | `GET /coach-clients/{clientId}/workout-plans/{planId}` | `coach_client.workout` | · | Đ/T | · | [coachClients:146,147](../../server/src/routes/v1/__tests__/coachClients.integration.test.js#L146) |
| 84 | `GET /coach-clients/{clientId}/body-assessments` | `coach_client.assessments` | · | Đ/T | · | [coachClients:153](../../server/src/routes/v1/__tests__/coachClients.integration.test.js#L153) [coachClientsAccess:90](../../server/src/routes/v1/__tests__/coachClientsAccess.integration.test.js#L90) |
| 85 | `GET /coach-schedules` | `coach_schedule.list` | · | Đ/T | · | [coachClients:170](../../server/src/routes/v1/__tests__/coachClients.integration.test.js#L170) [coachClientsAccess:59](../../server/src/routes/v1/__tests__/coachClientsAccess.integration.test.js#L59) |
| 86 | `GET /coach-meals` | `coach_meal.list` | Đ*/T | Đ/T | Đ | [coachMeals:105,119,141,262,282](../../server/src/routes/v1/__tests__/coachMeals.integration.test.js#L105) |
| 87 | `GET /coach-meals/{journalId}` | `coach_meal.detail` | Đ*/T | Đ/T | Đ/T | [coachMeals:114,156,177,263,284,286](../../server/src/routes/v1/__tests__/coachMeals.integration.test.js#L114) |
| 88 | `GET /coach-meals/{journalId}/photos/{photoId}/url` | `coach_meal.photo` | · | Đ/T | · | [coachMeals:109,180,202](../../server/src/routes/v1/__tests__/coachMeals.integration.test.js#L109) |
| 89 | `POST /coach-meals/{journalId}/read` | `coach_meal.read` | · | Đ/T | · | [coachMeals:110,181,222](../../server/src/routes/v1/__tests__/coachMeals.integration.test.js#L110) |
| 90 | `GET /coach-meals/{journalId}/comments` | `coach_meal.comments` | · | Đ/T | T | [coachMeals:111,178,249,265](../../server/src/routes/v1/__tests__/coachMeals.integration.test.js#L111) |
| 91 | `POST /coach-meals/{journalId}/comments` | `coach_meal.comment` | · | Đ/T | Đ/T | [coachMeals:112,179,233,266,270](../../server/src/routes/v1/__tests__/coachMeals.integration.test.js#L112) |
| 92 | `GET /orders/checkin-options` | `order.checkin_options` | T | Đ/T | Đ | [checkins:106,107,194,197](../../server/src/routes/v1/__tests__/checkins.integration.test.js#L106) |
| 93 | `GET /check-ins` | `checkin.list` | T | Đ/T | Đ/T | [checkins:106,107,116,216,220](../../server/src/routes/v1/__tests__/checkins.integration.test.js#L106) |
| 94 | `POST /check-ins` | `checkin.create` | Đ*/T | Đ/T | G | [checkins:106,107,181,205,208,277](../../server/src/routes/v1/__tests__/checkins.integration.test.js#L106) |
| 95 | `PUT /check-ins/{id}` | `checkin.update` | T | Đ/T | Đ | [checkins:106,107,210,212,217](../../server/src/routes/v1/__tests__/checkins.integration.test.js#L106) |
| 96 | `DELETE /check-ins/{id}` | `checkin.delete` | T | T | Đ/T | [checkins:106,107,145,211](../../server/src/routes/v1/__tests__/checkins.integration.test.js#L106) [coachReauthentication:91,107](../../server/src/routes/v1/__tests__/coachReauthentication.integration.test.js#L91) |

### Phạm vi cần xác nhận riêng

- **Quyền truy cập và dữ liệu đầu ra.** Bảng trên ghi nhận các trường hợp đã chạy ở Gói 15. Cần xác định tổ hợp áp dụng cho từng luồng trước khi đánh giá độ bao phủ phát hành. Bằng chứng về log giới hạn ở những đầu ra mà test đã kiểm tra.
- **Ảnh.** Bằng chứng về thời hạn URL đến từ hợp đồng và dịch vụ giả. Việc dịch vụ lưu trữ thực tế từ chối liên kết sau hạn chưa được đo.
- **Thiết bị.** Các ca Jest kiểm tra lệnh gọi SecureStore, trạng thái giao diện và hàng đợi SQLite tạm. Việc dọn mọi bộ nhớ đệm và dữ liệu trên thiết bị thật sau đăng xuất chưa được đo.

### Cách chạy và đối chiếu

- Dùng bản sao tạm trên ổ D từ các tệp Git theo dõi, loại tệp môi trường và thư mục riêng, đối chiếu byte với mã gốc. Dùng thư viện đã cài và MongoDB tạm. Đặt npm ở chế độ ngoại tuyến, tắt tự tải MongoDB và tắt tự nạp dotenv của Expo. `npm --prefix packages/contracts run openapi:check` đã biên dịch và đối chiếu đặc tả thành công.
- Chạy `node server/node_modules/vitest/vitest.mjs run --root server` với thư mục `src/routes/v1/__tests__/` cùng 10 tệp sau, tính từ `server/`. Vitest và Jest xuất thêm JSON vào thư mục tạm để đếm ca theo từng tệp.
- Lần đầu chỉ đạt 256/257 ca vì bản sao thiếu `client/src` mà `server/src/routes/__tests__/prefixCoverage.contract.test.js:108` cần để đối chiếu đường dẫn. Đã thêm 804 tệp nguồn web từ cùng commit, đối chiếu từng tệp rồi chạy lại đủ 30 tệp server. Lần sau đạt 257/257 ca với cùng điều kiện kiểm thử.

```text
src/routes/__tests__/csrfCoverage.contract.test.js
src/routes/__tests__/prefixCoverage.contract.test.js
src/routes/__tests__/apiNaming.contract.test.js
src/utils/__tests__/safeLogger.test.js
src/services/__tests__/serviceUsageLedger.test.js
src/services/__tests__/serviceAccessPolicy.test.js
src/controllers/__tests__/aiUsageMeter.integration.test.js
src/controllers/__tests__/aiCredits.integration.test.js
src/services/__tests__/trainerAppSession.test.js
src/services/__tests__/authSessionApp.service.test.js
```

## Phát hiện đã sửa

### 1. Major · Không nộp được bữa đã ghi sau khi nguồn thay đổi

- **Vị trí** `server/src/services/dailyJournalNutrition.service.js:270`, `server/src/services/dailyJournal.service.js:316`.
- **Tái hiện** Gắn thực đơn, ghi 150 g gà đã ăn, gỡ thực đơn rồi nộp dinh dưỡng. Trường hợp thứ hai là ghi Cháo gà từ công thức đang công bố, ngừng công bố công thức rồi nộp.
- **Kết quả trước sửa** Hai ca trả 422 với `MEAL_PLAN_ASSIGNMENT_REQUIRED` và `RECIPE_NOT_AVAILABLE`. Thao tác nộp đã dựng lại bữa theo danh mục tại thời điểm nộp.
- **Đã sửa trong `5383211f`** Dùng bữa đã chuẩn hóa lúc ghi để đồng bộ ảnh và chỉ cập nhật thời điểm nộp trong phần dinh dưỡng. Kiểm tra có bữa đã ăn, khóa ngày và phiên bản vẫn được áp dụng.
- **Kiểm chứng** `server/src/routes/v1/__tests__/meals.integration.test.js:157` và `:179` đối chiếu toàn bộ bữa, 187,5 kcal và tên món. Nhóm 5 tệp tích hợp qua 42 ca.

### 2. Major · Mở lại lịch tập vẫn có thể xác nhận hủy buổi của tuần cũ

- **Vị trí** `mobile/app/index.tsx:80`, `mobile/app/training-schedule.tsx:24`.
- **Tái hiện** Mở lịch từ ngày 02/01/2030, chuyển tuần sau, chọn hủy buổi 09/01 nhưng chưa xác nhận. Về Hôm nay, mở lại từ ngày 16/01 hoặc 02/01.
- **Kết quả trước sửa** Tab ẩn giữ tuần đã duyệt và nút xác nhận hủy buổi cũ vẫn bật. Tuần theo ngày vừa chọn không được mở.
- **Đã sửa trong `6bdb4b09`** Khởi tạo màn lịch theo lần mở và ngày hợp lệ. Trở lại ngày 16/01 mở tuần 14–20/01. Trở lại ngày 02/01 mở tuần 31/12–06/01. Cả hai đều bỏ xác nhận cũ.
- **Kiểm chứng** `mobile/tests/__tests__/trackingRouter.test.tsx:62` có hai ca với tab ẩn. Nhóm lịch, điều hướng và nhật ký qua 20 ca.

### 3. Major · Báo đã lưu số liệu sức khỏe dù mới ghi thói quen

- **Vị trí** `mobile/src/journal/WellnessForm.tsx:69` và `:110`.
- **Tái hiện** Khách tự theo dõi mở ngày mới, nhập giấc ngủ 7,5 giờ, đánh dấu Đã làm cho Đi bộ trước khi lưu sức khỏe.
- **Kết quả trước sửa** Phiên bản ngày tăng sau lần ghi thói quen. App khóa ô giấc ngủ và hiện “Đã lưu” dù lệnh chỉ gửi thói quen. Rời bản nháp lúc đó có thể mất số liệu vừa nhập.
- **Đã sửa trong `2f133ee8`** Dùng dữ liệu sức khỏe đã ghi để xác định trạng thái. Bản sửa khác bản đã lưu sẽ ẩn nhãn. Giữ được giá trị 0 và dùng phiên bản ngày mới nhất khi lưu tiếp.
- **Kiểm chứng** `mobile/tests/__tests__/journal.test.tsx:21` và `:151` kiểm nội dung hai lần ghi, số bước bằng 0 và hủy cập nhật. Nhóm 3 tệp qua 15 ca.

### 4. Major · Nhận bữa ngoại tuyến cho ngày đã quá hạn đồng bộ

- **Vị trí** `mobile/app/meals.tsx:44`, `mobile/src/meals/MealCapture.tsx:83`, `server/src/services/dailyJournalAccess.service.js:28`.
- **Tái hiện** Ngày 26/12 mở lần đầu ngày 18/12 khi mất mạng, hoặc mở ngày 18/12 từ ngày 17/12. Thử thêm bữa. Cũng thử để biểu mẫu ngày 18/12 mở từ tối 25/12 sang 26/12 khi việc tải ngày bị lỗi kết nối.
- **Kết quả trước sửa** Nút thêm hoặc lưu vẫn bật. Bữa cũ hơn bảy ngày không thể gửi thành công, hàng đợi không hỗ trợ đổi ngày. Lệnh nộp phải đợi giải quyết hàng lỗi.
- **Đã sửa trong `d0a3aa15`** Khi truy vấn ngày lỗi kết nối, áp dụng giới hạn hôm nay và bảy ngày trước theo giờ Việt Nam. Nếu hết hạn trong lúc nhập, giữ nội dung để đọc và báo lý do khóa lưu.
- **Kiểm chứng** `mobile/tests/__tests__/meals.test.tsx:70` và `:88` gồm hôm nay, ngày thứ bảy, ngày thứ tám, ngày mai và đổi ngày khi đang mở biểu mẫu. Ở commit này, nhóm 4 tệp qua 41 ca. Hai mốc ngoài khoảng và trường hợp qua đêm đều thất bại trước khi sửa.

### 5. Major · Mất mục tiêu TDEE khi chuyển sang tạo thực đơn

- **Vị trí** `mobile/app/tdee.tsx:36`, `mobile/app/meal-builder.tsx:25`, `mobile/src/auth/AuthGate.tsx:35`.
- **Tái hiện** Từ TDEE, tự nhập đạm 120 g, tinh bột 200 g, chất béo 50 g. Chọn Dùng cho thực đơn khi màn đích phải chờ tải điều kiện ăn lần đầu.
- **Kết quả trước sửa** Ô đạm nhận chuỗi trống thay cho 120. Mục tiêu bị dọn khi chưa có màn quan sát dữ liệu. Khách phải tự nhập lại để tiếp tục.
- **Đã sửa trong `93731201`** Giữ riêng mục tiêu đã chọn trong bộ nhớ phiên cho đến khi đặt lại hoặc kết thúc phiên. Chỉ áp dụng cho khóa mục tiêu của hồ sơ hiện tại.
- **Kiểm chứng** `mobile/tests/__tests__/trackingRouter.test.tsx:17` kiểm cả ba ô, nút gợi ý và lần chọn mới 95 g sau khi đặt lại. Hai tệp điều hướng và dinh dưỡng qua 17 ca.

### 6. Major · Nút xác nhận nộp vẫn bật sau khi ngày đã tải hết hạn

- **Vị trí** `mobile/app/meals.tsx:23`, `mobile/app/meals.tsx:44`.
- **Tái hiện** Tải thành công bữa đã ghi của ngày 18/12 vào ngày 24/12. Giữ màn hình đến ngày 25/12, chọn Nộp dinh dưỡng rồi để hộp xác nhận mở qua nửa đêm.
- **Kết quả trước sửa** Sang ngày 26/12, “Xác nhận nộp” vẫn bật vì ứng dụng dùng lại `canEdit` từ lần tải thành công. Lệnh đã quá hạn có thể vào hàng đợi và bị từ chối khi đồng bộ.
- **Đã sửa trong `97e3e355`** Khi ngày ở Việt Nam đổi trong lúc xem, kiểm tra lại khoảng ghi trước khi cho thêm, sửa hoặc nộp. Bữa đã ghi vẫn hiển thị.
- **Kiểm chứng** `mobile/tests/__tests__/meals.test.tsx:108` đã tái hiện lỗi ở nút xác nhận trước khi sửa. Sau sửa, ngày thứ bảy vẫn thêm và chuẩn bị nộp được. Sang ngày thứ tám cả hai nút đều ẩn và hàng đợi vẫn trống.

## Phát hiện chỉ ghi nhận

Các mục sau có cách tiếp tục hoặc thuộc chênh lệch phạm vi với web. Tất cả đều ở mức minor và chỉ ghi nhận. Hai tình huống tiến trình và phân trang đã được tái hiện thêm bằng Jest với dữ liệu giả. Các mục khác dựa trên đối chiếu mã giao diện.

| Mức | Vị trí | Cách tái hiện và biểu hiện | Trạng thái |
| --- | --- | --- | --- |
| Minor | `mobile/app/progress.tsx:60`, `:66`, `:86`, `client/src/pages/progress/ProgressPage.jsx:62` | Chọn Mức độ thực hiện, 7 ngày, về Hôm nay rồi mở lại Tiến trình. Mục Số đo cơ thể đã chọn nhưng mốc 7 ngày cũ nằm ngoài dãy 30, 90, 180. Chạm 30 ngày để chọn lại. | Ghi nhận |
| Minor | `mobile/src/meals/MealComments.tsx:59`, `mobile/src/api/meals.ts:18`, `server/src/services/coachingCommentRead.service.js:34` | Khách gửi trả lời thứ 21. Danh sách xếp cũ trước, mỗi trang 20 mục. App đưa khách về trang 1 nên phải chuyển trang để thấy câu mới. HLV được chuyển đến trang cuối. | Ghi nhận |
| Minor | `mobile/app/index.tsx:81` và `:116`, `mobile/src/workouts/labels.ts:16` | Xem lịch loại Gym hoặc Boxing trên Hôm nay rồi mở lịch tuần. Hôm nay dùng trực tiếp tên loại, lịch tuần dùng nhãn tiếng Việt. Đây là loại buổi, tên riêng bài tập giữ tiếng Anh. | Ghi nhận |
| Minor | `mobile/src/workouts/WorkoutDetail.tsx:15` | Mở giáo án có số hiệp, số lần và đánh giá. App hiện “sets”, “reps” và chữ viết tắt, thiếu diễn giải tiếng Việt. | Ghi nhận |
| Minor | `mobile/src/meals/MealPlan.tsx:55`, `client/src/pages/today-dashboard/PlannedMealExecution.jsx:41` | Mở thực đơn có hai món trong cùng một bữa. App ghi tên, gam và tổng bữa. Web còn có đạm, tinh bột, chất béo và kcal từng món. | Ghi nhận |
| Minor | `mobile/app/notifications.tsx:72`, `client/src/pages/notifications/NotificationsPage.jsx:71` | Mở hộp thư, chọn một thông báo có đích trên web. App cho đọc, đánh dấu và lọc. Muốn đến nội dung phải mở màn tương ứng hoặc theo thông báo đẩy. DTO hộp thư hiện chỉ cung cấp dữ liệu hiển thị. | Ghi nhận |
| Minor | `mobile/app/meal-plans.tsx:30`, `mobile/app/saved-plan.tsx:40`, `client/src/pages/MealPlan/SavedMealPlans.jsx:236` | Chọn thực đơn đã lưu. App cho xem và mở Bữa ăn. Đổi tên và sửa thực đơn đã lưu thực hiện trên web. | Ghi nhận |
| Minor | `mobile/app/account.tsx:53`, `client/src/pages/account/components/ProfileTab.jsx:75` | Mở hồ sơ khách để đổi tên. Màn tài khoản app trình bày thông tin và thiết bị. Trên web có thao tác sửa hồ sơ. | Ghi nhận |
| Minor | `mobile/app/exercise.tsx:59`, `client/src/pages/ExercisesPage/ExerciseDetailPage.jsx:275` | Mở bài tập có đánh giá cộng đồng. App có hướng dẫn và độ khó, web còn có mục đánh giá. | Ghi nhận |
| Minor | `mobile/app/recipe.tsx:37`, `client/src/pages/RecipeExplorer/RecipeDetail.jsx:430` | Mở công thức đã có đánh giá. App trình bày dinh dưỡng, nguyên liệu, cách làm. Web còn có nhận xét của cộng đồng. | Ghi nhận |

## Ma trận tác động

| Thay đổi | Nơi chịu tác động | Bằng chứng kiểm tra |
| --- | --- | --- |
| Nộp dinh dưỡng | Dịch vụ nhật ký dùng chung web và v1, bữa đã ghi, ảnh đã gắn, báo cáo HLV | `meals.integration`, `dailyJournal.nutrition.integration`, `mealPhotos.integration`, `journal.integration`, `coachMeals.integration` |
| Mở lịch theo ngày | Hôm nay, Tập luyện, tab lịch ẩn, nút đặt, đổi, hủy | `trackingRouter`, `workouts`, `journalNavigation` |
| Trạng thái sức khỏe | Lưu cá nhân, thói quen, phiên bản chung của nhật ký, hủy chỉnh sửa | `journal`, `trackingLayout`, `trackingRouter` |
| Ngày bữa ngoại tuyến và ngày đã tải qua nửa đêm | Chọn ngày, ghi nhanh, trạng thái bản nháp, hàng đợi bữa và ảnh | `meals`, `queue`, `api/meals`, `router` |
| Mục tiêu TDEE | Tính ngoại tuyến, tự nhập, đặt lại và tạo thực đơn trong phiên | `nutrition`, `trackingRouter` |

Các bản sửa dùng API hiện có. Phạm vi thay đổi mã sản phẩm gồm hai dịch vụ nhật ký và năm tệp giao diện mobile. Việc đồng bộ ảnh khi nộp dùng các bữa đã lưu làm đầu vào cho `syncMealPhotos`.

## Đối chiếu từng màn với web

Tên màn ứng với tệp `.tsx` trong `mobile/app`. Cột web dùng đường dẫn tương đối từ `client/src/pages` hoặc ghi rõ thành phần dùng chung. Bảng ghi trạng thái quan sát từ mã và các ca kiểm thử liên quan. Phép thử 360, 390, 420 px dùng kích thước giả lập trong Jest, chưa đo hiển thị trên thiết bị thật.

| Màn và vai trò | Web tham chiếu | Nội dung và trạng thái |
| --- | --- | --- |
| `_layout`, `LoginScreen` · mọi người | `Login.jsx`, điều hướng tài khoản | Google, Apple khi hỗ trợ, chờ đăng nhập, thông báo lỗi, khóa thao tác khi bận. Các tab được dựng theo vai trò. |
| `index` · khách | `today-dashboard/TodayDashboard.jsx`, `TodayDashboardSections.jsx` | Chọn ngày, tiến độ, lịch kế tiếp, đang chờ phân công, chưa có gói và lỗi từng phần. Khách tự theo dõi có nhóm mục riêng. |
| `account` · khách, HLV, quản trị | `account/AccountPage.jsx`, `DevicesTab`, `DeleteAccountSection` | Tên, vai trò, thiết bị, liên kết Apple, đăng xuất, xem trước và xác nhận xóa. Có chờ, rỗng, thử lại, khóa lúc gửi. |
| `notifications` · khách | `notifications/NotificationsPage.jsx`, `EmailNotificationsTab` | Đọc, chưa đọc, đánh dấu, phân trang, tùy chọn, quyền thiết bị. Có danh sách trống, tải lại và báo lỗi lưu. |
| `training` · khách | `MyHistory.jsx` | Gói, buổi còn lại, tổng lượt, lịch sử gần nhất và phân trang. Có trạng thái chưa có gói, chưa tập, chờ và lỗi tải. |
| `training-schedule` · khách | `customer/BookTraining.jsx` | Tuần thứ hai đến chủ nhật, giờ bận, xác nhận đổi hoặc hủy. Khóa thao tác khi mất mạng, chờ hoặc thiếu HLV. Đã sửa mục 2. |
| `workout-plans` · khách | `today-dashboard/TodayDashboardSections.jsx`, `trainer/WorkoutPlan.jsx` | Xem giáo án được giao theo ngày, trạng thái, số bài, phân trang. Có tải, danh sách trống và thử lại. |
| `workout-plan` · khách | `trainer/WorkoutPlanDetail.jsx` ở chế độ xem | Bài, khối lượng, nhịp, đánh giá, ghi chú, trao đổi và hướng dẫn. Có trạng thái buổi trống và đọc lại dữ liệu đã tải khi lỗi mạng. |
| `exercises` · người đăng nhập | `ExercisesPage/ExerciseLibrary.jsx` | Tìm tên, nhóm cơ, dụng cụ, độ khó, kết quả trống và làm mới. Giữ tên bài tiếng Anh. |
| `exercise` · người đăng nhập | `ExercisesPage/ExerciseDetailPage.jsx` | Mô tả, mức kỹ thuật, các bước và video. Có nhãn khi thiếu hướng dẫn và nút mở lại video khi lỗi. |
| `meals` · khách | `today-dashboard/NutritionCard.jsx`, `QuickMealHistory.jsx`, `PlannedMealExecution.jsx` | Gắn, gỡ, ghi nhanh, công thức, ảnh, nộp, tổng và trao đổi. Có trạng thái trống, chờ đồng bộ, thử lại và chỉ xem. Đã sửa mục 1, 4 và 6. |
| `meal-plans` · khách | `MealPlan/SavedMealPlans.jsx` | Danh sách theo tên, mở chi tiết, tạo mới và tính TDEE. Có phân trang, trống, làm mới và báo lỗi kết nối. |
| `saved-plan` · khách | `MealPlan/SavedMealPlans.jsx`, `MealTable.jsx` | Xem mục tiêu, tổng, từng bữa và chuyển sang chọn ngày áp dụng. Có thông báo thực đơn chưa có bữa. |
| `meal-builder` · khách | `MealPlan/MealPlan.jsx`, `CustomMealBuilder.jsx` | Điều kiện ăn, gợi ý, tự chọn, số lượt, xác nhận và lưu. Mất mạng có thông báo, hết lượt vẫn tự chọn được. |
| `tdee` · khách | `TdeeCalculator/TdeeCalculator.jsx`, `ManualMacroForm.jsx` | Tính ngoại tuyến hoặc tự nhập, kiểm tra dữ liệu, đặt lại, chuyển mục tiêu sang thực đơn. Đã sửa mục 5. |
| `recipes` · khách | `RecipeExplorer/RecipeExplorer.jsx` | Tìm kiếm, lọc nhóm và quốc gia, tải bộ lọc, xóa lọc, không có kết quả và thử lại. |
| `recipe` · khách | `RecipeExplorer/RecipeDetail.jsx`, `RecipeNutritionPanel.jsx` | Ảnh, nguyên liệu, dinh dưỡng cả món, hướng dẫn. Có thông báo thiếu dữ liệu từng phần. |
| `journal` · khách | `today-dashboard/WellnessCard.jsx`, `HabitCard.jsx`, `progress/WeeklyCheckinCard.jsx` | Sức khỏe, thói quen, báo cáo tuần, số đo, lịch sử. Có bản nháp, trạng thái khóa, thử lưu lại và cảnh báo xung đột. Đã sửa mục 3. |
| `progress` · khách | `progress/ProgressPage.jsx`, thành phần `BodyAssessmentReport` | Thực hiện, sức khỏe, số đo, đánh giá theo vùng khi được hỗ trợ. Có đồ thị, lịch sử, trạng thái trống và thử lại. |
| `coach` · HLV, quản trị | `admin/Checkin.jsx` | Tìm gói, chọn khách, giờ và nhóm cơ, cảnh báo buổi cuối, xác nhận, thử lại và khóa khi gửi. |
| `coach-history` · HLV, quản trị | `trainer/TrainerCheckinHistory.jsx`, `admin/CheckinHistory.jsx` | Lọc, phân trang, xem chi tiết và thao tác theo vai trò. Phân biệt chưa có buổi với lọc không ra kết quả. |
| `coach-clients` · HLV | `trainer/TrainerClientWorkspace.jsx`, `TrainerClientOverview.jsx` | Lịch dạy, tìm khách, hồ sơ theo ngày, tiến trình, giáo án, thành phần cơ thể. Có danh sách rỗng, khóa khi mất mạng. Phạm vi xem theo đặc tả. |
| `coach-meals` · HLV | `trainer/TrainerClientOverview.jsx` | Lọc theo ngày và khách, mở báo cáo, xem ảnh, nhận xét, đánh dấu đã xem. Có chờ, rỗng, thử lại và trạng thái tạm dừng nhận xét. |
| `meal-scan` · khách khi khả dụng | `MealScan/MealScan.jsx`, `MealScanResult.jsx` | Chọn ảnh, khai báo thành phần, xác nhận, xem kết quả và điều chỉnh. Mô phỏng lỗi kết nối, hết lượt, thử thủ công. |
| `assistant` · khách khi khả dụng | Thành phần `ChatWidget/ChatPanel.jsx`, `ChatComposer.jsx` | Đồng ý, lịch sử, thẻ kết quả, phản hồi từng phần, dừng, báo cáo nội dung. Kiểm bằng dữ liệu giả khi mất mạng và hết lượt. |

**Trạng thái mạng.** `mobile/src/ui/QueryContent.tsx:16` hiển thị lỗi và nút thử lại sau yêu cầu. `mobile/src/ui/Catalog.tsx:23` còn báo đang xem bản đã tải. `mobile/src/ui/Tracking.tsx:53` duy trì biểu mẫu nếu làm mới gián đoạn. Ở các màn chỉ dùng lỗi truy vấn như Tập luyện và Thông báo, cảnh báo mất mạng xuất hiện khi yêu cầu thất bại. Chưa kiểm từng tổ hợp mất mạng trên thiết bị thật.

**Nội dung trả phí.** Đã soát chuỗi hiển thị và liên kết tĩnh trong `mobile/app` và `mobile/src`. Các bước đăng ký ở `mobile/app/index.tsx:31` là mô tả trạng thái. Số dư ở `mobile/src/account/DeleteAccount.tsx:23` nằm trong thông báo quyền lợi khi xóa tài khoản. Hai chỗ mở liên kết ngoài quan sát được là trang quản trị và video bài tập. Chưa thấy nút mua, nạp, gia hạn, nâng cấp hay đường dẫn thanh toán trực tiếp trong mã màn hình đã đọc.

## Kiểm chứng toàn bộ Gói 15 ở lượt đầu

Dùng Node 22.23.1 qua `fnm`. Lệnh chạy ở gốc trừ khi ghi rõ thư mục. Tổng cộng 6.933 ca đạt trong năm bộ contracts, ops, mobile, server và client. Các nhóm kiểm thử nêu ở từng lỗi đã tính trong số này.

| Lệnh | Kết quả |
| --- | --- |
| `npm --prefix packages/contracts run typecheck`, `npm --prefix packages/contracts test` | Đạt, 15 tệp và 77 ca |
| `npm --prefix packages/contracts run check:boundaries`, `npm --prefix packages/contracts run build`, `npm --prefix packages/contracts run openapi:check` | Cả ba đạt |
| `npm run test:ops` | 122/122 |
| Trong `mobile`, `npx jest --clearCache` rồi `npm test` | 35/35 bộ, 295/295 ca, 140,34 giây |
| Trong `mobile`, `npm run typecheck`, `npm run lint` | Cả hai đạt. Expo chạy ngoại tuyến. Gói này dùng các thư viện hiện có |
| `node server/node_modules/vitest/vitest.mjs run --root server` | 444/444 tệp, 5.230/5.230 ca, 1.735,07 giây |
| `node client/node_modules/vitest/vitest.mjs run --root client` | 227/227 tệp, 1.209/1.209 ca, 157,48 giây. Dùng một worker để giới hạn bộ nhớ |
| `node .agents/scripts/validate-agent-system.mjs`, `npm run agents:inventory:check`, `node scripts/check-secrets.mjs` | Đạt, 16 skill, 10 quy tắc, 0 cảnh báo cấu hình. Inventory khớp. Quét bí mật đạt |
| `npm run ui:audit -- --baseline scripts/ui-audit/baseline.json --fail-on-new-high` | 547 tệp web, 247 ghi nhận, 3 khuyến nghị mới so với baseline về giảm chuyển động, 0 lỗi mới chặn. Ba vị trí là `client/src/components/F1/F1DeletedCustomers.jsx:73`, `client/src/components/F1/stageDesign/F1StageDesignDialog.jsx:187` và `client/src/pages/account/components/DevicesTab.jsx:74`. Cả ba nằm ngoài diff Gói 15 |
| `git diff --check`, đối chiếu bản vá kiểm thử với `3107d8a6` | Đạt. Mọi ca bổ sung nằm trong tệp kiểm thử hiện có. Dòng cũ duy nhất bị thay trong diff kiểm thử là dòng import để thêm `pending` |

### Các lần chạy cần giải thích

- Lượt chạy server đầu tại repo tự nạp `.env.development` qua `dotenv` khi các bài kiểm thử nhập mô-đun cấu hình. Đã dừng khi phát hiện. Bằng chứng hoàn tất dùng bản sao tạm chỉ lấy mã được Git theo dõi, loại các tệp môi trường và thư mục riêng, đối chiếu từng tệp nguồn với bản gốc. Vitest chạy trên ổ D với thư viện đã cài và MongoDB tạm.
- Bản sao đầu tiên thiếu hai danh sách theo dõi và một bản chụp của Skill Radar dưới `.agents`. Lượt server đó qua 5.226/5.230 ca. Sau khi bổ sung đúng ba tệp từ repo, nhóm Skill Radar qua 17/17. Kết quả trong bảng lấy từ lần chạy lại toàn bộ. Client cũng chạy trên bản sao mã nguồn tách biệt.
- Lượt mobile đầu với cache trống qua 293/294 ca. Ca đầu của nhật ký vượt 5 giây lúc dựng React Native. Commit `1469053e` đặt ca hồi quy mới lên đầu với thời gian chờ riêng 30 giây theo mẫu `workouts.test.tsx`. Các ca cũ giữ thời gian chờ và điều kiện kiểm chứng ban đầu. Lượt kế tiếp qua 294/294. Sau khi thêm mục 6, lần chạy với cache trống qua 295/295.
- Sandbox chặn một số tiến trình con với `spawn EPERM`. Đã chạy lại các lệnh cần tạo tiến trình con với quyền được duyệt. Lượt Expo lint trong sandbox bị treo sau khi ghi cache. Đã dừng đúng tiến trình đó rồi chạy lại ngoại tuyến thành công. Hai phép thử tạm cho lỗi minor về tiến trình và nhận xét đã được gỡ sau khi xác nhận hành vi.

## Cần chủ dự án quyết

- Chốt cách xử lý biểu mẫu đặt hoặc đổi lịch khi rời màn. Bản sửa ưu tiên ngày được mở và bỏ trạng thái xác nhận cũ. Biểu mẫu đặt hoặc đổi còn dang dở cũng được khởi tạo lại khi quay về.
- Chốt thời gian giữ mục tiêu TDEE. Bản sửa dùng bộ nhớ phiên đến khi đặt lại hoặc kết thúc phiên, phù hợp với đặc tả công cụ dinh dưỡng.
- Chốt phạm vi sau pilot cho chỉnh hồ sơ, đổi tên hoặc sửa thực đơn, đánh giá cộng đồng và mở chi tiết từ hộp thư. Các thao tác này hiện có phạm vi khác trên web.
- Chốt các vai trò cần có kết quả riêng trên từng thao tác, dựa trên bảng 96 dòng ở trên. Chốt thêm phạm vi kiểm chứng log vận hành, thời hạn URL ảnh và dữ liệu trên thiết bị thật trước khi phát hành.

## Bài học

- Nộp bữa bị từ chối sau khi dữ liệu nguồn đổi · Dựng lại bữa tại thời điểm nộp · `server/src/services/dailyJournalNutrition.service.js`.
- Tab ẩn giữ xác nhận cũ và mục tiêu TDEE biến mất trước khi mở màn đích · Hai màn có vòng đời khác nhau · `mobile/app/training-schedule.tsx`, `mobile/app/tdee.tsx`.
- Nút nộp vẫn bật qua nửa đêm · Trạng thái cho phép ghi có thể hết hạn trước lần tải lại tiếp theo · `mobile/app/meals.tsx`.
- Ca đầu của nhật ký quá thời gian khi cache trống · Jest phải biên dịch React Native trong lần dựng đầu tiên · `mobile/tests/__tests__/journal.test.tsx`.
- Bộ server tự nạp tệp cấu hình và bản sao ban đầu thiếu dữ liệu tĩnh · Phụ thuộc khi nhập mô-đun và các đường dẫn từ gốc repo · `server/src/config/env.js`, `server/src/services/skillRadar.service.js`.
- Kiểm tra tiền tố thiếu dữ liệu đối chiếu · Bản sao chạy test server cần cả `client/src` của cùng commit · `server/src/routes/__tests__/prefixCoverage.contract.test.js:108`.
