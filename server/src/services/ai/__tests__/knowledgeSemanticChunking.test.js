import { describe, expect, it, vi } from "vitest";

import {
  estimateSemanticChunking,
  MAX_SENTENCES,
  semanticChunkDocument,
  splitSentences,
} from "../knowledgeSemanticChunking.service.js";

const DIMS = 8;
const unit = (index) => Array.from({ length: DIMS }, (_, i) => (i === index % DIMS ? 1 : 0));

/**
 * Stands in for the embedding provider: every window about topic A gets one vector,
 * every window about topic B gets an orthogonal one, so the only large distance in
 * the document sits exactly on the topic boundary.
 */
const topicEmbedder = (marker) => vi.fn(async (windows) => ({
  results: windows.map((window) => (window.includes(marker) ? unit(1) : unit(0))),
  errors: [],
}));

const topicA = "Tăng tiến tải là nền tảng của chương trình sức mạnh. ".repeat(4);
const topicB = "CHUDE_B Ngủ đủ giấc giúp cơ thể phục hồi sau buổi tập. ".repeat(4);
const document = `${topicA}${topicB}`;

describe("splitSentences", () => {
  it("tách theo dấu kết câu", () => {
    expect(splitSentences("Câu một. Câu hai! Câu ba?")).toHaveLength(3);
  });

  it("không cắt ở dấu chấm thập phân", () => {
    expect(splitSentences("Tăng 2.5 kg mỗi tuần là hợp lý.")).toHaveLength(1);
  });

  it("không cắt sau chữ viết tắt", () => {
    expect(splitSentences("Theo TS. Nguyễn thì nên tập chậm lại.")).toHaveLength(1);
  });

  it("tách ở dòng trống dù không có dấu kết câu", () => {
    expect(splitSentences("Đoạn một\n\nĐoạn hai")).toHaveLength(2);
  });
});

describe("estimateSemanticChunking", () => {
  it("báo số câu và số lượt embedding mà không gọi provider", () => {
    const estimate = estimateSemanticChunking("Câu một. Câu hai. Câu ba.");
    expect(estimate).toEqual({ sentenceCount: 3, embeddingCalls: 3, withinLimit: true });
  });

  it("đánh dấu vượt trần cho tài liệu quá dài", () => {
    const estimate = estimateSemanticChunking("Một câu ngắn. ".repeat(MAX_SENTENCES + 5));
    expect(estimate.withinLimit).toBe(false);
  });
});

describe("semanticChunkDocument", () => {
  it("cắt đúng chỗ đổi chủ đề", async () => {
    const embedMany = topicEmbedder("CHUDE_B");
    const { chunks, profile } = await semanticChunkDocument(document, {
      embedMany, maxChars: 4000, minChars: 10,
    });
    expect(profile).toBe("semantic-v1");
    expect(chunks).toHaveLength(2);
    // Chunk đầu không dính chủ đề B, toàn bộ chủ đề B nằm ở chunk sau. Ranh giới
    // lệch sớm một câu là đặc tính của cửa sổ ba câu, nên không khẳng định chunk
    // thứ hai bắt đầu đúng bằng câu B đầu tiên.
    expect(chunks[0].text).not.toContain("CHUDE_B");
    expect(chunks[1].text.match(/CHUDE_B/g)).toHaveLength(4);
  });

  it("chunk vẫn là lát cắt nguyên văn của nguồn", async () => {
    const { chunks } = await semanticChunkDocument(document, {
      embedMany: topicEmbedder("CHUDE_B"), maxChars: 4000, minChars: 10,
    });
    for (const chunk of chunks) {
      expect(document.slice(chunk.startIndex, chunk.startIndex + chunk.text.length))
        .toBe(chunk.text);
    }
  });

  it("nhóm vượt budget được chẻ tiếp để không phá hợp đồng kích thước", async () => {
    const { chunks } = await semanticChunkDocument(document, {
      embedMany: topicEmbedder("CHUDE_B"), maxChars: 150, overlapChars: 20, minChars: 10,
    });
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks.every((chunk) => chunk.text.length <= 150)).toBe(true);
  });

  it("gộp nhóm quá ngắn theo minChars", async () => {
    const many = await semanticChunkDocument(document, {
      embedMany: topicEmbedder("CHUDE_B"), maxChars: 4000, minChars: 10,
    });
    const few = await semanticChunkDocument(document, {
      embedMany: topicEmbedder("CHUDE_B"), maxChars: 4000, minChars: 100000,
    });
    expect(few.chunks.length).toBeLessThanOrEqual(many.chunks.length);
  });

  it("ném lỗi nghiệp vụ khi vượt trần số câu, không gọi provider", async () => {
    const embedMany = vi.fn();
    await expect(semanticChunkDocument("Câu ngắn. ".repeat(MAX_SENTENCES + 5), { embedMany }))
      .rejects.toMatchObject({ code: "KB_SEMANTIC_DOCUMENT_TOO_LARGE", expose: true });
    expect(embedMany).not.toHaveBeenCalled();
  });

  it("provider lỗi thì degrade về cắt theo cấu trúc và khai báo đúng profile", async () => {
    const embedMany = vi.fn().mockRejectedValue(new Error("provider down"));
    const result = await semanticChunkDocument(document, { embedMany, maxChars: 400 });
    expect(result.profile).toBe("recursive-v1");
    expect(result.stats.degradedFrom).toBe("embedding_failed");
    expect(result.chunks.length).toBeGreaterThan(0);
  });

  it("thiếu vector cho một câu cũng degrade, không cắt bằng dữ liệu thiếu", async () => {
    const embedMany = vi.fn(async (windows) => ({
      results: windows.map((_window, index) => (index === 1 ? null : unit(0))),
      errors: [{ index: 1, error: new Error("timeout") }],
    }));
    const result = await semanticChunkDocument(document, { embedMany, maxChars: 400 });
    expect(result.profile).toBe("recursive-v1");
    expect(result.stats.degradedFrom).toBe("embedding_incomplete");
  });

  it("tài liệu quá ngắn thì không gọi provider", async () => {
    const embedMany = vi.fn();
    const result = await semanticChunkDocument("Một câu duy nhất.", { embedMany });
    expect(embedMany).not.toHaveBeenCalled();
    expect(result.stats.embeddingCalls).toBe(0);
  });

  it("ghi lại số câu và số lượt embedding đã dùng", async () => {
    const { stats } = await semanticChunkDocument(document, {
      embedMany: topicEmbedder("CHUDE_B"), maxChars: 4000, minChars: 10,
    });
    expect(stats.sentenceCount).toBeGreaterThan(2);
    expect(stats.embeddingCalls).toBe(stats.sentenceCount);
    expect(stats.degradedFrom).toBeNull();
  });
});
