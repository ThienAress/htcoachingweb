// Embedding + bounded vector search for the verified Knowledge Base.
import {
  incrementMetric,
  observeMetric,
} from "../../observability/metrics.js";
import { safeLog } from "../../utils/safeLogger.js";
import {
  recordGeminiRequest,
  recordGeminiResult,
} from "../../observability/providerUsageMetrics.js";
import { withKnowledgeEvidenceDefaults } from "../../utils/knowledgeBase.js";
import {
  buildKnowledgeRetrievalFilter,
  KNOWLEDGE_RETRIEVAL_MAX_LIMIT,
  rankKnowledgeCandidates,
} from "./retrievalRuntime.js";
import { searchKnowledgeLexically } from "./knowledgeLexicalSearch.service.js";
import {
  EMBEDDING_DIMENSION,
  EMBEDDING_MODEL,
  CONTENT_EMBEDDING_PROFILE_ID,
  CONTENT_EMBEDDING_VERSION,
  EMBEDDING_PROFILE_ID,
  EMBEDDING_VERSION,
  getEmbeddingProfile,
} from "./embeddingProfile.js";
export {
  CONTENT_EMBEDDING_PROFILE_ID,
  CONTENT_EMBEDDING_VERSION,
  EMBEDDING_DIMENSION,
  EMBEDDING_MODEL,
  EMBEDDING_PROFILE_ID,
  EMBEDDING_VERSION,
  LEGACY_EMBEDDING_PROFILE_ID,
  LEGACY_EMBEDDING_VERSION,
  QUESTION_ANSWERING_EMBEDDING_PROFILE_ID,
} from "./embeddingProfile.js";

const EMBEDDING_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const EMBEDDING_TIMEOUT_MS = Number(process.env.EMBEDDING_TIMEOUT_MS) || 15000;
const MAX_FALLBACK_ENTRIES = Number(process.env.KB_MAX_SCAN_ENTRIES) || 500;
// A body match is weaker evidence than a question match, so it is discounted rather
// than excluded: it should surface an entry nothing else found, not outrank a direct
// question hit of equal cosine.
export const CONTENT_MATCH_WEIGHT = 0.95;
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;
const embeddingCache = new Map();
const embeddingInFlight = new Map();

function normalizeEmbeddingText(text) {
  return String(text || "")
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

// Questions are short by nature; an answer segment is not, so the content profile
// gets its own ceiling instead of loosening the one question embeddings rely on.
const QUESTION_INPUT_LIMIT = 1000;
export const CONTENT_INPUT_LIMIT = 2000;
const CONTENT_TITLE_LIMIT = 200;

export function prepareEmbeddingInput(
  text,
  { inputType = "document", profileId = EMBEDDING_PROFILE_ID, title = "" } = {},
) {
  const profile = getEmbeddingProfile(profileId);
  if (!profile) throw new Error(`Embedding profile không được hỗ trợ: ${profileId}`);
  if (!new Set(["query", "document"]).has(inputType)) {
    throw new Error(`Embedding input type không được hỗ trợ: ${inputType}`);
  }
  const isContentDocument = profile.format === "content" && inputType === "document";
  const limit = isContentDocument ? CONTENT_INPUT_LIMIT : QUESTION_INPUT_LIMIT;
  const cleanText = normalizeEmbeddingText(text);
  if (!cleanText) throw new Error("Text rỗng, không thể tạo embedding");
  if (cleanText.length > limit) {
    throw new Error(`Text embedding vượt quá ${limit} ký tự`);
  }

  let preparedText = cleanText;
  if (profile.format === "question_answering") {
    preparedText =
      inputType === "query"
        ? `task: question answering | query: ${cleanText}`
        : `title: none | text: ${cleanText}`;
  } else if (profile.format === "content") {
    const cleanTitle = normalizeEmbeddingText(title).slice(0, CONTENT_TITLE_LIMIT);
    preparedText =
      inputType === "query"
        ? `task: question answering | query: ${cleanText}`
        : `title: ${cleanTitle || "none"} | text: ${cleanText}`;
  }
  return {
    inputType,
    profileId,
    text: preparedText,
    version: profile.version,
  };
}

function createLinkedSignal(externalSignal, timeoutMs) {
  const controller = new AbortController();
  const abortFromExternal = () => controller.abort(externalSignal?.reason);
  const timeout = setTimeout(
    () => controller.abort(new Error("Embedding request timed out")),
    timeoutMs,
  );

  if (externalSignal?.aborted) abortFromExternal();
  else externalSignal?.addEventListener("abort", abortFromExternal, { once: true });

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timeout);
      externalSignal?.removeEventListener("abort", abortFromExternal);
    },
  };
}

