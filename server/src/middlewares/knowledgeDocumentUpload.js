import path from "path";
import multer from "multer";

/**
 * Upload gate for knowledge source documents.
 *
 * Kept separate from every other upload on purpose: this is the only path that
 * feeds a parser (`unpdf`) with an admin-supplied file, so its limits should be
 * changeable without touching avatar or coaching uploads.
 */

const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

const ALLOWED = Object.freeze({
  ".md": "text/markdown",
  ".markdown": "text/markdown",
  ".txt": "text/plain",
  ".pdf": "application/pdf",
});

// `file.mimetype` is whatever the client declared, so it decides nothing on its own.
const documentFileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname || "").toLowerCase();
  if (!ALLOWED[ext]) {
    return cb(new Error("Chỉ nhận tệp .md, .txt hoặc .pdf"));
  }
  cb(null, true);
};

export const uploadKnowledgeDocument = multer({
  storage: multer.memoryStorage(),
  fileFilter: documentFileFilter,
  limits: { fileSize: MAX_DOCUMENT_BYTES, files: 1 },
}).single("document");

/**
 * Resolves the real content type from the extension and the file's leading bytes.
 * A `.pdf` that does not start with `%PDF-` is rejected rather than handed to the
 * PDF parser, and a text upload must decode as UTF-8 without NUL bytes.
 *
 * @returns {{ mimeType: string } | { error: string }}
 */
export function resolveDocumentType(file) {
  if (!file?.buffer?.length) return { error: "Chưa có tệp nào được tải lên" };
  const ext = path.extname(file.originalname || "").toLowerCase();
  const mimeType = ALLOWED[ext];
  if (!mimeType) return { error: "Chỉ nhận tệp .md, .txt hoặc .pdf" };

  const header = file.buffer.subarray(0, 5).toString("latin1");
  if (mimeType === "application/pdf") {
    if (header !== "%PDF-") return { error: "Tệp .pdf này không đúng định dạng PDF" };
    return { mimeType };
  }
  if (header.startsWith("%PDF-")) {
    return { error: "Tệp PDF phải có phần mở rộng .pdf" };
  }
  // A NUL byte means this is binary wearing a text extension.
  if (file.buffer.includes(0)) {
    return { error: "Tệp văn bản không đọc được. Bạn hãy lưu lại ở dạng UTF-8 rồi tải lên." };
  }
  return { mimeType };
}

export const KNOWLEDGE_DOCUMENT_MAX_BYTES = MAX_DOCUMENT_BYTES;
