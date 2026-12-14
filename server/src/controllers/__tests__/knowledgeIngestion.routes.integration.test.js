import { Types } from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearCollections,
  createTestApp,
  createTestUser,
  setupTestDB,
  teardownTestDB,
  withAuth,
} from "../../__tests__/setup.js";
import { errorHandler } from "../../middlewares/errorHandler.js";
import KnowledgeDocument from "../../models/KnowledgeDocument.js";
import KnowledgeEntry from "../../models/KnowledgeEntry.js";
import knowledgeBaseRoutes from "../../routes/knowledgeBase.routes.js";
import { generateEmbedding, generateEmbeddingsBatch } from "../../services/ai/embedding.service.js";
import { deepseekLLMStream } from "../../services/ai/providers/deepseek.provider.js";

vi.mock("../../services/ai/embedding.service.js", async (importOriginal) => ({
  ...await importOriginal(),
  generateEmbedding: vi.fn(),
  generateEmbeddingsBatch: vi.fn(),
}));
vi.mock("../../services/ai/providers/deepseek.provider.js", () => ({
  deepseekLLMStream: vi.fn(),
}));

const documents = "/api/knowledge-base/documents";
const routes = [
  ["get", documents],
  ["get", `${documents}/${new Types.ObjectId()}/chunks`],
  ["post", documents],
  ["delete", `${documents}/${new Types.ObjectId()}`],
];

let app;

beforeAll(async () => {
  await setupTestDB();
  app = createTestApp();
  app.use("/api/knowledge-base", knowledgeBaseRoutes);
  app.use(errorHandler);
});

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Unexpected provider request")));
});

afterEach(async () => {
  try {
    expect(generateEmbedding).not.toHaveBeenCalled();
    expect(generateEmbeddingsBatch).not.toHaveBeenCalled();
    expect(deepseekLLMStream).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    await clearCollections();
  }
});

afterAll(teardownTestDB);

async function uploadMarkdown(accessToken, title, text) {
  const response = await withAuth(request(app).post(documents), accessToken)
    .field("title", title)
    .field("chunkingProfile", "recursive-v1")
    .attach("document", Buffer.from(text), "guide.md");

  expect(response.status).toBe(201);
  expect(response.body).toMatchObject({
    success: true,
    data: {
      documentId: expect.any(String),
      chunkingProfile: "recursive-v1",
      rejectedCount: 0,
      duplicateCount: 0,
    },
  });
  expect(response.body.data.chunkCount).toBeGreaterThan(0);
  return response.body.data;
}

describe("Knowledge document access", () => {
  it.each(routes)("requires login for %s %s", async (method, path) => {
    const response = await request(app)[method](path);
    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({
      success: false, code: "AUTH_REQUIRED", message: expect.any(String),
    });
  });

  it.each(routes)("denies a regular user on %s %s", async (method, path) => {
    const { accessToken } = await createTestUser({ role: "user" });
    const response = await withAuth(request(app)[method](path), accessToken);
    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({
      success: false, code: "FORBIDDEN", message: expect.any(String),
    });
  });

  it.each([
    ["post", documents],
    ["delete", `${documents}/${new Types.ObjectId()}`],
  ])("requires a CSRF header for admin %s", async (method, path) => {
    const { accessToken } = await createTestUser({ role: "admin" });
    const response = await withAuth(request(app)[method](path), accessToken)
      .unset("X-CSRF-Token");

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({
      success: false, code: "CSRF_TOKEN_MISSING", message: expect.any(String),
    });
  });

  it.each([
    ["get", `${documents}/invalid/chunks`],
    ["delete", `${documents}/invalid`],
  ])("validates the document id before handling %s", async (method, path) => {
    const { accessToken } = await createTestUser({ role: "admin" });
    const response = await withAuth(request(app)[method](path), accessToken);

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      success: false,
      errors: [{ location: "params", path: "id", msg: "Mã tài liệu không hợp lệ" }],
    });
  });
});

