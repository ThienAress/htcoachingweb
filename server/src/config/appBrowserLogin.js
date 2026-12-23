const flag = value => String(value ?? "").trim().toLowerCase();

export const isBrowserLoginRequested = (env = process.env) => flag(env.APP_BROWSER_LOGIN_ENABLED) === "true";

/** Đăng nhập Google qua trình duyệt cho app chạy trong Expo Go. Production bỏ qua cờ này. */
export const isAppBrowserLoginEnabled = (env = process.env) =>
  flag(env.APP_ENV) === "staging" && isBrowserLoginRequested(env);

// Expo Go chạy từ máy phát triển cùng mạng, nên chỉ nhận địa chỉ mạng nội bộ.
const privateHost = "(?:10(?:\\.\\d{1,3}){3}|192\\.168(?:\\.\\d{1,3}){2}|172\\.(?:1[6-9]|2\\d|3[01])(?:\\.\\d{1,3}){2})";
const expoGoUrl = new RegExp("^exp://" + privateHost + ":\\d{4,5}/--/$");
const challengeFormat = /^[A-Za-z0-9_-]{43}$/;

export const readBrowserLogin = ({ challenge, redirect } = {}) =>
  typeof challenge === "string" && challengeFormat.test(challenge) &&
  typeof redirect === "string" && expoGoUrl.test(redirect) ? { challenge, redirect } : null;
