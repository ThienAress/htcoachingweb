# Bài học — HTCOACHINGWEB

Sổ bài học rút bằng `/improve`: mỗi bài học ghi chỗ chặn nó (test, script, luật, skill, docs). Bài học đã có mà tái
phát thì nâng chỗ chặn lên bậc cao hơn.

Lần chạy gần nhất: af957b50 · 24/12/2026 (từ 472f832: 182 commit ngày 18–24/12, 11 lần CI đỏ, 12 task ht-bridge)

## Test app bấm nút khi màn còn đang tải lại
Triệu chứng: 9 trong 11 lần CI đỏ của nhánh app và `staging` ngày 22–24/12 là do test app. Một ca trong
`coachPlanReview.test.tsx` đỏ 5 lần, trong đó 4 lần trên `staging`.
Gốc rễ: 36 file test tự chép một hàm bấm nút không chờ nút mở khóa. Màn mở lại hiện dữ liệu cũ ngay và khóa nút tới khi tải xong; CI chậm hơn nên test
bấm trúng lúc khóa và không có gì xảy ra. Bốn ca còn lại đọc kết quả ngay sau thao tác thay vì chờ.
Bằng chứng: run 51500589761, 51504585503, 51508640169, 51510495206, 51517712562; sửa từng ca ở 5096c063, 7c36b1ef, 0c7aeb3a, 3d5306ea.
Chặn bằng: test — `mobile/tests/tap.ts` (`tap` chờ nút mở khóa, `tapLocked` cho nút cố ý khóa), 36 file dùng chung; luật — `mobile/CLAUDE.md` (Kiểm chứng).

## Route app thiếu lớp bảo vệ mà web đã có
Triệu chứng: sửa giới hạn lượt của `/api/v1` bốn lần: thiếu mã lỗi, dùng nhầm một bộ đếm cho cả đọc và ghi, sai mã khi đặt mục tiêu, tạo phân tích F1
không có giới hạn 20 lượt mỗi giờ như web.
Gốc rễ: route v1 viết mới chỉ kế thừa giới hạn chung. Không có bước đặt route web và route app cạnh nhau để so từng lớp.
Bằng chứng: 0ebc314d, e49aa3ef, b0cffee7, PR #438.
Chặn bằng: test — `v1RateLimit.contract.test.js` (mọi giới hạn trả mã), `v1Policy.contract.test.js` (giới hạn riêng của route F1); skill — `app-feature` bước 3
(bảng lớp bảo vệ kèm bằng chứng).

## Chạm hai lần liền nhau gửi hai yêu cầu
Triệu chứng: hai lần chạm sát nhau gửi hai email thực hành; nút xác nhận đổi lịch vẫn sáng sau khi đã gửi.
Gốc rễ: nút khóa theo `isPending`, giá trị này chỉ đổi ở lần vẽ sau. Lần chạm thứ hai tới trước đó, và mỗi lần sinh một mã yêu cầu mới nên server không gộp được.
Bằng chứng: 19dc9bad, a3ec85e2.
Chặn bằng: test — ca bấm hai lần trong một `act` ở `practiceCenter.test.tsx`; luật — `mobile/CLAUDE.md` (khóa bằng `useRef`).

## Màu đúng ở nền sáng, chìm ở nền tối
Triệu chứng: chữ cam trên nền nhạt không đủ tương phản, nút và ảnh chữ trên thẻ đen trùng màu thẻ ở nền tối. Sửa ở bốn commit khác nhau.
Gốc rễ: `c.ink3` có cùng giá trị ở hai bảng màu, còn `c.panel` ở nền tối lại đúng bằng giá trị đó. Màu được chọn theo một nền rồi dùng cho cả hai.
Bằng chứng: 0fb774ee, 24c0618c, d4b9399b, 624c7817.
Chặn bằng: test — `mobile/tests/__tests__/darkTheme.test.tsx` (cặp màu tương phản 4,5, nút trên thẻ đen); luật — `mobile/CLAUDE.md`; skill — `app-feature` bước 5.

