import type { AuthData, DeviceSession, Me } from "@htcoaching/contracts";

export const profile: Me = {
  id: "a".repeat(24), name: "An", avatar: "", email: null, role: "user",
};
const when = "2026-12-17T10:15:00.000Z";
export const devices: DeviceSession[] = [
  {
    id: "b".repeat(24), clientType: "ios", deviceLabel: null,
    current: true, createdAt: when, lastUsedAt: when,
  },
  {
    id: "c".repeat(24), clientType: "web", deviceLabel: "Máy tính",
    current: false, createdAt: when, lastUsedAt: when,
  },
];

export function tokens(version: number): AuthData {
  const { id, name, avatar, role } = profile;
  return {
    user: { id, name, avatar, role },
    accessToken: "a" + version,
    refreshToken: "r" + version,
    accessTokenExpiresAt: when,
    refreshTokenExpiresAt: when,
  };
}

export const response = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300, status, json: async () => body,
} as Response);
export const ok = (data: unknown) => response(200, { success: true, data });
export const fail = (status: number, code: string, message = "Vui lòng thử lại.") =>
  response(status, { success: false, code, message });

export function pending<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

export const settings = { baseUrl: "https://api.example.invalid", version: "0.1.0", platform: "ios", development: false };
