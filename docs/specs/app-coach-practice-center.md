# App: Trung tâm thực hành của HLV

HLV gửi thử cho chính mình những email mà khách sẽ nhận, như Trung tâm thực hành trên web. Mở từ Tài khoản → Thực hành.

| API v1 (Bearer) | Việc |
|---|---|
| GET /practice-center | Email nhận, ba lựa chọn kèm số lượt và hạn mức còn lại |
| POST /practice-center/messages | Gửi `{ scenario, requestId }`. `scenario` là `order`, `checkin` hoặc `journey` |

## Quy tắc

- Dùng chung `practiceCenter.service.js`, hạn mức và bộ giới hạn tần suất với web. Gửi ở đâu cũng trừ chung một hạn mức.
- Cần `APP_COACH_CLIENTS_ENABLED` như các mục HLV khác trên app và gói HLV còn hiệu lực. Quản trị viên vào được, dùng hạn mức riêng như trên web.
- Người nhận luôn là email đăng nhập. Yêu cầu có thêm trường, kể cả địa chỉ nhận, trả 400.
- Không tạo gói tập, check-in hay hợp đồng. Tiêu đề email có nhãn [MÔ PHỎNG].
- `requestId` giữ nguyên tới khi gửi xong, nên gửi lại chỉ bù email còn thiếu và không trừ lượt hai lần. App đổi mã khi
  nhận `PRACTICE_REFUND_UNCONFIRMED` hoặc `PRACTICE_REQUEST_ID_CONFLICT`.
- Dịch vụ email lỗi thì v1 trả 503 kèm mã (web trả 502 kèm trạng thái từng email). Không có chi tiết của dịch vụ email trong lỗi.

## Kiểm chứng

`practiceCenter.integration.test.js` trong `routes/v1/__tests__` và `mobile/tests/__tests__/practiceCenter.test.tsx`.
Test thay hàm gửi thư bằng hàm giả, chưa gửi email thật từ app.
