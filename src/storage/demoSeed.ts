import {
  AccountRecord,
  DraftRecord,
  ExperimentRecord,
  PostRecord,
  WorkspaceSettings,
} from "@/domain/types";

export const DEMO_ACCOUNT_ID = "demo_ege_creator";

export const DEMO_ACCOUNT: AccountRecord = {
  id: DEMO_ACCOUNT_ID,
  handle: "@ege.creator",
  displayName: "Ege Creator Studio (Demo)",
  datasetKind: "demo",
  timezone: "Europe/Istanbul",
  createdAt: "2026-04-01T10:00:00+03:00",
};

export const DEMO_POSTS: PostRecord[] = [
  // Study Productivity — 3 Carousels (48h window, strong save rate ~5.6%–6.6%)
  {
    id: `${DEMO_ACCOUNT_ID}::DEMO-101`,
    accountId: DEMO_ACCOUNT_ID,
    externalPostId: "DEMO-101",
    datasetKind: "demo",
    title: "Exam week revision checklist",
    caption: "A five-slide checklist covering weak topics, active recall, and night-before pacing.",
    format: "Carousel",
    topic: "Study Productivity",
    publishedAt: "2026-05-10T19:45:00+03:00",
    hasExplicitTimezone: true,
    measurementWindowHours: 48,
    reach: 18500,
    saves: 1221, // 6.6%
    comments: 129, // 0.7%
    shares: 388, // 2.1%
    likes: 1640,
    views: 21400,
    follows: 96,
    tags: ["study", "exam", "checklist"],
    source: "demo",
  },
  {
    id: `${DEMO_ACCOUNT_ID}::DEMO-102`,
    accountId: DEMO_ACCOUNT_ID,
    externalPostId: "DEMO-102",
    datasetKind: "demo",
    title: "Lecture notes hierarchy in 5 slides",
    caption: "How I turn messy lecture slides into one-page revision sheets before finals.",
    format: "Carousel",
    topic: "Study Productivity",
    publishedAt: "2026-05-07T19:15:00+03:00",
    hasExplicitTimezone: true,
    measurementWindowHours: 48,
    reach: 16200,
    saves: 972, // 6.0%
    comments: 113, // 0.7%
    shares: 292, // 1.8%
    likes: 1410,
    views: 18900,
    follows: 82,
    tags: ["study", "notes", "finals"],
    source: "demo",
  },
  {
    id: `${DEMO_ACCOUNT_ID}::DEMO-103`,
    accountId: DEMO_ACCOUNT_ID,
    externalPostId: "DEMO-103",
    datasetKind: "demo",
    title: "Sunday study reset framework",
    caption: "Five calm steps to map deadlines and clear your study desk before Monday.",
    format: "Carousel",
    topic: "Study Productivity",
    publishedAt: "2026-05-03T18:50:00+03:00",
    hasExplicitTimezone: true,
    measurementWindowHours: 48,
    reach: 15000,
    saves: 840, // 5.6%
    comments: 90, // 0.6%
    shares: 255, // 1.7%
    likes: 1280,
    views: 17300,
    follows: 71,
    tags: ["study", "reset", "planning"],
    source: "demo",
  },

  // Study Productivity — 3 Reels (48h window, lower save rate ~2.4%–3.3%, higher comment rate ~1.6%–2.1%)
  {
    id: `${DEMO_ACCOUNT_ID}::DEMO-104`,
    accountId: DEMO_ACCOUNT_ID,
    externalPostId: "DEMO-104",
    datasetKind: "demo",
    title: "Evening study accountability sprint",
    caption: "Drop the one chapter you are finishing tonight — 45-minute silent timer starts now.",
    format: "Reel",
    topic: "Study Productivity",
    publishedAt: "2026-05-09T20:30:00+03:00",
    hasExplicitTimezone: true,
    measurementWindowHours: 48,
    reach: 28000,
    saves: 784, // 2.8%
    comments: 588, // 2.1%
    shares: 476, // 1.7%
    likes: 3120,
    views: 34200,
    follows: 174,
    tags: ["study", "accountability", "evening"],
    source: "demo",
  },
  {
    id: `${DEMO_ACCOUNT_ID}::DEMO-105`,
    accountId: DEMO_ACCOUNT_ID,
    externalPostId: "DEMO-105",
    datasetKind: "demo",
    title: "20-minute desk reset before finals",
    caption: "Clearing friction before a long revision block. What is on your desk tonight?",
    format: "Reel",
    topic: "Study Productivity",
    publishedAt: "2026-05-05T20:10:00+03:00",
    hasExplicitTimezone: true,
    measurementWindowHours: 48,
    reach: 26400,
    saves: 871, // 3.3%
    comments: 475, // 1.8%
    shares: 528, // 2.0%
    likes: 2890,
    views: 31900,
    follows: 152,
    tags: ["study", "desk", "routine"],
    source: "demo",
  },
  {
    id: `${DEMO_ACCOUNT_ID}::DEMO-106`,
    accountId: DEMO_ACCOUNT_ID,
    externalPostId: "DEMO-106",
    datasetKind: "demo",
    title: "Late evening deep-work check-in",
    caption: "One uninterrupted hour without phone notifications — comment your single task.",
    format: "Reel",
    topic: "Study Productivity",
    publishedAt: "2026-05-01T21:05:00+03:00",
    hasExplicitTimezone: true,
    measurementWindowHours: 48,
    reach: 24000,
    saves: 576, // 2.4%
    comments: 384, // 1.6%
    shares: 336, // 1.4%
    likes: 2450,
    views: 29400,
    follows: 129,
    tags: ["study", "deepwork", "focus"],
    source: "demo",
  },

  // Creator Education — 3 Carousels + 2 Reels (48h window)
  {
    id: `${DEMO_ACCOUNT_ID}::DEMO-107`,
    accountId: DEMO_ACCOUNT_ID,
    externalPostId: "DEMO-107",
    datasetKind: "demo",
    title: "3 mistakes in weekly content batching",
    caption: "Why creator plans break on Wednesday and a simple 30-minute fix.",
    format: "Carousel",
    topic: "Creator Education",
    publishedAt: "2026-05-08T18:40:00+03:00",
    hasExplicitTimezone: true,
    measurementWindowHours: 48,
    reach: 19400,
    saves: 1125, // 5.8%
    comments: 155, // 0.8%
    shares: 485, // 2.5%
    likes: 1890,
    views: 23100,
    follows: 112,
    tags: ["creator", "planning", "workflow"],
    source: "demo",
  },
  {
    id: `${DEMO_ACCOUNT_ID}::DEMO-108`,
    accountId: DEMO_ACCOUNT_ID,
    externalPostId: "DEMO-108",
    datasetKind: "demo",
    title: "Caption hook formulas that stay natural",
    caption: "Five opening lines that clarify value without clickbait.",
    format: "Carousel",
    topic: "Creator Education",
    publishedAt: "2026-05-04T19:00:00+03:00",
    hasExplicitTimezone: true,
    measurementWindowHours: 48,
    reach: 17100,
    saves: 923, // 5.4%
    comments: 137, // 0.8%
    shares: 410, // 2.4%
    likes: 1590,
    views: 20200,
    follows: 95,
    tags: ["creator", "hooks", "copywriting"],
    source: "demo",
  },
  {
    id: `${DEMO_ACCOUNT_ID}::DEMO-109`,
    accountId: DEMO_ACCOUNT_ID,
    externalPostId: "DEMO-109",
    datasetKind: "demo",
    title: "30-minute content calendar walkthrough",
    caption: "From rough notes to one testable post per week.",
    format: "Carousel",
    topic: "Creator Education",
    publishedAt: "2026-04-29T19:20:00+03:00",
    hasExplicitTimezone: true,
    measurementWindowHours: 48,
    reach: 15800,
    saves: 806, // 5.1%
    comments: 111, // 0.7%
    shares: 348, // 2.2%
    likes: 1420,
    views: 18400,
    follows: 84,
    tags: ["creator", "calendar", "workflow"],
    source: "demo",
  },
  {
    id: `${DEMO_ACCOUNT_ID}::DEMO-110`,
    accountId: DEMO_ACCOUNT_ID,
    externalPostId: "DEMO-110",
    datasetKind: "demo",
    title: "First-frame audit in 25 seconds",
    caption: "How I check whether slide 1 or second 1 states a clear takeaway.",
    format: "Reel",
    topic: "Creator Education",
    publishedAt: "2026-05-06T20:20:00+03:00",
    hasExplicitTimezone: true,
    measurementWindowHours: 48,
    reach: 24800,
    saves: 794, // 3.2%
    comments: 372, // 1.5%
    shares: 694, // 2.8%
    likes: 2610,
    views: 29900,
    follows: 141,
    tags: ["creator", "reels", "hook"],
    source: "demo",
  },

  // Lifestyle Progress — Image (lower save rate, morning time)
  {
    id: `${DEMO_ACCOUNT_ID}::DEMO-111`,
    accountId: DEMO_ACCOUNT_ID,
    externalPostId: "DEMO-111",
    datasetKind: "demo",
    title: "Morning coffee & desk notes",
    caption: "Quiet morning setup before a focused revision block.",
    format: "Image",
    topic: "Study Productivity",
    publishedAt: "2026-05-02T09:15:00+03:00",
    hasExplicitTimezone: true,
    measurementWindowHours: 48,
    reach: 10800,
    saves: 216, // 2.0%
    comments: 65, // 0.6%
    shares: 86, // 0.8%
    likes: 810,
    views: 12100,
    follows: 32,
    tags: ["morning", "study", "notes"],
    source: "demo",
  },
];

