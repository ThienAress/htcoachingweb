import { describe, expect, it } from "vitest";

import { chunkDocument } from "../knowledgeChunking.service.js";

const paragraph = (seed, times) => `${seed} `.repeat(times).trim();

const document = [
  "# Giáo trình sức mạnh",
  "",
  "Phần mở đầu nói về nguyên tắc chung.",
  "",
  "## Nguyên tắc tăng tiến tải",
  "",
  paragraph("Tăng tiến tải là nền tảng của mọi chương trình.", 20),
  "",
  "## Phục hồi",
  "",
  paragraph("Ngủ đủ bảy tiếng mỗi đêm.", 15),
  "",
  "```js",
  "const progressiveOverload = true;",
  "```",
].join("\n");

describe("chunkDocument", () => {
  it("mỗi chunk là lát cắt nguyên văn của tài liệu gốc", () => {
    for (const chunk of chunkDocument(document, { maxChars: 600, overlapChars: 100 })) {
      expect(document.slice(chunk.startIndex, chunk.startIndex + chunk.text.length))
        .toBe(chunk.text);
    }
  });

  it("không có chunk nào vượt maxChars kể cả sau khi cộng overlap", () => {
    const chunks = chunkDocument(document, { maxChars: 600, overlapChars: 100 });
    expect(chunks.every((chunk) => chunk.text.length <= 600)).toBe(true);
  });

  it("startIndex tăng dần theo thứ tự chunk", () => {
    const starts = chunkDocument(document, { maxChars: 600, overlapChars: 100 })
      .map((chunk) => chunk.startIndex);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
  });

  it("chunk sau chồng lấn với chunk trước", () => {
    const chunks = chunkDocument(document, { maxChars: 600, overlapChars: 100 });
    const first = chunks[0];
    expect(chunks[1].startIndex).toBeLessThan(first.startIndex + first.text.length);
  });

  it("gắn đúng đường dẫn heading lồng nhau", () => {
    const chunks = chunkDocument(document, { maxChars: 600, overlapChars: 100 });
    expect(chunks[0].headingPath).toEqual(["Giáo trình sức mạnh"]);
    expect(chunks.some((chunk) =>
      chunk.headingPath.join(" > ") === "Giáo trình sức mạnh > Nguyên tắc tăng tiến tải")).toBe(true);
    expect(chunks.at(-1).headingPath).toEqual(["Giáo trình sức mạnh", "Phục hồi"]);
  });

  it("không cắt đôi khối mã", () => {
    const chunks = chunkDocument(document, { maxChars: 600, overlapChars: 100 });
    const fenced = chunks.find((chunk) => chunk.text.includes("const progressiveOverload"));
    expect(fenced.text).toContain("```js");
    expect(fenced.text.match(/```/g)).toHaveLength(2);
  });

  it("không tách heading khỏi đoạn ngay dưới nó khi còn vừa budget", () => {
    const short = "# Tiêu đề\n\nMột câu ngắn.";
    expect(chunkDocument(short, { maxChars: 600 })).toEqual([
      { text: short, startIndex: 0, headingPath: ["Tiêu đề"] },
    ]);
  });

  it("trả rỗng cho tài liệu trống hoặc chỉ khoảng trắng", () => {
    expect(chunkDocument("")).toEqual([]);
    expect(chunkDocument("   \n\n  ")).toEqual([]);
  });

  it("vẫn cắt được văn bản liền mạch không có dấu phân cách nào", () => {
    const blob = "x".repeat(2500);
    const chunks = chunkDocument(blob, { maxChars: 500, overlapChars: 0 });
    expect(chunks.every((chunk) => chunk.text.length <= 500)).toBe(true);
    expect(chunks.map((chunk) => chunk.text).join("")).toBe(blob);
  });

  it("giới hạn overlap để chunk vẫn tiến về phía trước, không giậm chân", () => {
    const chunks = chunkDocument(document, { maxChars: 400, overlapChars: 9999 });
    expect(chunks.every((chunk) => chunk.text.length <= 400)).toBe(true);
    // Mỗi chunk phải bắt đầu sau chunk trước; overlap không giới hạn sẽ làm
    // startIndex đứng yên và sinh vô hạn chunk trùng nhau.
    const starts = chunks.map((chunk) => chunk.startIndex);
    expect(starts.every((start, index) => index === 0 || start > starts[index - 1])).toBe(true);
    expect(chunks.at(-1).startIndex + chunks.at(-1).text.length).toBe(document.length);
  });
});
