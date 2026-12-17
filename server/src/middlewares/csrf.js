import crypto from "node:crypto";
import jwt from "jsonwebtoken";

import { SESSION_UUID_PATTERN } from "../models/AuthSession.js";
import { incrementMetric } from "../observability/metrics.js";
import { setCsrfCookie } from "../utils/csrfCookie.js";

const checkedCookie = Symbol("csrfCookieStatus");
const tokenPattern = /^v1\.([0-9a-f]{32})\.([0-9a-f]{64})$/;

// Giữ API cũ cho giai đoạn chuyển tiếp. Trình duyệt luôn nhận token đã ký.
export const generateCsrfToken = () => crypto.randomBytes(32).toString("hex");

export const csrfBindingFor = (refreshToken) => {
  if (typeof refreshToken !== "string" || !refreshToken) return "anon";
  try {
    const { familyId } = jwt.verify(refreshToken, process.env.REFRESH_SECRET, {
      algorithms: ["HS256"],
      // Đăng xuất vẫn phải kiểm tra CSRF khi phiên vừa hết hạn.
      ignoreExpiration: true,
    });
    if (typeof familyId === "string" && SESSION_UUID_PATTERN.test(familyId)) return familyId;
  } catch {
    // Cookie không xác thực được không cung cấp định danh cho CSRF.
  }
  return "anon";
};

const sign = (bindingId, nonce) => {
  const key = crypto.createHmac("sha256", process.env.JWT_SECRET)
    .update("htcoaching.csrf-key.v1").digest();
  return crypto.createHmac("sha256", key)
    .update("htcoaching.csrf.v1\0").update(bindingId).update("\0").update(nonce)
    .digest();
};

const issueFor = (bindingId) => {
  const nonce = crypto.randomBytes(16).toString("hex");
  return "v1." + nonce + "." + sign(bindingId, nonce).toString("hex");
};

export const issueCsrfToken = (refreshToken) => issueFor(csrfBindingFor(refreshToken));

const cookieStatus = (token, bindingId) => {
  if (!token) return "missing";
  if (typeof token !== "string") return "invalid";
  if (!token.startsWith("v1.")) return bindingId === "anon" ? "legacy" : "invalid";
  const match = tokenPattern.exec(token);
  if (!match) return "invalid";
  const [, nonce, mac] = match;
  return crypto.timingSafeEqual(sign(bindingId, nonce), Buffer.from(mac, "hex")) ? "signed" : "invalid";
};

// Chỉ thay cookie ở phản hồi. Yêu cầu ghi vẫn phải qua kiểm tra với cặp ban đầu.
export const ensureCsrfCookie = (req, res, next) => {
  const { csrfToken, refreshToken } = req.cookies;
  const bindingId = csrfBindingFor(refreshToken);
  const status = cookieStatus(csrfToken, bindingId);
  res.locals[checkedCookie] = status;
  if (status === "signed") res.setHeader("X-CSRF-Token", csrfToken);
  else setCsrfCookie(res, issueFor(bindingId));
  next();
};

export const csrfProtection = (req, res, next) => {
  const safeMethods = ["GET", "HEAD", "OPTIONS"];
  if (safeMethods.includes(req.method)) {
    return next();
  }

  const csrfTokenFromCookie = req.cookies.csrfToken;
  const csrfTokenFromHeader = req.headers["x-csrf-token"];

  if (!csrfTokenFromCookie || !csrfTokenFromHeader) {
    return res.status(403).json({
      success: false,
      code: "CSRF_TOKEN_MISSING",
      // Giữ nguyên chữ cũ một thời gian: bản client chưa cập nhật còn nhận biết lỗi này qua `message`.
      message: "CSRF token missing",
    });
  }

  // Một số router dùng độc lập nên vẫn kiểm tra và cấp lại nếu thiếu middleware toàn cục.
  let status = res.locals?.[checkedCookie];
  if (!status) {
    const bindingId = csrfBindingFor(req.cookies.refreshToken);
    status = cookieStatus(csrfTokenFromCookie, bindingId);
    if (status === "invalid") setCsrfCookie(res, issueFor(bindingId));
  }

  const cookieBuf = typeof csrfTokenFromCookie === "string" ? Buffer.from(csrfTokenFromCookie) : null;
  const headerBuf = typeof csrfTokenFromHeader === "string" ? Buffer.from(csrfTokenFromHeader) : null;

  if (
    !cookieBuf || !headerBuf ||
    cookieBuf.length !== headerBuf.length ||
    !crypto.timingSafeEqual(cookieBuf, headerBuf) ||
    (status !== "signed" && status !== "legacy")
  ) {
    return res.status(403).json({
      success: false,
      code: "CSRF_TOKEN_INVALID",
      message: "Invalid CSRF token",
    });
  }

  if (status === "legacy") incrementMetric("csrf.legacy_token_accepted");
  next();
};