export const DEMO_EXPERIMENTS: ExperimentRecord[] = [
  {
    id: "demo-exp-1",
    accountId: DEMO_ACCOUNT_ID,
    datasetKind: "demo",
    draftId: null,
    title: "5-slide active recall recap card",
    hypothesis:
      "Adding a one-screen summary card on Slide 5 of a Study Productivity Carousel will lift 48h save rate above the 5.6% historical median.",
    goal: "saves",
    format: "Carousel",
    topic: "Study Productivity",
    plannedMeasurementWindowHours: 48,
    baselineSnapshot: {
      capturedAt: "2026-05-08T14:00:00+03:00",
      accountId: DEMO_ACCOUNT_ID,
      goal: "saves",
      format: "Carousel",
      topic: "Study Productivity",
      measurementWindowHours: 48,
      referencePostIds: [
        `${DEMO_ACCOUNT_ID}::DEMO-102`,
        `${DEMO_ACCOUNT_ID}::DEMO-103`,
      ],
      referenceMedianPct: 5.8,
      referenceSampleCount: 2,
      dateRangeStart: "2026-05-03T18:50:00+03:00",
      dateRangeEnd: "2026-05-07T19:15:00+03:00",
      comparatorSummary:
        "Frozen reference: Study Productivity Carousel median save rate 5.8% across 2 prior posts (48h window).",
    },
    status: "completed",
    outcome: {
      recordedAt: "2026-05-12T19:45:00+03:00",
      source: "matched_post",
      matchedPostId: `${DEMO_ACCOUNT_ID}::DEMO-101`,
      publishedAt: "2026-05-10T19:45:00+03:00",
      measurementWindowHours: 48,
      windowMatched: true,
      reach: 18500,
      goalCount: 1221,
      actualRatePct: 6.6,
      deltaPp: 0.8,
      notes: "Slide 5 summary checklist matched strong saves at 48h. Single trial — worth repeating once more.",
    },
    createdAt: "2026-05-08T14:00:00+03:00",
    updatedAt: "2026-05-12T19:45:00+03:00",
  },
];

export const DEMO_DRAFTS: DraftRecord[] = [];

export const DEFAULT_SETTINGS: WorkspaceSettings = {
  activeAccountId: DEMO_ACCOUNT_ID,
  defaultLanguage: "en",
  defaultTone: "friendly",
  defaultMeasurementWindowHours: 48,
  voiceAnchors: [],
  sessionStartedAt: null,
  firstDraftSavedAt: null,
};
