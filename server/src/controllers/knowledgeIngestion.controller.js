import mongoose from "mongoose";
import KnowledgeDocument from "../models/KnowledgeDocument.js";
import KnowledgeEntry from "../models/KnowledgeEntry.js";
import { resolveDocumentType } from "../middlewares/knowledgeDocumentUpload.js";
import { ingestKnowledgeDocument } from "../services/ai/knowledgeIngestion.service.js";
import { publicErrorMessage } from "../utils/errorMessages.js";
import { sendApiError } from "../utils/sendApiError.js";

const MAX_PAGE_SIZE = 50;

const badRequest = (message) =>
  Object.assign(new Error(message), { status: 400, expose: true });

const notFound = () =>
  Object.assign(new Error("Không tìm thấy tài liệu"), { status: 404, expose: true });

const validId = (value) => mongoose.Types.ObjectId.isValid(value);

const publicDocument = (document) => ({
  _id: document._id,
  title: document.title,
  sourceType: document.sourceType,
  originUrl: document.originUrl,
  mimeType: document.mimeType,
  category: document.category,
  status: document.status,
  chunkingProfile: document.chunkingProfile,
  chunkCount: document.chunkCount,
  rejectedChunkCount: document.rejectedChunkCount,
  pageCount: document.pageCount,
  byteLength: document.byteLength,
  createdAt: document.createdAt,
  updatedAt: document.updatedAt,
});

/** POST /knowledge-base/documents — upload a source file and split it into drafts. */
export const createDocument = async (req, res) => {
  try {
    const resolved = resolveDocumentType(req.file);
    if (resolved.error) throw badRequest(resolved.error);

    const title = String(req.body?.title || req.file.originalname || "").trim();
    if (!title || title.length > 300) {
      throw badRequest("Tên tài liệu phải có và không quá 300 ký tự");
    }

    let sources = [];
    if (req.body?.sources) {
      try {
        sources = JSON.parse(req.body.sources);
      } catch {
        throw badRequest("Danh sách nguồn không đúng định dạng");
      }
      if (!Array.isArray(sources)) throw badRequest("Danh sách nguồn không đúng định dạng");
    }

    const result = await ingestKnowledgeDocument({
      buffer: req.file.buffer,
      mimeType: resolved.mimeType,
      title,
      category: String(req.body?.category || "general").trim(),
      sources,
      uploadedBy: req.user.id,
      chunkingProfile: req.body?.chunkingProfile === "semantic-v1" ? "semantic-v1" : "recursive-v1",
      confirmedEmbeddingCalls: req.body?.confirmedEmbeddingCalls,
    });

    return res.status(201).json({ success: true, data: result });
  } catch (error) {
    // The estimate is the whole point of this response: the client shows the number
    // and resubmits the same file with it confirmed.
    if (error?.code === "KB_SEMANTIC_ESTIMATE_UNCONFIRMED") {
      return res.status(409).json({
        success: false,
        code: error.code,
        message: publicErrorMessage(
          error,
          "Cắt theo ngữ nghĩa cần tạo vector cho từng câu. Bạn hãy xác nhận để tiếp tục.",
        ),
        estimate: error.estimate,
      });
    }
    return sendApiError(res, error, "kb.document_upload_failed", {
      fallbackMessage: "Không nạp được tài liệu. Bạn hãy thử lại.",
    });
  }
};

/** GET /knowledge-base/documents — paginated list, newest first. */
export const getDocuments = async (req, res) => {
  try {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), MAX_PAGE_SIZE);
    const [documents, total] = await Promise.all([
      KnowledgeDocument.find()
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      KnowledgeDocument.countDocuments(),
    ]);
    return res.json({
      success: true,
      data: documents.map(publicDocument),
      pagination: { page, limit, total },
    });
  } catch (error) {
    return sendApiError(res, error, "kb.document_list_failed", {
      fallbackMessage: "Không tải được danh sách tài liệu.",
    });
  }
};

/** GET /knowledge-base/documents/:id/chunks — the drafts this document produced. */
export const getDocumentChunks = async (req, res) => {
  try {
    if (!validId(req.params.id)) throw badRequest("Mã tài liệu không hợp lệ");
    const document = await KnowledgeDocument.findById(req.params.id).lean();
    if (!document) throw notFound();

    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), MAX_PAGE_SIZE);
    const filter = { "source.documentId": document._id };
    const [entries, total] = await Promise.all([
      KnowledgeEntry.find(filter)
        .select("question answer category status reviewStatus evidenceLevel source.documentOffset")
        .sort({ "source.documentOffset": 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      KnowledgeEntry.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      data: entries.map((entry) => ({
        _id: entry._id,
        question: entry.question,
        answer: entry.answer,
        category: entry.category,
        status: entry.status,
        reviewStatus: entry.reviewStatus,
        evidenceLevel: entry.evidenceLevel,
        documentOffset: entry.source?.documentOffset ?? null,
      })),
      pagination: { page, limit, total },
    });
  } catch (error) {
    return sendApiError(res, error, "kb.document_chunks_failed", {
      fallbackMessage: "Không tải được danh sách đoạn của tài liệu.",
    });
  }
};

/**
 * DELETE /knowledge-base/documents/:id — removes the document and the drafts it
 * produced. Entries a reviewer already published are kept: they have been checked
 * on their own merits and deleting them would silently remove live knowledge.
 */
export const deleteDocument = async (req, res) => {
  try {
    if (!validId(req.params.id)) throw badRequest("Mã tài liệu không hợp lệ");
    const document = await KnowledgeDocument.findById(req.params.id);
    if (!document) throw notFound();

    const { deletedCount } = await KnowledgeEntry.deleteMany({
      "source.documentId": document._id,
      status: "draft",
    });
    await document.deleteOne();

    return res.json({
      success: true,
      data: { deletedDrafts: deletedCount ?? 0 },
      message: "Đã xóa tài liệu và các bản nháp chưa duyệt của nó",
    });
  } catch (error) {
    return sendApiError(res, error, "kb.document_delete_failed", {
      fallbackMessage: "Không xóa được tài liệu.",
    });
  }
};
