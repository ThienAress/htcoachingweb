import {
  buildHeadingIndex,
  chunkDocument,
  headingPathAt,
} from "./knowledgeChunking.service.js";

/**
 * Semantic chunking: cut where the meaning changes, not where the character count
 * runs out.
 *
 * Each sentence is embedded inside a small window of its neighbours, the cosine
 * distance between consecutive windows is measured, and a cut is made wherever that
 * distance is unusually large for this document. A paragraph that develops one idea
 * stays whole; the boundary lands where the topic actually turns.
 *
 * This is the expensive path — one embedding per sentence, paid once per document at
 * ingest, never per query. Three guards keep that cost honest:
 *  - a hard sentence ceiling, which refuses rather than silently truncating;
 *  - an estimate the caller must confirm before any request is sent;
 *  - degradation to structural chunking if the provider fails mid-pass, with the
 *    profile actually used reported back, never the one that was asked for.
 *
 * Chunks keep the contract of {@link chunkDocument}: verbatim slices of the source
 * with truthful offsets.
 */

export const DEFAULT_BREAKPOINT_PERCENTILE = 80;
export const DEFAULT_MIN_CHARS = 200;

export const MAX_SENTENCES = Math.min(
  Math.max(Number(process.env.KB_SEMANTIC_MAX_SENTENCES) || 1000, 50),
  5000,
);

const tooLarge = (count) =>
  Object.assign(
    new Error(
      `Tài liệu có khoảng ${count} câu, vượt giới hạn ${MAX_SENTENCES} câu cho cách cắt theo ngữ nghĩa. Bạn hãy tách tài liệu hoặc chọn cắt theo cấu trúc.`,
    ),
    { code: "KB_SEMANTIC_DOCUMENT_TOO_LARGE", expose: true, status: 422 },
  );

// Abbreviations and decimals must not end a sentence: "TS." and "1.5" are not stops.
const ABBREVIATIONS = /(?:TS|ThS|PGS|GS|BS|Dr|Mr|Mrs|Ms|St|vd|VD|v\.v|etc|No|Hình|Bảng)\.$/i;

/**
 * Splits text into sentences as offset ranges into the source.
 * @returns {{ start: number, end: number }[]}
 */
export function splitSentences(source) {
  const sentences = [];
  let start = 0;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    const isStop = char === "." || char === "!" || char === "?";
    const isBreak = char === "\n" && source[index + 1] === "\n";
    if (!isStop && !isBreak) continue;

    if (isStop) {
      const next = source[index + 1];
      // A decimal point sits between digits; a real stop is followed by space or end.
      if (next && !/\s/.test(next)) continue;
      if (ABBREVIATIONS.test(source.slice(Math.max(start, index - 12), index + 1))) continue;
    }

    const end = index + 1;
    if (source.slice(start, end).trim()) sentences.push({ start, end });
    start = end;
  }
  if (source.slice(start).trim()) sentences.push({ start, end: source.length });
  return sentences;
}

const cosine = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  return denominator === 0 ? 0 : dot / denominator;
};

const percentile = (values, percent) => {
  if (values.length === 0) return Infinity;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((percent / 100) * sorted.length) - 1),
  );
  return sorted[rank];
};

/**
 * What a semantic pass would cost, without spending any of it.
 * @returns {{ sentenceCount: number, embeddingCalls: number, withinLimit: boolean }}
 */
export function estimateSemanticChunking(text) {
  const sentenceCount = splitSentences(String(text || "")).length;
  return {
    sentenceCount,
    embeddingCalls: sentenceCount,
    withinLimit: sentenceCount <= MAX_SENTENCES,
  };
}

/**
 * Splits `text` where its meaning turns.
 *
 * @param {string} text
 * @param {object} options
 * @param {(texts: string[]) => Promise<{results: (number[]|null)[], errors: object[]}>} options.embedMany
 *        Injected so tests never reach the network.
 * @returns {Promise<{ chunks: object[], profile: string, stats: object }>}
 *          `profile` is what was actually used — "recursive-v1" when the pass
 *          degraded — so a caller never records a profile the chunks do not have.
 */
