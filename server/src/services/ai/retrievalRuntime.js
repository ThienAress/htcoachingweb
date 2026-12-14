import { validateKnowledgeEntryPrivacy } from "./knowledgePrivacy.js";

const RETRIEVABLE_EVIDENCE_LEVELS = Object.freeze([
  "editor_reviewed",
  "source_backed",
  "canonical_internal",
]);
const CANONICAL_INTERNAL_CATEGORIES = Object.freeze([
  "service",
  "hlv",
  "platform",
]);
const internalCategorySet = new Set(CANONICAL_INTERNAL_CATEGORIES);

// The retrieval channels a candidate may come from. Exported because the eval
// evaluator validates golden cases against the same allowlist: two private copies
// would silently disagree the moment a channel is added, and the evaluator would
// reject cases for channels that production already serves.
export const KNOWLEDGE_MATCH_SOURCES = Object.freeze([
  "primary",
  "variant",
  "content",
  "lexical",
]);
const MATCH_SOURCES = new Set(KNOWLEDGE_MATCH_SOURCES);

// Reciprocal Rank Fusion constant. 60 is the value from the original TREC work and
// the one every comparable system uses; it flattens the curve enough that a single
// list's top hit cannot dominate an entry that several lists agree on.
const RRF_K = 60;

// Chat answers still take the top few, but KB selection asks for a wider candidate
// pool and then lets the selector narrow it, so the shared cap sits above that need.
export const KNOWLEDGE_RETRIEVAL_MAX_LIMIT = 40;

const toTime = (value) => {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  return new Date(value).getTime();
};

export function isKnowledgeEntryStale(entry, { now = Date.now() } = {}) {
  if (entry?.reviewStatus === "stale") return true;
  if (entry?.reviewDueAt === null || entry?.reviewDueAt === undefined) {
    return false;
  }
  const dueAt = toTime(entry.reviewDueAt);
  const referenceTime = toTime(now);
  return (
    !Number.isFinite(dueAt) ||
    !Number.isFinite(referenceTime) ||
    dueAt <= referenceTime
  );
}

export function buildKnowledgeRetrievalFilter({
  embeddingVersion,
  category,
  requireVariants = false,
  requireContentEmbeddings = false,
}) {
  if (typeof embeddingVersion !== "string" || !embeddingVersion.trim()) {
    throw new Error("Knowledge retrieval requires an embedding version");
  }
  return {
    status: "published",
    embeddingStatus: "ready",
    embeddingVersion,
    reviewStatus: "reviewed",
    evidenceLevel: { $in: [...RETRIEVABLE_EVIDENCE_LEVELS] },
    $nor: [
      {
        category: { $in: [...CANONICAL_INTERNAL_CATEGORIES] },
        evidenceLevel: { $ne: "canonical_internal" },
      },
      {
        category: { $nin: [...CANONICAL_INTERNAL_CATEGORIES] },
        evidenceLevel: "canonical_internal",
      },
    ],
    ...(category && { category }),
    ...(requireVariants && { variantCount: { $gt: 0 } }),
    ...(requireContentEmbeddings && { contentEmbeddingStatus: "ready" }),
  };
}

export function isKnowledgeRetrievalEligible(
  entry,
  { embeddingVersion, now = Date.now() } = {},
) {
  if (!entry || typeof entry !== "object") return false;
  if (typeof embeddingVersion !== "string" || !embeddingVersion.trim()) {
    return false;
  }
  if (
    entry.status !== "published" ||
    entry.embeddingStatus !== "ready" ||
    entry.embeddingVersion !== embeddingVersion ||
    entry.reviewStatus !== "reviewed" ||
    !RETRIEVABLE_EVIDENCE_LEVELS.includes(entry.evidenceLevel)
  ) {
    return false;
  }
  if (
    internalCategorySet.has(entry.category) !==
    (entry.evidenceLevel === "canonical_internal")
  ) {
    return false;
  }

  return !isKnowledgeEntryStale(entry, { now });
}

export function rankKnowledgeCandidates(
  candidates,
  {
    embeddingVersion,
    limit = 3,
    threshold = 0.75,
    now = Date.now(),
  } = {},
) {
  if (!Array.isArray(candidates)) return [];
  const boundedLimit = Math.min(
    Math.max(Number(limit) || 3, 1),
    KNOWLEDGE_RETRIEVAL_MAX_LIMIT,
  );
  const numericThreshold = Number(threshold);
  const boundedThreshold = Number.isFinite(numericThreshold)
    ? Math.min(Math.max(numericThreshold, 0), 1)
    : 0.75;
  const merged = new Map();
  const bySource = new Map();

  for (const candidate of candidates) {
    if (!isKnowledgeRetrievalEligible(candidate, { embeddingVersion, now })) {
      continue;
    }
    const identity = candidate?._id ?? candidate?.entryId;
    const score = Number(candidate?.similarity);
    if (
      identity === null ||
      identity === undefined ||
      !Number.isFinite(score) ||
      score < boundedThreshold ||
      score > 1 ||
      !MATCH_SOURCES.has(candidate.matchSource)
    ) {
      continue;
    }
    // A previously imported/reviewed record can bypass the current write gate.
    // Exclude it before returning evidence IDs or prompt context.
    if (!validateKnowledgeEntryPrivacy(candidate).valid) continue;

    const key = String(identity);
    const existing = merged.get(key);
    if (!existing || score > Number(existing.similarity)) {
      merged.set(key, candidate);
    }
    const bucket = bySource.get(candidate.matchSource) || [];
    bucket.push({ key, score });
    bySource.set(candidate.matchSource, bucket);
  }

  // Fuse by rank, not by score. Each retrieval channel scores on its own scale —
  // cosine similarity and a normalised text score are not comparable numbers — so
  // comparing positions is the only honest way to combine them.
  const fused = new Map();
  for (const bucket of bySource.values()) {
    bucket.sort((left, right) => right.score - left.score);
    bucket.forEach(({ key }, rank) => {
      fused.set(key, (fused.get(key) || 0) + 1 / (RRF_K + rank + 1));
    });
  }

  // `similarity` stays the candidate's own score: callers log it and the admin UI
  // prints it as a match percentage. Only the ordering comes from fusion.
  return [...merged.values()]
    .sort((left, right) => {
      const byFusion = (fused.get(String(left._id ?? left.entryId)) || 0);
      const rightFusion = (fused.get(String(right._id ?? right.entryId)) || 0);
      if (rightFusion !== byFusion) return rightFusion - byFusion;
      return Number(right.similarity) - Number(left.similarity);
    })
    .slice(0, boundedLimit);
}
