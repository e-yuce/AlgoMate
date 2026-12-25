import { GoalType, PostFormat, PostRecord } from "@/domain/types";
import {
  computeDistribution,
  computeMedian,
  computePostGoalRate,
  getGoalMetricValue,
  roundTo,
} from "./metrics";

export const MIN_EXPLORATORY_SAMPLE_SIZE = 3;

export interface EvaluatedPost {
  post: PostRecord;
  goalValue: number;
  goalRatePct: number;
}

export interface FormatGroupStats {
  format: PostFormat;
  validCount: number;
  medianRatePct: number;
  q1RatePct: number;
  q3RatePct: number;
  minRatePct: number;
  maxRatePct: number;
  medianGoalCount: number;
  medianReach: number;
  meetsExploratoryThreshold: boolean;
  dateRangeStart: string | null;
  dateRangeEnd: string | null;
  sourcePosts: EvaluatedPost[];
}

export type ComparabilityLevel =
  | "same_account_same_topic_same_window"
  | "same_account_same_topic_mixed_window"
  | "same_account_all_topics_same_window"
  | "same_account_all_topics_mixed_window"
  | "insufficient_data";

export interface ComparisonEvidence {
  accountId: string;
  goal: GoalType;
  selectedTopic: string | null;
  windowHoursUsed: number | null;
  windowIsConsistent: boolean;
  comparabilityLevel: ComparabilityLevel;
  totalAccountPosts: number;
  validPostsConsidered: number;
  excludedMissingOrZeroReach: number;
  excludedMissingGoalMetric: number;
  excludedOtherTopic: number;
  excludedDifferentWindow: number;
  dateRangeStart: string | null;
  dateRangeEnd: string | null;
  formatGroups: FormatGroupStats[];
  leader: FormatGroupStats | null;
  runnerUp: FormatGroupStats | null;
  deltaPp: number | null;
  hasExploratorySupport: boolean;
  comparabilityConditions: string[];
  limitations: string[];
  missingDataGuidance: string[];
}

export function filterPostsByAccount(posts: PostRecord[], accountId: string): PostRecord[] {
  return posts.filter((post) => post.accountId === accountId);
}

export function sortPostsNewestFirst(posts: PostRecord[]): PostRecord[] {
  return [...posts].sort((a, b) => {
    const timeA = new Date(a.publishedAt).getTime();
    const timeB = new Date(b.publishedAt).getTime();
    const validA = Number.isFinite(timeA) ? timeA : 0;
    const validB = Number.isFinite(timeB) ? timeB : 0;
    return validB - validA;
  });
}

function getDateBounds(posts: PostRecord[]): { start: string | null; end: string | null } {
  const validDates = posts
    .map((p) => ({ raw: p.publishedAt, ms: new Date(p.publishedAt).getTime() }))
    .filter((d) => Number.isFinite(d.ms))
    .sort((a, b) => a.ms - b.ms);
  if (validDates.length === 0) return { start: null, end: null };
  return {
    start: validDates[0].raw,
    end: validDates[validDates.length - 1].raw,
  };
}

function findDominantWindow(posts: EvaluatedPost[]): {
  windowHours: number | null;
  consistent: boolean;
  matching: EvaluatedPost[];
  excludedCount: number;
} {
  const withWindow = posts.filter((ep) => ep.post.measurementWindowHours !== null && ep.post.measurementWindowHours > 0);
  if (withWindow.length === 0) {
    return {
      windowHours: null,
      consistent: false,
      matching: posts,
      excludedCount: 0,
    };
  }

  const counts = new Map<number, number>();
  for (const ep of withWindow) {
    const w = ep.post.measurementWindowHours!;
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }

  const sortedWindows = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  const dominantWindow = sortedWindows[0][0];

  // Check if all valid posts match within ±25% of the dominant window
  const matchesWindow = (ep: EvaluatedPost) => {
    const w = ep.post.measurementWindowHours;
    if (w === null) return false;
    return Math.abs(w - dominantWindow) <= dominantWindow * 0.25;
  };

  const matching = posts.filter(matchesWindow);
  if (matching.length === posts.length) {
    return {
      windowHours: dominantWindow,
      consistent: true,
      matching,
      excludedCount: 0,
    };
  }

  // Only restrict to dominant window if it preserves at least 2 groups with >= 3 posts or >= 3 posts total
  const formatCountsInWindow = new Map<PostFormat, number>();
  for (const ep of matching) {
    formatCountsInWindow.set(ep.post.format, (formatCountsInWindow.get(ep.post.format) ?? 0) + 1);
  }
  const qualifyingFormats = Array.from(formatCountsInWindow.values()).filter(
    (c) => c >= MIN_EXPLORATORY_SAMPLE_SIZE,
  ).length;

  if (qualifyingFormats >= 2 || (matching.length >= MIN_EXPLORATORY_SAMPLE_SIZE && withWindow.length === posts.length)) {
    return {
      windowHours: dominantWindow,
      consistent: true,
      matching,
      excludedCount: posts.length - matching.length,
    };
  }

  return {
    windowHours: dominantWindow,
    consistent: false,
    matching: posts,
    excludedCount: 0,
  };
}

