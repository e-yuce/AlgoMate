import { AccountRecord, PostFormat, PostRecord } from "./types";

export type CsvFieldKey =
  | "account_id"
  | "post_id"
  | "published_at"
  | "measurement_window_hours"
  | "format"
  | "topic"
  | "reach"
  | "saves"
  | "comments"
  | "shares"
  | "title"
  | "caption"
  | "likes"
  | "views"
  | "follows"
  | "timezone";

export interface CsvFieldDefinition {
  key: CsvFieldKey;
  label: string;
  required: boolean;
  description: string;
  example: string;
  aliases: string[];
}

export const ALGOMATE_CSV_FIELDS: CsvFieldDefinition[] = [
  {
    key: "account_id",
    label: "Account ID / Handle",
    required: true,
    description: "Unique account identifier or Instagram handle (e.g. @my.account).",
    example: "@study.creator",
    aliases: ["account_id", "account", "handle", "instagram_handle", "account_handle", "hesap_id", "hesap"],
  },
  {
    key: "post_id",
    label: "Post ID",
    required: true,
    description: "Unique post identifier within the account (prevents duplicate counting).",
    example: "IG-2026-001",
    aliases: ["post_id", "id", "instagram_post_code", "media_id", "shortcode", "gonderi_id"],
  },
  {
    key: "published_at",
    label: "Published At (with timezone)",
    required: true,
    description: "ISO-8601 date/time including timezone offset (e.g. 2026-05-10T20:15:00+03:00).",
    example: "2026-05-10T20:15:00+03:00",
    aliases: ["published_at", "publish_time", "published", "date", "timestamp", "created_at", "yayin_tarihi"],
  },
  {
    key: "measurement_window_hours",
    label: "Measurement Window (hours)",
    required: false,
    description: "Hours after publishing when metrics were captured (e.g. 48). Recommended for fair comparisons.",
    example: "48",
    aliases: ["measurement_window_hours", "window_hours", "measurement_hours", "window", "olcum_suresi"],
  },
  {
    key: "format",
    label: "Format",
    required: true,
    description: "Post format: Reel, Carousel, or Image.",
    example: "Carousel",
    aliases: ["format", "post_type", "type", "media_type", "tur"],
  },
  {
    key: "topic",
    label: "Topic / Pillar",
    required: false,
    description: "Content theme or topic (e.g. Study Productivity). Recommended for apples-to-apples comparisons.",
    example: "Study Productivity",
    aliases: ["topic", "content_pillar", "pillar", "category", "konu"],
  },
  {
    key: "reach",
    label: "Reach",
    required: true,
    description: "Unique accounts reached. Blank or 0 rows are kept in library but excluded from rate math.",
    example: "2400",
    aliases: ["reach", "reach_count", "accounts_reached", "erisim"],
  },
  {
    key: "saves",
    label: "Saves",
    required: false,
    description: "Number of saves. Leave blank if unmeasured (never guessed as 0).",
    example: "120",
    aliases: ["saves", "save_count", "saved", "kaydetme"],
  },
  {
    key: "comments",
    label: "Comments",
    required: false,
    description: "Number of comments. Leave blank if unmeasured.",
    example: "24",
    aliases: ["comments", "comment_count", "yorum"],
  },
  {
    key: "shares",
    label: "Shares",
    required: false,
    description: "Number of shares/sends. Leave blank if unmeasured.",
    example: "38",
    aliases: ["shares", "share_count", "sends", "paylasim"],
  },
  {
    key: "title",
    label: "Title (optional)",
    required: false,
    description: "Short internal label for the post.",
    example: "Sınav haftası kontrol listesi",
    aliases: ["title", "post_title", "name", "baslik"],
  },
  {
    key: "caption",
    label: "Caption (optional)",
    required: false,
    description: "Post caption text (treated as untrusted data).",
    example: "Sınavdan önce kontrol ettiğim 5 temel adım.",
    aliases: ["caption", "description", "text", "aciklama"],
  },
  {
    key: "likes",
    label: "Likes (optional)",
    required: false,
    description: "Number of likes (informational only).",
    example: "210",
    aliases: ["likes", "like_count", "begeni"],
  },
  {
    key: "views",
    label: "Views (optional)",
    required: false,
    description: "Total views/plays (informational only).",
    example: "3100",
    aliases: ["views", "view_count", "plays", "impressions", "izlenme"],
  },
  {
    key: "follows",
    label: "Follows (optional)",
    required: false,
    description: "Follows attributed to this post.",
    example: "18",
    aliases: ["follows", "follow_count", "new_followers", "takip"],
  },
  {
    key: "timezone",
    label: "Account Timezone (optional)",
    required: false,
    description: "IANA timezone for the account (e.g. Europe/Istanbul).",
    example: "Europe/Istanbul",
    aliases: ["timezone", "tz", "account_timezone", "saat_dilimi"],
  },
];

