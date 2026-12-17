/**
 * Test Setup — Tạo Express app instance cho integration tests
 *
 * KHÔNG import server.js trực tiếp vì nó:
 * - Connect MongoDB thật (connectDB)
 * - Start cron jobs
 * - Listen trên port
 *
 * Thay vào đó, tạo app instance minimal chỉ với routes + middleware cần test.
 */
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import express from "express";
import cookieParser from "cookie-parser";
import bcrypt from "bcryptjs";

import User from "../models/User.js";
import { createAuthSession } from "../services/authSession.service.js";
import { issueCsrfToken } from "../middlewares/csrf.js";
import {
  createMongoTestRuntime,
  stopMongoTestRuntime,
  testMongoDatabaseName,
} from "./mongoRuntime.js";

// ===== Constants =====
const TEST_JWT_SECRET = "test-jwt-secret-key-for-testing";
const TEST_REFRESH_SECRET = "test-refresh-secret-key-for-testing";

let mongoRuntime;

// ===== Setup & Teardown =====
export async function setupTestDB() {
  mongoRuntime = await createMongoTestRuntime({
    sharedUri: process.env.VITEST_SHARED_MONGO_URI,
    createReplSet: (options) => MongoMemoryReplSet.create(options),
  });
  await mongoose.connect(mongoRuntime.uri, {
    dbName: testMongoDatabaseName(),
  });

  // Set env vars cho test
  process.env.JWT_SECRET = TEST_JWT_SECRET;
  process.env.REFRESH_SECRET = TEST_REFRESH_SECRET;
  process.env.NODE_ENV = "test";
  process.env.BANK_NAME = "Test Bank";
  process.env.BANK_CODE = "TEST";
  process.env.BANK_ACCOUNT = "0000000000";
  process.env.BANK_HOLDER = "TEST ACCOUNT";
}

export async function teardownTestDB() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  await stopMongoTestRuntime(mongoRuntime);
  mongoRuntime = null;
}

export async function clearCollections() {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
}

// ===== Test Helpers =====

/**
 * Tạo user test trong DB + trả về JWT tokens
 */
export async function createTestUser(overrides = {}) {
  const defaults = {
    name: "Test User",
    email: `test-${Date.now()}@example.com`,
    role: "user",
    password: await bcrypt.hash("password123", 10),
  };

  const userData = { ...defaults, ...overrides };
  const user = await User.create(userData);

  const { accessToken, refreshToken } = await createAuthSession(user);

  return { user, accessToken, refreshToken };
}

/**
 * Tạo Express app minimal cho testing
 * Chỉ mount routes cần thiết, không có cron jobs hay external services
 */
export function createTestApp({ jsonLimit = "100kb" } = {}) {
  const app = express();

  app.use(express.json({ limit: jsonLimit }));
  app.use(cookieParser());

  // CSRF middleware mock — tự tạo csrfToken nếu chưa có
  app.use((req, res, next) => {
    if (!req.cookies.csrfToken) {
      res.cookie("csrfToken", "test-csrf-token");
    }
    res.setHeader("X-CSRF-Token", req.cookies.csrfToken || "test-csrf-token");
    next();
  });

  return app;
}

/**
 * Helper: set cookies cho supertest request
 * Giả lập browser gửi cookies (accessToken + csrfToken)
 */
export function withAuth(request, accessToken, csrfToken = "test-csrf-token") {
  return request
    .set("Cookie", [
      `accessToken=${accessToken}`,
      `csrfToken=${csrfToken}`,
    ])
    .set("X-CSRF-Token", csrfToken);
}

export function withRefreshCsrf(request, cookies) {
  const prefix = "refreshToken=";
  const refresh = cookies.find((cookie) => cookie.startsWith(prefix))?.slice(prefix.length);
  const csrf = issueCsrfToken(refresh);
  return request
    .set("Cookie", [...cookies, "csrfToken=" + csrf])
    .set("X-CSRF-Token", csrf);
}

export { TEST_JWT_SECRET, TEST_REFRESH_SECRET };
