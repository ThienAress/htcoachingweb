import { beforeEach, describe, expect, it, vi } from "vitest";

const logs = vi.hoisted(() => []);
vi.mock("../../../utils/safeLogger.js", () => ({
  safeLog: {
    info: (event, details) => logs.push({ event, details }),
    warn: (event, message, context) => logs.push({ event, message, context }),
    error: (event, error) => logs.push({ event, error: error?.message }),
  },
}));

import { rewriteFollowUpQuery, sanitizeRewrite } from "../knowledgeQueryRewrite.service.js";

const history = [
  { role: "user", content: "Goblet Squat tập sao cho đúng?" },
  { role: "assistant", content: "TRỢ_LÝ_BÍ_MẬT Giữ lưng thẳng và đẩy gối ra ngoài." },
];

const rewrite = (overrides = {}) =>
  rewriteFollowUpQuery({
    message: "mấy set?",
    priorMessages: history,
    fallbackQuery: "mấy set?",
    complete: vi.fn(async () => "Goblet Squat nên tập mấy set"),
    ...overrides,
  });

describe("rewriteFollowUpQuery", () => {
  beforeEach(() => {
    logs.length = 0;
  });

  it("viết lại follow-up ngắn thành câu độc lập", async () => {
    await expect(rewrite()).resolves.toEqual({
      query: "Goblet Squat nên tập mấy set",
      applied: true,
      reason: "rewritten",
    });
  });

  it("lượt đầu không gọi model", async () => {
    const complete = vi.fn();
    const result = await rewrite({ priorMessages: [], complete });
    expect(result).toEqual({ query: "mấy set?", applied: false, reason: "first_turn" });
    expect(complete).not.toHaveBeenCalled();
  });

  it("câu dài đã đủ ngữ cảnh thì không gọi model", async () => {
    const complete = vi.fn();
    const long = "Mình muốn hỏi kỹ về chương trình tập ".repeat(10);
    const result = await rewrite({ message: long, fallbackQuery: long, complete });
    expect(result.reason).toBe("standalone_length");
    expect(complete).not.toHaveBeenCalled();
  });

  it("chỉ gửi lượt user, không gửi câu trả lời của trợ lý", async () => {
    const complete = vi.fn(async () => "Goblet Squat nên tập mấy set");
    await rewrite({ complete });
    const sent = JSON.stringify(complete.mock.calls[0][0]);
    expect(sent).toContain("Goblet Squat tập sao cho đúng?");
    expect(sent).not.toContain("TRỢ_LÝ_BÍ_MẬT");
    expect(complete.mock.calls[0][0][0].content).toContain("untrusted data");
  });

  it("model lỗi thì rơi về truy vấn cũ, không ném", async () => {
    const result = await rewrite({
      fallbackQuery: "Goblet Squat tập sao cho đúng?\nmấy set?",
      complete: vi.fn(async () => { throw Object.assign(new Error("x"), { code: "DEEPSEEK_HTTP_500" }); }),
    });
    expect(result).toEqual({
      query: "Goblet Squat tập sao cho đúng?\nmấy set?",
      applied: false,
      reason: "provider_error",
    });
  });

  it("quá hạn thì rơi về truy vấn cũ với lý do timeout", async () => {
    const result = await rewrite({
      complete: vi.fn(async () => { throw Object.assign(new Error("slow"), { code: "DEEPSEEK_TIMEOUT" }); }),
    });
    expect(result).toMatchObject({ applied: false, reason: "timeout", query: "mấy set?" });
  });

  it("hết ngân sách thời gian của lượt chat thì không gọi model", async () => {
    const complete = vi.fn();
    const result = await rewrite({ deadlineAt: Date.now() - 1, complete });
    expect(result.reason).toBe("no_budget");
    expect(complete).not.toHaveBeenCalled();
  });

  it("người dùng đã rời đi thì dừng thay vì rơi về", async () => {
    const controller = new AbortController();
    controller.abort(new DOMException("cancel", "AbortError"));
    await expect(rewrite({
      signal: controller.signal,
      complete: vi.fn(async () => { throw new DOMException("cancel", "AbortError"); }),
    })).rejects.toMatchObject({ name: "AbortError" });
  });

  it.each([
    ["rỗng", ""],
    ["chỉ khoảng trắng", "   \n\t "],
    ["quá dài", "x".repeat(600)],
  ])("bỏ output %s", async (_name, output) => {
    const result = await rewrite({ complete: vi.fn(async () => output) });
    expect(result).toMatchObject({ applied: false, reason: "invalid_output", query: "mấy set?" });
  });

  it("bỏ câu viết lại có định danh dù câu gốc không có", async () => {
    const result = await rewrite({
      complete: vi.fn(async () => "Khách số điện thoại 0912345678 nên tập mấy set"),
    });
    expect(result).toMatchObject({ applied: false, reason: "privacy_blocked", query: "mấy set?" });
  });

  it("bỏ câu viết lại kéo email từ lượt trước vào", async () => {
    const result = await rewrite({
      complete: vi.fn(async () => "Gửi giáo án qua jane@example.com tập mấy set"),
    });
    expect(result).toMatchObject({ applied: false, reason: "privacy_blocked" });
  });

  it("tên bài tập tiếng Anh viết hoa không làm bản viết lại bị bỏ", async () => {
    // Cổng privacy hiện che "Bulgarian Split Squat" thành "[đã ẩn tên]"; nếu bước này coi
    // mọi lần che là rò định danh thì gần như mọi câu viết lại đều rơi về câu cũ.
    const result = await rewrite({
      complete: vi.fn(async () => "Bulgarian Split Squat nên tập mấy set"),
    });
    expect(result).toEqual({
      query: "Bulgarian Split Squat nên tập mấy set",
      applied: true,
      reason: "rewritten",
    });
  });

  it("không ghi nội dung câu hỏi hay câu viết lại vào log", async () => {
    await rewrite({
      complete: vi.fn(async () => { throw Object.assign(new Error("Goblet Squat"), { code: "DEEPSEEK_HTTP_500" }); }),
    });
    expect(JSON.stringify(logs)).not.toContain("mấy set");
    expect(JSON.stringify(logs)).not.toContain("Goblet");
  });
});

describe("sanitizeRewrite", () => {
  it("gộp về một dòng và bỏ ký tự điều khiển", () => {
    expect(sanitizeRewrite("Goblet Squat\nnên tập\u0007 mấy set")).toBe("Goblet Squat nên tập mấy set");
  });

  it("bỏ dấu nháy và nhãn model hay tự thêm", () => {
    expect(sanitizeRewrite('Câu hỏi: "Goblet Squat nên tập mấy set"')).toBe("Goblet Squat nên tập mấy set");
  });

  it("trả null cho output không dùng được", () => {
    expect(sanitizeRewrite("")).toBeNull();
    expect(sanitizeRewrite("y".repeat(501))).toBeNull();
  });
});
