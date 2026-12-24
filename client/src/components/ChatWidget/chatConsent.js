// Đổi lời giải thích về dữ liệu gửi cho AI thì tăng số phiên bản để hỏi lại từ đầu.
// Chỉ lưu lựa chọn đồng ý, tách theo tài khoản; không lưu tin nhắn hay dữ liệu sức khỏe.
const CHAT_CONSENT_PREFIX = "ht_chat_consent_v1:";
const AGREED = "agreed";

const resolveStorage = (storage) => storage ?? globalThis.localStorage;

export const getChatConsentKey = (accountId) =>
  `${CHAT_CONSENT_PREFIX}${accountId || "guest"}`;

// Không đọc được bộ nhớ trình duyệt thì coi như chưa đồng ý và hỏi lại.
export const readChatConsent = (accountId, storage) => {
  try {
    return resolveStorage(storage)?.getItem(getChatConsentKey(accountId)) === AGREED;
  } catch {
    return false;
  }
};

export const saveChatConsent = (accountId, agreed, storage) => {
  try {
    const target = resolveStorage(storage);
    if (agreed) target?.setItem(getChatConsentKey(accountId), AGREED);
    else target?.removeItem(getChatConsentKey(accountId));
  } catch {
    // Không ghi được thì lựa chọn chỉ có hiệu lực tới khi tải lại trang.
  }
};
