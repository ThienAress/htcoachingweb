import { useCallback, useEffect, useState } from "react";

import {
  getChatConsentKey,
  readChatConsent,
  saveChatConsent,
} from "../components/ChatWidget/chatConsent";

// Đồng ý gửi dữ liệu cho AI, tách theo tài khoản trên từng trình duyệt.
export default function useChatConsent(accountId) {
  const key = getChatConsentKey(accountId);
  const [choice, setChoice] = useState(() => ({
    key,
    agreed: readChatConsent(accountId),
  }));
  const agreed = choice.key === key ? choice.agreed : readChatConsent(accountId);

  // Rút hoặc đồng ý ở thẻ khác thì thẻ này theo ngay.
  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key !== null && event.key !== key) return;
      setChoice({ key, agreed: readChatConsent(accountId) });
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [accountId, key]);

  const setAgreed = useCallback(
    (next) => {
      saveChatConsent(accountId, next);
      setChoice({ key, agreed: next });
    },
    [accountId, key],
  );

  return [agreed, setAgreed];
}
