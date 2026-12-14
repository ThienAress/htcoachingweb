import { createHash } from "node:crypto";
import KnowledgeDocument from "../../models/KnowledgeDocument.js";
import KnowledgeEntry from "../../models/KnowledgeEntry.js";
import { normalizeKnowledgeQuestion } from "../../utils/knowledgeBase.js";
import { safeLog } from "../../utils/safeLogger.js";
import { incrementMetric } from "../../observability/metrics.js";
import { chunkDocument } from "./knowledgeChunking.service.js";
import { extractDocumentText } from "./knowledgeDocumentText.service.js";
import { validateKnowledgeEntryPrivacy } from "./knowledgePrivacy.js";
import { generateEmbeddingsBatch } from "./embedding.service.js";
import {
  estimateSemanticChunking,
  semanticChunkDocument,
} from "./knowledgeSemanticChunking.service.js";

/**
 * Turns an uploaded document into review-pending draft entries.
 *
 * Two properties this module exists to guarantee:
 * 1. Nothing it writes is ever retrievable. Every entry is created as a `draft`
 *    with `reviewStatus: "needs_review"` and no embedding, so the retrieval filter
 *    cannot see it. A reviewer publishing it is the only path into the assistant.
 * 2. A chunk the privacy gate rejects is counted and dropped — never stored, never
 *    logged. Writing it to an error field would persist exactly what was refused.
 */

// Entry schema caps; a chunk that cannot fit is split or dropped, never truncated
// into a half-sentence that reads as a complete claim.
const MAX_QUESTION_CHARS = 500;
const MAX_ANSWER_CHARS = 5000;

export const documentChecksum = (buffer) =>
  createHash("sha256").update(buffer).digest("hex");

/** A chunk's heading path, or its opening sentence, as the draft's question. */
function draftQuestion(chunk, documentTitle) {
  const heading = chunk.headingPath.filter(Boolean).join(" — ").trim();
  if (heading) return heading.slice(0, MAX_QUESTION_CHARS);
  const sentence = chunk.text.split(/(?<=[.!?])\s/)[0]?.trim() || documentTitle;
  return sentence.slice(0, MAX_QUESTION_CHARS);
}

/**
 * Makes draft questions unique per document.
 *
 * `normalizedQuestion` carries a unique index, and a document legitimately produces
 * several chunks under one heading. Numbering them keeps every chunk instead of
 * letting all but the first fail to insert.
 */
function uniqueQuestions(chunks, documentTitle) {
  const used = new Map();
  return chunks.map((chunk) => {
    const base = draftQuestion(chunk, documentTitle);
    const key = normalizeKnowledgeQuestion(base);
    const seen = (used.get(key) || 0) + 1;
    used.set(key, seen);
    if (seen === 1) return base;
    const suffix = ` (phần ${seen})`;
    return `${base.slice(0, MAX_QUESTION_CHARS - suffix.length)}${suffix}`;
  });
}

/**
 * Reads a document, splits it, and inserts the surviving chunks as draft entries.
 *
 * @returns {Promise<{ documentId: string, chunkCount: number, rejectedCount: number,
 *                     duplicateCount: number }>}
 */
