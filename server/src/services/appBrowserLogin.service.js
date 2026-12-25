import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const lifetimeMs = 60_000;
const maxPending = 200;
// Staging chạy một tiến trình. Khởi động lại thì mã đang chờ mất và người dùng bấm đăng nhập lại.
const pending = new Map();
const sha256 = value => createHash("sha256").update(value).digest();

const invalidCode = () => Object.assign(new Error("Lượt đăng nhập đã hết hạn. Vui lòng đăng nhập lại."), {
  status: 401, code: "LOGIN_CODE_INVALID", expose: true,
});

export const issueBrowserCode = (userId, challenge, now = Date.now()) => {
  for (const [key, entry] of pending) if (entry.expiresAt <= now) pending.delete(key);
  if (pending.size >= maxPending) pending.delete(pending.keys().next().value);
  const code = randomBytes(32).toString("base64url");
  pending.set(sha256(code).toString("hex"), { userId: String(userId), challenge, expiresAt: now + lifetimeMs });
  return code;
};

/** Mã bị xoá ngay lần đổi đầu tiên, kể cả khi chuỗi đối chiếu sai. */
export const redeemBrowserCode = (code, codeVerifier, now = Date.now()) => {
  const key = sha256(code).toString("hex");
  const entry = pending.get(key);
  pending.delete(key);
  if (!entry || entry.expiresAt <= now) throw invalidCode();
  const expected = Buffer.from(entry.challenge, "base64url");
  const actual = sha256(codeVerifier);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) throw invalidCode();
  return entry.userId;
};

const page = (url, { title, text }) => `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${url}"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#111;color:#fff;font:17px/1.5 system-ui,sans-serif}
main{max-width:340px;padding:24px;text-align:center}h1{font-size:26px;line-height:1.3;margin:0 0 8px}p{color:#c9ced3;margin:0 0 24px}
a{display:block;padding:16px;border-radius:18px;background:#ff5a00;color:#111;font-weight:700;text-decoration:none}</style></head>
<body><main><h1>${title}</h1><p>${text}</p><a href="${url}">Mở lại app HT Coaching</a></main></body></html>`;

/** `redirect` đã qua readBrowserLogin và mã là base64url, nên cả địa chỉ không chứa ký tự HTML. */
export const sendBackToApp = (res, { redirect }, code) => res
  .status(code ? 200 : 401)
  .set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" })
  .type("html")
  .send(code
    ? page(redirect + "?login_code=" + code, { title: "Đã đăng nhập", text: "Nếu app chưa tự mở, hãy bấm nút bên dưới." })
    : page(redirect, { title: "Chưa đăng nhập được", text: "Hãy quay lại app rồi thử lại bằng tài khoản Google của bạn." }));
