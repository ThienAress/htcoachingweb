const E2E_USER_ID = "000000000000000000000003";

// Dùng cho test không nói về bước xin đồng ý: khách và tài khoản mẫu đã đồng ý từ trước trên trình duyệt này.
export const agreeToAi = (page) =>
  page.addInitScript((accounts) => {
    for (const account of accounts) {
      localStorage.setItem("ht_chat_consent_v1:" + account, "agreed");
    }
  }, ["guest", E2E_USER_ID]);
