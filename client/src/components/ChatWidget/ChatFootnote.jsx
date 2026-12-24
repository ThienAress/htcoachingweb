export default function ChatFootnote({ onOpenPrivacy, children }) {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-1.5 px-4 pt-1 pb-2 text-center text-xs text-gray-500 dark:text-gray-400">
      <span>HT Assistant là AI và có thể mắc sai sót.</span>
      <button
        type="button"
        onClick={onOpenPrivacy}
        className="inline-flex min-h-11 items-center rounded-lg px-1 font-semibold text-emerald-700 underline decoration-1 underline-offset-4 hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:text-emerald-300 dark:hover:text-emerald-200"
      >
        Quyền riêng tư
      </button>
      {children}
    </div>
  );
}
