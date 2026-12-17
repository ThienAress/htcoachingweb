export const getCsrfCookieOptions = () => {
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: false,
    secure: isProd,
    sameSite: isProd ? "none" : "lax",
    path: "/",
    maxAge: 24 * 60 * 60 * 1000,
  };
};

export function setCsrfCookie(res, token, options = getCsrfCookieOptions()) {
  // Lúc đăng nhập, thay token tạm của middleware bằng token gắn với phiên mới.
  const cookies = res.getHeader?.("Set-Cookie");
  if (Array.isArray(cookies)) {
    res.setHeader("Set-Cookie", cookies.filter((line) => !line.startsWith("csrfToken=v1.")));
  }
  res.cookie("csrfToken", token, options);
  res.setHeader("X-CSRF-Token", token);
}
