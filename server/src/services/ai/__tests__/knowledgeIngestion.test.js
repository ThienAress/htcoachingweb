import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ documents: [], inserted: [], logs: [] }));

vi.mock("../../../models/KnowledgeDocument.js", () => ({
  default: {
    create: async (doc) => {
      const saved = {
        ...doc,
        _id: `doc_${state.documents.length + 1}`,
        save: async () => saved,
      };
      state.documents.push(saved);
      return saved;
    },
  },
}));
vi.mock("../../../models/KnowledgeEntry.js", () => ({
  default: {
    insertMany: async (docs) => {
      state.inserted.push(...docs);
      return { insertedCount: docs.length };
    },
  },
}));
vi.mock("../../../utils/safeLogger.js", () => ({
  safeLog: {
    info: (event, details) => state.logs.push({ event, details }),
    warn: (event, message, context) => state.logs.push({ event, message, context }),
    error: (event, error) => state.logs.push({ event, error: error?.message }),
  },
}));

import { EMBEDDING_VERSION } from "../embeddingProfile.js";
import { ingestKnowledgeDocument } from "../knowledgeIngestion.service.js";
import { isKnowledgeRetrievalEligible } from "../retrievalRuntime.js";

const ingest = (text, overrides = {}) =>
  ingestKnowledgeDocument({
    buffer: Buffer.from(text, "utf8"),
    mimeType: "text/markdown",
    title: "Giáo trình thử",
    category: "training",
    sources: [{ type: "article", title: "Nguồn công khai", publisher: "Synthetic", evidenceTier: "A" }],
    uploadedBy: "507f1f77bcf86cd799439011",
    maxChars: 400,
    overlapChars: 50,
    ...overrides,
  });

describe("ingestKnowledgeDocument", () => {
  beforeEach(() => {
    state.documents = [];
    state.inserted = [];
    state.logs = [];
  });

  it("chỉ tạo bản nháp chờ duyệt, không bao giờ tạo bản đã xuất bản", async () => {
    await ingest("# Chương một\n\nNội dung hướng dẫn tập luyện cơ bản.");
    expect(state.inserted).toHaveLength(1);
    expect(state.inserted[0]).toMatchObject({
      status: "draft",
      reviewStatus: "needs_review",
      embeddingStatus: "pending",
    });
    expect(state.inserted.some((entry) => entry.status === "published")).toBe(false);
  });

  it("bản nháp không lọt qua cổng truy xuất", async () => {
    await ingest("# Chương một\n\nNội dung hướng dẫn tập luyện cơ bản.");
    for (const entry of state.inserted) {
      expect(isKnowledgeRetrievalEligible(entry, { embeddingVersion: EMBEDDING_VERSION })).toBe(false);
    }
  });

  it("ghi lại vị trí chunk trong tài liệu để đối chiếu nguồn", async () => {
    const text = `# Chương một\n\n${"Câu hướng dẫn tập luyện. ".repeat(40)}`;
    await ingest(text);
    expect(state.inserted.length).toBeGreaterThan(1);
    for (const entry of state.inserted) {
      expect(entry.source.documentId).toBe("doc_1");
      expect(text.slice(entry.source.documentOffset)).toContain(entry.answer.slice(0, 20));
    }
  });

  it("loại chunk vi phạm quyền riêng tư và chỉ đếm, không lưu, không ghi log nội dung", async () => {
    const result = await ingest(
      "# Phần công khai\n\nNguyên tắc tập luyện chung cho người mới.\n\n" +
      "# Phần riêng tư\n\nKhách Jane Trần số điện thoại 0912345678 địa chỉ 12 Lê Lợi.",
    );
    expect(result.rejectedCount).toBeGreaterThan(0);
    const stored = JSON.stringify(state.inserted);
    expect(stored).not.toContain("0912345678");
    expect(JSON.stringify(state.logs)).not.toContain("0912345678");
  });

  it("đánh số câu hỏi trùng để mọi chunk cùng heading đều được lưu", async () => {
    await ingest(`# Một tiêu đề duy nhất\n\n${"Nội dung lặp lại nhiều lần. ".repeat(60)}`);
    const questions = state.inserted.map((entry) => entry.question);
    expect(questions.length).toBeGreaterThan(1);
    expect(new Set(questions).size).toBe(questions.length);
    expect(new Set(state.inserted.map((entry) => entry.normalizedQuestion)).size)
      .toBe(questions.length);
  });

  it("kế thừa nguồn của tài liệu và đánh dấu evidence tương ứng", async () => {
    await ingest("# Chương một\n\nNội dung hướng dẫn tập luyện cơ bản.");
    expect(state.inserted[0]).toMatchObject({
      category: "training",
      evidenceLevel: "source_backed",
      sources: [expect.objectContaining({ title: "Nguồn công khai" })],
    });
  });

  it("tài liệu không có nguồn thì không được tự nhận là source_backed", async () => {
    await ingest("# Chương một\n\nNội dung hướng dẫn tập luyện cơ bản.", { sources: [] });
    expect(state.inserted[0].evidenceLevel).toBe("legacy_unverified");
  });

  it("không chạy cắt ngữ nghĩa khi chưa xác nhận ước tính chi phí", async () => {
    await expect(ingest("# Chương\n\nCâu một. Câu hai. Câu ba.", { chunkingProfile: "semantic-v1" }))
      .rejects.toMatchObject({ code: "KB_SEMANTIC_ESTIMATE_UNCONFIRMED", status: 409 });
    // Chưa xác nhận thì không được tạo tài liệu hay bản nháp nào.
    expect(state.documents).toHaveLength(0);
    expect(state.inserted).toHaveLength(0);
  });

  it("từ chối tài liệu vượt trần số câu trước khi gọi provider", async () => {
    await expect(ingest(`# Chương\n\n${"Một câu ngắn. ".repeat(1200)}`, {
      chunkingProfile: "semantic-v1",
      confirmedEmbeddingCalls: 1200,
    })).rejects.toMatchObject({ code: "KB_SEMANTIC_DOCUMENT_TOO_LARGE", status: 422 });
    expect(state.documents).toHaveLength(0);
  });

  it("cập nhật trạng thái và số liệu của tài liệu sau khi cắt", async () => {
    const result = await ingest("# Chương một\n\nNội dung hướng dẫn tập luyện cơ bản.");
    expect(state.documents[0]).toMatchObject({ status: "chunked", chunkCount: result.chunkCount });
    expect(result.documentId).toBe("doc_1");
  });
});
