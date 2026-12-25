/**
 * Treats user-imported post titles and captions as strictly untrusted data.
 * Removes control characters, collapses excessive whitespace, truncates length,
 * and strips common prompt-injection directives before any template or LLM context use.
 */
const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/gi,
  /system\s*prompt\s*:/gi,
  /you\s+are\s+now\s+/gi,
  /<\/?(system|assistant|user|instruction)>/gi,
];

export function sanitizeUntrustedText(raw: string, maxLength = 180): string {
  if (!raw) return "";
  let cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  for (const pattern of INJECTION_PATTERNS) {
    cleaned = cleaned.replace(pattern, "[filtered]");
  }

  if (cleaned.length > maxLength) {
    return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`;
  }
  return cleaned;
}

export function sanitizeStyleAnchors(anchors: string[], maxItems = 3): string[] {
  return anchors
    .map((a) => sanitizeUntrustedText(a, 140))
    .filter((a) => a.length > 0)
    .slice(0, maxItems);
}
