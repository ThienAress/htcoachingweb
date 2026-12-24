import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, expect, vi } from "vitest";
import {
  clearCollections, createTestApp, createTestUser, setupTestDB, teardownTestDB, withAuth,
} from "../../../__tests__/setup.js";
import FitnessSubscription from "../../../models/FitnessSubscription.js";
import Order from "../../../models/Order.js";
import { createAppSession } from "../../../services/authSessionApp.service.js";
import { v1Router, v1ErrorHandler } from "../index.js";

export const command = expectedRevision => ({ expectedRevision, requestId: randomUUID() });

export const data = (response, schema, status = 200) => {
  expect(response.status, response.body.code).toBe(status);
  expect(schema.safeParse(response.body).success).toBe(true);
  const forbidden = /"(_id|__v|email|actorId|clientId|ownerId|trainerId|trainerIdAtCreation|createdById|lineageKey|payloadFingerprint|requestId|private|internalNotes|updatedByActorId|reviewerId)":/;
  expect(forbidden.test(JSON.stringify(response.body))).toBe(false);
  return response.body.data;
};

export function customerFixture() {
  const app = createTestApp();
  app.use("/api/v1", v1Router, v1ErrorHandler);
  const call = (method, path) => request(app)[method]("/api/v1" + path);
  const fixture = {};
  const signIn = async user => {
    const { data } = await createAppSession(user, { clientType: "ios" });
    return (method, path) => call(method, path).set("Authorization", "Bearer " + data.accessToken);
  };
  beforeAll(setupTestDB);
  beforeEach(async () => {
    vi.stubEnv("TODAY_JOURNAL_WRITES_ENABLED", "true");
    vi.stubEnv("TODAY_HABIT_WRITES_ENABLED", "true");
    vi.stubEnv("TODAY_WEEKLY_CHECKIN_WRITES_ENABLED", "true");
    vi.stubEnv("TODAY_COMMENT_WRITES_ENABLED", "true");
    const member = await createTestUser();
    const { user } = member;
    const { user: trainer } = await createTestUser({ role: "trainer", email: "coach-journal@example.com" });
    const order = await Order.create({
      userId: user.id, trainerId: trainer.id, name: user.name, email: user.email,
      package: "PT", sessions: 5, totalSessions: 5, status: "approved",
    });
    Object.assign(fixture, {
      user, trainer, order, call, send: await signIn(user), signIn,
      cookie: (method, path) => withAuth(call(method, path), member.accessToken),
    });
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await clearCollections();
  });
  afterAll(teardownTestDB);

  fixture.checkRoutes = async routes => {
    for (const [method, path] of routes) {
      expect((await call(method, path)).status, path).toBe(401);
      expect((await fixture.cookie(method, path)).status, path).toBe(401);
      const extra = path.includes("?") ? "&" : "?";
      expect((await fixture.send(method, path + extra + "clientId=x")).status, path).toBe(400);
    }
  };
  fixture.endCoaching = () => Order.updateOne({ _id: fixture.order.id }, { sessions: 0 });
  fixture.addFitness = () => FitnessSubscription.create({
    userId: fixture.user.id, planCode: "fitness_plus_essential", planTitle: "Nền tảng",
    billingCycle: "month", amount: 99000, status: "active",
    startDate: new Date(Date.now() - 60_000), endDate: new Date(Date.now() + 86_400_000),
  });
  return fixture;
}
