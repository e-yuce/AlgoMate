import {
  AccountRecord,
  BaselineSnapshot,
  DraftRecord,
  ExperimentOutcome,
  ExperimentRecord,
  OutlineStep,
  PostRecord,
  ProductionStep,
  SessionCheckIn,
  WorkspaceSettings,
} from "@/domain/types";
import { WorkspaceData } from "./repository";

export const BACKUP_FORMAT = "algomate-backup";
export const BACKUP_VERSION = 1;

export interface ParsedBackup {
  createdAt: string;
  data: WorkspaceData;
}

export type ParseBackupResult =
  | { ok: true; backup: ParsedBackup }
  | { ok: false; error: string };

type Check = (value: unknown) => boolean;
type Shape<T> = { [K in keyof Required<T>]: Check };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isString: Check = (value) => typeof value === "string";
const isId: Check = (value) => typeof value === "string" && value.trim().length > 0;
const isBoolean: Check = (value) => typeof value === "boolean";
const isNumber: Check = (value) => typeof value === "number" && Number.isFinite(value);
const isCount: Check = (value) => isNumber(value) && (value as number) >= 0;
const isPositive: Check = (value) => isNumber(value) && (value as number) > 0;
const isDate: Check = (value) =>
  typeof value === "string" && !Number.isNaN(new Date(value).getTime());

const nullable =
  (check: Check): Check =>
  (value) =>
    value === null || check(value);
const oneOf =
  (...allowed: Array<string | number>): Check =>
  (value) =>
    allowed.includes(value as string | number);
const listOf =
  (check: Check): Check =>
  (value) =>
    Array.isArray(value) && value.every(check);

function findInvalidField<T>(value: unknown, shape: Shape<T>): string | null {
  if (!isRecord(value)) return "record";
  for (const [field, check] of Object.entries<Check>(shape)) {
    if (!check(value[field])) return field;
  }
  return null;
}

const matches =
  <T>(shape: Shape<T>): Check =>
  (value) =>
    findInvalidField(value, shape) === null;

const isDatasetKind = oneOf("demo", "user");
const isFormat = oneOf("Reel", "Carousel", "Image");
const isGoal = oneOf("saves", "comments", "shares");
const isTimeBudget = oneOf(15, 30, 60);
const isLanguage = oneOf("en", "tr");
const isTone = oneOf("friendly", "educational", "direct");

const ACCOUNT_SHAPE: Shape<AccountRecord> = {
  id: isId,
  handle: isString,
  displayName: isString,
  datasetKind: isDatasetKind,
  timezone: isString,
  createdAt: isDate,
};

const POST_SHAPE: Shape<PostRecord> = {
  id: isId,
  accountId: isId,
  externalPostId: isId,
  datasetKind: isDatasetKind,
  title: isString,
  caption: isString,
  format: isFormat,
  topic: isString,
  publishedAt: isDate,
  hasExplicitTimezone: isBoolean,
  measurementWindowHours: nullable(isCount),
  reach: nullable(isCount),
  saves: nullable(isCount),
  comments: nullable(isCount),
  shares: nullable(isCount),
  likes: nullable(isCount),
  views: nullable(isCount),
  follows: nullable(isCount),
  tags: listOf(isString),
  source: oneOf("demo", "csv", "manual"),
};

const OUTLINE_STEP_SHAPE: Shape<OutlineStep> = {
  stepNumber: isNumber,
  label: isString,
  purpose: isString,
  minutes: isCount,
};

const PRODUCTION_STEP_SHAPE: Shape<ProductionStep> = {
  label: isString,
  minutes: isCount,
  done: isBoolean,
};

const DRAFT_SHAPE: Shape<DraftRecord> = {
  id: isId,
  accountId: isId,
  datasetKind: isDatasetKind,
  recommendationId: nullable(isString),
  title: isString,
  format: isFormat,
  topic: isString,
  goal: isGoal,
  timeBudgetMinutes: isTimeBudget,
  language: isLanguage,
  tone: isTone,
  generatorMode: oneOf("template", "llm"),
  hook: isString,
  outlineSteps: listOf(matches(OUTLINE_STEP_SHAPE)),
  caption: isString,
  cta: isString,
  hashtags: listOf(isString),
  productionSteps: listOf(matches(PRODUCTION_STEP_SHAPE)),
  notes: isString,
  experimentId: nullable(isString),
  createdAt: isDate,
  updatedAt: isDate,
};

const BASELINE_SHAPE: Shape<BaselineSnapshot> = {
  capturedAt: isDate,
  accountId: isId,
  goal: isGoal,
  format: isFormat,
  topic: nullable(isString),
  measurementWindowHours: nullable(isCount),
  referencePostIds: listOf(isString),
  referenceMedianPct: nullable(isCount),
  referenceSampleCount: isCount,
  dateRangeStart: nullable(isString),
  dateRangeEnd: nullable(isString),
  comparatorSummary: isString,
};