describe("Knowledge document ingestion", () => {
  it("rejects a fake PDF before ingestion", async () => {
    const { accessToken } = await createTestUser({ role: "admin" });
    const response = await withAuth(request(app).post(documents), accessToken)
      .attach("document", Buffer.from("Plain text"), {
        filename: "guide.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      success: false,
      message: "Tệp .pdf này không đúng định dạng PDF",
    });
    expect(await KnowledgeDocument.countDocuments()).toBe(0);
    expect(await KnowledgeEntry.countDocuments()).toBe(0);
  });

  it("rejects a file one byte over 10 MiB before ingestion", async () => {
    const { accessToken } = await createTestUser({ role: "admin" });
    const oversized = Buffer.alloc(10 * 1024 * 1024 + 1, "a");
    const response = await withAuth(request(app).post(documents), accessToken)
      .attach("document", oversized, "guide.txt");

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      success: false, code: "FILE_TOO_LARGE", message: expect.any(String),
    });
    expect(await KnowledgeDocument.countDocuments()).toBe(0);
    expect(await KnowledgeEntry.countDocuments()).toBe(0);
  });

  it("lists the uploaded Markdown document and saves every chunk as a pending draft", async () => {
    const { accessToken } = await createTestUser({ role: "admin" });
    const title = "Giáo trình cơ bản";
    const text = "# Khởi động\n\n" + "Bắt đầu với động tác nhẹ nhàng. ".repeat(45);
    const { documentId, chunkCount } = await uploadMarkdown(accessToken, title, text);
    expect(chunkCount).toBeGreaterThan(1);

    const document = await KnowledgeDocument.findById(documentId).lean();
    expect(document).toMatchObject({
      title, chunkCount, chunkingProfile: "recursive-v1", mimeType: "text/markdown", status: "chunked",
    });
    const entries = await KnowledgeEntry.find().lean();
    expect(entries).toHaveLength(chunkCount);
    for (const entry of entries) {
      expect(entry.source.documentId.toString()).toBe(documentId);
      expect(entry).toMatchObject({ status: "draft", reviewStatus: "needs_review" });
    }
    expect(await KnowledgeEntry.countDocuments({ status: "published" })).toBe(0);

    const response = await withAuth(request(app).get(documents), accessToken);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      data: [{ _id: documentId, title, chunkCount, chunkingProfile: "recursive-v1" }],
      pagination: { total: 1 },
    });
  });

  it("returns and deletes only the requested document's drafts", async () => {
    const { accessToken } = await createTestUser({ role: "admin" });
    const text = "# Kỹ thuật\n\nHướng dẫn thực hiện động tác.";
    const target = await uploadMarkdown(accessToken, "Kỹ thuật", text);
    const other = await uploadMarkdown(accessToken, "Thả lỏng", "# Thả lỏng\n\nKết thúc buổi tập.");
    const path = `${documents}/${target.documentId}`;

    const chunks = await withAuth(request(app).get(`${path}/chunks`), accessToken);
    expect(chunks.status).toBe(200);
    expect(chunks.body).toMatchObject({
      success: true,
      data: [{ answer: text, documentOffset: 0, status: "draft", reviewStatus: "needs_review" }],
      pagination: { total: 1 },
    });

    const deleted = await withAuth(request(app).delete(path), accessToken);
    expect(deleted.status).toBe(200);
    expect(deleted.body).toMatchObject({ success: true, data: { deletedDrafts: 1 } });
    expect(await KnowledgeDocument.findById(target.documentId)).toBeNull();
    expect(await KnowledgeEntry.countDocuments({ "source.documentId": target.documentId })).toBe(0);
    expect(await KnowledgeDocument.findById(other.documentId)).not.toBeNull();
    expect(await KnowledgeEntry.countDocuments({ "source.documentId": other.documentId })).toBe(1);
  });
});