function getCachedEmbedding(key) {
  const cached = embeddingCache.get(key);
  if (!cached) return null;
  if (cached.expiresAt <= Date.now()) {
    embeddingCache.delete(key);
    return null;
  }
  return cached.vector;
}

function setCachedEmbedding(key, vector) {
  if (embeddingCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = embeddingCache.keys().next().value;
    embeddingCache.delete(oldestKey);
  }
  embeddingCache.set(key, {
    vector,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

function createAbortError(reason) {
  const error = new Error(reason?.message || "Embedding request aborted");
  error.name = "AbortError";
  return error;
}

function waitForEmbedding(promise, { signal, timeoutMs } = {}) {
  if (signal?.aborted) return Promise.reject(createAbortError(signal.reason));
  if (!signal && !timeoutMs) return promise;

  return new Promise((resolve, reject) => {
    let settled = false;
    let timeout = null;
    const cleanup = () => {
      if (timeout) clearTimeout(timeout);
      signal?.removeEventListener("abort", abort);
    };
    const settle = (handler) => (value) => {
      if (settled) return;
      settled = true;
      cleanup();
      handler(value);
    };
    const abort = () => {
      settle(reject)(createAbortError(signal.reason));
    };

    signal?.addEventListener("abort", abort, { once: true });
    if (timeoutMs) {
      timeout = setTimeout(
        () => settle(reject)(new Error("Embedding request timed out")),
        timeoutMs,
      );
    }
    promise.then(settle(resolve), settle(reject));
  });
}

async function requestEmbedding(preparedText, cacheKey) {
  // The provider deadline is independent from any one caller. This lets callers
  // stop waiting without cancelling an identical request shared by others.
  const providerTimeoutMs = Math.min(
    Math.max(EMBEDDING_TIMEOUT_MS, 3000),
    60000,
  );
  const linked = createLinkedSignal(undefined, providerTimeoutMs);
  const apiKey = process.env.GEMINI_API_KEY;
  const url = `${EMBEDDING_BASE_URL}/models/${EMBEDDING_MODEL}:embedContent`;
  let usage = {};

  try {
    recordGeminiRequest("embedding");
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        model: `models/${EMBEDDING_MODEL}`,
        content: { parts: [{ text: preparedText }] },
        outputDimensionality: EMBEDDING_DIMENSION,
      }),
      signal: linked.signal,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      usage = errorData?.usageMetadata || {};
      safeLog.warn("kb.embedding_provider_error", "Provider returned error", {
        status: response.status,
      });
      throw new Error(`Embedding provider trả HTTP ${response.status}`);
    }

    const data = await response.json();
    usage = data?.usageMetadata || {};
    const values = data?.embedding?.values;
    if (
      !Array.isArray(values) ||
      values.length !== EMBEDDING_DIMENSION ||
      values.some((value) => !Number.isFinite(value))
    ) {
      throw new Error("Embedding provider trả vector không hợp lệ");
    }

    setCachedEmbedding(cacheKey, values);
    recordGeminiResult("embedding", { success: true, usage });
    return values;
  } catch (error) {
    recordGeminiResult("embedding", { success: false, usage });
    incrementMetric("kb.embedding_failures");
    if (linked.signal.aborted) {
      throw new Error("Embedding provider phản hồi quá thời gian");
    }
    throw error;
  } finally {
    linked.cleanup();
  }
}

