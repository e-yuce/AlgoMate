import {
  BaselineSnapshot,
  ExperimentOutcome,
  ExperimentRecord,
  GoalType,
  PostFormat,
  PostRecord,
} from "@/domain/types";
import { ComparisonEvidence, filterPostsByAccount } from "./comparability";
import { computePostGoalRate, getGoalMetricValue, roundTo } from "./metrics";

export const CAUSAL_HUMILITY_NOTICE = {
  en: "Single trial result — treat this as directional evidence, not causal proof. Reach fluctuations and topic timing affect individual posts.",
  tr: "Tek deneme sonucu — bunu nedensellik kanıtı değil, yön gösterici bir sinyal olarak değerlendirin. Erişim dalgalanması ve zamanlama tek gönderiyi etkileyebilir.",
};

/**
 * Freezes the historical reference group at experiment creation time.
 * Once captured, this snapshot must never be mutated when the new experiment post is logged.
 */
export function createBaselineSnapshot(params: {
  evidence: ComparisonEvidence;
  format: PostFormat;
  topic: string | null;
  measurementWindowHours: number;
  capturedAt?: string;
}): BaselineSnapshot {
  const {
    evidence,
    format,
    topic,
    measurementWindowHours,
    capturedAt = new Date().toISOString(),
  } = params;

  const group =
    evidence.formatGroups.find((g) => g.format === format) ?? evidence.leader ?? null;

  const referencePostIds = group ? group.sourcePosts.map((sp) => sp.post.id) : [];
  const referenceMedianPct = group ? roundTo(group.medianRatePct, 2) : null;
  const referenceSampleCount = group ? group.validCount : 0;

  const comparatorSummary = group
    ? `Frozen reference: ${group.format} median ${evidence.goal} rate ${roundTo(group.medianRatePct, 1)}% across ${group.validCount} post(s) (~${evidence.windowHoursUsed ?? measurementWindowHours}h window).`
    : `No prior valid ${format} reference posts at creation time — this trial establishes your initial reference point.`;

  return {
    capturedAt,
    accountId: evidence.accountId,
    goal: evidence.goal,
    format,
    topic,
    measurementWindowHours: evidence.windowHoursUsed ?? measurementWindowHours,
    referencePostIds: [...referencePostIds],
    referenceMedianPct,
    referenceSampleCount,
    dateRangeStart: group?.dateRangeStart ?? evidence.dateRangeStart,
    dateRangeEnd: group?.dateRangeEnd ?? evidence.dateRangeEnd,
    comparatorSummary,
  };
}

export interface ManualOutcomeInput {
  reach: number;
  goalCount: number;
  measurementWindowHours: number;
  publishedAt?: string | null;
  notes?: string;
  recordedAt?: string;
}

/**
 * Evaluates a manual or post-matched experiment outcome against the immutable baseline snapshot.
 * Guarantees:
 * - Never modifies `experiment.baselineSnapshot` or adds the new post to `referencePostIds`.
 * - Rejects zero/negative reach or negative goal counts.
 * - Computes delta strictly in percentage points (`actualRatePct - referenceMedianPct`).
 */
export function recordManualExperimentOutcome(
  experiment: ExperimentRecord,
  input: ManualOutcomeInput,
): { updatedExperiment: ExperimentRecord; error: string | null } {
  if (!Number.isFinite(input.reach) || input.reach <= 0) {
    return { updatedExperiment: experiment, error: "Reach must be greater than 0 to compute a valid rate." };
  }
  if (!Number.isFinite(input.goalCount) || input.goalCount < 0) {
    return { updatedExperiment: experiment, error: "Goal action count must be 0 or greater." };
  }
  if (!Number.isFinite(input.measurementWindowHours) || input.measurementWindowHours <= 0) {
    return { updatedExperiment: experiment, error: "Measurement window (hours) must be greater than 0." };
  }

  const actualRatePct = roundTo((100 * input.goalCount) / input.reach, 2);
  const refMedian = experiment.baselineSnapshot.referenceMedianPct;
  const deltaPp = refMedian !== null ? roundTo(actualRatePct - refMedian, 2) : null;
  const planned = experiment.plannedMeasurementWindowHours;
  const windowMatched = Math.abs(input.measurementWindowHours - planned) <= planned * 0.25;

  const outcome: ExperimentOutcome = {
    recordedAt: input.recordedAt ?? new Date().toISOString(),
    source: "manual",
    matchedPostId: null,
    publishedAt: input.publishedAt ?? null,
    measurementWindowHours: input.measurementWindowHours,
    windowMatched,
    reach: input.reach,
    goalCount: input.goalCount,
    actualRatePct,
    deltaPp,
    notes: input.notes?.trim() ?? "",
  };

  // Preserve baselineSnapshot verbatim without adding the new result
  const updatedExperiment: ExperimentRecord = {
    ...experiment,
    baselineSnapshot: {
      ...experiment.baselineSnapshot,
      referencePostIds: [...experiment.baselineSnapshot.referencePostIds],
    },
    status: "completed",
    outcome,
    updatedAt: outcome.recordedAt,
  };

  return { updatedExperiment, error: null };
}

