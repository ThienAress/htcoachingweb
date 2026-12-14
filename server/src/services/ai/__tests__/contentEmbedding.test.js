import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildContentEmbeddings,
  clearEmbeddingCacheForTests,
  generateEmbeddingsBatch,
  CONTENT_EMBEDDING_PROFILE_ID,
  CONTENT_EMBEDDING_VERSION,
  CONTENT_INPUT_LIMIT,
  CONTENT_MATCH_WEIGHT,
  EMBEDDING_DIMENSION,
  EMBEDDING_VERSION,
  prepareEmbeddingInput,
  searchKnowledgeBase,
  splitAnswerForEmbedding,
} from "../embedding.service.js";
import KnowledgeEntry from "../../../models/KnowledgeEntry.js";

const unit = (index) =>
  Array.from({ length: EMBEDDING_DIMENSION }, (_, i) => (i === index ? 1 : 0));
const QUERY_VECTOR = unit(0);
const OTHER_VECTOR = unit(1);

const providerResponse = () => ({
  ok: true,
  json: vi.fn().mockResolvedValue({ embedding: { values: QUERY_VECTOR } }),
});

const leanFind = (entries) => ({
  select: vi.fn().mockReturnThis(),
  sort: vi.fn().mockReturnThis(),
  limit: vi.fn().mockReturnThis(),
  lean: vi.fn().mockResolvedValue(entries),
});

const storedEntry = (overrides = {}) => ({
  _id: "68c3cd2c192a76513568606d",
  question: "Creatine có cần nạp tải không?",
  answer: "Giai đoạn nạp tải dùng 20g mỗi ngày trong tuần đầu.",
  category: "training",
  tags: [],
  status: "published",
  embeddingStatus: "ready",
  embedding: OTHER_VECTOR,
  embeddingVersion: EMBEDDING_VERSION,
  variants: [],
  variantCount: 0,
  contentEmbeddings: [],
  evidenceLevel: "source_backed",
  reviewStatus: "reviewed",
  reviewDueAt: new Date("2099-01-01T00:00:00.000Z"),
  revision: 1,
  ...overrides,
});

describe("splitAnswerForEmbedding", () => {
  it("giữ nguyên câu trả lời ngắn thành một đoạn", () => {
    expect(splitAnswerForEmbedding("Đạm hỗ trợ mô cơ.")).toEqual(["Đạm hỗ trợ mô cơ."]);
  });

  it("trả rỗng cho câu trả lời trống", () => {
    expect(splitAnswerForEmbedding("   ")).toEqual([]);
  });

  it("cắt theo ranh giới câu chứ không cắt giữa câu", () => {
    const sentence = `${"a".repeat(300)}. `;
    const segments = splitAnswerForEmbedding(sentence.repeat(10), 1000);
    expect(segments.length).toBeGreaterThan(1);
    expect(segments.every((segment) => segment.length <= 1000)).toBe(true);
    expect(segments.every((segment) => segment.endsWith("."))).toBe(true);
  });

  it("không vượt quá ba đoạn dù câu trả lời rất dài", () => {
    const segments = splitAnswerForEmbedding(`${"b".repeat(500)}. `.repeat(40), 1000);
    expect(segments).toHaveLength(3);
  });

  it("vẫn lấy được phần đầu khi một câu dài hơn cả trần", () => {
    const segments = splitAnswerForEmbedding("c".repeat(5000), 1000);
    expect(segments[0]).toHaveLength(1000);
  });
});

describe("prepareEmbeddingInput với profile nội dung", () => {
  it("đặt câu hỏi làm title cho document", () => {
    const prepared = prepareEmbeddingInput("nội dung câu trả lời", {
      inputType: "document",
      profileId: CONTENT_EMBEDDING_PROFILE_ID,
      title: "Creatine là gì?",
    });
    expect(prepared).toMatchObject({
      text: "title: creatine là gì? | text: nội dung câu trả lời",
      version: CONTENT_EMBEDDING_VERSION,
    });
  });

  it("giữ nguyên dạng query để cùng không gian với embedding câu hỏi", () => {
    expect(prepareEmbeddingInput("creatine nạp tải", {
      inputType: "query",
      profileId: CONTENT_EMBEDDING_PROFILE_ID,
    }).text).toBe("task: question answering | query: creatine nạp tải");
  });

  it("nới trần lên 2000 ký tự cho document nội dung", () => {
    const text = "d".repeat(1500);
    expect(() => prepareEmbeddingInput(text, {
      inputType: "document",
      profileId: CONTENT_EMBEDDING_PROFILE_ID,
    })).not.toThrow();
    expect(CONTENT_INPUT_LIMIT).toBe(2000);
  });

  it("giữ trần 1000 ký tự cho embedding câu hỏi", () => {
    expect(() => prepareEmbeddingInput("e".repeat(1500))).toThrow(/1000 ký tự/);
  });
});

