import { PostRecord } from "@/domain/types";
import { isValidIanaTimezone } from "@/domain/csvSchema";

export interface LocalTimeParts {
  hour: number;
  minute: number;
  fractionalHour: number;
}

export interface PostingTimeAnalysis {
  timezone: string;
  validPostCount: number;
  minRequiredPosts: number;
  hasReliableWindow: boolean;
  circularMeanHour: number | null;
  concentrationR: number | null; // 0 (uniform/dispersed) to 1 (tightly clustered)
  windowStartHour: number | null;
  windowEndHour: number | null;
  windowLabel: string | null; // e.g. "23:00–01:00"
  reason: string;
}

/**
 * Extracts wall-clock hour & minute in the account's IANA timezone.
 * - If the ISO timestamp includes an explicit offset (e.g. +03:00 or Z), converts to accountTimezone.
 * - If the timestamp has no explicit offset, reads the wall-clock HH:mm directly as account local time.
 */
export function extractLocalTimeInTimezone(
  publishedAt: string,
  hasExplicitTimezone: boolean,
  accountTimezone: string,
): LocalTimeParts | null {
  const safeTz = isValidIanaTimezone(accountTimezone) ? accountTimezone : "UTC";

  if (!hasExplicitTimezone) {
    const wallMatch = publishedAt.match(/T(\d{2}):(\d{2})/);
    if (wallMatch) {
      const hour = Number(wallMatch[1]);
      const minute = Number(wallMatch[2]);
      if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
        return { hour, minute, fractionalHour: hour + minute / 60 };
      }
    }
  }

  const parsed = new Date(publishedAt);
  if (Number.isNaN(parsed.getTime())) return null;

  try {
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: safeTz,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    const parts = formatter.formatToParts(parsed);
    const hourPart = parts.find((p) => p.type === "hour")?.value;
    const minutePart = parts.find((p) => p.type === "minute")?.value;
    if (hourPart === undefined || minutePart === undefined) return null;

    const hour = Number(hourPart) % 24;
    const minute = Number(minutePart);
    if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;

    return { hour, minute, fractionalHour: hour + minute / 60 };
  } catch {
    return null;
  }
}

function formatHour(hour: number): string {
  const normalized = ((Math.round(hour) % 24) + 24) % 24;
  return `${String(normalized).padStart(2, "0")}:00`;
}

/**
 * Computes a circular (wrap-around) posting time window in the account's timezone.
 * Prevents linear-average bugs such as 23:00 + 01:00 averaging to 12:00 noon.
 * Refuses to claim a best window when sample size is small or hours are widely dispersed.
 */
export function analyzePostingTimeWindow(
  posts: PostRecord[],
  accountTimezone: string,
  minRequiredPosts = 5,
): PostingTimeAnalysis {
  const safeTz = isValidIanaTimezone(accountTimezone) ? accountTimezone : "UTC";
  const localTimes = posts
    .map((p) => extractLocalTimeInTimezone(p.publishedAt, p.hasExplicitTimezone, safeTz))
    .filter((t): t is LocalTimeParts => t !== null);

  if (localTimes.length === 0) {
    return {
      timezone: safeTz,
      validPostCount: 0,
      minRequiredPosts,
      hasReliableWindow: false,
      circularMeanHour: null,
      concentrationR: null,
      windowStartHour: null,
      windowEndHour: null,
      windowLabel: null,
      reason: "No valid publish timestamps available for time-window analysis.",
    };
  }

  let sinSum = 0;
  let cosSum = 0;
  for (const t of localTimes) {
    const radians = (t.fractionalHour / 24) * 2 * Math.PI;
    sinSum += Math.sin(radians);
    cosSum += Math.cos(radians);
  }

  const concentrationR = Math.hypot(sinSum, cosSum) / localTimes.length;
  const meanRadians = Math.atan2(sinSum, cosSum);
  const circularMeanHour = ((meanRadians * 24) / (2 * Math.PI) + 24) % 24;

  const centerHour = Math.round(circularMeanHour) % 24;
  const windowStartHour = (centerHour - 1 + 24) % 24;
  const windowEndHour = (centerHour + 1) % 24;
  const windowLabel = `${formatHour(windowStartHour)}–${formatHour(windowEndHour)}`;

  if (localTimes.length < minRequiredPosts) {
    return {
      timezone: safeTz,
      validPostCount: localTimes.length,
      minRequiredPosts,
      hasReliableWindow: false,
      circularMeanHour,
      concentrationR,
      windowStartHour: null,
      windowEndHour: null,
      windowLabel: null,
      reason: `Only ${localTimes.length} timestamped posts available (need at least ${minRequiredPosts} before suggesting a posting window).`,
    };
  }

  if (concentrationR < 0.35) {
    return {
      timezone: safeTz,
      validPostCount: localTimes.length,
      minRequiredPosts,
      hasReliableWindow: false,
      circularMeanHour,
      concentrationR,
      windowStartHour: null,
      windowEndHour: null,
      windowLabel: null,
      reason: `Posting hours are spread widely across the day in ${safeTz} (concentration ${concentrationR.toFixed(2)}), so no single best window is claimed.`,
    };
  }

  return {
    timezone: safeTz,
    validPostCount: localTimes.length,
    minRequiredPosts,
    hasReliableWindow: true,
    circularMeanHour,
    concentrationR,
    windowStartHour,
    windowEndHour,
    windowLabel,
    reason: `Observed cluster around ${windowLabel} (${safeTz}) across ${localTimes.length} posts using circular time averaging.`,
  };
}