export async function generateEmbedding(text, options = {}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Embedding provider chưa được cấu hình");

  const prepared = prepareEmbeddingInput(text, {
    inputType: options.inputType || "document",
    profileId: options.profileId || EMBEDDING_PROFILE_ID,
  });
  const cacheKey = JSON.stringify([prepared.version, prepared.text]);

  const cached = getCachedEmbedding(cacheKey);
  if (cached) return cached;

  const callerTimeoutMs = options.timeoutMs
    ? Math.min(Math.max(Number(options.timeoutMs) || 3000, 3000), 60000)
    : null;
  let pending = embeddingInFlight.get(cacheKey);
  if (!pending) {
    pending = requestEmbedding(prepared.text, cacheKey);
    embeddingInFlight.set(cacheKey, pending);
    pending.then(
      () => {
        if (embeddingInFlight.get(cacheKey) === pending) {
          embeddingInFlight.delete(cacheKey);
        }
      },
      () => {
        if (embeddingInFlight.get(cacheKey) === pending) {
          embeddingInFlight.delete(cacheKey);
        }
      },
    );
  }

  return waitForEmbedding(pending, {
    signal: options.signal,
    timeoutMs: callerTimeoutMs,
  });
}

// How many embedding requests may be in flight at once. Gemini also exposes
// `:batchEmbedContents`, which would collapse these into one call, but that endpoint
// is unverified for EMBEDDING_MODEL — see docs/plans/113, Open Questions. Until
// somebody confirms it against a real key, bounded concurrency is the honest path:
// same results, more requests.
const EMBEDDING_CONCURRENCY = Math.min(
  Math.max(Number(process.env.KB_EMBEDDING_CONCURRENCY) || 4, 1),
  8,
);

/**
 * Embeds many texts, at most {@link EMBEDDING_CONCURRENCY} at a time.
 *
 * Reuses `generateEmbedding`, so the cache, the in-flight de-duplication and the
 * provider metrics behave exactly as they do for a single call. One text failing
 * does not fail the rest: that element comes back as `{ index, error }`, because a
 * caller chunking a document would rather lose one boundary than the whole pass.
 *
 * @returns {Promise<{ results: (number[]|null)[], errors: {index:number,error:Error}[] }>}
 */
export async function generateEmbeddingsBatch(texts, options = {}) {
  const inputs = Array.isArray(texts) ? texts : [];
  const results = new Array(inputs.length).fill(null);
  const errors = [];
  let cursor = 0;

  const worker = async () => {
    while (cursor < inputs.length) {
      const index = cursor++;
      if (options.signal?.aborted) return;
      try {
        results[index] = await generateEmbedding(inputs[index], options);
      } catch (error) {
        errors.push({ index, error });
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(EMBEDDING_CONCURRENCY, inputs.length) }, worker),
  );
  return { results, errors };
}

export const MAX_CONTENT_SEGMENTS = 3;

/**
 * Splits an answer into at most {@link MAX_CONTENT_SEGMENTS} embeddable segments,
 * cutting on sentence boundaries so a segment never ends mid-claim. Text past the
 * last segment is dropped on purpose: the opening of an answer carries the claim,
 * and silently embedding a truncated tail would be worse than embedding less.
 */
export function splitAnswerForEmbedding(answer, limit = CONTENT_INPUT_LIMIT) {
  const clean = String(answer || "").trim();
  if (!clean) return [];
  if (clean.length <= limit) return [clean];

  const sentences = clean.match(/[^.!?\n]+[.!?]*\s*|\n+/g) || [clean];
  const segments = [];
  let current = "";
  for (const sentence of sentences) {
    if (segments.length >= MAX_CONTENT_SEGMENTS) break;
    // A single sentence longer than the limit cannot be split on a boundary;
    // take the leading slice rather than dropping the sentence entirely.
    const piece = sentence.length > limit ? sentence.slice(0, limit) : sentence;
    if (current && current.length + piece.length > limit) {
      segments.push(current.trim());
      current = piece;
    } else {
      current += piece;
    }
  }
  if (current.trim() && segments.length < MAX_CONTENT_SEGMENTS) {
    segments.push(current.trim());
  }
  return segments.filter(Boolean);
}

/**
 * Builds the answer-body vectors for an entry. Never throws: content retrieval is
 * an improvement on top of question matching, so a provider hiccup must leave the
 * entry writable and still retrievable on its question.
 */
