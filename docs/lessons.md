# Bài học — HTCOACHINGWEB

Sổ bài học rút bằng `/improve`: mỗi bài học ghi chỗ chặn nó (test, script, luật, skill, docs). Bài học đã có mà tái
phát thì nâng chỗ chặn lên bậc cao hơn.

Lần chạy gần nhất: 4fa6c88 · 16/12/2026 (phạm vi 30 ngày: 63 commit ngày 14–16/12, 11 task ht-bridge, 3 câu hỏi của Codex)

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
- `codex_not_received` (T2) và allowed_paths thiếu sitemap (t-20261214-mc7ual): mỗi loại 1 lần, skill chung đã có cách xử lý.
- Hỏi chủ dự án điều web đã trả lời (quyết định 16/12): 1 lần; đã ghi vào brief GĐ3 và bộ nhớ của Claude.
