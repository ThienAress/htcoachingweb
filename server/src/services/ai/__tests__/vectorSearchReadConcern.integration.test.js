import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import {
  createMongoTestRuntime,
  stopMongoTestRuntime,
  testMongoDatabaseName,
} from "../../../__tests__/mongoRuntime.js";
import { resolveMongoConnectionOptions } from "../../../config/mongoConnectionOptions.js";
import KnowledgeEntry from "../../../models/KnowledgeEntry.js";
import {
  clearEmbeddingCacheForTests,
  EMBEDDING_DIMENSION,
  EMBEDDING_VERSION,
  searchKnowledgeBase,
} from "../embedding.service.js";

const VECTOR = Array.from({ length: EMBEDDING_DIMENSION }, (_, index) => (index + 1) / EMBEDDING_DIMENSION);
const INDEX_ENV = ["KB_VECTOR_INDEX", "KB_VARIANT_VECTOR_INDEX", "KB_CONTENT_VECTOR_INDEX"];

let runtime;
const commands = [];

beforeAll(async () => {
  runtime = await createMongoTestRuntime({
    sharedUri: process.env.VITEST_SHARED_MONGO_URI,
    createReplSet: (options) => MongoMemoryReplSet.create(options),
  });
  // Đúng cấu hình kết nối của staging và production: mọi lệnh đọc mặc định là "majority".
  await mongoose.connect(runtime.uri, {
    ...resolveMongoConnectionOptions({ durable: true }),
    dbName: testMongoDatabaseName(),
    monitorCommands: true,
  });
  mongoose.connection.getClient().on("commandStarted", (event) => commands.push(event));
});

afterEach(() => {
  vi.unstubAllGlobals();
  clearEmbeddingCacheForTests();
  for (const name of [...INDEX_ENV, "GEMINI_API_KEY"]) delete process.env[name];
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  await stopMongoTestRuntime(runtime);
});

describe("Atlas vector search on a durable connection", () => {
  it("asks for read concern local, the only level $vectorSearch accepts", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    for (const name of INDEX_ENV) process.env[name] = `synthetic_${name.toLowerCase()}`;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ embedding: { values: VECTOR } }),
    }));
    await KnowledgeEntry.collection.insertOne({
      question: "Nên tập thể lực bao lâu mỗi tuần?",
      answer: "Ít nhất 150 phút mỗi tuần.",
      category: "general",
      status: "published",
      embedding: VECTOR,
      embeddingStatus: "ready",
      embeddingVersion: EMBEDDING_VERSION,
      variants: [{ text: "Một tuần tập bao nhiêu phút?", embedding: VECTOR }],
      variantCount: 1,
      contentEmbeddings: [{ text: "Ít nhất 150 phút mỗi tuần.", embedding: VECTOR }],
      contentEmbeddingStatus: "ready",
      evidenceLevel: "source_backed",
      reviewStatus: "reviewed",
    });
    commands.length = 0;

    // MongoDB trong bộ nhớ không có $vectorSearch nên kết quả đến từ cách tìm dự phòng;
    // test này chỉ kiểm lệnh thật gửi lên máy chủ.
    await searchKnowledgeBase("Tập bao lâu mỗi tuần?");

    const vectorSearches = commands.filter(
      ({ command }) => command.aggregate && command.pipeline?.[0]?.$vectorSearch,
    );
    expect(vectorSearches.map(({ command }) => [
      command.pipeline[0].$vectorSearch.path,
      command.readConcern?.level,
    ])).toEqual([
      ["embedding", "local"],
      ["variants.embedding", "local"],
      ["contentEmbeddings.embedding", "local"],
    ]);

    // Các lệnh đọc khác giữ nguyên mức "majority".
    const otherReads = commands.filter(({ command }) => command.find || (
      command.aggregate && !command.pipeline?.[0]?.$vectorSearch
    ));
    expect(otherReads.length).toBeGreaterThan(0);
    expect(otherReads.every(({ command }) => command.readConcern?.level === "majority")).toBe(true);
  });
});