export async function buildContentEmbeddings(question, answer, options = {}) {
  const segments = splitAnswerForEmbedding(answer);
  if (segments.length === 0) {
    return { contentEmbeddings: [], contentEmbeddingStatus: "pending", contentEmbeddingVersion: null };
  }
  try {
    const contentEmbeddings = [];
    for (const text of segments) {
      contentEmbeddings.push({
        text,
        embedding: await generateEmbedding(text, {
          inputType: "document",
          profileId: CONTENT_EMBEDDING_PROFILE_ID,
          title: question,
          signal: options.signal,
        }),
      });
    }
    return {
      contentEmbeddings,
      contentEmbeddingStatus: "ready",
      contentEmbeddingVersion: CONTENT_EMBEDDING_VERSION,
    };
  } catch (error) {
    safeLog.error("kb.content_embedding_failed", error);
    incrementMetric("kb.content_embedding_failures");
    return { contentEmbeddings: [], contentEmbeddingStatus: "failed", contentEmbeddingVersion: null };
  }
}

export function cosineSimilarity(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length !== vecB.length) {
    return 0;
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let index = 0; index < vecA.length; index += 1) {
    dotProduct += vecA[index] * vecB[index];
    normA += vecA[index] * vecA[index];
    normB += vecB[index] * vecB[index];
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  return denominator === 0 ? 0 : dotProduct / denominator;
}

const normalizeVectorSearchScore = (cosine) =>
  Math.min(Math.max((Number(cosine) + 1) / 2, 0), 1);

const ATLAS_INDEX_ENV = Object.freeze({
  primary: "KB_VECTOR_INDEX",
  variant: "KB_VARIANT_VECTOR_INDEX",
  content: "KB_CONTENT_VECTOR_INDEX",
});

const readAtlasIndexName = (scope) => {
  const indexName = process.env[ATLAS_INDEX_ENV[scope] || ATLAS_INDEX_ENV.primary];
  const normalized = String(indexName || "").trim();
  return /^[a-z0-9_-]+$/i.test(normalized) ? normalized : null;
};

const buildCurrentReviewFilter = (now) => ({
  $or: [
    { reviewDueAt: { $exists: false } },
    { reviewDueAt: null },
    { reviewDueAt: { $gt: now } },
  ],
});

const atlasScope = (options) =>
  (options.variantsOnly ? "variant" : options.contentOnly ? "content" : "primary");

const ATLAS_VECTOR_PATH = Object.freeze({
  primary: "embedding",
  variant: "variants.embedding",
  content: "contentEmbeddings.embedding",
});

// Atlas rejects $vectorSearch at any other level, and the production connection
// defaults every read to "majority".
const ATLAS_VECTOR_OPTIONS = Object.freeze({
  readConcern: Object.freeze({ level: "local" }),
});

async function atlasVectorSearch(KnowledgeEntry, queryVector, options) {
  const scope = atlasScope(options);
  const indexName = readAtlasIndexName(scope);
  if (!indexName) return null;

  const filter = {
    ...buildKnowledgeRetrievalFilter({
      embeddingVersion: options.embeddingVersion,
      category: options.category,
    }),
    ...buildCurrentReviewFilter(options.now),
  };

  const vectorSearch = {
    index: indexName,
    path: ATLAS_VECTOR_PATH[scope],
    queryVector,
    numCandidates: Math.min(Math.max(options.limit * 20, 50), 200),
    limit: Math.min(Math.max(options.limit * 4, options.limit), 40),
    // Both variants and content segments are arrays of vectors on one entry, so the
    // entry scores by its best segment rather than once per segment.
    ...(scope === "primary"
      ? { filter }
      : { parentFilter: filter, nestedOptions: { scoreMode: "max" } }),
  };
  const entries = await KnowledgeEntry.aggregate([
    {
      $vectorSearch: vectorSearch,
    },
    {
      $project: {
        question: 1,
        answer: 1,
        category: 1,
        tags: 1,
        status: 1,
        embeddingStatus: 1,
        variantCount: 1,
        embeddingVersion: 1,
        sources: 1,
        evidenceLevel: 1,
        reviewStatus: 1,
        freshnessClass: 1,
        reviewDueAt: 1,
        reviewedAt: 1,
        revision: 1,
        ...(options.variantsOnly && { variants: 1 }),
        similarity: { $meta: "vectorSearchScore" },
      },
    },
    {
      $match: {
        ...buildCurrentReviewFilter(options.now),
      },
    },
  ], ATLAS_VECTOR_OPTIONS);

  return entries.map((entry) => {
    if (scope === "content") {
      return {
        ...entry,
        matchedQuestion: entry.question,
        matchSource: "content",
        similarity: Number(entry.similarity) * CONTENT_MATCH_WEIGHT,
      };
    }
    if (scope === "primary") return { ...entry, matchSource: "primary" };
    let matchedQuestion = entry.question;
    let bestVariantScore = -1;
    for (const variant of entry.variants || []) {
      if (variant.embedding?.length !== EMBEDDING_DIMENSION) continue;
      const score = cosineSimilarity(queryVector, variant.embedding);
      if (score > bestVariantScore) {
        bestVariantScore = score;
        matchedQuestion = variant.text;
      }
    }
    const boundedEntry = { ...entry };
    delete boundedEntry.variants;
    return { ...boundedEntry, matchedQuestion, matchSource: "variant" };
  });
}

