# Bài học — HTCOACHINGWEB

Sổ bài học rút bằng `/improve`: mỗi bài học ghi chỗ chặn nó (test, script, luật, skill, docs). Bài học đã có mà tái
phát thì nâng chỗ chặn lên bậc cao hơn.

Lần chạy gần nhất: 472f832 · 18/12/2026 (từ 4fa6c88: 48 commit ngày 16–18/12, 10 task ht-bridge, 5 câu hỏi của Codex)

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

## Đã xét, chưa đủ điều kiện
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
