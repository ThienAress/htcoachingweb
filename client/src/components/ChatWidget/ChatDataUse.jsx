// Đổi dữ liệu hoặc công ty nhận thì sửa cùng lúc trang Quyền riêng tư và số phiên bản trong chatConsent.js.
const PRIVACY_PATH = "/quyen-rieng-tu/";

export default function ChatDataUse({ guest = false }) {
  const receivers = (
    <strong className="font-semibold text-gray-900 dark:text-white">
      DeepSeek và Google Gemini
    </strong>
  );
  return guest ? (
    <p>Để trả lời, HT Coaching gửi câu hỏi của bạn cho {receivers}.</p>
  ) : (
    <p>
      Để trả lời, HT Coaching gửi tin nhắn, ảnh đính kèm và dữ liệu tập luyện liên quan của bạn cho{" "}
      {receivers}. Khi bật tìm kiếm thông minh, câu hỏi đã lọc được gửi thêm tới Brave Search.
    </p>
  );
}

// Mở thẻ mới để không mất câu hỏi đang chờ và cuộc trò chuyện đang xem.
export function ChatPrivacyLink() {
  return (
    <a
      href={PRIVACY_PATH}
      target="_blank"
      rel="noopener noreferrer"
      className="relative inline-flex min-h-11 items-center self-start rounded-lg font-semibold text-emerald-700 underline decoration-1 underline-offset-4 hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:text-emerald-300 dark:hover:text-emerald-200"
    >
      Đọc Quyền riêng tư
      <span className="sr-only"> (mở thẻ mới)</span>
    </a>
  );
}