async function boundedFallbackSearch(KnowledgeEntry, queryVector, options) {
  const filter = {
    ...buildKnowledgeRetrievalFilter({
      embeddingVersion: options.embeddingVersion,
      category: options.category,
      requireVariants: options.variantsOnly,
      requireContentEmbeddings: options.contentOnly,
    }),
    ...buildCurrentReviewFilter(options.now),
  };

  const entries = await KnowledgeEntry.find(filter)
    .select(
      "+embedding +variants +contentEmbeddings question answer category tags status embeddingStatus variantCount embeddingVersion contentEmbeddingVersion sources evidenceLevel reviewStatus freshnessClass reviewDueAt reviewedAt revision _id",
    )
    .sort({ usageCount: -1, updatedAt: -1 })
    .limit(Math.min(Math.max(MAX_FALLBACK_ENTRIES, 50), 2000))
    .lean();

  const hasVector = (item) => item?.embedding?.length === EMBEDDING_DIMENSION;
  const candidates = entries
    .filter((entry) => {
      if (options.variantsOnly) return entry.variants?.some(hasVector);
      if (options.contentOnly) return entry.contentEmbeddings?.some(hasVector);
      return hasVector(entry);
    })
    .map((entry) => {
      let rawCosineSimilarity = options.variantsOnly || options.contentOnly
        ? -1
        : cosineSimilarity(queryVector, entry.embedding);
      let matchedQuestion = entry.question;
      let matchSource = options.variantsOnly
        ? "variant"
        : options.contentOnly ? "content" : "primary";
      if (!options.primaryOnly) {
        for (const variant of entry.variants || []) {
          if (variant.embedding?.length !== EMBEDDING_DIMENSION) continue;
          const variantSimilarity = cosineSimilarity(queryVector, variant.embedding);
          if (variantSimilarity > rawCosineSimilarity) {
            rawCosineSimilarity = variantSimilarity;
            matchedQuestion = variant.text;
            matchSource = "variant";
          }
        }
      }
      if (!options.variantsOnly && !options.primaryOnly) {
        for (const segment of entry.contentEmbeddings || []) {
          if (segment.embedding?.length !== EMBEDDING_DIMENSION) continue;
          // Discounted so a question that matches as well as a body wins the tie:
          // the question is what the entry promises to answer.
          const contentSimilarity =
            cosineSimilarity(queryVector, segment.embedding) * CONTENT_MATCH_WEIGHT;
          if (contentSimilarity > rawCosineSimilarity) {
            rawCosineSimilarity = contentSimilarity;
            matchedQuestion = entry.question;
            matchSource = "content";
          }
        }
      }

      const similarity = normalizeVectorSearchScore(rawCosineSimilarity);

      return withKnowledgeEvidenceDefaults({
        _id: entry._id,
        question: entry.question,
        matchedQuestion,
        answer: entry.answer,
        category: entry.category,
        tags: entry.tags,
        status: entry.status,
        embeddingStatus: entry.embeddingStatus,
        embeddingVersion: entry.embeddingVersion,
        similarity,
        matchSource,
        variantCount: entry.variantCount || 0,
        sources: entry.sources,
        evidenceLevel: entry.evidenceLevel,
        reviewStatus: entry.reviewStatus,
        freshnessClass: entry.freshnessClass,
        reviewDueAt: entry.reviewDueAt,
        reviewedAt: entry.reviewedAt,
        revision: entry.revision,
      });
    });
  return rankKnowledgeCandidates(candidates, options);
}

