import { Message } from '@/storage/message';

export type SearchMode = 'exact' | 'fuzzy';

export interface HighlightSegment {
  text: string;
  highlighted: boolean;
}

export interface SearchResult {
  message: Message;
  score: number;
  highlight: HighlightSegment[];
}

const MAX_RESULTS = 500;

/**
 * Levenshtein edit distance using single-row DP (O(n) space).
 */
function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[] = new Array(n + 1);
  for (let j = 0; j <= n; j++) dp[j] = j;

  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
}

/**
 * Checks if `keyword` fuzzy-matches `text`.
 * Returns the match score (lower = better), or -1 if no match.
 *
 * Uses a sliding window approach with variable window sizes
 * to handle insertions and deletions.
 */
export function fuzzyMatch(text: string, keyword: string, threshold?: number): number {
  if (!keyword) return -1;
  const lowerText = text.toLowerCase();
  const lowerKw = keyword.toLowerCase();
  const kwLen = lowerKw.length;

  // Exact substring is a perfect fuzzy match (score 0)
  if (lowerText.includes(lowerKw)) return 0;

  // Short keywords (1-2 chars): require exact match to avoid false positives
  if (kwLen <= 2) return -1;

  const maxDist = threshold ?? Math.ceil(kwLen / 3);
  let bestScore = Infinity;

  // Sliding window of keyword length
  for (let i = 0; i <= lowerText.length - kwLen; i++) {
    const window = lowerText.substring(i, i + kwLen);
    const dist = editDistance(lowerKw, window);
    if (dist < bestScore) bestScore = dist;
    if (bestScore === 0) break;
  }

  // Check windows slightly longer/shorter to handle insertions/deletions
  for (let delta = 1; delta <= maxDist && delta <= 3; delta++) {
    const winLen = kwLen + delta;
    if (winLen > lowerText.length) break;
    for (let i = 0; i <= lowerText.length - winLen; i++) {
      const window = lowerText.substring(i, i + winLen);
      const dist = editDistance(lowerKw, window);
      if (dist < bestScore) bestScore = dist;
    }
  }

  return bestScore <= maxDist ? bestScore : -1;
}

/**
 * Splits `content` into segments, marking matched portions for highlighting.
 * Works for both exact and fuzzy matches.
 */
export function highlightText(content: string, keyword: string): HighlightSegment[] {
  if (!keyword) return [{ text: content, highlighted: false }];

  const lowerContent = content.toLowerCase();
  const lowerKw = keyword.toLowerCase();
  const segments: HighlightSegment[] = [];

  // Try exact substring match first
  const exactIdx = lowerContent.indexOf(lowerKw);
  if (exactIdx !== -1) {
    if (exactIdx > 0) segments.push({ text: content.substring(0, exactIdx), highlighted: false });
    segments.push({ text: content.substring(exactIdx, exactIdx + keyword.length), highlighted: true });
    const afterIdx = exactIdx + keyword.length;
    if (afterIdx < content.length) segments.push({ text: content.substring(afterIdx), highlighted: false });
    return segments;
  }

  // Fuzzy match: find the window with the lowest edit distance
  const kwLen = lowerKw.length;
  let bestStart = 0;
  let bestLen = kwLen;
  let bestDist = Infinity;

  for (let winDelta = 0; winDelta <= 3; winDelta++) {
    const winLen = kwLen + winDelta;
    if (winLen > lowerContent.length) break;
    for (let i = 0; i <= lowerContent.length - winLen; i++) {
      const window = lowerContent.substring(i, i + winLen);
      const dist = editDistance(lowerKw, window);
      if (dist < bestDist) {
        bestDist = dist;
        bestStart = i;
        bestLen = winLen;
      }
    }
  }

  if (bestDist < Infinity && bestDist <= Math.ceil(kwLen / 3)) {
    if (bestStart > 0) segments.push({ text: content.substring(0, bestStart), highlighted: false });
    segments.push({ text: content.substring(bestStart, bestStart + bestLen), highlighted: true });
    const afterIdx = bestStart + bestLen;
    if (afterIdx < content.length) segments.push({ text: content.substring(afterIdx), highlighted: false });
  } else {
    segments.push({ text: content, highlighted: false });
  }

  return segments;
}

/**
 * Searches an array of messages for a keyword.
 * - Exact mode: case-insensitive substring match.
 * - Fuzzy mode: edit-distance scoring with early character-presence pruning.
 * Returns at most MAX_RESULTS items, sorted by time descending (input must be pre-sorted).
 */
export function searchMessages(messages: Message[], keyword: string, mode: SearchMode): SearchResult[] {
  if (!keyword.trim()) return [];

  const results: SearchResult[] = [];
  const lowerKw = keyword.toLowerCase();

  for (const msg of messages) {
    if (msg.content_type !== 'text') continue;
    const content = msg.content;
    if (!content) continue;

    if (mode === 'exact') {
      const idx = content.toLowerCase().indexOf(lowerKw);
      if (idx === -1) continue;
      results.push({
        message: msg,
        score: 0,
        highlight: highlightText(content, keyword),
      });
    } else {
      // Phase 1: cheap prune — at least half the keyword chars must exist in content
      const charSet = new Set(lowerKw.split(''));
      const contentLower = content.toLowerCase();
      let matchCount = 0;
      charSet.forEach((ch) => {
        if (contentLower.includes(ch)) matchCount++;
      });
      if (matchCount / charSet.size < 0.5) continue;

      // Phase 2: full fuzzy scoring
      const score = fuzzyMatch(content, keyword);
      if (score === -1) continue;
      results.push({
        message: msg,
        score,
        highlight: highlightText(content, keyword),
      });
    }

    if (results.length >= MAX_RESULTS) break;
  }

  return results;
}
