import ChatDataUse, { ChatPrivacyLink } from "./ChatDataUse";

export default function ChatConsentCard({ headingRef, guest = false, question = "", onAgree }) {
  return (
    <section
      aria-labelledby="chat-consent-title"
      className="mx-auto flex w-full max-w-3xl flex-col gap-3 rounded-3xl border border-gray-200 bg-gray-50 p-5 text-[15px] leading-relaxed text-gray-600 sm:p-6 dark:border-white/10 dark:bg-[#1f1f20] dark:text-gray-300"
    >
      {question && (
        <div className="mb-2 rounded-2xl border border-gray-200 bg-white px-4 py-3 dark:border-white/10 dark:bg-[#131314]">
          <p className="text-[13px] text-gray-500 dark:text-gray-400">Câu hỏi của bạn</p>
          <p className="max-h-24 overflow-y-auto break-words text-gray-900 dark:text-white">{question}</p>
        </div>
      )}
      <h2
        id="chat-consent-title"
        ref={headingRef}
        tabIndex={-1}
        className="font-sans text-lg font-semibold normal-case leading-snug text-gray-900 outline-none dark:text-white"
      >
        Trước khi trò chuyện
      </h2>
      <ChatDataUse guest={guest} />
      <p>Bạn chỉ cần đồng ý một lần trên trình duyệt này.</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button
          type="button"
          onClick={onAgree}
          className="min-h-12 w-full rounded-[14px] bg-emerald-700 px-5 py-2.5 font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 motion-reduce:transition-none sm:w-auto dark:bg-emerald-400 dark:text-emerald-950 dark:hover:bg-emerald-300 dark:focus-visible:ring-offset-[#1f1f20]"
        >
          {question ? "Đồng ý và gửi câu hỏi" : "Đồng ý xử lý dữ liệu và trò chuyện"}
        </button>
        <ChatPrivacyLink />
      </div>
    </section>
  );
}
