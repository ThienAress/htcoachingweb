import { Router } from "express";
import { protect, requireRoles } from "../middlewares/auth.middleware.js";
import { csrfProtection } from "../middlewares/csrf.js";
import { prepareStagingAiAcceptanceSearch, settleStagingAiAcceptanceHandler } from "../middlewares/stagingAiAcceptance.js";
import { getEditorialState, repairEditorialDraft } from "../controllers/knowledgeEditorialRepair.controller.js";
import { uploadKnowledgeDocument } from "../middlewares/knowledgeDocumentUpload.js";
import {
  validateKnowledgeDocumentChunks,
  validateKnowledgeDocumentId,
  validateKnowledgeDocumentList,
  validateKnowledgeDocumentUpload,
} from "../middlewares/validation.js";
import {
  createDocument,
  deleteDocument,
  getDocumentChunks,
  getDocuments,
} from "../controllers/knowledgeIngestion.controller.js";
import {
  getEntries,
  createEntry,
  updateEntry,
  deleteEntry,
  createFromConversation,
  searchEntries,
  getStats,
  getReviewQueue,
  regenerateEmbedding,
  mergeVariant,
  getVariants,
  deleteVariant,
  getAllConversations,
  getFullConversation,
  getCategories,
  suggestFromConversations,
  reviewConversationFeedback,
} from "../controllers/knowledgeBase.controller.js";

const router = Router();

// Tất cả routes cần admin auth
router.use(protect, requireRoles("admin"));

// Read-only routes (không cần CSRF)
router.get("/", getEntries);
router.get("/search", prepareStagingAiAcceptanceSearch, settleStagingAiAcceptanceHandler(searchEntries));
router.get("/stats", getStats);
router.get("/review-queue", getReviewQueue);
router.get("/categories", getCategories);
router.get("/conversations", getAllConversations);
router.get("/conversations/:id", getFullConversation);
router.get("/:id/editorial-state", getEditorialState);

// Mutating routes (cần CSRF)
router.post("/", csrfProtection, createEntry);
router.put("/:id", csrfProtection, updateEntry);
router.put("/:id/editorial-repair", csrfProtection, repairEditorialDraft);
router.delete("/:id", csrfProtection, deleteEntry);
router.post("/from-conversation", csrfProtection, createFromConversation);
router.post("/ai-suggest", csrfProtection, suggestFromConversations);
router.post(
  "/feedback/:conversationId/:messageId/review",
  csrfProtection,
  reviewConversationFeedback,
);
router.post("/:id/regenerate-embedding", csrfProtection, regenerateEmbedding);
router.post("/:id/merge", csrfProtection, mergeVariant);
router.get("/:id/variants", getVariants);
router.delete("/:id/variants/:variantId", csrfProtection, deleteVariant);

// Nạp tài liệu nguồn (tài nguyên riêng, không trùng với các pattern "/:id/..." ở trên).
router.get("/documents", validateKnowledgeDocumentList, getDocuments);
router.get("/documents/:id/chunks", validateKnowledgeDocumentChunks, getDocumentChunks);
router.post(
  "/documents",
  csrfProtection,
  uploadKnowledgeDocument,
  validateKnowledgeDocumentUpload,
  createDocument,
);
router.delete("/documents/:id", csrfProtection, validateKnowledgeDocumentId, deleteDocument);

export default router;
