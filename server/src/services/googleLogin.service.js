import { resolveProviderLogin } from "./authIdentity.service.js";
import { publicErrorMessage } from "../utils/errorMessages.js";
import { safeLog } from "../utils/safeLogger.js";
import { claimPendingTrainerGrantForUser } from "./trainerSubscriptionGrant.service.js";

const claimPendingGrantWithoutBlockingLogin = async (user) => {
  try {
    await claimPendingTrainerGrantForUser(user);
  } catch {
    safeLog.error("auth.pending_trainer_grant_claim_failed", new Error("Trainer grant claim failed"));
  }
};

export const loginWithGoogleProfile = async (profile) => {
  const { user } = await resolveProviderLogin({ ...profile, provider: "google" });
  await claimPendingGrantWithoutBlockingLogin(user);
  return user;
};

export const verifyGoogleLogin = async (_accessToken, _refreshToken, profile, done) => {
  try {
    const address = profile.emails?.[0];
    const email = address?.value;
    if (typeof email !== "string" || !email || address.verified !== true) {
      return done(null, false, { message: "Email Google chưa được xác thực" });
    }

    const user = await loginWithGoogleProfile({
      subject: profile.id,
      email,
      emailVerified: address.verified,
      hostedDomain: profile._json?.hd,
      name: profile.displayName,
      avatar: profile.photos?.[0]?.value,
    });
    return done(null, user);
  } catch (error) {
    if (error.expose) {
      return done(null, false, { code: error.code, message: publicErrorMessage(error, "Vui lòng đăng nhập lại.") });
    }
    return done(new Error("Không thể đăng nhập bằng Google. Vui lòng thử lại."), null);
  }
};
