import { describe, expect, it } from "vitest";
import { PostRecord } from "@/domain/types";
import {
  computeActionsPer100Reach,
  computePostGoalRate,
  formatPpDelta,
} from "@/analytics/metrics";
import { evaluateFormatComparison } from "@/analytics/comparability";
import { generateRecommendationPlan } from "@/analytics/recommender";
import {
  createBaselineSnapshot,
  getEligibleOutcomePosts,
  recordManualExperimentOutcome,
  recordMatchedPostOutcome,
} from "@/analytics/experiments";
import { analyzePostingTimeWindow } from "@/analytics/timeWindow";
import { computePerformanceTrend } from "@/analytics/trend";
import { buildLegacyTopFiveBaseline } from "@/analytics/baselineLegacy";

function makePost(overrides: Partial<PostRecord> & { externalPostId: string }): PostRecord {
  const accountId = overrides.accountId ?? "acct_test";
  return {
    id: `${accountId}::${overrides.externalPostId}`,
    accountId,
    externalPostId: overrides.externalPostId,
    datasetKind: "user",
    title: overrides.title ?? `Post ${overrides.externalPostId}`,
    caption: overrides.caption ?? "",
    format: overrides.format ?? "Carousel",
    topic: overrides.topic ?? "Study Productivity",
    publishedAt: overrides.publishedAt ?? "2026-05-10T20:00:00+03:00",
    hasExplicitTimezone: overrides.hasExplicitTimezone ?? true,
    measurementWindowHours:
      overrides.measurementWindowHours === undefined ? 48 : overrides.measurementWindowHours,
    reach: overrides.reach === undefined ? 1000 : overrides.reach,
    saves: overrides.saves === undefined ? null : overrides.saves,
    comments: overrides.comments === undefined ? null : overrides.comments,
    shares: overrides.shares === undefined ? null : overrides.shares,
    likes: overrides.likes === undefined ? null : overrides.likes,
    views: overrides.views === undefined ? null : overrides.views,
    follows: overrides.follows === undefined ? null : overrides.follows,
    tags: overrides.tags ?? [],
    source: overrides.source ?? "csv",
  };
}

/**
 * Acceptance Fixture from AlgoMate_Master_Prompt.md §7 (used strictly in tests, never hardcoded in production):
 * - Same account, same topic, 48h measurement window, 1,000 reach each
 * - 3 Carousels: saves = [20, 40, 60] (median 4%), comments = [5, 10, 15] (median 1%)
 * - 3 Reels:     saves = [10, 20, 30] (median 2%), comments = [20, 30, 40] (median 3%)
 */
function buildMasterPromptSixPostFixture(): PostRecord[] {
  return [
    makePost({ externalPostId: "C1", format: "Carousel", reach: 1000, saves: 20, comments: 5, publishedAt: "2026-05-01T20:00:00+03:00" }),
    makePost({ externalPostId: "C2", format: "Carousel", reach: 1000, saves: 40, comments: 10, publishedAt: "2026-05-03T20:00:00+03:00" }),
    makePost({ externalPostId: "C3", format: "Carousel", reach: 1000, saves: 60, comments: 15, publishedAt: "2026-05-05T20:00:00+03:00" }),
    makePost({ externalPostId: "R1", format: "Reel", reach: 1000, saves: 10, comments: 20, publishedAt: "2026-05-02T20:00:00+03:00" }),
    makePost({ externalPostId: "R2", format: "Reel", reach: 1000, saves: 20, comments: 30, publishedAt: "2026-05-04T20:00:00+03:00" }),
    makePost({ externalPostId: "R3", format: "Reel", reach: 1000, saves: 30, comments: 40, publishedAt: "2026-05-06T20:00:00+03:00" }),
  ];
}

