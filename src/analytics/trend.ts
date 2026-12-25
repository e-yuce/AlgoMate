import { GoalType, PostRecord } from "@/domain/types";
import { computeMedian, computePostGoalRate, roundTo } from "./metrics";
import { filterPostsByAccount, sortPostsNewestFirst } from "./comparability";

export type PerformanceTrendDirection =
  | "improving"
  | "steady"
  | "declining"
  | "insufficient_data";

export interface PerformanceTrendPoint {
  postId: string;
  title: string;
  publishedAt: string;
  format: string;
  goalRatePct: number;
  reach: number;
}

export interface PerformanceTrendResult {
  accountId: string;
  goal: GoalType;
  direction: PerformanceTrendDirection;
  recentMedianPct: number | null;
  previousMedianPct: number | null;
  deltaPp: number | null;
  recentSampleSize: number;
  previousSampleSize: number;
  excludedPostsCount: number;
  summary: string;
  series: PerformanceTrendPoint[];
}

/**
 * Objective performance trend comparing median goal rate of the latest 3 valid posts
 * vs the previous 3 valid posts (sorted strictly by publishedAt descending).
 * Replaces the legacy `getDynamicMood` / burnout inference — NEVER infers psychological mood or burnout.
 */
export function computePerformanceTrend(
  allPosts: PostRecord[],
  accountId: string,
  goal: GoalType,
): PerformanceTrendResult {
  const sorted = sortPostsNewestFirst(filterPostsByAccount(allPosts, accountId));
  const valid: Array<{ post: PostRecord; rate: number }> = [];
  let excludedPostsCount = 0;

  for (const post of sorted) {
    const rate = computePostGoalRate(post, goal);
    if (rate === null) {
      excludedPostsCount += 1;
      continue;
    }
    valid.push({ post, rate });
  }

  const series: PerformanceTrendPoint[] = valid
    .slice(0, 8)
    .reverse()
    .map(({ post, rate }) => ({
      postId: post.id,
      title: post.title,
      publishedAt: post.publishedAt,
      format: post.format,
      goalRatePct: roundTo(rate, 2),
      reach: post.reach ?? 0,
    }));

  if (valid.length < 6) {
    const recentRates = valid.slice(0, Math.min(3, valid.length)).map((v) => v.rate);
    const recentMedian = computeMedian(recentRates);
    return {
      accountId,
      goal,
      direction: "insufficient_data",
      recentMedianPct: recentMedian !== null ? roundTo(recentMedian, 2) : null,
      previousMedianPct: null,
      deltaPp: null,
      recentSampleSize: recentRates.length,
      previousSampleSize: Math.max(0, valid.length - 3),
      excludedPostsCount,
      summary: `Need at least 6 valid posts with reach and ${goal} to compare the latest 3 against the previous 3 (currently ${valid.length}).`,
      series,
    };
  }

  const latestThree = valid.slice(0, 3);
  const previousThree = valid.slice(3, 6);
  const recentMedian = computeMedian(latestThree.map((v) => v.rate))!;
  const previousMedian = computeMedian(previousThree.map((v) => v.rate))!;
  const deltaPp = roundTo(recentMedian - previousMedian, 2);

  let direction: PerformanceTrendDirection = "steady";
  let summary = `Median ${goal} rate across the latest 3 posts (${roundTo(recentMedian, 1)}%) is close to the previous 3 posts (${roundTo(previousMedian, 1)}%, ${deltaPp >= 0 ? "+" : ""}${roundTo(deltaPp, 1)} pp).`;

  if (deltaPp >= 0.5) {
    direction = "improving";
    summary = `Median ${goal} rate rose by +${roundTo(deltaPp, 1)} percentage points in the latest 3 posts (${roundTo(recentMedian, 1)}% vs ${roundTo(previousMedian, 1)}% in the previous 3).`;
  } else if (deltaPp <= -0.5) {
    direction = "declining";
    summary = `Median ${goal} rate dipped by ${roundTo(deltaPp, 1)} percentage points in the latest 3 posts (${roundTo(recentMedian, 1)}% vs ${roundTo(previousMedian, 1)}% in the previous 3). Normal reach variance can cause short-term swings.`;
  }

  return {
    accountId,
    goal,
    direction,
    recentMedianPct: roundTo(recentMedian, 2),
    previousMedianPct: roundTo(previousMedian, 2),
    deltaPp,
    recentSampleSize: latestThree.length,
    previousSampleSize: previousThree.length,
    excludedPostsCount,
    summary,
    series,
  };
}