export async function semanticChunkDocument(text, options = {}) {
  const source = String(text || "");
  const maxChars = Number(options.maxChars) || 1200;
  const minChars = Number(options.minChars) || DEFAULT_MIN_CHARS;
  const breakpointPercentile = Number(options.breakpointPercentile) || DEFAULT_BREAKPOINT_PERCENTILE;
  const fallback = (degradedFrom, stats = {}) => ({
    chunks: chunkDocument(source, options),
    profile: "recursive-v1",
    stats: { degradedFrom, ...stats },
  });

  if (!source.trim()) return { chunks: [], profile: "semantic-v1", stats: { sentenceCount: 0, embeddingCalls: 0 } };

  const sentences = splitSentences(source);
  if (sentences.length > MAX_SENTENCES) throw tooLarge(sentences.length);
  // Nothing to compare: one sentence has no boundary to find.
  if (sentences.length < 3) {
    return { chunks: chunkDocument(source, options), profile: "semantic-v1", stats: { sentenceCount: sentences.length, embeddingCalls: 0 } };
  }

  // Window of three: a short sentence on its own is mostly noise, its neighbours
  // tell you what it is about.
  //
  // Known consequence: because window i already contains sentence i+1, the distance
  // spike shows up one sentence before the topic actually turns, so a boundary can
  // land one sentence early and the trailing sentence of the old topic opens the new
  // chunk. That reads like a small overlap and is the accepted cost of denoising;
  // removing the buffer would make every short sentence look like a topic change.
  const windows = sentences.map((sentence, index) => {
    const from = sentences[Math.max(index - 1, 0)].start;
    const to = sentences[Math.min(index + 1, sentences.length - 1)].end;
    return source.slice(from, to).trim();
  });

  let embedded;
  try {
    embedded = await options.embedMany(windows);
  } catch (error) {
    return fallback("embedding_failed", { sentenceCount: sentences.length, reason: error?.code });
  }
  const vectors = embedded?.results || [];
  if (vectors.filter(Boolean).length < sentences.length) {
    return fallback("embedding_incomplete", { sentenceCount: sentences.length });
  }

  const distances = [];
  for (let index = 0; index < vectors.length - 1; index += 1) {
    distances.push(1 - cosine(vectors[index], vectors[index + 1]));
  }
  const threshold = percentile(distances, breakpointPercentile);

  // Group sentences, cutting after any sentence whose distance to the next is
  // strictly greater than the threshold. Strictly, because a document whose
  // sentences mostly sit at the same distance — identical neighbours give 0 —
  // would otherwise clear its own threshold everywhere and cut after every
  // sentence, which is the opposite of chunking by meaning.
  const groups = [];
  let groupStart = sentences[0].start;
  for (let index = 0; index < sentences.length; index += 1) {
    const isLast = index === sentences.length - 1;
    if (isLast || distances[index] > threshold) {
      groups.push([groupStart, sentences[index].end]);
      if (!isLast) groupStart = sentences[index + 1].start;
    }
  }

  // Merge groups below the floor, then hand anything still over budget to the
  // structural splitter so the chunk-size contract still holds.
  const merged = [];
  for (const [start, end] of groups) {
    const last = merged[merged.length - 1];
    if (last && last[1] - last[0] < minChars) last[1] = end;
    else merged.push([start, end]);
  }

  const headings = buildHeadingIndex(source);
  const headingFor = (offset) => headingPathAt(headings, offset);

  const chunks = [];
  for (const [start, end] of merged) {
    const body = source.slice(start, end);
    if (body.length <= maxChars) {
      const leading = body.length - body.trimStart().length;
      const trimmed = body.trim();
      if (trimmed) chunks.push({ text: trimmed, startIndex: start + leading, headingPath: headingFor(start) });
      continue;
    }
    for (const part of chunkDocument(body, options)) {
      chunks.push({
        text: part.text,
        // chunkDocument saw a slice, so its offsets are relative to that slice.
        startIndex: start + part.startIndex,
        headingPath: headingFor(start + part.startIndex),
      });
    }
  }

  return {
    chunks,
    profile: "semantic-v1",
    stats: { sentenceCount: sentences.length, embeddingCalls: windows.length, degradedFrom: null },
  };
}
