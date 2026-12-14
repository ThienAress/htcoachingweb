import { describe, expect, it, vi } from "vitest";

import { searchKnowledgeLexically } from "../knowledgeLexicalSearch.service.js";
import { EMBEDDING_VERSION } from "../embeddingProfile.js";
import { rankKnowledgeCandidates } from "../retrievalRuntime.js";

const row = (id, score, overrides = {}) => ({
  _id: id,
  question: `Bulgarian Split Squat ${id}`,
  answer: "Giữ gối thẳng hàng mũi chân.",
  category: "training",
  tags: [],
  status: "published",
  embeddingStatus: "ready",
  embeddingVersion: EMBEDDING_VERSION,
  evidenceLevel: "source_backed",
  reviewStatus: "reviewed",
  reviewDueAt: null,
  revision: 1,
  score,
  ...overrides,
});

const modelReturning = (rows) => ({
  find: vi.fn().mockReturnValue({
    sort: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(rows),
  }),
});

const search = (model, query = "Bulgarian Split Squat", options = {}) =>
  searchKnowledgeLexically(model, query, { embeddingVersion: EMBEDDING_VERSION, ...options });

describe("searchKnowledgeLexically", () => {
  it("gắn matchSource lexical và chuẩn hóa điểm về [0,1]", async () => {
    const results = await search(modelReturning([row("a", 9), row("b", 5), row("c", 1)]));
    expect(results.map((item) => item.matchSource)).toEqual(["lexical", "lexical", "lexical"]);
    expect(results.map((item) => item.similarity)).toEqual([1, 0.5, 0]);
  });

  it("loại dòng có điểm thô dưới sàn", async () => {
    const results = await search(modelReturning([row("a", 9), row("b", 0.3)]));
    expect(results.map((item) => item._id)).toEqual(["a"]);
  });

  it("không trả gì khi mọi dòng đều dưới sàn", async () => {
    expect(await search(modelReturning([row("a", 0.2), row("b", 0.1)]))).toEqual([]);
  });

  it("dòng không có điểm text thì không phải kết quả tìm kiếm văn bản", async () => {
    expect(await search(modelReturning([row("a", undefined)]))).toEqual([]);
  });

  it("đi qua đúng bộ lọc truy xuất chung", async () => {
    const model = modelReturning([row("a", 9)]);
    await search(model, "squat", { category: "training" });
    const filter = model.find.mock.calls[0][0];
    expect(filter).toMatchObject({
      status: "published",
      reviewStatus: "reviewed",
      embeddingVersion: EMBEDDING_VERSION,
      category: "training",
      $text: { $search: "squat" },
    });
  });

  it("không ném khi chưa có text index, chỉ trả rỗng", async () => {
    const model = { find: vi.fn(() => { throw new Error("text index required"); }) };
    expect(await search(model)).toEqual([]);
  });

  it("bỏ qua truy vấn rỗng hoặc quá dài, không chạm database", async () => {
    const model = modelReturning([row("a", 9)]);
    expect(await search(model, "   ")).toEqual([]);
    expect(await search(model, "x".repeat(501))).toEqual([]);
    expect(model.find).not.toHaveBeenCalled();
  });
});

describe("hợp nhất thứ hạng bằng RRF", () => {
  const candidate = (id, similarity, matchSource) => ({
    _id: id,
    question: `Câu hỏi ${id}`,
    answer: "Nội dung công khai.",
    tags: [],
    sources: [],
    similarity,
    matchSource,
    status: "published",
    embeddingStatus: "ready",
    embeddingVersion: EMBEDDING_VERSION,
    evidenceLevel: "source_backed",
    reviewStatus: "reviewed",
    reviewDueAt: null,
  });

  const rank = (candidates, options = {}) =>
    rankKnowledgeCandidates(candidates, {
      embeddingVersion: EMBEDDING_VERSION,
      limit: 5,
      threshold: 0.5,
      ...options,
    });

  it("mục được cả hai kênh tìm thấy vượt lên mục chỉ một kênh tìm thấy", () => {
    const results = rank([
      candidate("only-vector", 0.95, "primary"),
      candidate("both", 0.9, "primary"),
      candidate("both", 1, "lexical"),
    ]);
    expect(results[0]._id).toBe("both");
  });

  it("giữ similarity gốc, không ghi đè bằng điểm RRF", () => {
    const [top] = rank([candidate("a", 0.88, "primary")]);
    expect(top.similarity).toBe(0.88);
  });

  it("một nguồn duy nhất thì thứ tự y hệt xếp theo similarity", () => {
    const results = rank([
      candidate("thấp", 0.6, "primary"),
      candidate("cao", 0.95, "primary"),
      candidate("giữa", 0.8, "primary"),
    ]);
    expect(results.map((item) => item._id)).toEqual(["cao", "giữa", "thấp"]);
  });

  it("không đưa mục dưới ngưỡng lên dù kênh từ khóa xếp hạng cao", () => {
    const results = rank([candidate("yếu", 0.2, "lexical")]);
    expect(results).toEqual([]);
  });

  it("loại matchSource ngoài danh sách cho phép", () => {
    expect(rank([candidate("lạ", 0.99, "guess")])).toEqual([]);
  });

  it("loại mục vi phạm quyền riêng tư dù kênh từ khóa tìm ra", () => {
    const leaky = candidate("rò rỉ", 0.99, "lexical");
    leaky.answer = "Khách Jane Trần số điện thoại 0912345678.";
    expect(rank([leaky])).toEqual([]);
  });
});