const VECTOR_FALLBACK_METRICS = Object.freeze({
  root: "kb.vector_root_fallbacks",
  variant: "kb.vector_variant_fallbacks",
  content: "kb.vector_content_fallbacks",
  combined: "kb.vector_combined_fallbacks",
});

const recordVectorFallback = (scope) => {
  incrementMetric("kb.vector_fallbacks");
  incrementMetric(VECTOR_FALLBACK_METRICS[scope]);
};

// A caller that must fail closed needs to tell "the provider is down" apart from
// "the corpus has no answer": both return no results, only one is a degradation.
const retrieval = (status, results = []) => ({ status, results });

async function searchKnowledgeBaseInternal(query, options = {}) {
  const cleanQuery = String(query || "").trim();
  if (!cleanQuery || cleanQuery.length > 500) return retrieval("query_rejected");

  const rawThreshold = Number(options.threshold);
  const boundedOptions = {
    limit: Math.min(
      Math.max(Number(options.limit) || 3, 1),
      KNOWLEDGE_RETRIEVAL_MAX_LIMIT,
    ),
    threshold: Number.isFinite(rawThreshold)
      ? Math.min(Math.max(rawThreshold, 0), 1)
      : 0.75,
    category: options.category,
    embeddingVersion: EMBEDDING_VERSION,
    now: new Date(),
  };
  const { default: KnowledgeEntry } = await import("../../models/KnowledgeEntry.js");
  const hasEntries = await KnowledgeEntry.exists(
    {
      ...buildKnowledgeRetrievalFilter({
        embeddingVersion: boundedOptions.embeddingVersion,
        category: boundedOptions.category,
      }),
      ...buildCurrentReviewFilter(boundedOptions.now),
    },
  );
  if (!hasEntries) return retrieval("no_entries");

  let queryVector;
  try {
    queryVector = await generateEmbedding(cleanQuery, {
      inputType: "query",
      signal: options.signal,
    });
  } catch (error) {
    safeLog.error("kb.query_embedding_failed", error);
    return retrieval("embedding_unavailable");
  }

  const hasRootAtlasIndex = Boolean(readAtlasIndexName(false));
  const hasVariantAtlasIndex = Boolean(readAtlasIndexName(true));
  if (!hasRootAtlasIndex && !hasVariantAtlasIndex) {
    recordVectorFallback("combined");
    return retrieval(
      "ok",
      rankKnowledgeCandidates(
        [
          ...(await boundedFallbackSearch(KnowledgeEntry, queryVector, boundedOptions)),
          ...(await lexicalStage(KnowledgeEntry, cleanQuery, boundedOptions)),
        ],
        boundedOptions,
      ),
    );
  }

  let atlasResults;
  if (hasRootAtlasIndex) {
    try {
      atlasResults = await atlasVectorSearch(
        KnowledgeEntry,
        queryVector,
        { ...boundedOptions, variantsOnly: false },
      );
    } catch (error) {
      safeLog.error("kb.vector_search_fallback", error);
    }
  }

  let normalizedAtlas;
  if (!Array.isArray(atlasResults) || atlasResults.length === 0) {
    recordVectorFallback("root");
    normalizedAtlas = await boundedFallbackSearch(
      KnowledgeEntry,
      queryVector,
      { ...boundedOptions, primaryOnly: true },
    );
  } else {
    normalizedAtlas = atlasResults.map((entry) =>
      withKnowledgeEvidenceDefaults({
        ...entry,
        matchedQuestion: entry.question,
        matchSource: "primary",
      }),
    );
  }

  const hasVariantEntries = await KnowledgeEntry.exists({
    ...buildKnowledgeRetrievalFilter({
      embeddingVersion: boundedOptions.embeddingVersion,
      category: boundedOptions.category,
      requireVariants: true,
    }),
    ...buildCurrentReviewFilter(boundedOptions.now),
  });
  if (!hasVariantEntries) {
    return retrieval(
      "ok",
      rankKnowledgeCandidates(
        [
          ...normalizedAtlas,
          ...(await contentStage(KnowledgeEntry, queryVector, boundedOptions)),
          ...(await lexicalStage(KnowledgeEntry, cleanQuery, boundedOptions)),
        ],
        boundedOptions,
      ),
    );
  }

  let variantResults;
  if (hasVariantAtlasIndex) {
    try {
      variantResults = await atlasVectorSearch(
        KnowledgeEntry,
        queryVector,
        { ...boundedOptions, variantsOnly: true },
      );
    } catch {
      // A nested-index incompatibility must not discard valid root Atlas hits.
      // The bounded fallback metric below remains the operational signal.
      variantResults = null;
    }
  }
  if (!Array.isArray(variantResults) || variantResults.length === 0) {
    recordVectorFallback("variant");
    variantResults = await boundedFallbackSearch(KnowledgeEntry, queryVector, {
      ...boundedOptions,
      variantsOnly: true,
    });
  }

  return retrieval(
    "ok",
    rankKnowledgeCandidates(
      [
        ...normalizedAtlas,
        ...variantResults.map((entry) => withKnowledgeEvidenceDefaults(entry)),
        ...(await contentStage(KnowledgeEntry, queryVector, boundedOptions)),
        ...(await lexicalStage(KnowledgeEntry, cleanQuery, boundedOptions)),
      ],
      boundedOptions,
    ),
  );
}

