import { exchangeAppleToken } from "../../services/appleToken.service.js";
import { linkAppleIdentity, resolveProviderLogin } from "../../services/authIdentity.service.js";
import {
  createAppSession, logoutAppSession, refreshAppSession,
} from "../../services/authSessionApp.service.js";
import { loginWithGoogleProfile } from "../../services/googleLogin.service.js";
import { createProviderIdVerifier } from "../../services/providerIdToken.service.js";

const sendSession = (req, res, { clientType, data }) => {
  req.authPlatform = clientType;
  return res.json({ success: true, data });
};

export const createAppAuthController = ({ config, fetchImpl }) => {
  const { verifyGoogleIdToken, verifyAppleIdToken } = createProviderIdVerifier({ config, fetchImpl });
  const saveAppleCredential = (identity, { authorizationCode, rawNonce }) =>
    exchangeAppleToken(identity, authorizationCode, { config, fetchImpl, verifyAppleIdToken, rawNonce });

  const loginGoogle = async (req, res) => {
    const { idToken, nonce, clientType, deviceLabel } = req.body;
    req.authPlatform = clientType;
    const profile = await verifyGoogleIdToken(idToken, nonce);
    const user = await loginWithGoogleProfile(profile);
    return sendSession(req, res, await createAppSession(user, { clientType, deviceLabel }));
  };

  const loginApple = async (req, res) => {
    const { identityToken, rawNonce, fullName, clientType, deviceLabel } = req.body;
    req.authPlatform = clientType;
    const profile = await verifyAppleIdToken(identityToken, rawNonce);
    const { identity, user } = await resolveProviderLogin({ ...profile, name: fullName });
    await saveAppleCredential(identity, req.body);
    return sendSession(req, res, await createAppSession(user, { clientType, deviceLabel }));
  };

  const linkApple = async (req, res) => {
    const { identityToken, rawNonce } = req.body;
    const profile = await verifyAppleIdToken(identityToken, rawNonce);
    const identity = await linkAppleIdentity(req.user.id, profile);
    await saveAppleCredential(identity, req.body);
    return res.json({ success: true, data: { linked: true } });
  };

  return { loginGoogle, loginApple, linkApple };
};

export const refresh = async (req, res) => {
  const { refreshToken, reason } = req.body;
  return sendSession(req, res, await refreshAppSession(refreshToken, reason));
};

export const logout = async (req, res) => {
  await logoutAppSession(req.user.id, req.authSessionId);
  return res.json({ success: true, data: { loggedOut: true } });
};
