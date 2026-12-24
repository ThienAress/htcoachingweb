import { useLayoutEffect, useRef, useState } from "react";
import { Check, ShieldCheck, X } from "lucide-react";

import ChatDataUse, { ChatPrivacyLink } from "./ChatDataUse";

const QUIET_BUTTON =
  "min-h-12 rounded-[14px] border border-gray-300 px-4 py-2.5 font-semibold text-gray-900 transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 motion-reduce:transition-none dark:border-white/20 dark:text-white dark:hover:bg-white/10";

export default function ChatPrivacyDialog({ guest = false, onWithdraw, onClose }) {
  const dialogRef = useRef(null);
  const [confirming, setConfirming] = useState(false);

  // Hộp thoại gốc của trình duyệt tự giữ tiêu điểm bên trong; đóng trước khi gỡ để trả tiêu điểm về nút đã mở.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="chat-privacy-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        // Esc chỉ đóng hộp này, không đóng cả khung chat.
        if (event.key === "Escape") event.stopPropagation();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-2xl bg-white p-0 text-[15px] leading-relaxed text-gray-600 shadow-2xl backdrop:bg-zinc-950/60 dark:bg-[#17191e] dark:text-gray-300"
    >
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-gray-200 py-3.5 pl-5 pr-3 dark:border-white/10">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200">
            <ShieldCheck size={20} aria-hidden="true" />
          </span>
          <h2
            id="chat-privacy-title"
            className="min-w-0 flex-1 font-sans text-lg font-semibold normal-case leading-snug text-gray-900 dark:text-white"
          >
            {confirming ? "Rút lại đồng ý?" : "Quyền riêng tư"}
          </h2>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 motion-reduce:transition-none dark:text-gray-400 dark:hover:bg-white/10"
          >
            <X size={19} aria-hidden="true" />
          </button>
        </header>
        {confirming ? (
          <div className="flex flex-col gap-3.5 overflow-y-auto p-5">
            <p>
              HT Assistant sẽ ngừng nhận câu hỏi trên trình duyệt này. Các cuộc trò chuyện cũ vẫn còn.
            </p>
            <p>Muốn dùng lại, bạn chỉ cần đồng ý lần nữa.</p>
            <div className="mt-1.5 grid grid-cols-2 gap-3">
              <button type="button" autoFocus onClick={() => setConfirming(false)} className={QUIET_BUTTON}>
                Giữ nguyên
              </button>
              <button
                type="button"
                onClick={onWithdraw}
                className="min-h-12 rounded-[14px] bg-emerald-700 px-4 py-2.5 font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 motion-reduce:transition-none dark:bg-emerald-400 dark:text-emerald-950 dark:hover:bg-emerald-300 dark:focus-visible:ring-offset-[#17191e]"
              >
                Rút lại
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3.5 overflow-y-auto p-5">
            <ChatDataUse guest={guest} />
            <ChatPrivacyLink />
            <p className="flex items-center gap-2.5 rounded-xl bg-emerald-50 px-3.5 py-3 font-medium text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200">
              <Check size={18} aria-hidden="true" className="shrink-0" />
              Bạn đã đồng ý trên trình duyệt này.
            </p>
            <button type="button" onClick={() => setConfirming(true)} className={QUIET_BUTTON}>
              Rút lại đồng ý
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