/**
 * Keyword candidates to fuse with the vector ones. Runs on every search, including
 * the no-Atlas path, because an English exercise name is exactly what vector search
 * loses and it is cheap to ask for: one indexed query, no provider call.
 */
async function lexicalStage(KnowledgeEntry, query, boundedOptions) {
  return searchKnowledgeLexically(KnowledgeEntry, query, {
    embeddingVersion: boundedOptions.embeddingVersion,
    category: boundedOptions.category,
    limit: boundedOptions.limit,
    reviewFilter: buildCurrentReviewFilter(boundedOptions.now),
  });
}

/**
 * Answer-body matches on Atlas. This stage exists only because an Atlas root search
 * cannot reach `contentEmbeddings`; the bounded scan already scores them inline, so
 * running this without a dedicated index would duplicate that work on every query.
 * Consequence to keep in mind: an Atlas deployment without `KB_CONTENT_VECTOR_INDEX`
 * has no content retrieval at all.
 */
async function contentStage(KnowledgeEntry, queryVector, boundedOptions) {
  if (!readAtlasIndexName("content")) return [];
  const hasContentEntries = await KnowledgeEntry.exists({
    ...buildKnowledgeRetrievalFilter({
      embeddingVersion: boundedOptions.embeddingVersion,
      category: boundedOptions.category,
      requireContentEmbeddings: true,
    }),
    ...buildCurrentReviewFilter(boundedOptions.now),
  });
  if (!hasContentEntries) return [];

  let results;
  try {
    results = await atlasVectorSearch(KnowledgeEntry, queryVector, {
      ...boundedOptions,
      contentOnly: true,
    });
  } catch {
    // Same reasoning as variants: a content-index problem must not discard hits
    // the other stages already found.
    results = null;
  }
  if (!Array.isArray(results) || results.length === 0) {
    recordVectorFallback("content");
    results = await boundedFallbackSearch(KnowledgeEntry, queryVector, {
      ...boundedOptions,
      contentOnly: true,
    });
  }
  return results.map((entry) => withKnowledgeEvidenceDefaults(entry));
}

/**
 * Vector search with the outcome attached. `status` is "ok" when the provider
 * answered, otherwise it names why there is nothing to rank; callers that must
 * fail closed read it instead of guessing from an empty array.
 */
export async function searchKnowledgeBaseDetailed(query, options = {}) {
  const startedAt = performance.now();
  try {
    const outcome = await searchKnowledgeBaseInternal(query, options);
    if (outcome.results.length === 0) incrementMetric("kb.search_no_hits");
    return outcome;
  } finally {
    observeMetric(
      "kb.search_latency_ms",
      Number((performance.now() - startedAt).toFixed(2)),
    );
  }
}

export async function searchKnowledgeBase(query, options = {}) {
  return (await searchKnowledgeBaseDetailed(query, options)).results;
}

export function clearEmbeddingCacheForTests() {
  embeddingCache.clear();
  embeddingInFlight.clear();
}