export type CsvColumnMapping = Partial<Record<CsvFieldKey, string>>;

export interface ParsedCsv {
  headers: string[];
  rows: Record<string, string>[];
  delimiter: "," | ";" | "\t";
}

export interface CsvRowIssue {
  rowNumber: number; // 1-based data row (excluding header, i.e. spreadsheet row = rowNumber + 1)
  spreadsheetRow: number;
  severity: "error" | "warning" | "duplicate";
  field?: string;
  message: string;
}

export interface CsvImportPreview {
  validPosts: PostRecord[];
  discoveredAccounts: AccountRecord[];
  issues: CsvRowIssue[];
  errorCount: number;
  warningCount: number;
  duplicateCount: number;
  missingRequiredColumns: CsvFieldKey[];
}

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function detectDelimiter(headerLine: string): "," | ";" | "\t" {
  let inQuotes = false;
  let commas = 0;
  let semicolons = 0;
  let tabs = 0;

  for (let i = 0; i < headerLine.length; i += 1) {
    const ch = headerLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ",") commas += 1;
      else if (ch === ";") semicolons += 1;
      else if (ch === "\t") tabs += 1;
    }
  }

  if (tabs > commas && tabs > semicolons) return "\t";
  if (semicolons > commas) return ";";
  return ",";
}

export function parseCsvText(rawInput: string): ParsedCsv {
  const text = stripBom(rawInput).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const trimmed = text.trim();
  if (!trimmed) {
    return { headers: [], rows: [], delimiter: "," };
  }

  const firstNewline = trimmed.indexOf("\n");
  const firstLine = firstNewline === -1 ? trimmed : trimmed.slice(0, firstNewline);
  const delimiter = detectDelimiter(firstLine);

  const matrix: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = "";
    } else if (ch === "\n") {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        matrix.push(currentRow);
      }
      currentRow = [];
      currentCell = "";
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      matrix.push(currentRow);
    }
  }

  if (matrix.length === 0) {
    return { headers: [], rows: [], delimiter };
  }

  const headers = matrix[0].map((h, idx) => h || `column_${idx + 1}`);
  const rows = matrix.slice(1).map((cells) => {
    const record: Record<string, string> = {};
    headers.forEach((header, idx) => {
      record[header] = cells[idx] ?? "";
    });
    return record;
  });

  return { headers, rows, delimiter };
}

function normalizeHeader(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

export function autoMapCsvColumns(headers: string[]): CsvColumnMapping {
  const mapping: CsvColumnMapping = {};
  const usedHeaders = new Set<string>();

  for (const field of ALGOMATE_CSV_FIELDS) {
    const normalizedAliases = field.aliases.map(normalizeHeader);
    const matched = headers.find((header) => {
      if (usedHeaders.has(header)) return false;
      return normalizedAliases.includes(normalizeHeader(header));
    });
    if (matched) {
      mapping[field.key] = matched;
      usedHeaders.add(matched);
    }
  }

  return mapping;
}

export function normalizePostFormat(raw: string): PostFormat | null {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  if (["reel", "reels", "video", "short_video"].includes(cleaned)) return "Reel";
  if (["carousel", "carousels", "album", "carousel_album", "slides", "kaydirmali"].includes(cleaned)) {
    return "Carousel";
  }
  if (["image", "photo", "static", "single_image", "gorsel", "foto"].includes(cleaned)) {
    return "Image";
  }
  return null;
}

export function parseOptionalNonNegativeNumber(raw: string | undefined): {
  value: number | null;
  invalid: boolean;
} {
  if (raw === undefined) return { value: null, invalid: false };
  const cleaned = raw.trim();
  if (cleaned === "" || cleaned === "-" || cleaned.toLowerCase() === "n/a" || cleaned.toLowerCase() === "null") {
    return { value: null, invalid: false };
  }
  // Support thousand separators like "1,200" when there are 3 digits after comma, or plain numbers
  const normalized = cleaned.replace(/\s+/g, "").replace(/,(?=\d{3}(?:\D|$))/g, "");
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) {
    return { value: null, invalid: true };
  }
  return { value: num, invalid: false };
}

