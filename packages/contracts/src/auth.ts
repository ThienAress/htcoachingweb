import { z } from "zod";
import { successEnvelope } from "./common.js";
import { clientType, refreshReason, role } from "./enums.js";

// JSON Schema (Ajv) đếm điểm mã Unicode, còn string.length đếm đơn vị UTF-16.
const text = (maxLength: number) => z.string().min(1)
  .refine((value) => Array.from(value).length <= maxLength)
  .meta({ maxLength });

const deviceLabel = text(80).optional();
export const googleLoginRequest = z.strictObject({
  idToken: text(16384),
  nonce: text(512).optional(),
  clientType,
  deviceLabel,
});

export const appleLoginRequest = z.strictObject({
  identityToken: text(16384),
  authorizationCode: text(4096).optional(),
  rawNonce: text(512),
  clientType: z.literal("ios"),
  fullName: text(150).optional(),
  deviceLabel,
});
export const appleLinkRequest = appleLoginRequest.partial({ clientType: true });

export const reauthenticationRequest = z.discriminatedUnion("provider", [
  z.strictObject({ provider: z.literal("google"), idToken: text(16384), nonce: text(512) }),
  z.strictObject({ provider: z.literal("apple"), identityToken: text(16384), rawNonce: text(512) }),
]);

/** Đổi mã một lần từ trình duyệt lấy phiên app. Chỉ staging bật, dùng cho Expo Go. */
export const browserLoginRequest = z.strictObject({
  code: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  codeVerifier: z.string().regex(/^[A-Za-z0-9_-]{43,128}$/),
  clientType,
  deviceLabel,
});

export const refreshRequest = z.strictObject({
  refreshToken: text(4096),
  reason: refreshReason.optional(),
});

const sessionId = z.string().regex(/^[a-fA-F0-9]{24}$/);
export const sessionParams = z.strictObject({ id: sessionId });

export const authUser = z.strictObject({
  id: z.string().min(1),
  name: z.string(),
  avatar: z.string(),
  role,
});

export const authData = z.strictObject({
  accessToken: z.string().min(1),
  accessTokenExpiresAt: z.iso.datetime(),
  refreshToken: z.string().min(1),
  refreshTokenExpiresAt: z.iso.datetime(),
  user: authUser,
});

export const deviceSession = z.strictObject({
  id: sessionId,
  clientType: z.enum(["web", ...clientType.options]),
  deviceLabel: z.string().nullable(),
  createdAt: z.iso.datetime(),
  lastUsedAt: z.iso.datetime(),
  current: z.boolean(),
});

export const authResponse = successEnvelope(authData);
export const appleLinkResponse = successEnvelope(z.strictObject({ linked: z.literal(true) }));
export const logoutResponse = successEnvelope(z.strictObject({ loggedOut: z.literal(true) }));
export const sessionsResponse = successEnvelope(z.strictObject({ sessions: z.array(deviceSession) }));
export const revokeSessionResponse = successEnvelope(z.strictObject({ revoked: z.literal(true) }));
export const revokeOthersResponse = successEnvelope(z.strictObject({ revokedCount: z.int().nonnegative() }));

export type GoogleLoginRequest = z.infer<typeof googleLoginRequest>;
export type BrowserLoginRequest = z.infer<typeof browserLoginRequest>;
export type AppleLoginRequest = z.infer<typeof appleLoginRequest>;
export type AppleLinkRequest = z.infer<typeof appleLinkRequest>;
export type RefreshRequest = z.infer<typeof refreshRequest>;
export type AuthData = z.infer<typeof authData>;
export type DeviceSession = z.infer<typeof deviceSession>;