## Khóa máy làm mất phần đang nhập
Triệu chứng: HLV đang đặt buổi, đặt mục tiêu, giao thói quen hoặc sửa bài mà khóa máy hoặc sang app khác thì mất hết.
Gốc rễ: màn Khách tự đóng khi app xuống nền để không lộ dữ liệu sức khỏe, còn phần đang nhập nằm trong chính màn đó.
Bằng chứng: c3fcb130 (năm bảng nhập), 6d691fdc (chiều ngược lại: mất quyền thì phải bỏ phần đang nhập).
Chặn bằng: test — ca khóa máy trong `coachGoals`, `coachLessons`, `coachOnline`, `coachPlans`; luật — `mobile/CLAUDE.md`.

## Quy ước chủ dự án phải nhắc lại
Triệu chứng: chủ dự án phải nhắc nhiều lần: vẽ và duyệt trước khi code giao diện, xem web trước khi hỏi, HLV không chữa bệnh, bật Auto-fix cho mọi PR.
Gốc rễ: quy ước nằm trong bộ nhớ của Claude và trong hội thoại, phiên hoặc agent khác không thấy.
Bằng chứng: 8a982fe7 và phiên làm việc 23–24/12/2026.
Chặn bằng: skill — `.claude/skills/app-feature/SKILL.md`; luật — `mobile/CLAUDE.md`. Auto-fix là thói quen của Claude, giữ trong bộ nhớ.

## Render thiếu bản build của gói contracts
Triệu chứng: API production ngừng hoạt động từ đêm 18/12 đến 22/12/2026. Giám sát ghi nhận lần chạy tốt cuối
lúc 21:04 ngày 18/12 giờ Việt Nam. Chủ dự án không check-in được. Ngày 22/12 staging vẫn trả HTTP 200 sau
khoảng 38 giây khởi động lại vì ngủ đông, do còn chạy bản 14/12 chưa nhập gói contracts.
Gốc rễ: PR #385 thêm import từ `@htcoaching/contracts` trỏ tới `dist/index.js`. CI kiểm tra khởi động qua Docker
đã build gói này. Render chạy thẳng `node server.js` sau `npm ci`, bỏ qua `prestart` nên thiếu tệp đã biên dịch.
Bằng chứng: ở `e0f581b2`, chạy `npm ci` trong `server` trên bản sao sạch với `NODE_ENV=production` rồi
`node src/routes/v1/index.js` báo `ERR_MODULE_NOT_FOUND` cho `@htcoaching/contracts/dist/index.js`.
Chặn bằng: CI — bước `Verify native Render build` của job `server` trong `.github/workflows/ci.yml` chạy trên
bản sao sạch. Test — `scripts/native-server-build.test.mjs` trong `test:ops`. Vận hành theo
[runbook Render](./operations/runbooks/render-native-runtime.md).

## PR song song và xếp chồng kẹt merge
Triệu chứng: chủ dự án không merge được #381 và #382 vì conflict; Claude phải merge `main` vào nhánh 6 lần; #382 phải
đóng vì #383 xếp chồng lên nó được merge trước; Codex hỏi `needs_human` xin merge nhánh nền 2 lần; bridge chặn duyệt
task bước 3 vì `base_ref` có trước PR nền, nên 8 file client của #383 bị tính là ngoài phạm vi.
Gốc rễ: `.agents/reference/project-inventory.json` lưu số đếm test/model, nên mọi PR thêm test sửa cùng các dòng. Claude
giao task kế tiếp khi PR trước chưa merge (song song hoặc xếp chồng), còn chủ dự án merge theo thứ tự tuỳ ý. Luật cũ
(`.claude/rules/testing.md:39`) chỉ dạy cách gỡ conflict, không có bước chủ động cập nhật các PR còn lại.
Bằng chứng: 9f12241, fdf9bb5, a38dbeb, 27611e0, 82d73e6, eb8031d (merge `main` vào nhánh); b6071a2, 171b544 (merge
nền); #382 đóng 18/12; task t-20261217-hmmqf2, t-20261217-y6i3zg (câu hỏi merge nền, y6i3zg huỷ vì chặn phạm vi).
Chặn bằng: luật — `CLAUDE.md` (Cách làm việc: sau mỗi lần user báo merge, đưa mọi PR mở về `main`; báo thứ tự merge
PR xếp chồng). Chờ chủ dự án quyết: bỏ số đếm khỏi file inventory được commit để hết conflict từ gốc. Đề xuất tầng
chung: skill `ht-bridge-dispatch` ghi cách xử lý task xếp chồng (hỏi merge nền ngay, `allowed_paths` gồm file PR nền).

