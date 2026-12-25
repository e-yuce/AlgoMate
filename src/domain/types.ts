export type PostFormat = "Reel" | "Carousel" | "Image";

export type GoalType = "saves" | "comments" | "shares";

export type TimeBudgetMinutes = 15 | 30 | 60;

export type EnergyLevel = "low" | "medium" | "high";

export type OutputLanguage = "en" | "tr";

export type DraftTone = "friendly" | "educational" | "direct";

export type DatasetKind = "demo" | "user";

export type RejectionReason =
  | "no_filming_today"
  | "recent_topic"
  | "different_format"
  | "other";

export interface AccountRecord {
  id: string;
  handle: string;
  displayName: string;
  datasetKind: DatasetKind;
  timezone: string; // IANA timezone, e.g. "Europe/Istanbul"
  createdAt: string;
}

export interface PostRecord {
  id: string; // `${accountId}::${externalPostId}`
  accountId: string;
  externalPostId: string;
  datasetKind: DatasetKind;
  title: string;
  caption: string;
  format: PostFormat;
  topic: string;
  publishedAt: string; // ISO-8601 timestamp (with offset when provided)
  hasExplicitTimezone: boolean;
  measurementWindowHours: number | null;
  reach: number | null;
  saves: number | null;
  comments: number | null;
  shares: number | null;
  likes: number | null;
  views: number | null;
  follows: number | null;
  tags: string[];
  source: "demo" | "csv" | "manual";
}

export interface SessionCheckIn {
  id: string;
  accountId: string;
  goal: GoalType;
  timeBudgetMinutes: TimeBudgetMinutes;
  energyLevel: EnergyLevel | null; // Optional user input; local-only by default
  topicFocus: string | null;
  outputLanguage: OutputLanguage;
  createdAt: string;
}

export interface OutlineStep {
  stepNumber: number;
  label: string;
  purpose: string;
  minutes: number;
}

export interface ProductionStep {
  label: string;
  minutes: number;
  done: boolean;
}

export interface DraftRecord {
  id: string;
  accountId: string;
  datasetKind: DatasetKind;
  recommendationId: string | null;
  title: string;
  format: PostFormat;
  topic: string;
  goal: GoalType;
  timeBudgetMinutes: TimeBudgetMinutes;
  language: OutputLanguage;
  tone: DraftTone;
  generatorMode: "template" | "llm";
  hook: string;
  outlineSteps: OutlineStep[];
  caption: string;
  cta: string;
  hashtags: string[];
  productionSteps: ProductionStep[];
  notes: string;
  experimentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BaselineSnapshot {
  capturedAt: string;
  accountId: string;
  goal: GoalType;
  format: PostFormat;
  topic: string | null;
  measurementWindowHours: number | null;
  referencePostIds: string[];
  referenceMedianPct: number | null;
  referenceSampleCount: number;
  dateRangeStart: string | null;
  dateRangeEnd: string | null;
  comparatorSummary: string;
}

export interface ExperimentOutcome {
  recordedAt: string;
  source: "matched_post" | "manual";
  matchedPostId: string | null;
  publishedAt: string | null;
  measurementWindowHours: number;
  windowMatched: boolean;
  reach: number;
  goalCount: number;
  actualRatePct: number;
  deltaPp: number | null;
  notes: string;
}

export interface ExperimentRecord {
  id: string;
  accountId: string;
  datasetKind: DatasetKind;
  draftId: string | null;
  title: string;
  hypothesis: string;
  goal: GoalType;
  format: PostFormat;
  topic: string;
  plannedMeasurementWindowHours: number;
  baselineSnapshot: BaselineSnapshot;
  status: "planned" | "completed";
  outcome: ExperimentOutcome | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceSettings {
  activeAccountId: string;
  defaultLanguage: OutputLanguage;
  defaultTone: DraftTone;
  defaultMeasurementWindowHours: number;
  voiceAnchors: string[];
  sessionStartedAt: string | null;
  firstDraftSavedAt: string | null;
}

export const GOAL_LABELS: Record<GoalType, { en: string; tr: string; metricNameEn: string; metricNameTr: string }> = {
  saves: {
    en: "More Saves",
    tr: "Daha Çok Kaydetme",
    metricNameEn: "Save rate",
    metricNameTr: "Kaydetme oranı",
  },
  comments: {
    en: "More Comments",
    tr: "Daha Çok Yorum",
    metricNameEn: "Comment rate",
    metricNameTr: "Yorum oranı",
  },
  shares: {
    en: "More Shares",
    tr: "Daha Çok Paylaşım",
    metricNameEn: "Share rate",
    metricNameTr: "Paylaşım oranı",
  },
};

export const FORMAT_LABELS: Record<PostFormat, { en: string; tr: string }> = {
  Carousel: { en: "Carousel", tr: "Carousel" },
  Reel: { en: "Reel", tr: "Reel" },
  Image: { en: "Single Image", tr: "Tek Görsel" },
};
