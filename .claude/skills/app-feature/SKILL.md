---
name: app-feature
description: Thêm màn mới hoặc đưa một tính năng web xuống app HT Coaching (`mobile/`), từ đọc bản web, vẽ và xin duyệt giao diện, route `/api/v1` có lớp bảo vệ ngang web, tới màn app và staging. Dùng khi thêm hoặc mở rộng tính năng app, thêm route v1 cho app, hoặc rà app còn thiếu gì so với web.
---

# app-feature

Web là bản gốc về hành vi và lớp bảo vệ. App có giao diện riêng và gọi cùng service. Luật trong app ở [mobile/CLAUDE.md](../../../mobile/CLAUDE.md);
danh sách còn thiếu và phần ở lại web ở [app-web-parity](../../../docs/specs/app-web-parity.md).

## 1. Đọc bản web

Lần từ màn web tới route, controller, service, model. Ghi bảng đối chiếu, mỗi thao tác một dòng: vai trò được dùng, dữ liệu đọc và ghi,
trạng thái, giới hạn lượt, nhật ký kiểm toán, câu lỗi. Khu F1 theo [spec của app](../../../docs/specs/app-f1-customers.md) ở chỗ web làm khác.

Xong khi mọi thao tác web của tính năng có trong bảng. Chỉ hỏi chủ dự án điều code không trả lời được.

## 2. Vẽ và xin duyệt

Vẽ lên canvas thiết kế của app (link và cách xếp nằm trong bộ nhớ `design-canvas-layout`): đúng trang Khách hàng hoặc HLV, mỗi việc một hàng, đủ màn
chính, xác nhận, rỗng, lỗi. Tên hàng bắt đầu bằng "Mới, chờ bạn duyệt:".

Xong khi chủ dự án trả lời duyệt. Code giao diện bắt đầu sau câu trả lời đó.

## 3. Hợp đồng và server

Cách nối schema, route và OpenAPI: [contracts-and-mobile-wiring](../../../docs/specs/contracts-and-mobile-wiring.md). Route v1 gọi service web đang dùng. Logic còn
nằm trong controller web thì tách thành service cho hai bên cùng gọi.

| Lớp bảo vệ | Yêu cầu | Bằng chứng |
| --- | --- | --- |
| Quyền | Vai trò, gói và cờ kiểm lại trên từng route | Test tài khoản thiếu quyền nhận 403 |
| Sở hữu | Lọc theo `req.user.id` ngay trong truy vấn; dữ liệu của người khác và ID không tồn tại trả cùng một 404 | Test bằng tài khoản thứ hai |
| Khu HLV | `coachInput` giữ role `trainer` cho cả quản trị viên | Test quản trị viên chỉ thấy khách được giao |
| Giới hạn lượt | Bằng hoặc chặt hơn route web, trả mã `RATE_LIMITED` | `v1Policy.contract.test.js` ghi giới hạn riêng của route |
| Đầu vào | Schema strict, giới hạn độ dài và số như web | Test 400 cho trường lạ và số ngoài khoảng |
| Gửi lại | `clientRequestId` hoặc `revision`: gửi trùng trả bản cũ, lệch bản trả 409 | Test gửi hai lần |
| Nhật ký kiểm toán | Cùng tên hành động với web khi đọc hoặc ghi dữ liệu nhạy cảm | Test có bản ghi nhật ký |
| Đầu ra | Chỉ trường app hiển thị; trường mới cho bản app cũ nằm sau header `X-App-*` | Test contracts |

Xong khi mỗi dòng có test, hoặc ghi "không áp dụng" kèm lý do trong mô tả PR.

## 4. Màn app

Làm theo bảng đã duyệt. Bảng nhập nhiều ô giữ phần đang gõ trong bộ nhớ phiên như `coach/formWork.tsx` và `F1WorkProvider`.

Xong khi mỗi trạng thái ở bước 1 và mỗi màn đã duyệt có test hoặc ảnh chụp.

## 5. Kiểm chứng

Chạy mục Kiểm chứng của `mobile/CLAUDE.md` và test server liên quan. Chụp màn mới ở 320, 390 và 820 px, nền sáng, nền tối, cỡ chữ 1,3×, rồi so từng ảnh với bảng.

Xong khi ảnh khớp bảng. Chỗ phải làm khác thì sửa bảng và nói với chủ dự án.

## 6. Giao

1. Cập nhật spec `docs/specs/app-*.md`, số thao tác trong `contracts-and-mobile-wiring.md` và dòng tương ứng trong `app-web-parity.md`.
2. Mở PR vào nhánh staging. Sau khi merge thì chạy skill `staging-verify`: route mới trả 401 khi không có phiên.
3. Trên canvas bỏ cụm "Mới, chờ bạn duyệt:" khỏi tên hàng.
4. Báo chủ dự án: mở ở đâu trong app, tài khoản nào thấy, phần nào chưa thử trên máy thật.
