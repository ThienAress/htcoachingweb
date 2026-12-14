/**
 * Recursive character chunking for knowledge documents.
 *
 * Pure and synchronous on purpose: chunk boundaries decide what every downstream
 * draft entry says, so they must be reproducible and testable without I/O.
 *
 * Core invariant, relied on by citations: every chunk is a verbatim slice of the
 * source, so `source.slice(startIndex, startIndex + text.length) === text`. Nothing
 * here may rewrite, pad or normalise chunk text — an offset that does not name the
 * real position in the original document is worse than no offset at all.
 */

export const DEFAULT_MAX_CHARS = 1200;
export const DEFAULT_OVERLAP_CHARS = 200;

// Tried in order, widest semantic boundary first: splitting at a heading keeps a
// section whole, splitting mid-word is the last resort.
const SEPARATORS = [
  /\n(?=#{1,6} )/g,
  /\n(?=```)/g,
  /\n\n/g,
  /\n/g,
  /(?<=[.!?])\s+/g,
  /\s+/g,
];

const HEADING_LINE = /^(#{1,6}) +(.+?)\s*$/;

/**
 * Splits on a separator, returning offset ranges into the source rather than text.
 * The separator itself is consumed; a lookahead separator keeps the token it guards
 * at the start of the next range.
 */
function splitRange(source, start, end, pattern) {
  const slice = source.slice(start, end);
  const ranges = [];
  let cursor = 0;
  pattern.lastIndex = 0;
  for (const match of slice.matchAll(pattern)) {
    if (match[0].length === 0) continue;
    if (match.index > cursor) ranges.push([start + cursor, start + match.index]);
    cursor = match.index + match[0].length;
  }
  if (cursor < slice.length) ranges.push([start + cursor, end]);
  return ranges;
}

function splitRecursively(source, start, end, maxChars, depth = 0) {
  if (end - start <= maxChars) return [[start, end]];
  if (depth >= SEPARATORS.length) {
    // No separator left: cut on the budget rather than emit an oversized chunk.
    const ranges = [];
    for (let offset = start; offset < end; offset += maxChars) {
      ranges.push([offset, Math.min(offset + maxChars, end)]);
    }
    return ranges;
  }

  const ranges = splitRange(source, start, end, SEPARATORS[depth]);
  // This separator did not divide anything; move to the next one instead of
  // recursing forever on an identical range.
  if (ranges.length <= 1) return splitRecursively(source, start, end, maxChars, depth + 1);

  const out = [];
  for (const [rangeStart, rangeEnd] of ranges) {
    out.push(...splitRecursively(source, rangeStart, rangeEnd, maxChars, depth + 1));
  }
  return out;
}

/** Merges adjacent ranges back up to the budget so chunks are not needlessly small. */
function mergeToBudget(ranges, maxChars) {
  const merged = [];
  for (const [start, end] of ranges) {
    const last = merged[merged.length - 1];
    if (last && end - last[0] <= maxChars) {
      last[1] = end;
    } else {
      merged.push([start, end]);
    }
  }
  return merged;
}

/** Records the markdown heading path in effect at each heading's offset. */
export function buildHeadingIndex(source) {
  const entries = [];
  const stack = [];
  let offset = 0;
  for (const line of source.split("\n")) {
    const match = HEADING_LINE.exec(line);
    if (match) {
      const level = match[1].length;
      while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
      stack.push({ level, title: match[2] });
      entries.push({ offset, path: stack.map((item) => item.title) });
    }
    offset += line.length + 1;
  }
  return entries;
}

export const headingPathAt = (headings, offset) => {
  let path = [];
  for (const entry of headings) {
    if (entry.offset > offset) break;
    path = entry.path;
  }
  return path;
};

/**
 * Pulls the chunk start back by up to `overlapChars`, snapped to a word boundary.
 *
 * The floor is one character past the previous chunk's start, never the start
 * itself: when a range is no longer than the overlap, reaching back the full amount
 * would land on the previous start and emit a chunk that repeats it verbatim and
 * makes no forward progress.
 */
function withOverlap(source, start, previousStart, overlapChars) {
  if (overlapChars <= 0) return start;
  const earliest = Math.max(previousStart + 1, start - overlapChars);
  if (earliest >= start) return start;
  const boundary = source.slice(earliest, start).search(/\S/);
  return boundary === -1 ? start : earliest + boundary;
}

/**
 * Splits `text` into chunks of at most `maxChars`, each overlapping the tail of the
 * one before it so a claim split across a boundary still reads whole in one of them.
 *
 * @returns {{ text: string, startIndex: number, headingPath: string[] }[]}
 */
export function chunkDocument(text, options = {}) {
  const maxChars = Math.max(Number(options.maxChars) || DEFAULT_MAX_CHARS, 100);
  const requestedOverlap = options.overlapChars ?? DEFAULT_OVERLAP_CHARS;
  // Overlap at or above the budget would make every chunk a copy of its neighbour.
  const overlapChars = Math.min(
    Math.max(Number(requestedOverlap) || 0, 0),
    Math.floor(maxChars / 2),
  );

  const source = String(text || "");
  if (!source.trim()) return [];

  const headings = buildHeadingIndex(source);
  // Overlap is borrowed from the previous chunk and counts against the same budget,
  // so the split itself aims lower. `maxChars` is a ceiling on the finished chunk,
  // not on the split, because callers size it against an embedding input limit.
  const splitBudget = Math.max(maxChars - overlapChars, 100);
  const ranges = mergeToBudget(
    splitRecursively(source, 0, source.length, splitBudget),
    splitBudget,
  );

  const chunks = [];
  for (const [index, [start, end]] of ranges.entries()) {
    const previous = ranges[index - 1];
    const from = previous ? withOverlap(source, start, previous[0], overlapChars) : start;
    const body = source.slice(from, end);
    const leading = body.length - body.trimStart().length;
    const trimmed = body.trim();
    if (!trimmed) continue;
    chunks.push({
      text: trimmed,
      startIndex: from + leading,
      // Keyed on the range's own start, so an overlap borrowed from the previous
      // section does not relabel this chunk.
      headingPath: headingPathAt(headings, start),
    });
  }
  return chunks;
}
