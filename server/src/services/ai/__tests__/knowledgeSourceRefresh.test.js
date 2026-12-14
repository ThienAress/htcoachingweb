import { describe, expect, it } from "vitest";

import { buildReviewQueue, reviewReason } from "../knowledgeSourceRefresh.service.js";

const NOW = new Date("2026-10-27T00:00:00.000Z").getTime();
const DAY = 24 * 60 * 60 * 1000;
const at = (days) => new Date(NOW + days * DAY);

const entry = (id, overrides = {}) => ({
  _id: id,
  question: `Câu hỏi ${id}`,
  category: "training",
  reviewStatus: "reviewed",
  freshnessClass: "stable",
  reviewDueAt: at(-1),
  usageCount: 0,
  lastUsedAt: null,
  ...overrides,
});

describe("reviewReason", () => {
  it("đánh dấu quá hạn khi đã qua ngày review", () => {
    expect(reviewReason(entry("a", { reviewDueAt: at(-3) }), NOW)).toBe("overdue");
  });

  it("đánh dấu sắp đến hạn trong cửa sổ của freshnessClass", () => {
    expect(reviewReason(entry("a", { freshnessClass: "stable", reviewDueAt: at(5) }), NOW)).toBe("due_soon");
    expect(reviewReason(entry("b", { freshnessClass: "stable", reviewDueAt: at(20) }), NOW)).toBeNull();
  });

  it("cho bằng chứng dễ cũ cửa sổ cảnh báo dài hơn", () => {
    const dueIn = { reviewDueAt: at(20) };
    expect(reviewReason(entry("a", { freshnessClass: "time_sensitive", ...dueIn }), NOW)).toBe("due_soon");
    expect(reviewReason(entry("b", { freshnessClass: "periodic", ...dueIn }), NOW)).toBeNull();
  });

  it("mục bị gắn cờ stale luôn cần xem lại dù chưa tới hạn", () => {
    expect(reviewReason(entry("a", { reviewStatus: "stale", reviewDueAt: at(365) }), NOW)).toBe("stale_flag");
  });

  it("mục không có hạn review và không bị gắn cờ thì không vào hàng đợi", () => {
    expect(reviewReason(entry("a", { reviewDueAt: null }), NOW)).toBeNull();
  });
});

describe("buildReviewQueue", () => {
  it("ưu tiên mục dùng nhiều khi cùng mức quá hạn", () => {
    const queue = buildReviewQueue(
      [
        entry("ít-dùng", { reviewDueAt: at(-2), usageCount: 1 }),
        entry("dùng-nhiều", { reviewDueAt: at(-2), usageCount: 500 }),
      ],
      { now: NOW },
    );
    expect(queue.map((item) => item._id)).toEqual(["dùng-nhiều", "ít-dùng"]);
  });

  it("quá hạn lâu vẫn thắng mục dùng nhiều mới chớm hết hạn", () => {
    const queue = buildReviewQueue(
      [
        entry("mới-hết-hạn", { reviewDueAt: at(-1), usageCount: 1000 }),
        entry("quá-hạn-lâu", { reviewDueAt: at(-60), usageCount: 1 }),
      ],
      { now: NOW },
    );
    expect(queue[0]._id).toBe("quá-hạn-lâu");
  });

  it("bỏ qua mục chưa tới cửa sổ cảnh báo", () => {
    const queue = buildReviewQueue([entry("còn-xa", { reviewDueAt: at(120) })], { now: NOW });
    expect(queue).toEqual([]);
  });

  it("nêu rõ lý do cho từng mục trong hàng đợi", () => {
    const queue = buildReviewQueue(
      [
        entry("a", { reviewDueAt: at(-1) }),
        entry("b", { reviewDueAt: at(3) }),
        entry("c", { reviewStatus: "stale", reviewDueAt: null }),
      ],
      { now: NOW },
    );
    expect(queue.map((item) => item.reason).sort()).toEqual(["due_soon", "overdue", "stale_flag"]);
  });

  it("bound limit và không bao giờ vượt trần cứng", () => {
    const entries = Array.from({ length: 300 }, (_, i) => entry(String(i), { reviewDueAt: at(-1) }));
    expect(buildReviewQueue(entries, { now: NOW, limit: 5 })).toHaveLength(5);
    expect(buildReviewQueue(entries, { now: NOW, limit: 9999 })).toHaveLength(100);
  });

  it("chịu được đầu vào không phải mảng", () => {
    expect(buildReviewQueue(null)).toEqual([]);
  });

  it("không sửa dữ liệu đầu vào", () => {
    const input = [entry("a", { reviewDueAt: at(-1) })];
    const snapshot = JSON.stringify(input);
    buildReviewQueue(input, { now: NOW });
    expect(JSON.stringify(input)).toBe(snapshot);
  });
});