/**
 * Matches a published/imported post to an experiment without contaminating its baseline reference group.
 */
export function recordMatchedPostOutcome(
  experiment: ExperimentRecord,
  post: PostRecord,
  notes = "",
  recordedAt = new Date().toISOString(),
): { updatedExperiment: ExperimentRecord; error: string | null } {
  if (post.accountId !== experiment.accountId) {
    return {
      updatedExperiment: experiment,
      error: "Cannot match a post from a different Instagram account.",
    };
  }

  if (experiment.baselineSnapshot.referencePostIds.includes(post.id)) {
    return {
      updatedExperiment: experiment,
      error: "This post is already part of the historical reference group and cannot be scored as the new experiment outcome.",
    };
  }

  const rate = computePostGoalRate(post, experiment.goal);
  const goalCount = getGoalMetricValue(post, experiment.goal);
  if (rate === null || goalCount === null || post.reach === null || post.reach <= 0) {
    return {
      updatedExperiment: experiment,
      error: `Selected post is missing valid reach or ${experiment.goal} count.`,
    };
  }

  const actualRatePct = roundTo(rate, 2);
  const refMedian = experiment.baselineSnapshot.referenceMedianPct;
  const deltaPp = refMedian !== null ? roundTo(actualRatePct - refMedian, 2) : null;
  const actualWindow = post.measurementWindowHours ?? experiment.plannedMeasurementWindowHours;
  const planned = experiment.plannedMeasurementWindowHours;
  const windowMatched =
    post.measurementWindowHours !== null &&
    Math.abs(actualWindow - planned) <= planned * 0.25;

  const outcome: ExperimentOutcome = {
    recordedAt,
    source: "matched_post",
    matchedPostId: post.id,
    publishedAt: post.publishedAt,
    measurementWindowHours: actualWindow,
    windowMatched,
    reach: post.reach,
    goalCount,
    actualRatePct,
    deltaPp,
    notes: notes.trim(),
  };

  // Preserve baselineSnapshot completely unchanged!
  const updatedExperiment: ExperimentRecord = {
    ...experiment,
    baselineSnapshot: {
      ...experiment.baselineSnapshot,
      referencePostIds: [...experiment.baselineSnapshot.referencePostIds],
    },
    status: "completed",
    outcome,
    updatedAt: recordedAt,
  };

  return { updatedExperiment, error: null };
}

/**
 * Returns posts from the same account eligible to be matched as the experiment outcome
 * (strictly excluding posts that belonged to the frozen baseline reference group).
 */
export function getEligibleOutcomePosts(
  allPosts: PostRecord[],
  experiment: ExperimentRecord,
): PostRecord[] {
  const refIds = new Set(experiment.baselineSnapshot.referencePostIds);
  return filterPostsByAccount(allPosts, experiment.accountId).filter((post) => {
    if (refIds.has(post.id)) return false;
    return computePostGoalRate(post, experiment.goal) !== null;
  });
}

export function getExperimentGoalLabel(goal: GoalType): string {
  switch (goal) {
    case "saves":
      return "Save rate";
    case "comments":
      return "Comment rate";
    case "shares":
      return "Share rate";
  }
}