## Plan đặt allowed_paths hẹp theo danh sách file
Triệu chứng: task dừng giữa chừng vì cần sửa một file ngoài `allowed_paths`; phải huỷ, tạo task nối tiếp và
cherry-pick commit đã có.
Gốc rễ: `allowed_paths` liệt kê từng file dự đoán trước, trong khi metric, fixture và test của module lân cận
thường phải sửa theo. Bridge không nới `allowed_paths` khi task đang chạy.
Bằng chứng: t-20261214-mc7ual (thiếu sitemap), t-20261217-cyafih (thiếu `metrics.js` và test phase0, nối tiếp bằng
t-20261217-h2ky7t).
Chặn bằng: luật — skill chung `ht-bridge-dispatch` và bộ nhớ Claude `codex-task-sizing` (đặt theo thư mục module như
`server/src/**`). Từ t-20261217-hmmqf2 không tái phát.

## Trạng thái một bản ghi lệch giữa các màn
Triệu chứng: cùng một bữa ăn hiện khác nhau ở Hôm nay (A03) và Bữa ăn (A07): bữa trong hàng chờ khi mất mạng, bữa HLV đã
nhận xét vẫn ghi "Đã gửi"; bản sửa check-in chờ mạng không có nhãn ở H04/H05.
Gốc rễ: mỗi màn tự dựng trạng thái từ nguồn tiện tay (cờ mạng, giá trị gán cứng) thay vì một hàm tính từ dữ liệu gốc
(hàng chờ, bản đã gửi, nhận xét). Test chỉ thêm theo từng lỗi, nên trạng thái mới không có ca so chéo màn.
Bằng chứng: dc558f8 (task t-20261215-sx4kfx, review vòng 1); eee2197 (t-20261216-ppvodl, review vòng 1: `recentMeals()`
trong `prototypes/app-gd3/src/ui/common.js` sửa lần hai); b2fe521 (t-20261216-e6i355, D10–D11). `src/ui/common.js` có
mặt trong 5 commit sửa lỗi.
Chặn bằng: luật — `.claude/rules/app-prototype.md`; test — `prototypes/app-gd3/tests/one-record.spec.mjs` (T8, task t-20261216-kxus2z).

## Điều hướng lùi và xử lý nền phá luồng đang mở
Triệu chứng: bắt buộc cập nhật chặn thông báo mở từ màn khóa; có mạng lại thì sheet H02 đang điền bị thay; Back sau khi
gửi mở lại sheet đã xong; mũi tên Quay lại để lại mục lịch sử trùng, và một test cũ dựa vào mục trùng đó.
Gốc rễ: chưa có quy ước điều hướng. Mỗi màn tự chọn thêm mục hay thay mục, xử lý nền gọi `go()` mà không xét màn đang
mở; test cũ khóa cả lịch sử vô tình nên sửa đúng hành vi cũng làm test đỏ.
Bằng chứng: 7344a20 (t-20261216-bfbf32, review vòng 1); d9b9722 (t-20261216-ca63si, review vòng 1); 0bae20c và 200b48f
(t-20261216-e6i355: BLOCKED 1 giờ vì ca F-C2 ở `tests/routes.spec.mjs:173`, chờ chủ dự án duyệt đổi kỳ vọng).
Chặn bằng: test — `prototypes/app-gd3/tests/back-navigation.spec.mjs`, `coach-reconnect.spec.mjs`,
`account.spec.mjs:209` (đã có); luật — `.claude/rules/app-prototype.md` (ca Back/Forward cho luồng mới; xin duyệt đổi
kỳ vọng test cũ trước khi giao).