function buildFormatGroups(evaluatedPosts: EvaluatedPost[]): FormatGroupStats[] {
  const byFormat = new Map<PostFormat, EvaluatedPost[]>();
  for (const ep of evaluatedPosts) {
    const list = byFormat.get(ep.post.format) ?? [];
    list.push(ep);
    byFormat.set(ep.post.format, list);
  }

  const groups: FormatGroupStats[] = [];
  for (const [format, items] of byFormat.entries()) {
    const rates = items.map((i) => i.goalRatePct);
    const dist = computeDistribution(rates);
    const goalCounts = items.map((i) => i.goalValue);
    const reaches = items.map((i) => i.post.reach ?? 0);
    const bounds = getDateBounds(items.map((i) => i.post));

    if (dist.median === null) continue;

    groups.push({
      format,
      validCount: items.length,
      medianRatePct: roundTo(dist.median, 2),
      q1RatePct: roundTo(dist.q1 ?? dist.median, 2),
      q3RatePct: roundTo(dist.q3 ?? dist.median, 2),
      minRatePct: roundTo(dist.min ?? dist.median, 2),
      maxRatePct: roundTo(dist.max ?? dist.median, 2),
      medianGoalCount: roundTo(computeMedian(goalCounts) ?? 0, 1),
      medianReach: roundTo(computeMedian(reaches) ?? 0, 0),
      meetsExploratoryThreshold: items.length >= MIN_EXPLORATORY_SAMPLE_SIZE,
      dateRangeStart: bounds.start,
      dateRangeEnd: bounds.end,
      sourcePosts: [...items].sort((a, b) => b.goalRatePct - a.goalRatePct),
    });
  }

  // Sort: first groups meeting exploratory threshold (n >= 3), then by medianRatePct descending, then sample count
  return groups.sort((a, b) => {
    if (a.meetsExploratoryThreshold !== b.meetsExploratoryThreshold) {
      return a.meetsExploratoryThreshold ? -1 : 1;
    }
    if (b.medianRatePct !== a.medianRatePct) {
      return b.medianRatePct - a.medianRatePct;
    }
    return b.validCount - a.validCount;
  });
}

/**
 * Evaluates comparable posts for a single account and target goal.
 * Enforces:
 * - Strict account isolation
 * - Zero/missing reach exclusion & missing goal metric exclusion (never coerced to 0)
 * - Median-based comparison and percentage-point (pp) delta
 * - Same topic and similar measurement window checks
 * - Exploratory minimum sample threshold (n >= 3 per group)
 */
