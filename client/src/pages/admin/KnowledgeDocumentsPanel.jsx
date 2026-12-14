import { useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { FileText, Trash2, ChevronDown } from "lucide-react";
import {
  deleteKBDocument,
  getKBDocumentChunks,
  getKBDocuments,
} from "../../services/knowledgeBase.service";
import KnowledgeDocumentUploadForm from "./KnowledgeDocumentUploadForm";
import { useConfirmDialog } from "../../hooks/useConfirmDialog";
import { getUserErrorMessage } from "../../utils/errorMessages";

const STATUS_LABELS = {
  uploaded: "Đã tải lên",
  chunked: "Đã cắt đoạn",
  reviewed: "Đã duyệt",
  archived: "Đã lưu trữ",
};

const PROFILE_LABELS = {
  "recursive-v1": "Theo cấu trúc",
  "semantic-v1": "Theo ngữ nghĩa",
};

const formatSize = (bytes) => {
  const mb = Number(bytes || 0) / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(Math.round(Number(bytes || 0) / 1024), 1)} KB`;
};

function DocumentChunks({ documentId }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["kb-document-chunks", documentId],
    queryFn: ({ signal }) => getKBDocumentChunks(documentId, { limit: 50 }, signal),
    placeholderData: keepPreviousData,
  });

  if (isLoading) return <p className="px-4 py-3 text-sm text-gray-500">Đang tải các đoạn…</p>;
  if (isError) return <p className="px-4 py-3 text-sm text-red-600">Không tải được các đoạn của tài liệu này.</p>;

  const chunks = data?.data?.data || [];
  if (chunks.length === 0) {
    return <p className="px-4 py-3 text-sm text-gray-500">Tài liệu này chưa sinh đoạn nào.</p>;
  }

  return (
    <ul className="divide-y divide-gray-100">
      {chunks.map((chunk) => (
        <li key={chunk._id} className="px-4 py-3">
          <p className="text-sm font-medium text-gray-900">{chunk.question}</p>
          <p className="mt-1 line-clamp-2 text-sm text-gray-600">{chunk.answer}</p>
          <p className="mt-1 text-xs text-gray-400">
            Vị trí trong tài liệu: {chunk.documentOffset ?? "—"} · Trạng thái: chờ duyệt
          </p>
        </li>
      ))}
    </ul>
  );
}

export default function KnowledgeDocumentsPanel() {
  const queryClient = useQueryClient();
  const { confirm, dialog } = useConfirmDialog();
  const [expandedId, setExpandedId] = useState(null);

  const documentsQuery = useQuery({
    queryKey: ["kb-documents"],
    queryFn: ({ signal }) => getKBDocuments({ limit: 20 }, signal),
    placeholderData: keepPreviousData,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["kb-documents"] });
    queryClient.invalidateQueries({ queryKey: ["kb-entries"] });
  };

  const removeDocument = async (document) => {
    const confirmed = await confirm({
      title: "Xóa tài liệu",
      message: `Xóa "${document.title}" và các bản nháp chưa duyệt của nó? Các mục đã duyệt vẫn được giữ lại.`,
      confirmLabel: "Xóa",
      tone: "danger",
    });
    if (!confirmed) return;
    try {
      await deleteKBDocument(document._id);
      toast.success("Đã xóa tài liệu");
      queryClient.invalidateQueries({ queryKey: ["kb-documents"] });
    } catch (error) {
      toast.error(getUserErrorMessage(error, "Không xóa được tài liệu."));
    }
  };

  const documents = documentsQuery.data?.data?.data || [];

  return (
    <section className="rounded-2xl border border-gray-200 bg-white">
      <header className="flex items-center gap-2 border-b border-gray-100 px-4 py-3">
        <FileText className="h-5 w-5 text-emerald-600" aria-hidden="true" />
        <h2 className="text-base font-semibold text-gray-900">Tài liệu nguồn</h2>
      </header>

      <KnowledgeDocumentUploadForm onIngested={refresh} />

      {documentsQuery.isLoading && <p className="px-4 py-6 text-sm text-gray-500">Đang tải danh sách tài liệu…</p>}
      {documentsQuery.isError && (
        <p className="px-4 py-6 text-sm text-red-600">Không tải được danh sách tài liệu. Bạn hãy thử lại.</p>
      )}
      {!documentsQuery.isLoading && !documentsQuery.isError && documents.length === 0 && (
        <p className="px-4 py-6 text-sm text-gray-500">Chưa có tài liệu nào được nạp.</p>
      )}

      <ul className="divide-y divide-gray-100">
        {documents.map((document) => (
          <li key={document._id}>
            <div className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-gray-900">{document.title}</p>
                <p className="mt-0.5 text-xs text-gray-500">
                  {STATUS_LABELS[document.status] || document.status} ·{" "}
                  {document.chunkCount} đoạn
                  {document.rejectedChunkCount > 0 && ` · ${document.rejectedChunkCount} đoạn bị bỏ`} ·{" "}
                  {PROFILE_LABELS[document.chunkingProfile] || document.chunkingProfile} ·{" "}
                  {formatSize(document.byteLength)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpandedId(expandedId === document._id ? null : document._id)}
                aria-expanded={expandedId === document._id}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm text-gray-600 hover:bg-gray-50"
              >
                Xem đoạn
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${expandedId === document._id ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={() => removeDocument(document)}
                aria-label={`Xóa tài liệu ${document.title}`}
                className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {expandedId === document._id && (
              <div className="border-t border-gray-100 bg-gray-50">
                <DocumentChunks documentId={document._id} />
              </div>
            )}
          </li>
        ))}
      </ul>
      {dialog}
    </section>
  );
}
