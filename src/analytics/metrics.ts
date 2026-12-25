import { GoalType, PostRecord } from "@/domain/types";

export function roundTo(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function getGoalMetricValue(post: PostRecord, goal: GoalType): number | null {
  switch (goal) {
    case "saves":
      return post.saves;
    case "comments":
      return post.comments;
    case "shares":
      return post.shares;
  }
}

/**
 * Computes per-post goal rate as `100 * goalMetric / reach`.
 * Returns `null` if reach is missing/zero/invalid or the goal metric is missing/invalid.
 * Never converts missing metrics to 0.
 */
export function computePostGoalRate(post: PostRecord, goal: GoalType): number | null {
  if (post.reach === null || !Number.isFinite(post.reach) || post.reach <= 0) {
    return null;
  }
  const metric = getGoalMetricValue(post, goal);
  if (metric === null || !Number.isFinite(metric) || metric < 0) {
    return null;
  }
  return (100 * metric) / post.reach;
}

/**
 * Exact median of finite numeric values. Returns null for empty input.
 */
export function computeMedian(values: number[]): number | null {
  const clean = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (clean.length === 0) return null;
  const mid = Math.floor(clean.length / 2);
  if (clean.length % 2 === 1) {
    return clean[mid];
  }
  return (clean[mid - 1] + clean[mid]) / 2;
}

export interface DistributionSummary {
  count: number;
  min: number | null;
  q1: number | null;
  median: number | null;
  q3: number | null;
  max: number | null;
}

export function computeDistribution(values: number[]): DistributionSummary {
  const clean = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (clean.length === 0) {
    return { count: 0, min: null, q1: null, median: null, q3: null, max: null };
  }
  const mid = Math.floor(clean.length / 2);
  const lowerHalf = clean.slice(0, mid);
  const upperHalf = clean.length % 2 === 0 ? clean.slice(mid) : clean.slice(mid + 1);

  return {
    count: clean.length,
    min: clean[0],
    q1: lowerHalf.length > 0 ? computeMedian(lowerHalf) : clean[0],
    median: computeMedian(clean),
    q3: upperHalf.length > 0 ? computeMedian(upperHalf) : clean[clean.length - 1],
    max: clean[clean.length - 1],
  };
}

/**
 * Sum of recorded interaction actions on a post.
 * Explicitly represents total actions (a single viewer may perform multiple actions),
 * NOT unique people, and NEVER subtracted from reach.
 */
export function computeTotalRecordedActions(post: PostRecord): number | null {
  const components = [post.likes, post.comments, post.saves, post.shares, post.follows].filter(
    (v): v is number => v !== null && Number.isFinite(v) && v >= 0,
  );
  if (components.length === 0) return null;
  return components.reduce((sum, v) => sum + v, 0);
}

/**
 * Total recorded actions per 100 reached accounts (can exceed 100% if viewers take multiple actions).
 * Returns null if reach is zero/missing or no action counts exist.
 */
export function computeActionsPer100Reach(post: PostRecord): number | null {
  if (post.reach === null || !Number.isFinite(post.reach) || post.reach <= 0) {
    return null;
  }
  const actions = computeTotalRecordedActions(post);
  if (actions === null) return null;
  return (100 * actions) / post.reach;
}

export function formatPct(value: number | null, decimals = 1): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${roundTo(value, decimals).toFixed(decimals)}%`;
}

/**
 * Formats a difference between two percentages strictly in percentage points (pp).
 */
export function formatPpDelta(deltaPp: number | null, decimals = 1, lang: "en" | "tr" = "en"): string {
  if (deltaPp === null || !Number.isFinite(deltaPp)) return "—";
  const rounded = roundTo(deltaPp, decimals);
  const sign = rounded > 0 ? "+" : "";
  const unit = lang === "tr" ? "yüzde puanı" : "pp";
  return `${sign}${rounded.toFixed(decimals)} ${unit}`;
}

export function formatCompactNumber(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return new Intl.NumberFormat("en-US").format(Math.round(value));
}

export function formatCount(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US").format(Math.round(value));
}
