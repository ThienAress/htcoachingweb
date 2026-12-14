import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";

import { extractDocumentText } from "../knowledgeDocumentText.service.js";
import { resolveDocumentType } from "../../../middlewares/knowledgeDocumentUpload.js";

/** Builds a real PDF in memory so the parser is exercised, not stubbed. */
const buildPdf = async (pages) => {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const line of pages) {
    const page = pdf.addPage([400, 400]);
    if (line) page.drawText(line, { x: 40, y: 340, size: 14, font });
  }
  return Buffer.from(await pdf.save());
};

const upload = (name, buffer) => ({ originalname: name, buffer });

describe("extractDocumentText", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.KB_PDF_MAX_PAGES;
  });

  it("đọc markdown và chuẩn hóa xuống dòng về \\n", async () => {
    const buffer = Buffer.from("# Tiêu đề\r\n\r\nNội dung.\r\n", "utf8");
    await expect(extractDocumentText(buffer, "text/markdown")).resolves.toEqual({
      text: "# Tiêu đề\n\nNội dung.\n",
      pageCount: 1,
    });
  });

  it("từ chối định dạng ngoài danh sách cho phép", async () => {
    await expect(extractDocumentText(Buffer.from("x"), "application/zip"))
      .rejects.toMatchObject({ code: "KB_DOCUMENT_TYPE_UNSUPPORTED", expose: true });
  });

  it("từ chối tệp rỗng", async () => {
    await expect(extractDocumentText(Buffer.alloc(0), "text/plain"))
      .rejects.toMatchObject({ code: "KB_DOCUMENT_TEXT_UNAVAILABLE" });
  });

  it("lấy được chữ từ PDF thật và đánh dấu từng trang", async () => {
    const buffer = await buildPdf(["Nguyen tac tang tien tai", "Phuc hoi va ngu du giac"]);
    const result = await extractDocumentText(buffer, "application/pdf");
    expect(result.pageCount).toBe(2);
    expect(result.text).toContain("## Trang 1");
    expect(result.text).toContain("## Trang 2");
    expect(result.text).toContain("Nguyen tac tang tien tai");
  });

  it("báo lỗi nghiệp vụ khi PDF không có chữ nào", async () => {
    const buffer = await buildPdf([null, null]);
    await expect(extractDocumentText(buffer, "application/pdf"))
      .rejects.toMatchObject({ code: "KB_DOCUMENT_TEXT_UNAVAILABLE", expose: true });
  });

  it("từ chối PDF vượt trần số trang", async () => {
    process.env.KB_PDF_MAX_PAGES = "1";
    vi.resetModules();
    const { extractDocumentText: bounded } = await import("../knowledgeDocumentText.service.js");
    const buffer = await buildPdf(["Trang mot", "Trang hai"]);
    await expect(bounded(buffer, "application/pdf"))
      .rejects.toMatchObject({ code: "KB_DOCUMENT_TEXT_UNAVAILABLE" });
  });

  it("báo lỗi thân thiện khi PDF hỏng, không lộ chi tiết thư viện", async () => {
    const broken = Buffer.from("%PDF-1.7\nnot actually a pdf", "utf8");
    await expect(extractDocumentText(broken, "application/pdf")).rejects.toSatisfy((error) =>
      error.code === "KB_DOCUMENT_TEXT_UNAVAILABLE" &&
      !/pdf\.js|unpdf|stack|TypeError/i.test(error.message));
  });
});

describe("resolveDocumentType", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("nhận .md, .txt và .pdf đúng chữ ký", async () => {
    const pdf = await buildPdf(["Noi dung"]);
    expect(resolveDocumentType(upload("a.md", Buffer.from("# x")))).toEqual({ mimeType: "text/markdown" });
    expect(resolveDocumentType(upload("a.txt", Buffer.from("x")))).toEqual({ mimeType: "text/plain" });
    expect(resolveDocumentType(upload("a.pdf", pdf))).toEqual({ mimeType: "application/pdf" });
  });

  it("từ chối .pdf không bắt đầu bằng %PDF-", () => {
    expect(resolveDocumentType(upload("fake.pdf", Buffer.from("MZ\u0000\u0000\u0000"))))
      .toHaveProperty("error");
  });

  it("từ chối PDF được đổi đuôi thành .txt", async () => {
    const pdf = await buildPdf(["Noi dung"]);
    expect(resolveDocumentType(upload("disguised.txt", pdf))).toHaveProperty("error");
  });

  it("từ chối tệp văn bản chứa byte NUL", () => {
    expect(resolveDocumentType(upload("binary.txt", Buffer.from([0x61, 0x00, 0x62]))))
      .toHaveProperty("error");
  });

  it("từ chối phần mở rộng ngoài danh sách", () => {
    expect(resolveDocumentType(upload("script.js", Buffer.from("x")))).toHaveProperty("error");
  });
});
