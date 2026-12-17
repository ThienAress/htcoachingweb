import { resolveAccessUser } from "./auth.middleware.js";

export const optionalAuth = async (req, res, next) => {
  const token = req.cookies.accessToken;
  if (token) {
    try {
      const user = await resolveAccessUser(token);
      if (user) req.user = user;
    } catch {
      // Phiên không hợp lệ được xử lý như khách.
      delete req.user;
    }
  }
  next();
};
