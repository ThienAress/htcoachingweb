import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";

import {
  resolveDocumentType,
  uploadKnowledgeDocument,
} from "../knowledgeDocumentUpload.js";

const pdf = Buffer.from("%PDF-1.7\n");
const text = Buffer.from("Hướng dẫn tập luyện");
const extensionError = "Chỉ nhận tệp .md, .txt hoặc .pdf";

describe("resolveDocumentType", () => {
  it.each([
    ["guide.md", text, "text/markdown"],
    ["guide.markdown", text, "text/markdown"],
    ["guide.txt", text, "text/plain"],
    ["guide.pdf", pdf, "application/pdf"],
    ["guide.PDF", pdf, "application/pdf"],
  ])("resolves %s from its extension and bytes", (originalname, buffer, mimeType) => {
    expect(resolveDocumentType({ originalname, buffer })).toEqual({ mimeType });
  });

  it.each([
    ["missing file", undefined],
    ["missing buffer", { originalname: "guide.md" }],
    ["empty buffer", { originalname: "guide.txt", buffer: Buffer.alloc(0) }],
  ])("rejects a %s", (_, file) => {
    expect(resolveDocumentType(file)).toEqual({ error: "Chưa có tệp nào được tải lên" });
  });

  it.each(["guide.docx", "guide.exe", "guide"])("rejects %s even with PDF bytes", (originalname) => {
    expect(resolveDocumentType({ originalname, buffer: pdf })).toEqual({ error: extensionError });
  });

  it("requires the PDF signature at byte zero", () => {
    expect(resolveDocumentType({ originalname: "guide.pdf", buffer: Buffer.from(" %PDF-1.7") }))
      .toEqual({ error: "Tệp .pdf này không đúng định dạng PDF" });
  });

  it.each(["guide.md", "guide.txt"])("rejects PDF bytes in %s", (originalname) => {
    expect(resolveDocumentType({ originalname, buffer: pdf })).toEqual({
      error: "Tệp PDF phải có phần mở rộng .pdf",
    });
  });

  it("rejects a NUL byte inside a text file", () => {
    const buffer = Buffer.from("Phần một\0Phần hai");
    expect(resolveDocumentType({ originalname: "guide.txt", buffer })).toEqual({
      error: "Tệp văn bản không đọc được. Bạn hãy lưu lại ở dạng UTF-8 rồi tải lên.",
    });
  });
});

describe("documentFileFilter through Multer", () => {
  const app = express();
  app.post("/", (req, res) => {
    uploadKnowledgeDocument(req, res, (error) => {
      res.json({ error: error?.message, filename: req.file?.originalname });
    });
  });

  const upload = (filename) =>
    request(app).post("/").attach("document", pdf, { filename, contentType: "application/pdf" });

  it("accepts a PDF with an uppercase extension", async () => {
    const response = await upload("guide.PDF");
    expect(response.body).toEqual({ filename: "guide.PDF" });
  });

  it("rejects a disallowed extension even when the client declares application/pdf", async () => {
    const response = await upload("guide.exe");
    expect(response.body).toEqual({ error: extensionError });
  });
});