export async function ingestKnowledgeDocument({
  buffer,
  mimeType,
  title,
  category = "general",
  sources = [],
  originUrl = null,
  uploadedBy,
  chunkingProfile = "recursive-v1",
  confirmedEmbeddingCalls = null,
  maxChars,
  overlapChars,
}) {
  const { text, pageCount } = await extractDocumentText(buffer, mimeType);
  const semantic = chunkingProfile === "semantic-v1";

  // Semantic chunking spends one embedding call per sentence. Nothing is written
  // and nothing is sent to the provider until the admin has seen that number and
  // agreed to it, so an accidental upload cannot quietly run up a bill.
  if (semantic) {
    const estimate = estimateSemanticChunking(text);
    if (!estimate.withinLimit) {
      throw Object.assign(
        new Error(
          `Tài liệu có khoảng ${estimate.sentenceCount} câu, vượt giới hạn cho cách cắt theo ngữ nghĩa. Bạn hãy tách tài liệu hoặc chọn cắt theo cấu trúc.`,
        ),
        { code: "KB_SEMANTIC_DOCUMENT_TOO_LARGE", expose: true, status: 422 },
      );
    }
    if (Number(confirmedEmbeddingCalls) !== estimate.embeddingCalls) {
      throw Object.assign(
        new Error(
          `Cắt theo ngữ nghĩa cần khoảng ${estimate.embeddingCalls} lượt tạo vector cho tài liệu này. Bạn hãy xác nhận để tiếp tục.`,
        ),
        { code: "KB_SEMANTIC_ESTIMATE_UNCONFIRMED", expose: true, status: 409, estimate },
      );
    }
  }

  const document = await KnowledgeDocument.create({
    title,
    sourceType: originUrl ? "url" : "upload",
    originUrl,
    mimeType,
    checksum: documentChecksum(buffer),
    byteLength: buffer.length,
    pageCount,
    category,
    sources,
    chunkingProfile,
    uploadedBy,
  });

  let chunks;
  let usedProfile = "recursive-v1";
  let chunkingStats = {};
  if (semantic) {
    const outcome = await semanticChunkDocument(text, {
      maxChars,
      overlapChars,
      embedMany: (texts) => generateEmbeddingsBatch(texts, { inputType: "document" }),
    });
    chunks = outcome.chunks;
    // The profile recorded is the one that ran, not the one requested: a degraded
    // pass must not be labelled semantic.
    usedProfile = outcome.profile;
    chunkingStats = outcome.stats;
  } else {
    chunks = chunkDocument(text, { maxChars, overlapChars });
  }
  const questions = uniqueQuestions(chunks, title);

  const drafts = [];
  let rejectedCount = 0;
  for (const [index, chunk] of chunks.entries()) {
    const question = questions[index];
    const answer = chunk.text.slice(0, MAX_ANSWER_CHARS);
    const candidate = { question, answer, tags: [], sources };
    if (!validateKnowledgeEntryPrivacy(candidate).valid) {
      rejectedCount += 1;
      continue;
    }
    drafts.push({
      question,
      normalizedQuestion: normalizeKnowledgeQuestion(question),
      answer,
      category,
      tags: [],
      sources,
      // Source-backed because the document carries the provenance, but still
      // unreviewed: a human decides whether the split reads correctly.
      evidenceLevel: sources.length > 0 ? "source_backed" : "legacy_unverified",
      reviewStatus: "needs_review",
      status: "draft",
      embeddingStatus: "pending",
      revision: 1,
      source: { documentId: document._id, documentOffset: chunk.startIndex },
      createdBy: uploadedBy,
    });
  }

  let duplicateCount = 0;
  if (drafts.length > 0) {
    // Unordered so one collision with an existing question does not abandon the
    // rest of the document.
    const result = await KnowledgeEntry.insertMany(drafts, {
      ordered: false,
      rawResult: true,
      throwOnValidationError: false,
    }).catch((error) => {
      if (error?.writeErrors) return error.result ?? { insertedCount: 0 };
      throw error;
    });
    const inserted = result?.insertedCount ?? result?.nInserted ?? drafts.length;
    duplicateCount = drafts.length - inserted;
  }

  const chunkCount = drafts.length - duplicateCount;
  document.status = "chunked";
  document.chunkCount = chunkCount;
  document.rejectedChunkCount = rejectedCount;
  document.chunkingProfile = usedProfile;
  document.chunkingStats = {
    sentenceCount: chunkingStats.sentenceCount ?? null,
    embeddingCalls: chunkingStats.embeddingCalls ?? null,
    degradedFrom: chunkingStats.degradedFrom ?? null,
  };
  await document.save();

  if (rejectedCount > 0) incrementMetric("kb.ingest_privacy_rejections");
  safeLog.info("kb.document_ingested", {
    documentId: String(document._id),
    mimeType,
    pageCount,
    chunkCount,
    rejectedCount,
    duplicateCount,
  });

  return {
    documentId: String(document._id),
    chunkCount,
    rejectedCount,
    duplicateCount,
    chunkingProfile: usedProfile,
    degradedFrom: chunkingStats.degradedFrom ?? null,
  };
}
