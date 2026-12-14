// Shared cap for KB selection; shorter caller deadlines and cancellation still apply.
export const KNOWLEDGE_SELECTION_TIMEOUT_MS = 30_000;

// Chat prefers a prompt answer over waiting on a slow upstream selector: a selection
// that exceeds this budget degrades to a KB miss instead of failing the turn.
export const CHAT_KNOWLEDGE_SELECTION_TIMEOUT_MS = 12_000;

// Follow-up rewriting runs on every short follow-up turn and falls back to the old
// regex join on failure, so it gets a short budget. The owner's ceiling is a p95
// increase of at most 1500ms per follow-up turn (docs/plans/113, Step 7).
export const QUERY_REWRITE_TIMEOUT_MS = Math.min(
  Math.max(Number(process.env.KB_QUERY_REWRITE_TIMEOUT_MS) || 1200, 200),
  1500,
);