export function evaluateFormatComparison(
  allPosts: PostRecord[],
  options: {
    accountId: string;
    goal: GoalType;
    topicFocus?: string | null;
    targetWindowHours?: number | null;
  },
): ComparisonEvidence {
  const { accountId, goal, topicFocus = null, targetWindowHours = null } = options;
  const accountPosts = filterPostsByAccount(allPosts, accountId);

  let excludedMissingOrZeroReach = 0;
  let excludedMissingGoalMetric = 0;
  const validAll: EvaluatedPost[] = [];

  for (const post of accountPosts) {
    if (post.reach === null || !Number.isFinite(post.reach) || post.reach <= 0) {
      excludedMissingOrZeroReach += 1;
      continue;
    }
    const goalValue = getGoalMetricValue(post, goal);
    const rate = computePostGoalRate(post, goal);
    if (goalValue === null || rate === null) {
      excludedMissingGoalMetric += 1;
      continue;
    }
    validAll.push({ post, goalValue, goalRatePct: rate });
  }

  if (validAll.length === 0) {
    return {
      accountId,
      goal,
      selectedTopic: topicFocus,
      windowHoursUsed: targetWindowHours,
      windowIsConsistent: false,
      comparabilityLevel: "insufficient_data",
      totalAccountPosts: accountPosts.length,
      validPostsConsidered: 0,
      excludedMissingOrZeroReach,
      excludedMissingGoalMetric,
      excludedOtherTopic: 0,
      excludedDifferentWindow: 0,
      dateRangeStart: null,
      dateRangeEnd: null,
      formatGroups: [],
      leader: null,
      runnerUp: null,
      deltaPp: null,
      hasExploratorySupport: false,
      comparabilityConditions: [
        "Same account only",
        `Goal metric: ${goal} per 100 reach`,
        `Exploratory minimum: ${MIN_EXPLORATORY_SAMPLE_SIZE} valid posts per format`,
      ],
      limitations: [
        accountPosts.length === 0
          ? "No posts have been imported for this account yet."
          : `All ${accountPosts.length} posts were excluded because reach or ${goal} count is missing or zero.`,
      ],
      missingDataGuidance: [
        `Add at least ${MIN_EXPLORATORY_SAMPLE_SIZE} posts per format with non-zero reach and recorded ${goal} counts at a consistent measurement window (e.g. 48h).`,
      ],
    };
  }

  // Step 1: Topic scoping
  let topicFiltered = validAll;
  let selectedTopic: string | null = null;
  let sameTopic = false;
  let excludedOtherTopic = 0;

  const uniqueTopics = Array.from(new Set(validAll.map((ep) => ep.post.topic.trim()).filter(Boolean)));

  if (topicFocus && topicFocus !== "all") {
    selectedTopic = topicFocus;
    topicFiltered = validAll.filter(
      (ep) => ep.post.topic.trim().toLowerCase() === topicFocus.trim().toLowerCase(),
    );
    excludedOtherTopic = validAll.length - topicFiltered.length;
    sameTopic = true;
  } else if (uniqueTopics.length === 1) {
    selectedTopic = uniqueTopics[0];
    sameTopic = true;
  } else {
    // Auto mode: check if any single topic already supports a multi-format exploratory comparison (2+ formats with >= 3 posts)
    let bestAutoTopic: { topic: string; count: number; qualifyingFormats: number } | null = null;
    for (const topic of uniqueTopics) {
      const inTopic = validAll.filter((ep) => ep.post.topic.trim() === topic);
      const formatCounts = new Map<PostFormat, number>();
      for (const ep of inTopic) {
        formatCounts.set(ep.post.format, (formatCounts.get(ep.post.format) ?? 0) + 1);
      }
      const qualifyingFormats = Array.from(formatCounts.values()).filter(
        (c) => c >= MIN_EXPLORATORY_SAMPLE_SIZE,
      ).length;
      if (
        qualifyingFormats >= 2 &&
        (!bestAutoTopic ||
          qualifyingFormats > bestAutoTopic.qualifyingFormats ||
          inTopic.length > bestAutoTopic.count)
      ) {
        bestAutoTopic = { topic, count: inTopic.length, qualifyingFormats };
      }
    }

    if (bestAutoTopic) {
      selectedTopic = bestAutoTopic.topic;
      topicFiltered = validAll.filter((ep) => ep.post.topic.trim() === bestAutoTopic!.topic);
      excludedOtherTopic = validAll.length - topicFiltered.length;
      sameTopic = true;
    } else {
      selectedTopic = null;
      sameTopic = false;
    }
  }

  // Step 2: Measurement window scoping
  let windowFiltered = topicFiltered;
  let windowHoursUsed: number | null = targetWindowHours;
  let windowIsConsistent = false;
  let excludedDifferentWindow = 0;

  if (targetWindowHours !== null && targetWindowHours > 0) {
    const matched = topicFiltered.filter(
      (ep) =>
        ep.post.measurementWindowHours !== null &&
        Math.abs(ep.post.measurementWindowHours - targetWindowHours) <= targetWindowHours * 0.25,
    );
    if (matched.length > 0) {
      windowFiltered = matched;
      excludedDifferentWindow = topicFiltered.length - matched.length;
      windowIsConsistent = true;
    } else {
      windowIsConsistent = false;
    }
  } else {
    const dominant = findDominantWindow(topicFiltered);
    windowFiltered = dominant.matching;
    windowHoursUsed = dominant.windowHours;
    windowIsConsistent = dominant.consistent;
    excludedDifferentWindow = dominant.excludedCount;
  }

  const formatGroups = buildFormatGroups(windowFiltered);
  const leader = formatGroups[0] ?? null;
  const runnerUp = formatGroups[1] ?? null;
  const deltaPp =
    leader && runnerUp ? roundTo(leader.medianRatePct - runnerUp.medianRatePct, 2) : null;

  const qualifyingGroups = formatGroups.filter((g) => g.meetsExploratoryThreshold);
  const hasExploratorySupport = qualifyingGroups.length >= 2 || (qualifyingGroups.length === 1 && formatGroups.length === 1 && qualifyingGroups[0].validCount >= MIN_EXPLORATORY_SAMPLE_SIZE);

  const bounds = getDateBounds(windowFiltered.map((ep) => ep.post));

  let comparabilityLevel: ComparabilityLevel = "insufficient_data";
  if (windowFiltered.length > 0) {
    if (sameTopic && windowIsConsistent) comparabilityLevel = "same_account_same_topic_same_window";
    else if (sameTopic && !windowIsConsistent) comparabilityLevel = "same_account_same_topic_mixed_window";
    else if (!sameTopic && windowIsConsistent) comparabilityLevel = "same_account_all_topics_same_window";
    else comparabilityLevel = "same_account_all_topics_mixed_window";
  }

  const comparabilityConditions: string[] = [
    "Same account scope (other accounts strictly excluded)",
    sameTopic && selectedTopic
      ? `Same topic: "${selectedTopic}"`
      : "Across multiple topics (no single topic had enough multi-format data)",
    windowIsConsistent && windowHoursUsed
      ? `Consistent measurement window (~${windowHoursUsed}h after publish)`
      : "Mixed or unrecorded measurement windows",
    `Exploratory threshold: ≥ ${MIN_EXPLORATORY_SAMPLE_SIZE} valid posts per format group`,
  ];

  const limitations: string[] = [];
  if (excludedMissingOrZeroReach > 0) {
    limitations.push(
      `${excludedMissingOrZeroReach} post(s) excluded due to missing or zero reach.`,
    );
  }
  if (excludedMissingGoalMetric > 0) {
    limitations.push(
      `${excludedMissingGoalMetric} post(s) excluded because ${goal} count is missing (never treated as zero).`,
    );
  }
  if (!sameTopic) {
    limitations.push(
      "Posts span different topics; topic appeal may confound format performance.",
    );
  }
  if (!windowIsConsistent) {
    limitations.push(
      "Measurement windows are missing or inconsistent across posts; older posts may have accumulated extra interactions.",
    );
  }
  if (leader && runnerUp && leader.medianReach > 0 && runnerUp.medianReach > 0) {
    const reachRatio = Math.max(leader.medianReach, runnerUp.medianReach) / Math.min(leader.medianReach, runnerUp.medianReach);
    if (reachRatio >= 2.5) {
      limitations.push(
        `Median reach differs by ${reachRatio.toFixed(1)}× between formats; broader non-follower discovery can dilute percentage rates.`,
      );
    }
  }
  if (!hasExploratorySupport) {
    limitations.push(
      `Sample size is below the exploratory threshold (${MIN_EXPLORATORY_SAMPLE_SIZE} valid posts per compared format). Treat this as an exploratory hypothesis to test, not a proven rule.`,
    );
  } else {
    limitations.push(
      "Observational historical comparison (exploratory threshold n ≥ 3 per group); confirm with a logged experiment before assuming causality.",
    );
  }

  const missingDataGuidance: string[] = [];
  if (formatGroups.length === 0) {
    missingDataGuidance.push(
      `Add at least ${MIN_EXPLORATORY_SAMPLE_SIZE} posts for a format in "${selectedTopic ?? "your main topic"}" with reach and ${goal} recorded at ~48h.`,
    );
  } else {
    if (formatGroups.length === 1) {
      const onlyFmt = formatGroups[0].format;
      const otherFmt = onlyFmt === "Carousel" ? "Reel" : "Carousel";
      missingDataGuidance.push(
        `You only have ${onlyFmt} posts in this slice. Log at least ${MIN_EXPLORATORY_SAMPLE_SIZE} ${otherFmt} posts on the same topic and measurement window to compare formats fairly.`,
      );
    }
    for (const grp of formatGroups) {
      if (!grp.meetsExploratoryThreshold) {
        const needed = MIN_EXPLORATORY_SAMPLE_SIZE - grp.validCount;
        missingDataGuidance.push(
          `Add ${needed} more valid ${grp.format} post(s) with reach and ${goal} recorded to reach the exploratory minimum (${MIN_EXPLORATORY_SAMPLE_SIZE}).`,
        );
      }
    }
    if (!windowIsConsistent) {
      missingDataGuidance.push(
        "Record measurement_window_hours (e.g. 48) for future posts so rates are captured at equal age.",
      );
    }
  }

  return {
    accountId,
    goal,
    selectedTopic,
    windowHoursUsed,
    windowIsConsistent,
    comparabilityLevel,
    totalAccountPosts: accountPosts.length,
    validPostsConsidered: windowFiltered.length,
    excludedMissingOrZeroReach,
    excludedMissingGoalMetric,
    excludedOtherTopic,
    excludedDifferentWindow,
    dateRangeStart: bounds.start,
    dateRangeEnd: bounds.end,
    formatGroups,
    leader,
    runnerUp,
    deltaPp,
    hasExploratorySupport,
    comparabilityConditions,
    limitations,
    missingDataGuidance,
  };
}
