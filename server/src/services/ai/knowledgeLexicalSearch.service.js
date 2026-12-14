import { withKnowledgeEvidenceDefaults } from "../../utils/knowledgeBase.js";
import { buildKnowledgeRetrievalFilter } from "./retrievalRuntime.js";

/**
 * Keyword retrieval over the knowledge base, running beside vector search.
 *
 * Why this exists: vector similarity is weak on proper nouns. This project keeps
 * exercise names in English by house rule ("Bulgarian Split Squat"), and those are
 * exactly the tokens an embedding blurs into neighbouring concepts. A lexical hit on
 * the literal name rescues entries the vector stage ranks too low to return.
 *
 * It is a second opinion, not a second gate: candidates come back through the same
 * `buildKnowledgeRetrievalFilter` the vector path uses, so nothing unpublished,
 * unreviewed, stale or of the wrong embedding version can enter this way.
 */

const PROJECTION = {
  question: 1,
  answer: 1,
  category: 1,
  tags: 1,
  status: 1,
  embeddingStatus: 1,
  embeddingVersion: 1,
  sources: 1,
  evidenceLevel: 1,
  reviewStatus: 1,
  freshnessClass: 1,
  reviewDueAt: 1,
  reviewedAt: 1,
  revision: 1,
  score: { $meta: "textScore" },
};

/**
 * Minimum raw `textScore` a row must reach to be offered as a candidate.
 *
 * Without a floor this channel is dangerous rather than useful: a Vietnamese query
 * shares common tokens ("cách", "tập", "bài") with much of the corpus, every one of
 * those weak hits comes back, and min–max scaling then promotes the best of the
 * noise to 1.0 — clearing any similarity threshold downstream. The field weights on
 * the index mean a question or tag match scores far above an incidental word in an
 * answer body, so a floor near 1 keeps the former and drops the latter.
 *
 * Provisional: the value to settle on comes from the eval-corpus comparison this
 * step is verified with, not from intuition.
 */
const MIN_TEXT_SCORE = Math.max(Number(process.env.KB_LEXICAL_MIN_SCORE) || 1, 0);

/**
 * Scales raw `textScore` into [0,1] by min–max over this result set.
 *
 * MongoDB's text score is unbounded and only comparable within one query, so an
 * absolute threshold on the scaled value would mean nothing — which is why the raw
 * floor above does the filtering and this only orders what survived. A single
 * result, or an all-equal set, scores 1: it is the best lexical answer there is.
 */
const normalizeScores = (rows) => {
  const scores = rows.map((row) => Number(row.score) || 0);
  const max = Math.max(...scores);
  const min = Math.min(...scores);
  const span = max - min;
  return rows.map((row, index) => ({
    ...row,
    similarity: span === 0 ? 1 : (scores[index] - min) / span,
  }));
};

/**
 * @param {import("mongoose").Model} KnowledgeEntry
 * @param {string} query
 * @returns {Promise<object[]>} candidates tagged `matchSource: "lexical"`
 */
export async function searchKnowledgeLexically(KnowledgeEntry, query, options = {}) {
  const text = String(query || "").trim();
  if (!text || text.length > 500) return [];

  const filter = {
    ...buildKnowledgeRetrievalFilter({
      embeddingVersion: options.embeddingVersion,
      category: options.category,
    }),
    ...(options.reviewFilter || {}),
    $text: { $search: text },
  };

  let rows;
  try {
    rows = await KnowledgeEntry.find(filter, PROJECTION)
      .sort({ score: { $meta: "textScore" } })
      .limit(Math.min(Math.max(Number(options.limit) || 3, 1), 40))
      .lean();
  } catch {
    // No text index, or an unsupported query: the vector stage already has an
    // answer, so a lexical failure must not take the whole search down with it.
    return [];
  }
  if (!Array.isArray(rows) || rows.length === 0) return [];

  // A row without a usable text score is not a text-search result, whatever it is.
  const strong = rows.filter((row) => (Number(row.score) || 0) >= MIN_TEXT_SCORE);
  if (strong.length === 0) return [];

  return normalizeScores(strong).map((row) =>
    withKnowledgeEvidenceDefaults({
      ...row,
      score: undefined,
      matchedQuestion: row.question,
      matchSource: "lexical",
    }),
  );
}