const OUTCOME_SHAPE: Shape<ExperimentOutcome> = {
  recordedAt: isDate,
  source: oneOf("matched_post", "manual"),
  matchedPostId: nullable(isString),
  publishedAt: nullable(isString),
  measurementWindowHours: isCount,
  windowMatched: isBoolean,
  reach: isPositive,
  goalCount: isCount,
  actualRatePct: isCount,
  deltaPp: nullable(isNumber),
  notes: isString,
};

const EXPERIMENT_SHAPE: Shape<ExperimentRecord> = {
  id: isId,
  accountId: isId,
  datasetKind: isDatasetKind,
  draftId: nullable(isString),
  title: isString,
  hypothesis: isString,
  goal: isGoal,
  format: isFormat,
  topic: isString,
  plannedMeasurementWindowHours: isPositive,
  baselineSnapshot: matches(BASELINE_SHAPE),
  status: oneOf("planned", "completed"),
  outcome: nullable(matches(OUTCOME_SHAPE)),
  createdAt: isDate,
  updatedAt: isDate,
};

const CHECK_IN_SHAPE: Shape<SessionCheckIn> = {
  id: isId,
  accountId: isId,
  goal: isGoal,
  timeBudgetMinutes: isTimeBudget,
  energyLevel: nullable(oneOf("low", "medium", "high")),
  topicFocus: nullable(isString),
  outputLanguage: isLanguage,
  createdAt: isDate,
};

const SETTINGS_SHAPE: Shape<WorkspaceSettings> = {
  activeAccountId: isString,
  defaultLanguage: isLanguage,
  defaultTone: isTone,
  defaultMeasurementWindowHours: isPositive,
  voiceAnchors: listOf(isString),
  sessionStartedAt: nullable(isString),
  firstDraftSavedAt: nullable(isString),
};

class BackupError extends Error {}

function readList<T extends { id: string }>(
  data: Record<string, unknown>,
  key: keyof WorkspaceData,
  shape: Shape<T>,
): T[] {
  const list = data[key];
  if (!Array.isArray(list)) throw new BackupError(`The backup is missing its "${key}" list.`);

  const seen = new Set<string>();
  list.forEach((item, index) => {
    const invalidField = findInvalidField(item, shape);
    if (invalidField) {
      throw new BackupError(`Item ${index + 1} in "${key}" has an invalid ${invalidField}.`);
    }
    const { id } = item as T;
    if (seen.has(id)) throw new BackupError(`"${key}" contains the same id twice: ${id}.`);
    seen.add(id);
  });
  return list as T[];
}

export function serializeBackup(
  data: WorkspaceData,
  createdAt = new Date().toISOString(),
): string {
  const { accounts, posts, drafts, experiments, checkIns, settings } = data;
  return JSON.stringify(
    {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      createdAt,
      data: { accounts, posts, drafts, experiments, checkIns, settings },
    },
    null,
    2,
  );
}

export function parseBackup(text: string): ParseBackupResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "This file is not valid JSON. It may be damaged or incomplete." };
  }

  try {
    if (!isRecord(raw) || raw.format !== BACKUP_FORMAT) {
      throw new BackupError("This is not an AlgoMate backup file.");
    }
    if (typeof raw.version === "number" && raw.version > BACKUP_VERSION) {
      throw new BackupError("This backup was made by a newer version of AlgoMate.");
    }
    if (raw.version !== BACKUP_VERSION) {
      throw new BackupError("This backup version is not supported.");
    }
    if (!isDate(raw.createdAt) || !isRecord(raw.data)) {
      throw new BackupError("The backup file is incomplete.");
    }

    const accounts = readList(raw.data, "accounts", ACCOUNT_SHAPE);
    const posts = readList(raw.data, "posts", POST_SHAPE);
    const drafts = readList(raw.data, "drafts", DRAFT_SHAPE);
    const experiments = readList(raw.data, "experiments", EXPERIMENT_SHAPE);
    const checkIns = readList(raw.data, "checkIns", CHECK_IN_SHAPE);

    if (accounts.length === 0) throw new BackupError("The backup does not contain any accounts.");

    const accountIds = new Set(accounts.map((a) => a.id));
    for (const [key, list] of Object.entries({ posts, drafts, experiments, checkIns })) {
      const orphan = list.find((item) => !accountIds.has(item.accountId));
      if (orphan) {
        throw new BackupError(`"${key}" refers to an account that is not in the backup.`);
      }
    }

    if (experiments.some((e) => (e.status === "completed") !== (e.outcome !== null))) {
      throw new BackupError("An experiment's status does not match its outcome.");
    }

    const invalidSetting = findInvalidField(raw.data.settings, SETTINGS_SHAPE);
    if (invalidSetting) {
      throw new BackupError(`The backup settings have an invalid ${invalidSetting}.`);
    }
    const settings = raw.data.settings as unknown as WorkspaceSettings;

    return {
      ok: true,
      backup: {
        createdAt: raw.createdAt as string,
        data: {
          accounts,
          posts,
          drafts,
          experiments,
          checkIns,
          settings: {
            ...settings,
            activeAccountId: accountIds.has(settings.activeAccountId)
              ? settings.activeAccountId
              : accounts[0].id,
          },
        },
      },
    };
  } catch (error) {
    if (error instanceof BackupError) return { ok: false, error: error.message };
    throw error;
  }
}