describe("Master Prompt §7 Acceptance Tests — Core Analytics", () => {
  it("recommends Carousel for saves (4% vs 2%, +2 pp) and Reel for comments (3% vs 1%, +2 pp) on the exact 6-post fixture", () => {
    const fixture = buildMasterPromptSixPostFixture();

    // Saves goal
    const savesEvidence = evaluateFormatComparison(fixture, {
      accountId: "acct_test",
      goal: "saves",
    });
    expect(savesEvidence.hasExploratorySupport).toBe(true);
    expect(savesEvidence.leader?.format).toBe("Carousel");
    expect(savesEvidence.leader?.medianRatePct).toBe(4);
    expect(savesEvidence.runnerUp?.format).toBe("Reel");
    expect(savesEvidence.runnerUp?.medianRatePct).toBe(2);
    expect(savesEvidence.deltaPp).toBe(2);
    expect(formatPpDelta(savesEvidence.deltaPp, 1, "tr")).toBe("+2.0 yüzde puanı");

    const savesPlanTr = generateRecommendationPlan(fixture, {
      accountId: "acct_test",
      accountTimezone: "Europe/Istanbul",
      goal: "saves",
      timeBudgetMinutes: 30,
      energyLevel: null,
      topicFocus: null,
      outputLanguage: "tr",
    });
    expect(savesPlanTr.active.format).toBe("Carousel");
    expect(savesPlanTr.active.title).toBe("Sınavdan önce kontrol ettiğim 5 şey");
    expect(savesPlanTr.active.outlineSteps).toHaveLength(5);

    // Comments goal — same dataset, different goal => Reel must lead (3% vs 1%, +2 pp)
    const commentsEvidence = evaluateFormatComparison(fixture, {
      accountId: "acct_test",
      goal: "comments",
    });
    expect(commentsEvidence.hasExploratorySupport).toBe(true);
    expect(commentsEvidence.leader?.format).toBe("Reel");
    expect(commentsEvidence.leader?.medianRatePct).toBe(3);
    expect(commentsEvidence.runnerUp?.format).toBe("Carousel");
    expect(commentsEvidence.runnerUp?.medianRatePct).toBe(1);
    expect(commentsEvidence.deltaPp).toBe(2);

    const commentsPlanTr = generateRecommendationPlan(fixture, {
      accountId: "acct_test",
      accountTimezone: "Europe/Istanbul",
      goal: "comments",
      timeBudgetMinutes: 30,
      energyLevel: null,
      topicFocus: null,
      outputLanguage: "tr",
    });
    expect(commentsPlanTr.active.format).toBe("Reel");
    expect(commentsPlanTr.active.title).not.toBe("Sınavdan önce kontrol ettiğim 5 şey");
  });

  it("keeps frozen reference median at 4% when a new post achieves 5% (+1 pp) and excludes new post from baseline", () => {
    const fixture = buildMasterPromptSixPostFixture();
    const evidence = evaluateFormatComparison(fixture, {
      accountId: "acct_test",
      goal: "saves",
    });

    const baseline = createBaselineSnapshot({
      evidence,
      format: "Carousel",
      topic: "Study Productivity",
      measurementWindowHours: 48,
      capturedAt: "2026-05-07T10:00:00+03:00",
    });

    expect(baseline.referenceMedianPct).toBe(4);
    expect(baseline.referenceSampleCount).toBe(3);
    expect(baseline.referencePostIds).toHaveLength(3);

    const experiment = {
      id: "exp_test_1",
      accountId: "acct_test",
      datasetKind: "user" as const,
      draftId: null,
      title: "5-slide checklist test",
      hypothesis: "Carousel will exceed 4% median save rate at 48h.",
      goal: "saves" as const,
      format: "Carousel" as const,
      topic: "Study Productivity",
      plannedMeasurementWindowHours: 48,
      baselineSnapshot: baseline,
      status: "planned" as const,
      outcome: null,
      createdAt: "2026-05-07T10:00:00+03:00",
      updatedAt: "2026-05-07T10:00:00+03:00",
    };

    // Case A: Manual outcome (50 saves / 1000 reach = 5.0% at 48h)
    const manualRes = recordManualExperimentOutcome(experiment, {
      reach: 1000,
      goalCount: 50,
      measurementWindowHours: 48,
      notes: "New post trial",
    });
    expect(manualRes.error).toBeNull();
    expect(manualRes.updatedExperiment.outcome?.actualRatePct).toBe(5);
    expect(manualRes.updatedExperiment.outcome?.deltaPp).toBe(1);
    expect(manualRes.updatedExperiment.outcome?.windowMatched).toBe(true);
    // Frozen reference MUST NOT change
    expect(manualRes.updatedExperiment.baselineSnapshot.referenceMedianPct).toBe(4);
    expect(manualRes.updatedExperiment.baselineSnapshot.referenceSampleCount).toBe(3);

    // Case B: Matched new post (50 saves / 1000 reach = 5.0%)
    const newPost = makePost({
      externalPostId: "C4_NEW",
      format: "Carousel",
      reach: 1000,
      saves: 50,
      comments: 10,
      publishedAt: "2026-05-09T20:00:00+03:00",
    });

    const eligible = getEligibleOutcomePosts([...fixture, newPost], experiment);
    expect(eligible.some((p) => p.id === newPost.id)).toBe(true);
    // Baseline reference posts must be excluded from eligible outcome posts
    for (const refId of baseline.referencePostIds) {
      expect(eligible.some((p) => p.id === refId)).toBe(false);
    }

    const matchRes = recordMatchedPostOutcome(experiment, newPost);
    expect(matchRes.error).toBeNull();
    expect(matchRes.updatedExperiment.outcome?.actualRatePct).toBe(5);
    expect(matchRes.updatedExperiment.outcome?.deltaPp).toBe(1);
    expect(matchRes.updatedExperiment.baselineSnapshot.referenceMedianPct).toBe(4);
    expect(matchRes.updatedExperiment.baselineSnapshot.referencePostIds).not.toContain(newPost.id);

    // Attempting to score a baseline post as the outcome must be rejected
    const badMatch = recordMatchedPostOutcome(experiment, fixture[0]);
    expect(badMatch.error).toMatch(/already part of the historical reference group/i);
  });
});