export function hasExplicitTimezoneOffset(isoString: string): boolean {
  return /(?:Z|[+-]\d{2}:?\d{2})$/i.test(isoString.trim());
}

export function isValidIanaTimezone(tz: string): boolean {
  if (!tz.trim()) return false;
  try {
    Intl.DateTimeFormat("en-US", { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

export function normalizeAccountId(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return "";
  return cleaned
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/[^a-z0-9._-]/g, "_");
}

export function validateAndMapCsvRows(params: {
  rows: Record<string, string>[];
  mapping: CsvColumnMapping;
  existingPosts: PostRecord[];
  fallbackTimezone?: string;
  fallbackAccountHandle?: string;
  datasetKind?: "user" | "demo";
}): CsvImportPreview {
  const {
    rows,
    mapping,
    existingPosts,
    fallbackTimezone = "Europe/Istanbul",
    fallbackAccountHandle = "",
    datasetKind = "user",
  } = params;

  const missingRequiredColumns: CsvFieldKey[] = [];
  const requiredFields: CsvFieldKey[] = ["post_id", "published_at", "format", "reach"];
  if (!mapping.account_id && !fallbackAccountHandle.trim()) {
    missingRequiredColumns.push("account_id");
  }
  for (const req of requiredFields) {
    if (!mapping[req]) {
      missingRequiredColumns.push(req);
    }
  }

  if (missingRequiredColumns.length > 0) {
    return {
      validPosts: [],
      discoveredAccounts: [],
      issues: [
        {
          rowNumber: 0,
          spreadsheetRow: 1,
          severity: "error",
          message: `Missing required column mappings: ${missingRequiredColumns.join(", ")}`,
        },
      ],
      errorCount: 1,
      warningCount: 0,
      duplicateCount: 0,
      missingRequiredColumns,
    };
  }

  const existingKeys = new Set(
    existingPosts.map((p) => `${p.accountId}::${p.externalPostId.toLowerCase()}`),
  );
  const batchKeys = new Set<string>();
  const accountsMap = new Map<string, AccountRecord>();
  const validPosts: PostRecord[] = [];
  const issues: CsvRowIssue[] = [];

  rows.forEach((row, index) => {
    const rowNumber = index + 1;
    const spreadsheetRow = index + 2;
    const get = (key: CsvFieldKey): string => {
      const col = mapping[key];
      return col ? (row[col] ?? "").trim() : "";
    };

    const rawAccount = get("account_id") || fallbackAccountHandle.trim();
    const accountId = normalizeAccountId(rawAccount);
    const externalPostId = get("post_id");
    const rawPublishedAt = get("published_at");
    const rawFormat = get("format");
    const rawReach = get("reach");

    let rowHasError = false;

    if (!accountId) {
      issues.push({
        rowNumber,
        spreadsheetRow,
        severity: "error",
        field: "account_id",
        message: "Missing account_id.",
      });
      rowHasError = true;
    }

    if (!externalPostId) {
      issues.push({
        rowNumber,
        spreadsheetRow,
        severity: "error",
        field: "post_id",
        message: "Missing post_id.",
      });
      rowHasError = true;
    }

    const parsedDate = rawPublishedAt ? new Date(rawPublishedAt) : null;
    if (!rawPublishedAt || !parsedDate || Number.isNaN(parsedDate.getTime())) {
      issues.push({
        rowNumber,
        spreadsheetRow,
        severity: "error",
        field: "published_at",
        message: `Invalid published_at date ("${rawPublishedAt || "empty"}"). Use ISO-8601 like 2026-05-10T20:15:00+03:00.`,
      });
      rowHasError = true;
    }

    const format = normalizePostFormat(rawFormat);
    if (!format) {
      issues.push({
        rowNumber,
        spreadsheetRow,
        severity: "error",
        field: "format",
        message: `Unsupported format ("${rawFormat || "empty"}"). Expected Reel, Carousel, or Image.`,
      });
      rowHasError = true;
    }

    const reachParsed = parseOptionalNonNegativeNumber(rawReach);
    if (reachParsed.invalid) {
      issues.push({
        rowNumber,
        spreadsheetRow,
        severity: "error",
        field: "reach",
        message: `Reach must be a non-negative number (received "${rawReach}").`,
      });
      rowHasError = true;
    }

    const savesParsed = parseOptionalNonNegativeNumber(get("saves"));
    const commentsParsed = parseOptionalNonNegativeNumber(get("comments"));
    const sharesParsed = parseOptionalNonNegativeNumber(get("shares"));
    const likesParsed = parseOptionalNonNegativeNumber(get("likes"));
    const viewsParsed = parseOptionalNonNegativeNumber(get("views"));
    const followsParsed = parseOptionalNonNegativeNumber(get("follows"));
    const windowParsed = parseOptionalNonNegativeNumber(get("measurement_window_hours"));

    const numericChecks: Array<[string, { value: number | null; invalid: boolean }, string]> = [
      ["saves", savesParsed, get("saves")],
      ["comments", commentsParsed, get("comments")],
      ["shares", sharesParsed, get("shares")],
      ["likes", likesParsed, get("likes")],
      ["views", viewsParsed, get("views")],
      ["follows", followsParsed, get("follows")],
      ["measurement_window_hours", windowParsed, get("measurement_window_hours")],
    ];

    for (const [fieldName, result, rawVal] of numericChecks) {
      if (result.invalid) {
        issues.push({
          rowNumber,
          spreadsheetRow,
          severity: "error",
          field: fieldName,
          message: `${fieldName} must be a non-negative number or blank (received "${rawVal}").`,
        });
        rowHasError = true;
      }
    }

    if (rowHasError || !format || !accountId || !externalPostId) {
      return;
    }

    const dedupeKey = `${accountId}::${externalPostId.toLowerCase()}`;
    if (existingKeys.has(dedupeKey) || batchKeys.has(dedupeKey)) {
      issues.push({
        rowNumber,
        spreadsheetRow,
        severity: "duplicate",
        field: "post_id",
        message: `Duplicate post "${externalPostId}" for account "${rawAccount}" skipped to avoid double counting.`,
      });
      return;
    }
    batchKeys.add(dedupeKey);

    // Warnings (non-blocking — row is imported cleanly and handled transparently in analytics)
    const explicitTz = hasExplicitTimezoneOffset(rawPublishedAt);
    if (!explicitTz) {
      issues.push({
        rowNumber,
        spreadsheetRow,
        severity: "warning",
        field: "published_at",
        message: `No timezone offset in "${rawPublishedAt}". Account timezone (${fallbackTimezone}) will be used for hour analysis.`,
      });
    }

    if (reachParsed.value === null || reachParsed.value === 0) {
      issues.push({
        rowNumber,
        spreadsheetRow,
        severity: "warning",
        field: "reach",
        message: `Reach is ${reachParsed.value === 0 ? "0" : "missing"}. Row will be imported but excluded from rate calculations.`,
      });
    }

    if (windowParsed.value === null || windowParsed.value === 0) {
      issues.push({
        rowNumber,
        spreadsheetRow,
        severity: "warning",
        field: "measurement_window_hours",
        message: "Missing measurement_window_hours. Comparisons work best when posts share the same capture window (e.g. 48h).",
      });
    }

    const rawTz = get("timezone");
    const accountTz = isValidIanaTimezone(rawTz) ? rawTz : fallbackTimezone;
    if (!accountsMap.has(accountId)) {
      const handle = rawAccount.startsWith("@") ? rawAccount : `@${accountId}`;
      accountsMap.set(accountId, {
        id: accountId,
        handle,
        displayName: handle.replace(/^@/, ""),
        datasetKind,
        timezone: accountTz,
        createdAt: new Date().toISOString(),
      });
    }

    const topic = get("topic") || "General";
    const title = get("title") || `${format} · ${topic} (${externalPostId})`;
    const caption = get("caption") || "";

    validPosts.push({
      id: `${accountId}::${externalPostId}`,
      accountId,
      externalPostId,
      datasetKind,
      title,
      caption,
      format,
      topic,
      publishedAt: rawPublishedAt,
      hasExplicitTimezone: explicitTz,
      measurementWindowHours: windowParsed.value && windowParsed.value > 0 ? windowParsed.value : null,
      reach: reachParsed.value,
      saves: savesParsed.value,
      comments: commentsParsed.value,
      shares: sharesParsed.value,
      likes: likesParsed.value,
      views: viewsParsed.value,
      follows: followsParsed.value,
      tags: [],
      source: "csv",
    });
  });

  return {
    validPosts,
    discoveredAccounts: Array.from(accountsMap.values()),
    issues,
    errorCount: issues.filter((i) => i.severity === "error").length,
    warningCount: issues.filter((i) => i.severity === "warning").length,
    duplicateCount: issues.filter((i) => i.severity === "duplicate").length,
    missingRequiredColumns: [],
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateAlgoMateCsvTemplate(): string {
  const headers: CsvFieldKey[] = [
    "account_id",
    "post_id",
    "published_at",
    "measurement_window_hours",
    "format",
    "topic",
    "reach",
    "saves",
    "comments",
    "shares",
    "title",
    "caption",
    "timezone",
  ];

  const sampleRows: Array<Record<string, string | number>> = [
    {
      account_id: "@study.creator",
      post_id: "POST-001",
      published_at: "2026-05-01T19:30:00+03:00",
      measurement_window_hours: 48,
      format: "Carousel",
      topic: "Study Productivity",
      reach: 2400,
      saves: 132,
      comments: 18,
      shares: 42,
      title: "Sınav haftası çalışma planı",
      caption: "Dağınık notları 5 slaytta sade çalışma planına çevirdim.",
      timezone: "Europe/Istanbul",
    },
    {
      account_id: "@study.creator",
      post_id: "POST-002",
      published_at: "2026-05-03T20:15:00+03:00",
      measurement_window_hours: 48,
      format: "Carousel",
      topic: "Study Productivity",
      reach: 2100,
      saves: 126,
      comments: 15,
      shares: 35,
      title: "Not tutma kontrol listesi",
      caption: "Ders tekrarında işimi kolaylaştıran 5 adımlı kontrol listesi.",
      timezone: "Europe/Istanbul",
    },
    {
      account_id: "@study.creator",
      post_id: "POST-003",
      published_at: "2026-05-05T19:45:00+03:00",
      measurement_window_hours: 48,
      format: "Carousel",
      topic: "Study Productivity",
      reach: 2600,
      saves: 169,
      comments: 21,
      shares: 51,
      title: "Özet çıkarma hataları",
      caption: "Sınav öncesi zaman kaybettiren 5 özet çıkarma hatası.",
      timezone: "Europe/Istanbul",
    },
    {
      account_id: "@study.creator",
      post_id: "POST-004",
      published_at: "2026-05-06T20:30:00+03:00",
      measurement_window_hours: 48,
      format: "Reel",
      topic: "Study Productivity",
      reach: 3200,
      saves: 80,
      comments: 64,
      shares: 48,
      title: "Akşam 45 dk odak bloğu",
      caption: "Bu akşam hangi dersi bitiriyorsun? Yoruma tek hedefini yaz.",
      timezone: "Europe/Istanbul",
    },
    {
      account_id: "@study.creator",
      post_id: "POST-005",
      published_at: "2026-05-08T21:00:00+03:00",
      measurement_window_hours: 48,
      format: "Reel",
      topic: "Study Productivity",
      reach: 2900,
      saves: 64,
      comments: 55,
      shares: 39,
      title: "Masayı sıfırlama rutini",
      caption: "Çalışmaya başlamadan önce masayı 10 dakikada toparlıyorum.",
      timezone: "Europe/Istanbul",
    },
    {
      account_id: "@study.creator",
      post_id: "POST-006",
      published_at: "2026-05-10T20:10:00+03:00",
      measurement_window_hours: 48,
      format: "Reel",
      topic: "Study Productivity",
      reach: 3100,
      saves: 74,
      comments: 68,
      shares: 44,
      title: "Sınav öncesi hızlı tekrar",
      caption: "Sen en çok hangi konuda takılıyorsun? Yorumlarda buluşalım.",
      timezone: "Europe/Istanbul",
    },
  ];

  const lines = [
    headers.join(","),
    ...sampleRows.map((row) => headers.map((h) => escapeCsvCell(row[h])).join(",")),
  ];

  // UTF-8 BOM ensures Turkish characters open cleanly in Windows Excel
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function exportPostsToCsv(posts: PostRecord[], timezone = "Europe/Istanbul"): string {
  const headers: CsvFieldKey[] = [
    "account_id",
    "post_id",
    "published_at",
    "measurement_window_hours",
    "format",
    "topic",
    "reach",
    "saves",
    "comments",
    "shares",
    "title",
    "caption",
    "likes",
    "views",
    "follows",
    "timezone",
  ];

  const lines = [
    headers.join(","),
    ...posts.map((post) =>
      [
        post.accountId,
        post.externalPostId,
        post.publishedAt,
        post.measurementWindowHours,
        post.format,
        post.topic,
        post.reach,
        post.saves,
        post.comments,
        post.shares,
        post.title,
        post.caption,
        post.likes,
        post.views,
        post.follows,
        timezone,
      ]
        .map(escapeCsvCell)
        .join(","),
    ),
  ];

  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