describe("buildContentEmbeddings", () => {
  beforeEach(() => {
    process.env.GEMINI_API_KEY = "test-key";
    clearEmbeddingCacheForTests();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    clearEmbeddingCacheForTests();
  });

  it("sinh vector cho nội dung và đánh dấu version riêng", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(providerResponse()));
    await expect(buildContentEmbeddings("Câu hỏi", "Câu trả lời.")).resolves.toEqual({
      contentEmbeddings: [{ text: "Câu trả lời.", embedding: QUERY_VECTOR }],
      contentEmbeddingStatus: "ready",
      contentEmbeddingVersion: CONTENT_EMBEDDING_VERSION,
    });
  });

  it("không ném khi provider lỗi, chỉ đánh dấu failed", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("provider down")));
    await expect(buildContentEmbeddings("Câu hỏi", "Câu trả lời.")).resolves.toEqual({
      contentEmbeddings: [],
      contentEmbeddingStatus: "failed",
      contentEmbeddingVersion: null,
    });
  });

  it("bỏ qua khi câu trả lời rỗng", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(buildContentEmbeddings("Câu hỏi", "")).resolves.toMatchObject({
      contentEmbeddingStatus: "pending",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("generateEmbeddingsBatch", () => {
  beforeEach(() => {
    process.env.GEMINI_API_KEY = "test-key";
    clearEmbeddingCacheForTests();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    clearEmbeddingCacheForTests();
  });

  it("trả vector theo đúng thứ tự đầu vào", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(providerResponse()));
    const { results, errors } = await generateEmbeddingsBatch(["một", "hai", "ba"]);
    expect(errors).toEqual([]);
    expect(results).toHaveLength(3);
    expect(results.every((vector) => vector?.length === EMBEDDING_DIMENSION)).toBe(true);
  });

  it("dùng lại cache nên text trùng không gọi provider lần nữa", async () => {
    const fetchMock = vi.fn().mockResolvedValue(providerResponse());
    vi.stubGlobal("fetch", fetchMock);
    await generateEmbeddingsBatch(["giống nhau", "giống nhau", "giống nhau"]);
    expect(fetchMock.mock.calls.length).toBeLessThan(3);
  });

  it("một phần tử lỗi không làm hỏng cả lô", async () => {
    let call = 0;
    vi.stubGlobal("fetch", vi.fn(async () => {
      call += 1;
      if (call === 2) throw new Error("provider down");
      return providerResponse();
    }));
    const { results, errors } = await generateEmbeddingsBatch(["a", "b", "c"]);
    expect(errors).toHaveLength(1);
    expect(results.filter(Boolean)).toHaveLength(2);
  });

  it("text rỗng được báo lỗi chứ không ném ra ngoài", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(providerResponse()));
    const { errors } = await generateEmbeddingsBatch([""]);
    expect(errors).toHaveLength(1);
  });
});

describe("truy xuất theo nội dung câu trả lời", () => {
  beforeEach(() => {
    process.env.GEMINI_API_KEY = "test-key";
    clearEmbeddingCacheForTests();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(providerResponse()));
    vi.spyOn(KnowledgeEntry, "exists").mockResolvedValue({ _id: "synthetic" });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    clearEmbeddingCacheForTests();
  });

  it("tìm ra entry qua nội dung khi cách diễn đạt câu hỏi khác hẳn", async () => {
    vi.spyOn(KnowledgeEntry, "find").mockReturnValue(leanFind([
      storedEntry({
        contentEmbeddings: [
          { text: "Giai đoạn nạp tải dùng 20g mỗi ngày.", embedding: QUERY_VECTOR },
        ],
      }),
    ]));

    const results = await searchKnowledgeBase("uống 20g creatine mỗi ngày tuần đầu có đúng không");

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      _id: "68c3cd2c192a76513568606d",
      matchSource: "content",
      matchedQuestion: "Creatine có cần nạp tải không?",
    });
  });

  it("chiết khấu điểm nội dung để câu hỏi khớp vẫn được ưu tiên", async () => {
    vi.spyOn(KnowledgeEntry, "find").mockReturnValue(leanFind([
      storedEntry({
        embedding: QUERY_VECTOR,
        contentEmbeddings: [{ text: "Nội dung.", embedding: QUERY_VECTOR }],
      }),
    ]));

    const [result] = await searchKnowledgeBase("creatine nạp tải");

    expect(result.matchSource).toBe("primary");
    expect(CONTENT_MATCH_WEIGHT).toBeLessThan(1);
  });

  it("entry chưa có content embedding vẫn truy xuất được như trước", async () => {
    vi.spyOn(KnowledgeEntry, "find").mockReturnValue(leanFind([
      storedEntry({ embedding: QUERY_VECTOR }),
    ]));

    const [result] = await searchKnowledgeBase("creatine nạp tải");

    expect(result).toMatchObject({ matchSource: "primary", similarity: 1 });
  });

  it("không trả vector nội dung ra ngoài kết quả", async () => {
    vi.spyOn(KnowledgeEntry, "find").mockReturnValue(leanFind([
      storedEntry({
        contentEmbeddings: [{ text: "Nội dung.", embedding: QUERY_VECTOR }],
      }),
    ]));

    const [result] = await searchKnowledgeBase("creatine nạp tải");

    expect(result.contentEmbeddings).toBeUndefined();
    expect(result.embedding).toBeUndefined();
  });
});
