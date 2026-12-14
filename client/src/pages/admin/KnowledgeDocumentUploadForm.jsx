import { useCallback, useState } from "react";
import { toast } from "react-toastify";
import { Upload } from "lucide-react";
import { uploadKBDocument } from "../../services/knowledgeBase.service";
import SelectField from "../../components/SelectField";
import { getUserErrorMessage } from "../../utils/errorMessages";

const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT = ".md,.markdown,.txt,.pdf";

/**
 * Upload form for a knowledge source document.
 *
 * Semantic chunking costs one embedding call per sentence, so the server refuses
 * the first attempt and answers with an estimate. The file never leaves the
 * browser in between: confirming re-sends the same local file with the number
 * attached, which keeps the server from having to store document text just to
 * remember an in-progress upload.
 */
export default function KnowledgeDocumentUploadForm({ onIngested }) {
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("general");
  const [profile, setProfile] = useState("recursive-v1");
  const [uploading, setUploading] = useState(false);
  const [fileError, setFileError] = useState("");
  const [estimate, setEstimate] = useState(null);

  const pickFile = useCallback((event) => {
    const picked = event.target.files?.[0] || null;
    setFile(picked);
    setEstimate(null);
    if (!picked) {
      setFileError("");
      return;
    }
    setFileError(picked.size > MAX_BYTES ? "Tệp vượt quá 10 MB. Bạn hãy tách nhỏ rồi tải lại." : "");
    if (!title.trim()) setTitle(picked.name.replace(/\.[^.]+$/, ""));
  }, [title]);

  const send = (confirmedEmbeddingCalls) => {
    const form = new FormData();
    form.append("document", file);
    form.append("title", title.trim() || file.name);
    form.append("category", category);
    form.append("chunkingProfile", profile);
    if (confirmedEmbeddingCalls != null) {
      form.append("confirmedEmbeddingCalls", String(confirmedEmbeddingCalls));
    }
    return uploadKBDocument(form);
  };

  const finish = (response, formElement) => {
    const { chunkCount = 0, rejectedCount = 0, degradedFrom } = response?.data?.data || {};
    toast.success(
      rejectedCount > 0
        ? `Đã tạo ${chunkCount} bản nháp chờ duyệt. ${rejectedCount} đoạn bị bỏ vì chứa thông tin cá nhân.`
        : `Đã tạo ${chunkCount} bản nháp chờ duyệt.`,
    );
    if (degradedFrom) {
      toast.warn("Không tạo được vector nên tài liệu đã được cắt theo cấu trúc.");
    }
    setFile(null);
    setTitle("");
    setEstimate(null);
    formElement?.reset();
    onIngested?.();
  };

  const submit = async (event) => {
    event.preventDefault();
    const formElement = event.target;
    if (!file) {
      setFileError("Bạn hãy chọn một tệp .md, .txt hoặc .pdf.");
      return;
    }
    if (fileError) return;

    setUploading(true);
    try {
      finish(await send(null), formElement);
    } catch (error) {
      const payload = error?.response?.data;
      if (payload?.code === "KB_SEMANTIC_ESTIMATE_UNCONFIRMED" && payload.estimate) {
        setEstimate({ ...payload.estimate, formElement });
      } else {
        toast.error(getUserErrorMessage(error, "Không nạp được tài liệu. Bạn hãy thử lại."));
      }
    } finally {
      setUploading(false);
    }
  };

  const confirmEstimate = async () => {
    if (!estimate) return;
    setUploading(true);
    try {
      finish(await send(estimate.embeddingCalls), estimate.formElement);
    } catch (error) {
      toast.error(getUserErrorMessage(error, "Không nạp được tài liệu. Bạn hãy thử lại."));
    } finally {
      setUploading(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-3 border-b border-gray-100 px-4 py-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label htmlFor="kb-document-file" className="mb-1 block text-sm font-medium text-gray-700">
          Tệp tài liệu
        </label>
        <input
          id="kb-document-file"
          type="file"
          accept={ACCEPT}
          onChange={pickFile}
          aria-describedby="kb-document-file-help"
          className="block w-full rounded-xl border border-gray-300 px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:text-emerald-700"
        />
        <p id="kb-document-file-help" className="mt-1 text-xs text-gray-500">
          Nhận .md, .txt hoặc .pdf, tối đa 10 MB. Tệp PDF chỉ chứa ảnh sẽ không lấy được chữ.
        </p>
        {fileError && <p className="mt-1 text-sm text-red-600">{fileError}</p>}
      </div>

      <div>
        <label htmlFor="kb-document-title" className="mb-1 block text-sm font-medium text-gray-700">
          Tên tài liệu
        </label>
        <input
          id="kb-document-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={300}
          placeholder="Ví dụ: Giáo trình NASM chương 7"
          className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
        />
      </div>

      <div>
        <label htmlFor="kb-document-category" className="mb-1 block text-sm font-medium text-gray-700">
          Nhóm nội dung
        </label>
        <SelectField
          id="kb-document-category"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          <option value="general">Chung</option>
          <option value="training">Tập luyện</option>
          <option value="nutrition">Dinh dưỡng</option>
          <option value="recovery">Phục hồi</option>
        </SelectField>
      </div>

      <div className="sm:col-span-2">
        <label htmlFor="kb-document-profile" className="mb-1 block text-sm font-medium text-gray-700">
          Cách cắt tài liệu
        </label>
        <SelectField
          id="kb-document-profile"
          value={profile}
          onChange={(event) => {
            setProfile(event.target.value);
            setEstimate(null);
          }}
        >
          <option value="recursive-v1">Theo cấu trúc — nhanh, không tốn lượt tạo vector</option>
          <option value="semantic-v1">Theo ngữ nghĩa — cắt đúng chỗ đổi ý, tốn lượt tạo vector</option>
        </SelectField>
      </div>

      {estimate && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 sm:col-span-2">
          <p className="text-sm text-amber-900">
            Tài liệu này có khoảng <strong>{estimate.sentenceCount}</strong> câu, cần{" "}
            <strong>{estimate.embeddingCalls}</strong> lượt tạo vector. Chi phí này chỉ tính một lần
            cho mỗi tài liệu, không tính theo mỗi câu hỏi của khách.
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={confirmEstimate}
              disabled={uploading}
              className="rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
            >
              {uploading ? "Đang cắt…" : "Xác nhận và cắt"}
            </button>
            <button
              type="button"
              onClick={() => setEstimate(null)}
              disabled={uploading}
              className="rounded-lg border border-amber-300 px-3 py-1.5 text-sm text-amber-900 disabled:opacity-60"
            >
              Hủy
            </button>
          </div>
        </div>
      )}

      <div className="sm:col-span-2">
        <button
          type="submit"
          disabled={uploading || !file || Boolean(fileError)}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          {uploading ? "Đang nạp tài liệu…" : "Nạp và cắt thành bản nháp"}
        </button>
        <p className="mt-2 text-xs text-gray-500">
          Mọi đoạn đều được tạo ở dạng bản nháp chờ duyệt; trợ lý chỉ dùng sau khi bạn duyệt.
        </p>
      </div>
    </form>
  );
}
