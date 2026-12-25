import { protect } from "../../middlewares/auth.middleware.js";
import {
  checkV1Credentials, protectBearer, protectCookieOrBearer,
} from "../../middlewares/bearerAuth.js";
import { csrfProtection, ensureCsrfCookie } from "../../middlewares/csrf.js";
import { v1IpLimiter } from "../../middlewares/rateLimit.js";
import { requireSupportedApp } from "../../middlewares/requireSupportedApp.js";

const policies = new Set(["public", "cookie", "bearer", "cookie|bearer"]);
const methods = new Set(["get", "post", "patch", "put", "delete"]);

const contextFor = (policy) => (req, res, next) => {
  req.v1Operation = policy.operation;
  req.authKind = policy.auth === "cookie|bearer"
    ? (req.get("authorization") === undefined ? "cookie" : "bearer")
    : policy.auth;
  if (req.authKind === "cookie") req.authPlatform = "web";
  res.setHeader("Cache-Control", "no-store");
  next();
};

const protectCookieWrite = (req, res, next) => {
  if (req.authKind === "bearer") return next();
  return csrfProtection(req, res, next);
};

// Web cũ nhận biết chuỗi tiếng Anh. Chỉ dịch lỗi CSRF trên đường cookie của v1.
const translateCsrf = (req, res, next) => {
  if (req.authKind === "cookie") {
    const json = res.json;
    res.json = function (response) {
      if (["CSRF_TOKEN_MISSING", "CSRF_TOKEN_INVALID"].includes(response?.code)) {
        return json.call(this, {
          ...response, message: "Phiên làm việc đã hết hạn. Vui lòng tải lại trang rồi thử lại.",
        });
      }
      return json.call(this, response);
    };
  }
  next();
};

const authentication = ({ auth, method }) => {
  const write = method !== "get";
  if (auth === "cookie") {
    return [ensureCsrfCookie, protect, ...(write ? [translateCsrf, csrfProtection] : [])];
  }
  if (auth === "bearer") return [protectBearer];
  if (auth === "cookie|bearer") {
    return [protectCookieOrBearer, ...(write ? [translateCsrf, protectCookieWrite] : [])];
  }
  return [];
};

export const defineRoute = (router, {
  method, path, auth, operation, validate, afterValidate = [], handler, limiter, userLimiter,
}) => {
  const verb = method?.toLowerCase();
  const userLimiters = userLimiter === undefined ? [] : [userLimiter].flat();
  if (!methods.has(verb) || !policies.has(auth) || typeof path !== "string" || !path.startsWith("/") ||
      typeof validate !== "function" || typeof handler !== "function" ||
      !Array.isArray(afterValidate) || afterValidate.some(step => typeof step !== "function") ||
      (limiter !== undefined && typeof limiter !== "function") ||
      (userLimiter !== undefined && (auth === "public" || userLimiters.length === 0 ||
        userLimiters.some(step => typeof step !== "function")))) {
    throw new Error("Invalid v1 route declaration");
  }
  const policy = Object.freeze({ method: verb, path, auth, operation: operation ?? verb + " " + path });
  // Bộ đếm IP của v1 phải tính cả yêu cầu bị từ chối vì sai định dạng Bearer.
  const beforeAuth = [checkV1Credentials];
  if (limiter === v1IpLimiter) beforeAuth.unshift(limiter);
  else if (limiter) beforeAuth.push(limiter);
  const chain = [
    contextFor(policy), ...beforeAuth, requireSupportedApp, ...authentication(policy), ...userLimiters,
    validate, ...afterValidate, handler,
  ];
  router[verb](path, ...chain);
  const layer = router.stack.at(-1);
  Object.defineProperty(layer, "v1Policy", { value: policy });
  Object.defineProperty(layer, "v1Chain", { value: Object.freeze(chain) });
};

export const assertV1RoutePolicies = (router) => {
  for (const { route, v1Policy, v1Chain } of router.stack) {
    if (!route || !v1Policy || !v1Chain || !policies.has(v1Policy.auth) ||
        route.path !== v1Policy.path || Object.keys(route.methods).length !== 1 ||
        !route.methods[v1Policy.method] || route.stack.length !== v1Chain.length ||
        route.stack.some((step, i) => step.method !== v1Policy.method || step.handle !== v1Chain[i])) {
      throw new Error("Missing or invalid v1 route policy");
    }
  }
};
