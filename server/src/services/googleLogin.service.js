import User from "../models/User.js";
import { safeLog } from "../utils/safeLogger.js";
import { claimPendingTrainerGrantForUser } from "./trainerSubscriptionGrant.service.js";

const claimPendingGrantWithoutBlockingLogin = async (user) => {
  try {
    await claimPendingTrainerGrantForUser(user);
  } catch (error) {
    safeLog.error("auth.pending_trainer_grant_claim_failed", error);
  }
};

export const verifyGoogleLogin = async (_accessToken, _refreshToken, profile, done) => {
  try {
    const address = profile.emails?.[0];
    const email = address?.value;
    if (typeof email !== "string" || !email || address.verified !== true) {
      return done(null, false, { message: "Email Google chưa được xác thực" });
    }

    let user = await User.findOne({ email });
    if (!user) {
      user = await User.create({
        name: profile.displayName,
        email,
        avatar: profile.photos?.[0]?.value || "",
        role: "user",
      });
    }

    await claimPendingGrantWithoutBlockingLogin(user);
    return done(null, user);
  } catch (error) {
    return done(error, null);
  }
};
