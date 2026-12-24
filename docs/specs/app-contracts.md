# Hợp đồng trên app: HLV soạn và gửi, khách đọc, ký và tải

Chủ dự án yêu cầu ngày 24/12/2026: HLV soạn hợp đồng rồi gửi cho khách ngay trong app. App gọi cùng service với web
(`contract.service.js`), nên hợp đồng soạn ở nơi này mở, ký và tải được ở nơi kia. Trang hợp đồng trên web giữ nguyên.

## Ai dùng được

- HLV: tài khoản có quyền `clientsEnabled`. Quản trị viên vào như một HLV nên chỉ thấy hợp đồng của chính tài khoản đó.
- Khách: chỉ thấy hợp đồng HLV đã gửi cho mình. Bản nháp, kể cả bản nháp đã hủy, là việc riêng của HLV.
- Mã của người khác và mã không tồn tại đều trả cùng một lỗi 404.

## Đường dẫn `/api/v1`

| Đường dẫn | Đầu vào | Kết quả |
| --- | --- | --- |
| GET `/coach-contracts` | Phiên | Bản nháp, đang chờ ký, đã ký và 100 hợp đồng đã đóng gần nhất, không kèm liên hệ hay chữ ký |
| GET `/coach-contracts/available-packages` | Phiên | Gói đã kích hoạt mà chưa có hợp đồng, kèm `hasAccount` |
| POST `/coach-contracts` | `coachContractRequest` | Bản nháp, mới 201, gửi lặp 200 |
| GET, PUT `/coach-contracts/:id` | `coachContractEditRequest` khi PUT | `coachContractResponse`, `missing` cho biết phần còn thiếu |
| POST `/coach-contracts/:id/send` | `expectedRevision` | Khóa nội dung, gửi thư và thông báo cho khách |
| POST `/coach-contracts/:id/cancel` | Mã hợp đồng | Hợp đồng đã hủy |
| GET `/coach-contracts/:id/pdf` | Mã hợp đồng | Tệp PDF dạng base64, tải lại được nhiều lần |
| GET `/me/contracts`, `/me/contracts/:id` | Phiên | Hợp đồng đã gửi cho khách |
| POST `/me/contracts/:id/view` | Mã hợp đồng | Đánh dấu khách đã đọc hết |
| POST `/me/contracts/:id/sign` | `contractSignRequest` | Hợp đồng đã ký, máy chủ dựng bản PDF |
| POST `/me/contracts/:id/download` | Mã hợp đồng | Tệp PDF, mỗi hợp đồng một lần |

## Quy tắc

- Hợp đồng gồm bốn phần: thông tin hai bên, gói và giá, nội quy, chữ ký HLV. Đủ cả bốn mới gửi được. Máy chủ kiểm bằng đúng schema của form.
- Hợp đồng mới lấy sẵn tên, liên hệ, số buổi từ gói; năm sinh và địa chỉ HLV lấy từ hợp đồng gần nhất; nội quy theo mẫu của web.
- Mỗi lần lưu hoặc gửi kèm `revision` đã đọc. Hợp đồng vừa đổi ở nơi khác thì trả 409 `CONTRACT_REVISION_CONFLICT`: app giữ phần đang nhập,
  chỉ cho mở bản mới, không ghi đè. Gửi lại đúng nội dung đã lưu thì trả kết quả cũ.
- Khách cần ký trong 7 ngày kể từ lúc tạo hợp đồng, cùng mốc với việc tự đóng hằng ngày của web.
- Khách phải đọc tới cuối, tích đồng ý và ký tay mới gửi được. Khách chỉ ký tay, không chọn ảnh. HLV được chọn ảnh chữ ký, giống web.
- Chữ ký là ảnh PNG hoặc JPEG tối đa 512 KB. App tự vẽ và nén PNG (`mobile/src/contracts/png.ts`), không gửi gì ra ngoài ngoài máy chủ của mình.
- Mất trả lời lúc ký: app tải lại hợp đồng trước khi báo lỗi. Đang hoàn tất thì chỉ có nút "Kiểm tra lại", không ký thêm lần nữa.
- Lượt tải của khách chỉ tính khi máy chủ đọc xong tệp và trả lại nếu mạng đứt giữa chừng. App giữ tệp vừa nhận tới khi đóng màn.
- Giới hạn ghi 60 lần mỗi giờ cho một tài khoản (`contractMutationLimiter`), cộng các giới hạn chung của v1.
- App chỉ hiện số tiền ghi trong hợp đồng. Không có nút hay liên kết thanh toán ([ADR 0004](../architecture/adr/0004-mobile-app-with-react-native-and-expo.md)).

## Trên app

- HLV: Khách của tôi, "Hợp đồng". Bốn nhóm Bản nháp, Chờ khách ký, Đã ký, Đã đóng. "Soạn mới" chọn một gói đã kích hoạt. Gói chưa gắn tài khoản khách thì
  hiện lý do, không bấm được. Hợp đồng hết hạn hoặc đã hủy có "Soạn lại hợp đồng".
- Khách: thẻ "Hợp đồng chờ bạn ký" ở Hôm nay và Gói của tôi, mục "Hợp đồng" trong Gói của tôi. Bấm thông báo đẩy mở thẳng hợp đồng
  (`/contracts?id=`), đường dẫn lạ thì về màn thông báo.
- Khóa máy hoặc mất mạng giữ nguyên phần HLV đang nhập và nét ký, chỉ khóa nút gửi. Thoát khi có thay đổi thì hỏi lại.
- Nội dung hợp đồng, liên hệ và chữ ký chỉ nằm trong bộ nhớ. Tệp PDF tạm bị xóa sau khi đóng bảng chia sẻ.

## Kiểm thử

`contracts.integration.test.js` (quyền, quyền sở hữu, thiếu phần, sửa đồng thời, gửi lặp, ký, tải một lần),
`packages/contracts/tests/trainingContracts.test.ts`, `mobile/tests/__tests__/coachContracts.test.tsx`, `clientContracts.test.tsx`
và `contractSignature.test.ts` (giải nén ảnh PNG bằng zlib của Node).
