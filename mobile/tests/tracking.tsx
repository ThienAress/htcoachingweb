import { render } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { AuthGate } from "../src/auth/AuthGate";
import { member } from "./customerFixtures";
import { ok } from "./fixtures";
import { calendar, day, emptyProgress, week } from "./journalFixtures";
import { thread } from "./mealFixtures";

type Handle = (path: string, method: string, body: Record<string, unknown>) => Response | Promise<Response> | undefined;

export async function renderTracking(children: ReactNode, handle: Handle) {
  const { session, fetchImpl } = member();
  fetchImpl.mockImplementation((url: string, init: RequestInit) => {
    const path = url.split("/api/v1")[1] ?? "";
    const result = handle(path, init.method ?? "GET", init.body ? JSON.parse(String(init.body)) : {});
    if (result) return result;
    if (path.startsWith("/coaching-comments/")) return ok(thread);
    if (path.startsWith("/wellness-targets/me")) return ok(null);
    if (path.startsWith("/coaching-habits/me")) return ok({ dateKey: day.dateKey, items: [] });
    if (path.endsWith("/timeline")) return ok([]);
    if (path.endsWith("/me")) return ok(calendar);
    if (path.startsWith("/weekly-checkins/") && path.includes("/revisions")) {
      return ok({ total: 0, limit: 20, page: 1, items: [] });
    }
    if (path.startsWith("/weekly-checkins/")) return ok(week);
    if (path.startsWith("/daily-journals/")) return ok(day);
    if (path.startsWith("/progress")) return ok(emptyProgress);
    throw new Error("Yêu cầu ngoài kịch bản");
  });
  await render(<AuthGate session={session}>{children}</AuthGate>);
  return fetchImpl;
}
