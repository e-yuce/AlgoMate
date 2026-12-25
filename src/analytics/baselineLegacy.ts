import { PostFormat, PostRecord } from "@/domain/types";
import { computeActionsPer100Reach, roundTo } from "./metrics";
import { filterPostsByAccount } from "./comparability";

export interface LegacyTopFiveBaseline {
  sampleCount: number;
  leadingFormat: PostFormat | null;
  leadingTopic: string | null;
  medianActionsPer100Reach: number | null;
  sourcePostIds: string[];
  note: string;
}

function getMostFrequent<T extends string>(items: T[]): T | null {
  if (items.length === 0) return null;
  const counts = new Map<T, number>();
  for (const item of items) {
    counts.set(item, (counts.get(item) ?? 0) + 1);
  }
  const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  return sorted[0]?.[0] ?? null;
}

/**
 * Isolated legacy top-5 baseline preserved solely for side-by-side comparison against
 * the goal-aligned, comparability-checked engine.
 * Fabricated confidence (* 4.5) and predicted ER (* 1.08) multipliers have been removed.
 */
export function buildLegacyTopFiveBaseline(
  allPosts: PostRecord[],
  accountId: string,
): LegacyTopFiveBaseline {
  const accountPosts = filterPostsByAccount(allPosts, accountId);
  const scored = accountPosts
    .map((post) => ({ post, rate: computeActionsPer100Reach(post) }))
    .filter((item): item is { post: PostRecord; rate: number } => item.rate !== null)
    .sort((a, b) => b.rate - a.rate)
    .slice(0, 5);

  if (scored.length === 0) {
    return {
      sampleCount: 0,
      leadingFormat: null,
      leadingTopic: null,
      medianActionsPer100Reach: null,
      sourcePostIds: [],
      note: "Legacy top-5 baseline has no valid posts with reach and recorded actions.",
    };
  }

  const rates = scored.map((s) => s.rate).sort((a, b) => a - b);
  const mid = Math.floor(rates.length / 2);
  const median = rates.length % 2 === 1 ? rates[mid] : (rates[mid - 1] + rates[mid]) / 2;

  return {
    sampleCount: scored.length,
    leadingFormat: getMostFrequent(scored.map((s) => s.post.format)),
    leadingTopic: getMostFrequent(scored.map((s) => s.post.topic)),
    medianActionsPer100Reach: roundTo(median, 1),
    sourcePostIds: scored.map((s) => s.post.id),
    note: "Baseline only: ranks top 5 posts by total recorded actions per 100 reach without filtering by goal, topic, or measurement window.",
  };
}
