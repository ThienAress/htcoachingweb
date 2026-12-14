import { safeLog } from "../../utils/safeLogger.js";

/**
 * Text extraction for uploaded knowledge documents.
 *
 * Everything here runs on a file an admin supplied, so the file is untrusted input.
 * The rules that keep it safe, and must not be relaxed:
 * - text only — never render a page, never rasterise, never fetch a remote resource
 *   a PDF points at, never evaluate JavaScript embedded in a PDF;
 * - bounded — a page ceiling and a wall-clock timeout, so a crafted file cannot pin
 *   the event loop;
 * - quiet — failures log a metadata allowlist, never a byte of document content.
 */

export const SUPPORTED_DOCUMENT_TYPES = Object.freeze([
  "text/markdown",
  "text/plain",
  "application/pdf",
]);

const MAX_PDF_PAGES = Math.min(
  Math.max(Number(process.env.KB_PDF_MAX_PAGES) || 300, 1),
  2000,
);
const PDF_TIMEOUT_MS = Math.min(
  Math.max(Number(process.env.KB_PDF_TIMEOUT_MS) || 30000, 1000),
  120000,
);

const unavailable = (message) =>
  Object.assign(new Error(message), {
    code: "KB_DOCUMENT_TEXT_UNAVAILABLE",
    expose: true,
  });

const unsupported = () =>
  Object.assign(
    new Error("Định dạng tệp này chưa được hỗ trợ. Bạn hãy tải lên tệp .md, .txt hoặc .pdf."),
    { code: "KB_DOCUMENT_TYPE_UNSUPPORTED", expose: true },
  );

/** Normalises EOL so chunk offsets mean the same thing on every platform. */
const normalizeText = (value) => String(value).replace(/\r\n?/g, "\n");

const withTimeout = async (promise, timeoutMs, onTimeout) => {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_resolve, reject) => {
        timer = setTimeout(() => reject(onTimeout()), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
};

async function extractPdfText(buffer) {
  // Imported lazily so a deployment that never ingests a PDF does not pay for the
  // pdf.js bundle at boot.
  const { extractText, getDocumentProxy } = await import("unpdf");
  const document = await getDocumentProxy(new Uint8Array(buffer), {
    // Belt and braces on top of unpdf's serverless build: no script execution, no
    // external font or map fetches, no embedded-JS side effects.
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
  });
  if (document.numPages > MAX_PDF_PAGES) {
    throw unavailable(
      `Tệp có ${document.numPages} trang, vượt giới hạn ${MAX_PDF_PAGES} trang. Bạn hãy tách tệp rồi tải lại.`,
    );
  }
  const { text, totalPages } = await extractText(document, { mergePages: false });
  return { pages: Array.isArray(text) ? text : [text], pageCount: totalPages };
}

/**
 * Reads a document's text.
 *
 * @returns {Promise<{ text: string, pageCount: number }>}
 * @throws  `KB_DOCUMENT_TYPE_UNSUPPORTED` or `KB_DOCUMENT_TEXT_UNAVAILABLE`, both
 *          safe to show the admin: the message says what to do, never why it broke.
 */
export async function extractDocumentText(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw unavailable("Tệp rỗng hoặc không đọc được. Bạn hãy kiểm tra rồi tải lại.");
  }
  if (!SUPPORTED_DOCUMENT_TYPES.includes(mimeType)) throw unsupported();

  if (mimeType !== "application/pdf") {
    const text = normalizeText(buffer.toString("utf8"));
    if (!text.trim()) {
      throw unavailable("Tệp không có nội dung chữ nào. Bạn hãy kiểm tra rồi tải lại.");
    }
    return { text, pageCount: 1 };
  }

  let extracted;
  try {
    extracted = await withTimeout(
      extractPdfText(buffer),
      PDF_TIMEOUT_MS,
      () => unavailable("Tệp PDF mất quá nhiều thời gian để đọc. Bạn hãy thử tệp nhỏ hơn."),
    );
  } catch (error) {
    if (error?.code === "KB_DOCUMENT_TEXT_UNAVAILABLE") throw error;
    safeLog.error("kb.document_text_extraction_failed", error, {
      mimeType,
      byteLength: buffer.length,
    });
    throw unavailable(
      "Không đọc được nội dung tệp PDF này. Tệp có thể bị khóa bằng mật khẩu hoặc đã hỏng; bạn hãy thử tệp .md hoặc .txt.",
    );
  }

  // Page markers survive into chunking, so a draft can say which page it came from.
  const text = normalizeText(
    extracted.pages
      .map((page, index) => `\n## Trang ${index + 1}\n\n${String(page || "").trim()}`)
      .join("\n"),
  ).trim();
  const body = extracted.pages.join("").trim();
  if (!body) {
    safeLog.warn("kb.document_text_empty", "PDF carried no extractable text", {
      mimeType,
      byteLength: buffer.length,
      pageCount: extracted.pageCount,
    });
    throw unavailable(
      "Tệp PDF này chỉ chứa ảnh nên không lấy được chữ. Bạn hãy dùng bản có chữ, hoặc tải lên tệp .md hay .txt.",
    );
  }
  return { text, pageCount: extracted.pageCount };
}
