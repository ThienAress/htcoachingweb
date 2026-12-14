import mongoose from "mongoose";
import { MAX_KNOWLEDGE_SOURCES } from "../utils/knowledgeBase.js";
import { sourceSchema } from "./KnowledgeEntry.js";

export const KNOWLEDGE_DOCUMENT_STATUSES = Object.freeze([
  "uploaded",
  "chunked",
  "reviewed",
  "archived",
]);
export const KNOWLEDGE_CHUNKING_PROFILES = Object.freeze([
  "recursive-v1",
  "semantic-v1",
]);

/**
 * A source document an admin uploaded, and the record of how it was split.
 *
 * The document is provenance, not knowledge: nothing here is ever retrieved by the
 * assistant. It exists so every draft entry an ingest produces can name where it
 * came from, and so a re-ingest can be compared against the previous one.
 */
const knowledgeDocumentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 300 },
    sourceType: { type: String, enum: ["upload", "url"], required: true },
    originUrl: {
      type: String,
      default: null,
      maxlength: 2048,
      validate: {
        validator: (value) => {
          if (!value) return true;
          try {
            const url = new URL(value);
            // Same rule the entry sources use: HTTPS only, and never a URL that
            // carries credentials.
            return url.protocol === "https:" && !url.username && !url.password;
          } catch {
            return false;
          }
        },
        message: "originUrl phải là HTTPS và không chứa thông tin đăng nhập",
      },
    },
    mimeType: { type: String, required: true, trim: true, maxlength: 100 },
    // sha256 of the uploaded bytes, so the same file is recognisable on re-upload.
    checksum: { type: String, required: true, trim: true, match: /^[a-f0-9]{64}$/ },
    byteLength: { type: Number, required: true, min: 1 },
    pageCount: { type: Number, default: null, min: 0 },
    category: { type: String, default: "general", trim: true, maxlength: 60 },
    sources: {
      type: [sourceSchema],
      default: [],
      validate: {
        validator: (value) => value.length <= MAX_KNOWLEDGE_SOURCES,
        message: `Tối đa ${MAX_KNOWLEDGE_SOURCES} knowledge sources`,
      },
    },
    status: {
      type: String,
      enum: KNOWLEDGE_DOCUMENT_STATUSES,
      default: "uploaded",
      index: true,
    },
    chunkingProfile: {
      type: String,
      enum: KNOWLEDGE_CHUNKING_PROFILES,
      default: "recursive-v1",
    },
    chunkCount: { type: Number, default: 0, min: 0 },
    // Chunks that the privacy gate rejected. Counted, never stored: keeping the
    // text would put the very content the gate refused into the database.
    rejectedChunkCount: { type: Number, default: 0, min: 0 },
    chunkingStats: {
      sentenceCount: { type: Number, default: null, min: 0 },
      embeddingCalls: { type: Number, default: null, min: 0 },
      degradedFrom: { type: String, default: null, maxlength: 40 },
    },
    ingestError: { type: String, default: null, maxlength: 500, select: false },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
  },
  { timestamps: true },
);

knowledgeDocumentSchema.index({ checksum: 1, uploadedBy: 1 });
knowledgeDocumentSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model("KnowledgeDocument", knowledgeDocumentSchema);
