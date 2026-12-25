import React, { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/app/components/ui/card";
import { Input } from "@/app/components/ui/input";
import { Textarea } from "@/app/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/app/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/app/components/ui/tabs";
import {
  ALGOMATE_CSV_FIELDS,
  autoMapCsvColumns,
  CsvColumnMapping,
  CsvFieldKey,
  exportPostsToCsv,
  generateAlgoMateCsvTemplate,
  hasExplicitTimezoneOffset,
  normalizeAccountId,
  parseCsvText,
  validateAndMapCsvRows,
} from "@/domain/csvSchema";
import { AccountRecord, PostFormat, PostRecord } from "@/domain/types";
import {
  computeActionsPer100Reach,
  computePostGoalRate,
  formatCompactNumber,
  formatCount,
  formatPct,
} from "@/analytics/metrics";
import { sortPostsNewestFirst } from "@/analytics/comparability";
import { EditPostDialog } from "@/features/data/EditPostDialog";
import { downloadFile } from "@/features/shared/downloadFile";
import { useWorkspace } from "@/features/workspace/WorkspaceContext";

const UNMAPPED_VALUE = "__unmapped__";

function triggerDownload(filename: string, content: string) {
  downloadFile(filename, content, "text/csv;charset=utf-8;");
}

function currentTimeWithOffset(): string {
  const now = new Date();
  const offsetMinutes = -now.getTimezoneOffset();
  const pad = (n: number) => String(n).padStart(2, "0");
  const absOffset = Math.abs(offsetMinutes);
  const localTime = new Date(now.getTime() + offsetMinutes * 60_000).toISOString().slice(0, 16);
  const sign = offsetMinutes < 0 ? "-" : "+";
  return `${localTime}:00${sign}${pad(Math.floor(absOffset / 60))}:${pad(absOffset % 60)}`;
}

export function DataPostsPage() {
  const {
    activeAccount,
    activePosts,
    posts,
    importPostsAndAccounts,
    addManualPost,
    deletePost,
    setActiveScreen,
  } = useWorkspace();

  // CSV Import State
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rawCsvText, setRawCsvText] = useState("");
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [parsedRows, setParsedRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<CsvColumnMapping>({});
  const [fallbackHandle, setFallbackHandle] = useState("@my.account");
  const [importing, setImporting] = useState(false);

  // Quick-Log State
  const [qlHandle, setQlHandle] = useState(
    activeAccount?.datasetKind === "user" ? activeAccount.handle : "@my.creator",
  );
  const [qlPostId, setQlPostId] = useState("");
  const [qlTitle, setQlTitle] = useState("");
  const [qlFormat, setQlFormat] = useState<PostFormat>("Carousel");
  const [qlTopic, setQlTopic] = useState("Study Productivity");
  const [qlPublishedAt, setQlPublishedAt] = useState(currentTimeWithOffset);
  const [qlWindow, setQlWindow] = useState("48");
  const [qlReach, setQlReach] = useState("");
  const [qlSaves, setQlSaves] = useState("");
  const [qlComments, setQlComments] = useState("");
  const [qlShares, setQlShares] = useState("");

  // Library filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [formatFilter, setFormatFilter] = useState<string>("all");
  const [editingPost, setEditingPost] = useState<PostRecord | null>(null);

  const handleParseCsv = (text: string, filename: string | null) => {
    setRawCsvText(text);
    setCsvFileName(filename);
    const parsed = parseCsvText(text);
    setHeaders(parsed.headers);
    setParsedRows(parsed.rows);
    setMapping(autoMapCsvColumns(parsed.headers));
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    handleParseCsv(text, file.name);
    e.target.value = "";
  };

  const preview = useMemo(() => {
    if (headers.length === 0) return null;
    return validateAndMapCsvRows({
      rows: parsedRows,
      mapping,
      existingPosts: posts,
      fallbackTimezone: activeAccount?.timezone ?? "Europe/Istanbul",
      fallbackAccountHandle: fallbackHandle,
      datasetKind: "user",
    });
  }, [activeAccount?.timezone, fallbackHandle, headers.length, mapping, parsedRows, posts]);

  const handleConfirmImport = async () => {
    if (!preview || preview.validPosts.length === 0) return;
    setImporting(true);
    try {
      await importPostsAndAccounts(preview.discoveredAccounts, preview.validPosts);
      setRawCsvText("");
      setCsvFileName(null);
      setHeaders([]);
      setParsedRows([]);
      setMapping({});
      setActiveScreen("Today's Plan");
    } finally {
      setImporting(false);
    }
  };

  const handleQuickLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const acctId = normalizeAccountId(qlHandle);
    if (!acctId) {
      toast.error("Please enter an account handle.");
      return;
    }
    const extId = qlPostId.trim() || `QUICK-${Date.now().toString().slice(-6)}`;
    const isDuplicate = posts.some(
      (p) => p.accountId === acctId && p.externalPostId.toLowerCase() === extId.toLowerCase(),
    );
    if (isDuplicate) {
      toast.error(`Post ID "${extId}" already exists for this account. Use a different ID.`);
      return;
    }
    const parsedDate = new Date(qlPublishedAt);
    if (Number.isNaN(parsedDate.getTime())) {
      toast.error("Please enter a valid publish timestamp (e.g. 2026-05-12T20:00:00+03:00).");
      return;
    }

    const parseNullableNum = (val: string): number | null => {
      const t = val.trim();
      if (!t) return null;
      const n = Number(t);
      return Number.isFinite(n) && n >= 0 ? n : null;
    };

    const handle = qlHandle.trim().startsWith("@") ? qlHandle.trim() : `@${acctId}`;
    const newAccount: AccountRecord = {
      id: acctId,
      handle,
      displayName: handle.replace(/^@/, ""),
      datasetKind: "user",
      timezone: activeAccount?.timezone ?? "Europe/Istanbul",
      createdAt: new Date().toISOString(),
    };

    const post: PostRecord = {
      id: `${acctId}::${extId}`,
      accountId: acctId,
      externalPostId: extId,
      datasetKind: "user",
      title: qlTitle.trim() || `${qlFormat} · ${qlTopic}`,
      caption: "",
      format: qlFormat,
      topic: qlTopic.trim() || "General",
      publishedAt: qlPublishedAt.trim(),
      hasExplicitTimezone: hasExplicitTimezoneOffset(qlPublishedAt),
      measurementWindowHours: parseNullableNum(qlWindow),
      reach: parseNullableNum(qlReach),
      saves: parseNullableNum(qlSaves),
      comments: parseNullableNum(qlComments),
      shares: parseNullableNum(qlShares),
      likes: null,
      views: null,
      follows: null,
      tags: [],
      source: "manual",
    };

    await addManualPost(post, newAccount);
    setQlPostId("");
    setQlTitle("");
    setQlReach("");
    setQlSaves("");
    setQlComments("");
    setQlShares("");
  };

  const filteredPosts = useMemo(() => {
    const sorted = sortPostsNewestFirst(activePosts);
    return sorted.filter((p) => {
      if (formatFilter !== "all" && p.format !== formatFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLocaleLowerCase("tr-TR");
        return (
          p.title.toLocaleLowerCase("tr-TR").includes(q) ||
          p.topic.toLocaleLowerCase("tr-TR").includes(q) ||
          p.externalPostId.toLocaleLowerCase("tr-TR").includes(q)
        );
      }
      return true;
    });
  }, [activePosts, formatFilter, searchQuery]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Data &amp; Posts</h1>
          <p className="mt-1 text-sm text-slate-600">
            Import your own CSV, quick-log individual posts, or inspect exact per-post rates for{" "}
            <span className="font-semibold text-slate-800">{activeAccount?.handle}</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() =>
              triggerDownload("algomate-template.csv", generateAlgoMateCsvTemplate())
            }
          >
            <Download className="size-3.5 text-indigo-600" />
            Download CSV Template
          </Button>
          {activePosts.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() =>
                triggerDownload(
                  `algomate-${activeAccount?.id ?? "posts"}.csv`,
                  exportPostsToCsv(activePosts, activeAccount?.timezone ?? "Europe/Istanbul"),
                )
              }
            >
              <FileSpreadsheet className="size-3.5 text-slate-600" />
              Export Active Account CSV
            </Button>
          )}
        </div>
      </div>

      <Tabs defaultValue="import" className="space-y-4">
        <TabsList className="grid w-full max-w-lg grid-cols-3">
          <TabsTrigger value="import">Import CSV</TabsTrigger>
          <TabsTrigger value="quicklog">60s Quick-Log</TabsTrigger>
          <TabsTrigger value="library">Post Library ({activePosts.length})</TabsTrigger>
        </TabsList>

        {/* Tab 1: CSV Import with Column Mapping, Row Validation & Deduplication */}
        <TabsContent value="import" className="space-y-4">
          <Card className="border-slate-200 bg-white shadow-xs">
            <CardHeader>
              <CardTitle className="text-base text-slate-900">
                1. Upload or Paste CSV (UTF-8 / Turkish-safe)
              </CardTitle>
              <CardDescription className="text-xs">
                Supports comma (<code>,</code>) and Excel semicolon (<code>;</code>) delimiters.
                Imported accounts are kept strictly separate from demo sample data.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  aria-label="Upload CSV file"
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                />
                <Button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="gap-2 bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  <Upload className="size-4" />
                  Choose CSV File
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    handleParseCsv(generateAlgoMateCsvTemplate(), "algomate-template-sample.csv")
                  }
                >
                  Load Turkish Template Preview
                </Button>
                {csvFileName && (
                  <Badge variant="secondary" className="bg-indigo-50 text-indigo-700">
                    Loaded: {csvFileName} ({parsedRows.length} rows)
                  </Badge>
                )}
              </div>

              <div>
                <label
                  htmlFor="paste-csv-textarea"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Or paste CSV text directly
                </label>
                <Textarea
                  id="paste-csv-textarea"
                  rows={4}
                  placeholder="account_id,post_id,published_at,measurement_window_hours,format,topic,reach,saves,comments,shares..."
                  value={rawCsvText}
                  onChange={(e) => handleParseCsv(e.target.value, "pasted.csv")}
                  className="font-mono text-xs"
                />
              </div>

              {/* Schema Guide */}
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-xs text-slate-600">
                <p className="font-semibold text-slate-800">Template Columns:</p>
                <p className="mt-1">
                  <strong className="text-slate-900">Required:</strong>{" "}
                  <code>account_id</code>, <code>post_id</code>,{" "}
                  <code>published_at</code> (with timezone offset), <code>format</code>{" "}
                  (Reel / Carousel / Image), <code>reach</code>.
                </p>
                <p className="mt-0.5">
                  <strong className="text-slate-900">Recommended / Optional:</strong>{" "}
                  <code>measurement_window_hours</code> (e.g. 48), <code>topic</code>,{" "}
                  <code>saves</code>, <code>comments</code>, <code>shares</code>,{" "}
                  <code>title</code>, <code>caption</code>, <code>timezone</code>. Leave unmeasured
                  metrics blank — AlgoMate never turns blanks into 0.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Column Mapping & Validation Preview */}
          {headers.length > 0 && preview && (
            <Card className="border-indigo-200 bg-white shadow-sm">
              <CardHeader>
                <CardTitle className="text-base text-slate-900">
                  2. Verify Column Mapping &amp; Row Validation
                </CardTitle>
                <CardDescription className="text-xs">
                  Review auto-mapped columns and any row-level errors, warnings, or skipped
                  duplicates before importing.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {!mapping.account_id && (
                  <div className="max-w-sm">
                    <label
                      htmlFor="fallback-handle-input"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Fallback Account Handle (since account_id is unmapped)
                    </label>
                    <Input
                      id="fallback-handle-input"
                      value={fallbackHandle}
                      onChange={(e) => setFallbackHandle(e.target.value)}
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {ALGOMATE_CSV_FIELDS.slice(0, 12).map((field) => (
                    <div key={field.key} className="space-y-1">
                      <label className="flex items-center gap-1 text-xs font-medium text-slate-700">
                        <span>{field.label}</span>
                        {field.required && <span className="text-rose-600">*</span>}
                      </label>
                      <Select
                        value={mapping[field.key] ?? UNMAPPED_VALUE}
                        onValueChange={(val) =>
                          setMapping((prev) => {
                            const next = { ...prev };
                            if (val === UNMAPPED_VALUE) delete next[field.key];
                            else next[field.key as CsvFieldKey] = val;
                            return next;
                          })
                        }
                      >
                        <SelectTrigger className="h-9 bg-slate-50 text-xs">
                          <SelectValue placeholder="Not mapped" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={UNMAPPED_VALUE}>— Not mapped —</SelectItem>
                          {headers.map((h) => (
                            <SelectItem key={h} value={h}>
                              {h}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ))}
                </div>

                {/* Validation Summary Pills */}
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                    <CheckCircle2 className="mr-1 size-3" />
                    {preview.validPosts.length} Ready to Import
                  </Badge>
                  <Badge
                    variant="outline"
                    className={
                      preview.errorCount > 0
                        ? "border-rose-200 bg-rose-50 text-rose-700"
                        : "border-slate-200 text-slate-600"
                    }
                  >
                    {preview.errorCount} Errors (skipped)
                  </Badge>
                  <Badge
                    variant="outline"
                    className={
                      preview.duplicateCount > 0
                        ? "border-amber-200 bg-amber-50 text-amber-800"
                        : "border-slate-200 text-slate-600"
                    }
                  >
                    {preview.duplicateCount} Duplicates (skipped)
                  </Badge>
                  <Badge variant="outline" className="border-slate-200 text-slate-600">
                    {preview.warningCount} Warnings
                  </Badge>
                </div>

                {/* Row-level Issue List */}
                {preview.issues.length > 0 && (
                  <div className="max-h-48 space-y-1.5 overflow-auto rounded-lg border border-slate-200 p-3 text-xs">
                    {preview.issues.map((issue, i) => (
                      <div
                        key={i}
                        className={`flex items-start gap-2 rounded-md px-2.5 py-1.5 ${
                          issue.severity === "error"
                            ? "bg-rose-50 text-rose-800"
                            : issue.severity === "duplicate"
                              ? "bg-amber-50 text-amber-900"
                              : "bg-slate-50 text-slate-700"
                        }`}
                      >
                        <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                        <span>
                          <strong>Row {issue.spreadsheetRow}</strong>
                          {issue.field ? ` (${issue.field})` : ""}: {issue.message}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-xs text-slate-500">
                    Discovered accounts:{" "}
                    {preview.discoveredAccounts.map((a) => a.handle).join(", ") || "None"}
                  </span>
                  <Button
                    disabled={importing || preview.validPosts.length === 0}
                    onClick={() => void handleConfirmImport()}
                    className="gap-2 bg-indigo-600 text-white hover:bg-indigo-700"
                  >
                    {importing
                      ? "Importing..."
                      : `Import ${preview.validPosts.length} Valid Post(s)`}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Tab 2: 60-Second Quick-Log */}
        <TabsContent value="quicklog">
          <Card className="border-slate-200 bg-white shadow-xs">
            <CardHeader>
              <CardTitle className="text-base text-slate-900">
                60-Second Quick-Log Post
              </CardTitle>
              <CardDescription className="text-xs">
                No spreadsheet handy? Log 3–6 recent posts directly to start generating evidence-backed
                plans in minutes.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleQuickLogSubmit(e)} className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label htmlFor="ql-handle" className="mb-1 block text-xs font-semibold text-slate-700">
                      Account Handle *
                    </label>
                    <Input
                      id="ql-handle"
                      required
                      value={qlHandle}
                      onChange={(e) => setQlHandle(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="ql-post-id" className="mb-1 block text-xs font-semibold text-slate-700">
                      Post ID (optional)
                    </label>
                    <Input
                      id="ql-post-id"
                      placeholder="Auto-generated if blank"
                      value={qlPostId}
                      onChange={(e) => setQlPostId(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="ql-format" className="mb-1 block text-xs font-semibold text-slate-700">
                      Format *
                    </label>
                    <Select value={qlFormat} onValueChange={(v) => setQlFormat(v as PostFormat)}>
                      <SelectTrigger id="ql-format">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Carousel">Carousel</SelectItem>
                        <SelectItem value="Reel">Reel</SelectItem>
                        <SelectItem value="Image">Image</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label htmlFor="ql-title" className="mb-1 block text-xs font-semibold text-slate-700">
                      Post Title
                    </label>
                    <Input
                      id="ql-title"
                      placeholder="e.g. Sınav haftası özet planı"
                      value={qlTitle}
                      onChange={(e) => setQlTitle(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="ql-topic" className="mb-1 block text-xs font-semibold text-slate-700">
                      Topic / Pillar
                    </label>
                    <Input
                      id="ql-topic"
                      value={qlTopic}
                      onChange={(e) => setQlTopic(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="ql-published" className="mb-1 block text-xs font-semibold text-slate-700">
                      Published At (ISO + Offset) *
                    </label>
                    <Input
                      id="ql-published"
                      required
                      value={qlPublishedAt}
                      onChange={(e) => setQlPublishedAt(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div>
                    <label htmlFor="ql-window" className="mb-1 block text-xs font-semibold text-slate-700">
                      Window (h)
                    </label>
                    <Input
                      id="ql-window"
                      type="number"
                      min={1}
                      value={qlWindow}
                      onChange={(e) => setQlWindow(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="ql-reach" className="mb-1 block text-xs font-semibold text-slate-700">
                      Reach *
                    </label>
                    <Input
                      id="ql-reach"
                      required
                      type="number"
                      min={0}
                      placeholder="e.g. 2400"
                      value={qlReach}
                      onChange={(e) => setQlReach(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="ql-saves" className="mb-1 block text-xs font-semibold text-slate-700">
                      Saves
                    </label>
                    <Input
                      id="ql-saves"
                      type="number"
                      min={0}
                      placeholder="blank if N/A"
                      value={qlSaves}
                      onChange={(e) => setQlSaves(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="ql-comments" className="mb-1 block text-xs font-semibold text-slate-700">
                      Comments
                    </label>
                    <Input
                      id="ql-comments"
                      type="number"
                      min={0}
                      placeholder="blank if N/A"
                      value={qlComments}
                      onChange={(e) => setQlComments(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="ql-shares" className="mb-1 block text-xs font-semibold text-slate-700">
                      Shares
                    </label>
                    <Input
                      id="ql-shares"
                      type="number"
                      min={0}
                      placeholder="blank if N/A"
                      value={qlShares}
                      onChange={(e) => setQlShares(e.target.value)}
                    />
                  </div>
                </div>

                <Button type="submit" className="gap-2 bg-indigo-600 text-white hover:bg-indigo-700">
                  <Plus className="size-4" />
                  Add Post Locally
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Post Library with Accurate Per-Goal Rates */}
        <TabsContent value="library" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative max-w-sm flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
              <Input
                aria-label="Search posts"
                placeholder="Search title, topic, or post ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-white pl-9"
              />
            </div>

            <Select value={formatFilter} onValueChange={setFormatFilter}>
              <SelectTrigger className="w-[160px] bg-white">
                <SelectValue placeholder="All formats" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All formats</SelectItem>
                <SelectItem value="Carousel">Carousel</SelectItem>
                <SelectItem value="Reel">Reel</SelectItem>
                <SelectItem value="Image">Image</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            <Info className="mt-0.5 size-3.5 shrink-0 text-indigo-600" />
            <span>
              <strong>Metric definitions:</strong> Save, Comment, and Share rates are computed per
              post as <code>100 × count / reach</code>. &ldquo;Actions / 100 reach&rdquo; sums
              recorded interactions (a single viewer may both save and comment, so it is{" "}
              <em>not</em> unique people and is never subtracted from reach). Missing values stay{" "}
              <code>—</code>.
            </span>
          </div>

          <Card className="overflow-hidden border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Post</th>
                    <th className="px-3 py-3 font-semibold">Format &amp; Topic</th>
                    <th className="px-3 py-3 font-semibold">Window</th>
                    <th className="px-3 py-3 text-right font-semibold">Reach</th>
                    <th className="px-3 py-3 text-right font-semibold">Save Rate</th>
                    <th className="px-3 py-3 text-right font-semibold">Comment Rate</th>
                    <th className="px-3 py-3 text-right font-semibold">Share Rate</th>
                    <th className="px-3 py-3 text-right font-semibold">Actions / 100</th>
                    <th className="px-3 py-3 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPosts.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                        No posts match this filter in {activeAccount?.handle}.
                      </td>
                    </tr>
                  ) : (
                    filteredPosts.map((post) => {
                      const saveRate = computePostGoalRate(post, "saves");
                      const commentRate = computePostGoalRate(post, "comments");
                      const shareRate = computePostGoalRate(post, "shares");
                      const actionsPer100 = computeActionsPer100Reach(post);
                      const excludedReach = post.reach === null || post.reach <= 0;

                      return (
                        <tr key={post.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <p className="max-w-[230px] truncate font-semibold text-slate-900">
                              {post.title}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {post.externalPostId} · {post.publishedAt.slice(0, 10)}
                            </p>
                          </td>
                          <td className="px-3 py-3">
                            <Badge variant="outline" className="mb-1 border-slate-200 text-[11px]">
                              {post.format}
                            </Badge>
                            <p className="text-[11px] text-slate-600">{post.topic}</p>
                          </td>
                          <td className="px-3 py-3 text-slate-600">
                            {post.measurementWindowHours ? `${post.measurementWindowHours}h` : "—"}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <span className="font-medium text-slate-800">
                              {formatCompactNumber(post.reach)}
                            </span>
                            {excludedReach && (
                              <span className="block text-[10px] text-amber-700">
                                Excluded from rates
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <span className="font-semibold text-indigo-700">
                              {formatPct(saveRate)}
                            </span>
                            <span className="block text-[10px] text-slate-400">
                              {formatCount(post.saves)}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right">
                            <span className="font-semibold text-slate-800">
                              {formatPct(commentRate)}
                            </span>
                            <span className="block text-[10px] text-slate-400">
                              {formatCount(post.comments)}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right">
                            <span className="font-semibold text-slate-800">
                              {formatPct(shareRate)}
                            </span>
                            <span className="block text-[10px] text-slate-400">
                              {formatCount(post.shares)}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right text-slate-600">
                            {actionsPer100 !== null ? `${actionsPer100.toFixed(1)}` : "—"}
                          </td>
                          <td className="px-3 py-3 text-right whitespace-nowrap">
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label={`Edit post ${post.title}`}
                              className="size-7 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                              onClick={() => setEditingPost(post)}
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label={`Delete post ${post.title}`}
                              className="size-7 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              onClick={() => void deletePost(post.id)}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      {editingPost && (
        <EditPostDialog post={editingPost} onClose={() => setEditingPost(null)} />
      )}
    </div>
  );
}
