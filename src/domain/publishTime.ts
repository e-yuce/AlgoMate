import { hasExplicitTimezoneOffset, isValidIanaTimezone } from "./csvSchema";

const INPUT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** Wall-clock time in the timezone, expressed as if it were UTC. */
function wallClockMs(instantMs: number, timezone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: isValidIanaTimezone(timezone) ? timezone : "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(instantMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
}

function offsetMinutesAt(instantMs: number, timezone: string): number {
  const wholeMinute = Math.floor(instantMs / 60_000) * 60_000;
  return Math.round((wallClockMs(wholeMinute, timezone) - wholeMinute) / 60_000);
}

/** Converts a stored timestamp to a datetime-local value in the account's timezone. */
export function toPublishTimeInput(publishedAt: string, timezone: string): string {
  if (!hasExplicitTimezoneOffset(publishedAt)) {
    // No offset means the time is already the account's local time.
    const wall = publishedAt.trim().match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}).*)?$/);
    if (wall) return `${wall[1]}T${wall[2] ?? "00:00"}`;
  }
  const ms = new Date(publishedAt).getTime();
  if (Number.isNaN(ms)) return "";
  return new Date(wallClockMs(ms, timezone)).toISOString().slice(0, 16);
}

/** Converts a datetime-local value in the account's timezone to ISO-8601 with an offset. */
export function fromPublishTimeInput(value: string, timezone: string): string | null {
  if (!INPUT_PATTERN.test(value)) return null;
  const wallMs = new Date(`${value}:00Z`).getTime();
  if (Number.isNaN(wallMs)) return null;

  // The second lookup corrects the offset near daylight saving changes.
  const estimate = offsetMinutesAt(wallMs, timezone);
  const offset = offsetMinutesAt(wallMs - estimate * 60_000, timezone);
  const pad = (n: number) => String(n).padStart(2, "0");
  const abs = Math.abs(offset);
  return `${value}:00${offset < 0 ? "-" : "+"}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}