## Plan và prototype lệch bảng thiết kế
Triệu chứng: prototype lệch bảng, có chỗ theo plan ghi sai (sheet H02 có nút X, thẻ W01 hiện nhận xét, ghi chú ở dòng
H04 đang chờ), có chỗ Codex tự chọn (biểu tượng thùng rác thay khiên ở H05); prototype có trạng thái bảng chưa vẽ (W02
chỉ đọc, chip "Chờ mạng" ở H04/H05); A08 bản Android và Chữ 200% ẩn "Phóng to" mà bảng có.
Gốc rễ: Codex đọc được file bảng nhưng plan là lệnh, nên khi plan và bảng khác nhau Codex theo plan; Claude tả giao diện
theo trí nhớ thay vì trích bảng; test chỉ kiểm chữ (`texts` trong `routes.json`) nên nút và biểu tượng thừa, thiếu
không bị máy bắt; chưa có bước vẽ bảng ngay sau task thêm trạng thái.
Bằng chứng: d9b9722 (t-20261216-ca63si vòng 1, biểu tượng); 200b48f (t-20261216-e6i355 R2–R5, plan ghi sai); canvas bản
1797432013-ca7a (vẽ bù sau T7). Cùng gốc ở backend: câu hỏi của t-20261214-cdwiv7 (plan ghi sai dạng lỗi của validator ID).
Chặn bằng: luật — `.claude/rules/app-prototype.md` (trích board và cột, vẽ bảng ngay sau merge); test —
`prototypes/app-gd3/tests/board.spec.mjs` so tên nút và dấu vân icon của mọi route với `routes.json`, ngoại lệ có lý do ở
`prototypes/app-gd3/data/board-exceptions.json` (T8, task t-20261216-kxus2z).

## Plan bắt buộc sub agent khi model không có công cụ
Triệu chứng: Codex dừng hỏi vì plan đòi 2 worker mà phiên không có `spawn_agent`.
Gốc rễ: plan ghi "phải gọi sub agent" trong khi model của Codex không được cấp công cụ đó.
Bằng chứng: câu hỏi needs_human của t-20261214-cdwiv7 và t-20261214-vnpqb3.
Chặn bằng: luật — skill chung ht-bridge-dispatch (từ 14/12 chỉ cho phép, không bắt buộc sub agent); T1–T7 không tái phát.

## Câu hỏi qua ht-bridge hết hạn sau 30 phút
Triệu chứng: task `t-20261218-lojs2n` bị BLOCKED khi chủ dự án trả lời câu `4ea4cebd` về chỗ đặt route web
xem ảnh sau 31 phút.
Gốc rễ: tiền tố web mới cần chỗ mount trong `server/server.js`, ngoài `allowed_paths` của plan. Câu hỏi
trên ht-bridge chỉ có hiệu lực 30 phút.
Bằng chứng: PR #387 (`512d3b8`, task `t-20261218-lojs2n`) và phần ảnh bữa ăn trong `d8d9493`. Mã câu hỏi,
thời điểm trả lời và trạng thái BLOCKED theo báo cáo của Claude ngày 18/12.
Chặn bằng: khi giao route web mới, ghi sẵn chỗ mount hoặc thêm `server/server.js` vào `allowed_paths`.
Trong skill `ht-bridge-dispatch` của Claude, luyện theo dõi và trả lời câu hỏi trong 30 phút.

