import type { CheckinHistoryData, CheckinOption, CoachCapabilities, CoachCheckin, Me } from "@htcoaching/contracts";
import { createClient } from "../src/api/client";
import { Session } from "../src/auth/session";
import { devices, ok, profile, settings, tokens } from "./fixtures";

export const trainer: CoachCapabilities = {
  coachMode: true, customerMode: false, canDelete: false, checkinEnabled: true,
};
export const administrator = { ...trainer, canDelete: true };
export const both = { ...trainer, customerMode: true };
export const customer = { ...both, coachMode: false, checkinEnabled: false };
export const order: CheckinOption = {
  id: "b".repeat(24), name: "Bảo Anh", package: "Cá nhân 12 buổi", sessions: 4,
};
export const checkin: CoachCheckin = {
  id: "c".repeat(24), name: order.name, package: order.package, time: new Date().toISOString(),
  muscle: "Ngực, Lưng", note: "Khởi động", remainingSessions: 3,
};
export const history: CheckinHistoryData = {
  items: [checkin], pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
};

export function credentials(role: Me["role"], version: number) {
  const data = tokens(version);
  return { ...data, user: { ...data.user, role } };
}

export function coachMember(rights = trainer) {
  const role = rights.customerMode ? "user" : rights.canDelete ? "admin" : "trainer";
  const capabilities = jest.fn(async () => ok(rights));
  const sessions = jest.fn(async () => ok({ sessions: [...devices].reverse() }));
  const fetchImpl = jest.fn();
  const send = jest.fn(async (url: string, init: RequestInit) => {
    const path = url.split("/api/v1")[1]!;
    if (path === "/auth/refresh") return ok(credentials(role, 1));
    if (path === "/me") return ok({ ...profile, role });
    if (path === "/coach-capabilities") return capabilities();
    if (path === "/auth/sessions") return sessions();
    return fetchImpl(path, init.method, typeof init.body === "string" ? JSON.parse(init.body) : init.body, init.headers);
  });
  const store = {
    read: jest.fn(async () => "r0"), save: jest.fn(async (_token: string) => {}), clear: jest.fn(async () => {}),
  };
  const session = new Session(createClient({ ...settings, fetchImpl: send }), store, () => "foreground");
  return { session, fetchImpl, capabilities, sessions, store, send };
}