describe("Edge Cases, Reliability, Timezone Wrap-Around & Account Isolation", () => {
  it("handles empty list and single post gracefully without NaN or Infinity", () => {
    const emptyPlan = generateRecommendationPlan([], {
      accountId: "empty_acct",
      accountTimezone: "Europe/Istanbul",
      goal: "saves",
      timeBudgetMinutes: 30,
      energyLevel: null,
      topicFocus: null,
      outputLanguage: "en",
    });

    expect(emptyPlan.active.isExploratoryOnly).toBe(true);
    expect(emptyPlan.active.evidence.validPostsConsidered).toBe(0);
    expect(JSON.stringify(emptyPlan)).not.toContain("NaN");
    expect(JSON.stringify(emptyPlan)).not.toContain("Infinity");

    const onePost = [makePost({ externalPostId: "SOLO-1", saves: 35, reach: 1000 })];
    const singlePlan = generateRecommendationPlan(onePost, {
      accountId: "acct_test",
      accountTimezone: "Europe/Istanbul",
      goal: "saves",
      timeBudgetMinutes: 30,
      energyLevel: null,
      topicFocus: null,
      outputLanguage: "en",
    });
    expect(singlePlan.active.isExploratoryOnly).toBe(true);
    expect(singlePlan.active.evidence.hasExploratorySupport).toBe(false);
    expect(singlePlan.active.evidence.missingDataGuidance.length).toBeGreaterThan(0);
  });

  it("excludes zero/missing reach and missing goal metrics transparently without converting null to 0", () => {
    const posts = [
      makePost({ externalPostId: "ZERO-REACH", reach: 0, saves: 15 }),
      makePost({ externalPostId: "NULL-REACH", reach: null, saves: 15 }),
      makePost({ externalPostId: "NULL-SAVES", reach: 1000, saves: null }),
      makePost({ externalPostId: "VALID-1", reach: 1000, saves: 50 }),
    ];

    expect(computePostGoalRate(posts[0], "saves")).toBeNull();
    expect(computePostGoalRate(posts[1], "saves")).toBeNull();
    expect(computePostGoalRate(posts[2], "saves")).toBeNull();
    expect(computePostGoalRate(posts[3], "saves")).toBe(5);

    const evidence = evaluateFormatComparison(posts, {
      accountId: "acct_test",
      goal: "saves",
    });

    expect(evidence.excludedMissingOrZeroReach).toBe(2);
    expect(evidence.excludedMissingGoalMetric).toBe(1);
    expect(evidence.validPostsConsidered).toBe(1);
    expect(evidence.leader?.medianRatePct).toBe(5);
  });

  it("uses circular averaging for midnight wrap-around (23:00 and 01:00 -> 23:00–01:00, never 12:00 noon)", () => {
    const midnightPosts = [
      makePost({ externalPostId: "M1", publishedAt: "2026-05-01T23:00:00+03:00" }),
      makePost({ externalPostId: "M2", publishedAt: "2026-05-02T01:00:00+03:00" }),
      makePost({ externalPostId: "M3", publishedAt: "2026-05-03T23:30:00+03:00" }),
      makePost({ externalPostId: "M4", publishedAt: "2026-05-04T00:30:00+03:00" }),
      makePost({ externalPostId: "M5", publishedAt: "2026-05-05T00:00:00+03:00" }),
    ];

    const result = analyzePostingTimeWindow(midnightPosts, "Europe/Istanbul", 5);
    expect(result.hasReliableWindow).toBe(true);
    expect(result.windowLabel).toBe("23:00–01:00");
    expect(result.windowStartHour).toBe(23);
    expect(result.windowEndHour).toBe(1);
    expect(result.windowLabel).not.toContain("12:00");

    // With fewer than 5 posts, must refuse to claim a best window
    const tooFew = analyzePostingTimeWindow(midnightPosts.slice(0, 2), "Europe/Istanbul", 5);
    expect(tooFew.hasReliableWindow).toBe(false);
    expect(tooFew.windowLabel).toBeNull();

    // Respects explicit UTC timestamp converted into Europe/Istanbul (+03:00):
    // 20:00Z => 23:00+03:00, 22:00Z => 01:00+03:00
    const utcToIstanbul = [
      makePost({ externalPostId: "U1", publishedAt: "2026-05-01T20:00:00Z" }),
      makePost({ externalPostId: "U2", publishedAt: "2026-05-02T22:00:00Z" }),
      makePost({ externalPostId: "U3", publishedAt: "2026-05-03T20:30:00Z" }),
      makePost({ externalPostId: "U4", publishedAt: "2026-05-04T21:30:00Z" }),
      makePost({ externalPostId: "U5", publishedAt: "2026-05-05T21:00:00Z" }),
    ];
    const tzResult = analyzePostingTimeWindow(utcToIstanbul, "Europe/Istanbul", 5);
    expect(tzResult.hasReliableWindow).toBe(true);
    expect(tzResult.windowLabel).toBe("23:00–01:00");
  });

  it("enforces strict account isolation across comparisons, trends, recommendations, and legacy baseline", () => {
    const accountAPosts = [
      makePost({ accountId: "acct_a", externalPostId: "A1", format: "Carousel", reach: 1000, saves: 50 }),
      makePost({ accountId: "acct_a", externalPostId: "A2", format: "Carousel", reach: 1000, saves: 50 }),
      makePost({ accountId: "acct_a", externalPostId: "A3", format: "Carousel", reach: 1000, saves: 50 }),
    ];
    const accountBPosts = [
      makePost({ accountId: "acct_b", externalPostId: "B1", format: "Reel", reach: 1000, saves: 400 }),
      makePost({ accountId: "acct_b", externalPostId: "B2", format: "Reel", reach: 1000, saves: 400 }),
      makePost({ accountId: "acct_b", externalPostId: "B3", format: "Reel", reach: 1000, saves: 400 }),
    ];

    const combined = [...accountAPosts, ...accountBPosts];
    const evidenceA = evaluateFormatComparison(combined, { accountId: "acct_a", goal: "saves" });
    expect(evidenceA.totalAccountPosts).toBe(3);
    expect(evidenceA.leader?.format).toBe("Carousel");
    expect(evidenceA.leader?.medianRatePct).toBe(5);
    expect(evidenceA.formatGroups.some((g) => g.format === "Reel")).toBe(false);

    const legacyA = buildLegacyTopFiveBaseline(combined, "acct_a");
    expect(legacyA.sourcePostIds.every((id) => id.startsWith("acct_a::"))).toBe(true);
  });

  it("sorts scrambled publish dates correctly in performance trend and never infers burnout/mood", () => {
    // Scrambled order: oldest 3 have 2%, newest 3 have 6%
    const scrambled = [
      makePost({ externalPostId: "N2", publishedAt: "2026-05-12T18:00:00+03:00", reach: 1000, saves: 60 }),
      makePost({ externalPostId: "O1", publishedAt: "2026-05-01T18:00:00+03:00", reach: 1000, saves: 20 }),
      makePost({ externalPostId: "N3", publishedAt: "2026-05-15T18:00:00+03:00", reach: 1000, saves: 60 }),
      makePost({ externalPostId: "O3", publishedAt: "2026-05-03T18:00:00+03:00", reach: 1000, saves: 20 }),
      makePost({ externalPostId: "N1", publishedAt: "2026-05-10T18:00:00+03:00", reach: 1000, saves: 60 }),
      makePost({ externalPostId: "O2", publishedAt: "2026-05-02T18:00:00+03:00", reach: 1000, saves: 20 }),
    ];

    const trend = computePerformanceTrend(scrambled, "acct_test", "saves");
    expect(trend.direction).toBe("improving");
    expect(trend.recentMedianPct).toBe(6);
    expect(trend.previousMedianPct).toBe(2);
    expect(trend.deltaPp).toBe(4);
    expect(trend.summary.toLowerCase()).not.toContain("burnout");
    expect(trend.summary.toLowerCase()).not.toContain("mood");
  });

  it("computes total recorded actions per 100 reach without subtracting actions from reach", () => {
    const highInteractionPost = makePost({
      externalPostId: "HI-1",
      reach: 100,
      likes: 70,
      saves: 40,
      comments: 20,
      shares: 15,
    });
    // Total actions = 145 across 100 reach => 145 actions per 100 reach (valid, never negative "did not attract")
    expect(computeActionsPer100Reach(highInteractionPost)).toBe(145);
  });
});
