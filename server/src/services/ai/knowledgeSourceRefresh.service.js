/**
 * Decides which knowledge entries deserve a reviewer's attention next.
 *
 * Pure and read-only: it ranks what it is given and never writes. Freshness is a
 * judgement call about evidence, so the decision to re-review, edit or archive
 * stays with a person; this only makes the queue honest about what matters most.
 *
 * Priority follows harm, not tidiness. An entry the assistant quotes every day and
 * whose review has lapsed is actively shaping answers on stale evidence, so it
 * outranks a rarely used entry that expired at the same time.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

// How soon a review deadline counts as "approaching". Shorter for evidence that
// goes out of date quickly, so time-sensitive claims surface before they lapse.
const LEAD_DAYS = Object.freeze({
  time_sensitive: 30,
  periodic: 14,
  stable: 7,
});

const toTime = (value) => {
  if (!value) return null;
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
};

/**
 * Usage weight on a log scale: the gap between 0 and 50 uses matters, the gap
 * between 500 and 550 does not. Without this a single popular entry would hold the
 * top of the queue forever.
 */
const usageWeight = (usageCount) => Math.log10(Math.max(Number(usageCount) || 0, 0) + 1);

/**
 * @returns {"overdue"|"due_soon"|"stale_flag"|null} why this entry needs a look
 */
export function reviewReason(entry, now = Date.now()) {
  if (entry?.reviewStatus === "stale") return "stale_flag";
  const dueAt = toTime(entry?.reviewDueAt);
  if (dueAt === null) return null;
  if (dueAt <= now) return "overdue";
  const leadDays = LEAD_DAYS[entry?.freshnessClass] ?? LEAD_DAYS.stable;
  return dueAt - now <= leadDays * DAY_MS ? "due_soon" : null;
}

/**
 * Builds the review queue, most urgent first.
 *
 * @param {object[]} entries  published entries with review metadata
 * @param {{ now?: number, limit?: number }} options
 * @returns {{ _id: any, question: string, reason: string, priority: number,
 *             reviewDueAt: any, usageCount: number, lastUsedAt: any }[]}
 */
export function buildReviewQueue(entries, { now = Date.now(), limit = 20 } = {}) {
  if (!Array.isArray(entries)) return [];
  const bounded = Math.min(Math.max(Number(limit) || 20, 1), 100);

  const queue = [];
  for (const entry of entries) {
    const reason = reviewReason(entry, now);
    if (!reason) continue;

    const dueAt = toTime(entry.reviewDueAt);
    // Days past the deadline, or negative while it is still ahead. An entry a month
    // overdue should outrank one due tomorrow even if the latter is used more.
    const overdueDays = dueAt === null ? 0 : (now - dueAt) / DAY_MS;
    const urgency = reason === "stale_flag" ? 30 : overdueDays;
    const priority = Number((urgency + usageWeight(entry.usageCount) * 10).toFixed(3));

    queue.push({
      _id: entry._id,
      question: entry.question,
      category: entry.category,
      reason,
      priority,
      reviewDueAt: entry.reviewDueAt ?? null,
      freshnessClass: entry.freshnessClass ?? null,
      usageCount: Number(entry.usageCount) || 0,
      lastUsedAt: entry.lastUsedAt ?? null,
    });
  }

  return queue.sort((left, right) => right.priority - left.priority).slice(0, bounded);
}