## Kiểm tra secrets của ht-bridge bỏ sót test vận hành trên CI
Triệu chứng: PR #385 chỉ lộ lỗi đếm lượt gọi action ở `scripts/release-workflows.test.mjs` khi chạy CI.
Gốc rễ: job `secrets` trong CI chạy cả `npm run test:ops`. Check `secrets` của ht-bridge chỉ chạy
`node scripts/check-secrets.mjs`, nên bỏ sót hai job mới của contracts và mobile.
Bằng chứng: PR #385 (`9bbaa9e`), commit `084f235` cập nhật số lượt gọi action từ 88 lên 92 và số bước
`setup-node` từ 24 lên 26. Phạm vi check của ht-bridge theo báo cáo của Claude ngày 18/12.
Chặn bằng: mọi plan chạm `scripts/`, workflow hoặc `package.json` phải ghi `npm run test:ops` vào
`test_strategy`. Claude tự chạy lại lệnh này khi review.

## Test Expo Router vượt thời gian chờ khi cache Jest lạnh
Triệu chứng: test mobile mở các tab chạy được với cache sẵn có nhưng vượt thời gian chờ mặc định trên CI.
Gốc rễ: lần chạy đầu cần gần 60 giây để biên dịch Expo Router và các màn được nạp trong test.
Bằng chứng: commit `195950e` đặt thời gian chờ riêng 120 giây trong `mobile/tests/__tests__/router.test.tsx`.
Chặn bằng: plan mobile yêu cầu chạy `npx jest --clearCache` trước `npm test` trong `mobile/` và đặt thời gian
chờ riêng cho test render router nặng.

## Đã xét, chưa đủ điều kiện
- Đổi dấu hàng loạt "huỷ" thành "hủy" làm hỏng "Khuỷu tay" (0a7af018, sửa trước khi merge): 1 lần. Khi thay chữ hàng loạt, soát lại mọi từ chứa cụm đó.
- Bộ đếm dung lượng nhầm mã băm chứa "F1" với trang F1 (88f4ea9e): 1 lần, script đã sửa.
- Menu dưới và icon hiện sai chỉ trên iPhone (b8d7c6c6, 43087acf): hai gốc rễ khác nhau; luật flexGrow đã có, icon có ca trong glassMenu.test.tsx.
- Codex dừng vì heartbeat hoặc câu hỏi hết hạn (t-20261218-iwty2y, t-20261222-ficuay): đã có bài "Câu hỏi qua ht-bridge hết hạn".
- Đồng hồ giả dùng chung làm màn khóa hiện giờ chụp thay giờ nhận xét (T2 vòng 1): 1 lần.
- `at()` chờ 5 s hụt bước tự chuyển (T3 vòng 1): 1 lần; `prototypes/app-gd3/tests/mobile.mjs` đã nâng lên 10 s.
- `codex_not_received` (T2): 1 lần, skill chung đã có cách xử lý.
- Bridge khoá task vì bộ test server chạy hơn 20 phút không heartbeat (t-20261217-qh53ix, WIP 0ef229c): 1 lần; từ đó
  plan ghi "gửi heartbeat ≤ 10 phút khi chạy bộ test server", 3 task sau không tái phát.
- Codex hiểu cổng CSRF là công cụ dò lỗ hổng và dừng (t-20261217-jgrb7t): 1 lần; giao lại với bối cảnh rõ.
- Cổng CSRF nhận diện upload theo tên hàm, sót wrapper multer (t-20261217-qh53ix vòng 1): 1 lần.
- Quét secret báo nhầm dữ liệu giả trong test (t-20261217-y6i3zg): 1 lần trong kỳ; `.claude/rules/windows-environment.md`
  đã có hướng kiểm.
- Hỏi chủ dự án điều web đã trả lời (quyết định 16/12): 1 lần; đã ghi vào brief GĐ3 và bộ nhớ của Claude.
