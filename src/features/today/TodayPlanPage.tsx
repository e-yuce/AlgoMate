import React, { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BarChart2,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FlaskConical,
  Info,
  MessageSquare,
  RefreshCw,
  Share2,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Upload,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/app/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/app/components/ui/select";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/app/components/ui/collapsible";
import {
  EnergyLevel,
  GOAL_LABELS,
  GoalType,
  RejectionReason,
  TimeBudgetMinutes,
} from "@/domain/types";
import { CAUSAL_HUMILITY_NOTICE } from "@/analytics/experiments";
import { formatCompactNumber, formatPct, formatPpDelta } from "@/analytics/metrics";
import { useWorkspace } from "@/features/workspace/WorkspaceContext";

const GOAL_OPTIONS: Array<{
  value: GoalType;
  label: string;
  helper: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: "saves", label: "More Saves", helper: "100 × saves / reach", icon: Bookmark },
  { value: "comments", label: "More Comments", helper: "100 × comments / reach", icon: MessageSquare },
  { value: "shares", label: "More Shares", helper: "100 × shares / reach", icon: Share2 },
];

const TIME_OPTIONS: TimeBudgetMinutes[] = [15, 30, 60];

const ENERGY_OPTIONS: Array<{ value: EnergyLevel | "skip"; label: string }> = [
  { value: "skip", label: "Skip" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

const REJECTION_OPTIONS: Array<{ value: RejectionReason; label: string }> = [
  { value: "no_filming_today", label: "I don't want to film today" },
  { value: "different_format", label: "Try a different format" },
  { value: "recent_topic", label: "Covered this topic recently" },
  { value: "other", label: "Show another angle" },
];

function formatShortDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function TodayPlanPage() {
  const {
    activeAccount,
    activePosts,
    activeExperiments,
    availableTopics,
    selectedGoal,
    setSelectedGoal,
    selectedTimeBudget,
    setSelectedTimeBudget,
    selectedEnergy,
    setSelectedEnergy,
    selectedTopic,
    setSelectedTopic,
    outputLanguage,
    recommendationPlan,
    performanceTrend,
    rejectedOptionIds,
    rejectCurrentRecommendation,
    resetRejectedRecommendations,
    createDraftFromRecommendation,
    setActiveScreen,
  } = useWorkspace();

  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [rejectMenuOpen, setRejectMenuOpen] = useState(false);
  const [creatingDraft, setCreatingDraft] = useState(false);

  const rec = recommendationPlan?.active ?? null;
  const latestExperiment = activeExperiments[0] ?? null;

  const handleTurnIntoDraft = async () => {
    if (!rec) return;
    setCreatingDraft(true);
    try {
      await createDraftFromRecommendation(rec);
    } finally {
      setCreatingDraft(false);
    }
  };

  const chartData =
    rec?.evidence.formatGroups.map((g) => ({
      format: g.format,
      medianRatePct: g.medianRatePct,
      sampleSize: g.validCount,
      meetsThreshold: g.meetsExploratoryThreshold,
    })) ?? [];

  const totalExcluded = rec
    ? rec.evidence.excludedMissingOrZeroReach +
      rec.evidence.excludedMissingGoalMetric +
      rec.evidence.excludedDifferentWindow
    : 0;

  return (
    <div className="space-y-6">
      {/* Header + Planner Controls */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Today&apos;s Content Plan
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Pick your goal and available time — AlgoMate recommends one testable post backed by{" "}
            <span className="font-medium text-slate-800">{activeAccount?.handle}</span>&apos;s
            comparable posts.
          </p>
        </div>
        {activePosts.length === 0 && (
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 self-start sm:self-auto"
            onClick={() => setActiveScreen("Data & Posts")}
          >
            <Upload className="size-4 text-indigo-600" />
            Add Posts
          </Button>
        )}
      </div>

      {/* Step 1: Goal, Time, Topic & Optional Energy */}
      <Card className="border-slate-200 bg-white shadow-xs">
        <CardContent className="grid grid-cols-1 gap-5 p-5 md:grid-cols-12">
          {/* Goal Selector */}
          <div className="md:col-span-5">
            <label className="mb-2 block text-xs font-semibold tracking-wide text-slate-500 uppercase">
              1. Today&apos;s Goal
            </label>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Content goal">
              {GOAL_OPTIONS.map((opt) => {
                const active = selectedGoal === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSelectedGoal(opt.value)}
                    className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition ${
                      active
                        ? "border-indigo-500 bg-indigo-50/80 text-indigo-900 ring-1 ring-indigo-500"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <opt.icon
                      className={`mb-1 size-4 ${active ? "text-indigo-600" : "text-slate-400"}`}
                    />
                    <span className="text-xs font-semibold leading-tight">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Time Budget */}
          <div className="md:col-span-3">
            <label className="mb-2 block text-xs font-semibold tracking-wide text-slate-500 uppercase">
              2. Time Available
            </label>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Time budget">
              {TIME_OPTIONS.map((mins) => {
                const active = selectedTimeBudget === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSelectedTimeBudget(mins)}
                    className={`flex flex-col items-center justify-center rounded-xl border py-2.5 text-center transition ${
                      active
                        ? "border-indigo-500 bg-indigo-50/80 font-semibold text-indigo-900 ring-1 ring-indigo-500"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <span className="text-sm font-bold">{mins}m</span>
                    <span className="text-[10px] text-slate-500">
                      {mins === 15 ? "Quick" : mins === 30 ? "Focused" : "Deep"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Topic Focus & Optional Energy */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:col-span-4">
            <div>
              <label
                htmlFor="topic-focus-select"
                className="mb-2 block text-xs font-semibold tracking-wide text-slate-500 uppercase"
              >
                3. Topic Scope
              </label>
              <Select
                value={selectedTopic ?? "auto"}
                onValueChange={(val) => setSelectedTopic(val === "auto" ? null : val)}
              >
                <SelectTrigger
                  id="topic-focus-select"
                  className="h-10 border-slate-200 bg-slate-50 text-sm"
                >
                  <SelectValue placeholder="Auto (best comparable)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto (best comparable)</SelectItem>
                  {availableTopics.map((topic) => (
                    <SelectItem key={topic} value={topic}>
                      {topic}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-2 flex items-center justify-between text-xs font-semibold tracking-wide text-slate-500 uppercase">
                <span>Energy (Optional)</span>
                <span className="font-normal normal-case text-slate-400">Local only</span>
              </label>
              <div className="grid grid-cols-4 gap-1" role="radiogroup" aria-label="Optional energy">
                {ENERGY_OPTIONS.map((opt) => {
                  const active =
                    (opt.value === "skip" && selectedEnergy === null) ||
                    selectedEnergy === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() =>
                        setSelectedEnergy(opt.value === "skip" ? null : opt.value)
                      }
                      className={`h-10 rounded-lg border text-xs font-medium transition ${
                        active
                          ? "border-indigo-500 bg-indigo-50 text-indigo-800"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Step 2: Primary Recommendation Hero Card (Single Primary Action) */}
      {rec && (
        <Card className="overflow-hidden border-indigo-200/80 bg-white shadow-sm">
          <div className="border-b border-indigo-100 bg-gradient-to-r from-indigo-50/90 via-white to-slate-50 px-5 py-4 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="bg-indigo-600 text-white hover:bg-indigo-600">
                  <Sparkles className="mr-1 size-3" />
                  {rec.isExploratoryOnly ? "Exploratory Test Idea" : "Recommended Next Post"}
                </Badge>
                <Badge variant="outline" className="border-indigo-200 bg-white text-indigo-800">
                  {rec.format}
                </Badge>
                <Badge variant="outline" className="border-slate-200 bg-white text-slate-700">
                  {rec.topic}
                </Badge>
                <Badge variant="outline" className="border-slate-200 bg-white text-slate-600">
                  <Clock className="mr-1 size-3" />~{rec.estimatedMinutes} min
                </Badge>
              </div>
              <Badge variant="secondary" className="bg-slate-100 text-slate-700">
                Output: {outputLanguage === "tr" ? "Türkçe" : "English"}
              </Badge>
            </div>

            <h2 className="mt-3 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {rec.title}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{rec.whySummary}</p>
            <p className="mt-1 text-xs text-slate-500">{rec.effortFitNote}</p>
          </div>

          <CardContent className="space-y-5 p-5 sm:p-6">
            {/* Exploratory / Missing Data Callout when n < 3 */}
            {rec.isExploratoryOnly && (
              <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950">
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                <div className="space-y-1">
                  <p className="font-semibold">
                    Limited comparable data — framed as an exploratory test, not a proven rule.
                  </p>
                  {rec.evidence.missingDataGuidance.map((line, i) => (
                    <p key={i} className="text-amber-900/90">
                      • {line}
                    </p>
                  ))}
                </div>
              </div>
            )}

            {/* Opening Hook + Closing CTA */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <span className="text-[11px] font-semibold tracking-wider text-indigo-600 uppercase">
                  Opening Hook
                </span>
                <p className="mt-1.5 text-sm font-medium leading-relaxed text-slate-900">
                  &ldquo;{rec.openingHook}&rdquo;
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <span className="text-[11px] font-semibold tracking-wider text-indigo-600 uppercase">
                  Goal-Aligned CTA ({GOAL_LABELS[rec.goal].en})
                </span>
                <p className="mt-1.5 text-sm font-medium leading-relaxed text-slate-900">
                  &ldquo;{rec.closingCta}&rdquo;
                </p>
              </div>
            </div>

            {/* Slide/Beat Outline & Production Plan */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div>
                <h3 className="mb-2.5 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                  {rec.format === "Carousel"
                    ? `Slide-by-Slide Structure (${rec.outlineSteps.length} slides)`
                    : "Content Structure"}
                </h3>
                <ol className="space-y-2">
                  {rec.outlineSteps.map((step) => (
                    <li
                      key={step.stepNumber}
                      className="rounded-lg border border-slate-100 bg-slate-50/60 px-3.5 py-2.5 text-sm"
                    >
                      <span className="font-semibold text-slate-900">{step.label}</span>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                        {step.purpose}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>

              <div>
                <h3 className="mb-2.5 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                  Actionable Production Plan (~{rec.estimatedMinutes} min)
                </h3>
                <ul className="space-y-2">
                  {rec.productionSteps.map((step, idx) => (
                    <li
                      key={idx}
                      className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 bg-white px-3.5 py-2.5 text-sm shadow-2xs"
                    >
                      <div className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-indigo-500" />
                        <span className="text-slate-700">{step.label}</span>
                      </div>
                      <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                        {step.minutes}m
                      </span>
                    </li>
                  ))}
                </ul>

                {/* Circular Time-Window Indicator */}
                <div className="mt-3 rounded-lg border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">Posting window ({rec.postingTime.timezone}): </span>
                  {rec.postingTime.hasReliableWindow && rec.postingTime.windowLabel ? (
                    <span>
                      Historically clustered around{" "}
                      <strong className="text-slate-900">{rec.postingTime.windowLabel}</strong> (n=
                      {rec.postingTime.validPostCount}, circular mean).
                    </span>
                  ) : (
                    <span>{rec.postingTime.reason}</span>
                  )}
                </div>
              </div>
            </div>

            {/* Single Primary CTA + Secondary Reject/Alternative Flow */}
            <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  size="lg"
                  disabled={creatingDraft}
                  onClick={() => void handleTurnIntoDraft()}
                  className="gap-2 bg-indigo-600 text-white shadow-sm hover:bg-indigo-700"
                >
                  {creatingDraft ? "Preparing Draft..." : "Turn into Draft"}
                  <ArrowRight className="size-4" />
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="gap-1.5 text-slate-600 hover:text-slate-900"
                  onClick={() => setRejectMenuOpen((o) => !o)}
                >
                  <RefreshCw className="size-3.5" />
                  Try another option
                </Button>

                {rejectedOptionIds.length > 0 && (
                  <button
                    type="button"
                    onClick={resetRejectedRecommendations}
                    className="text-xs font-medium text-indigo-600 underline underline-offset-2 hover:text-indigo-800"
                  >
                    Reset to top ranked
                  </button>
                )}
              </div>

              <span className="text-xs text-slate-500">
                Opens in Draft Studio (Template Mode · saved locally)
              </span>
            </div>

            {rejectMenuOpen && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="mb-2 text-xs font-semibold text-slate-700">
                  Why switch? (Helps tailor the next option)
                </p>
                <div className="flex flex-wrap gap-2">
                  {REJECTION_OPTIONS.map((opt) => (
                    <Button
                      key={opt.value}
                      type="button"
                      size="sm"
                      variant="outline"
                      className="bg-white text-xs"
                      onClick={() => {
                        rejectCurrentRecommendation(opt.value);
                        setRejectMenuOpen(false);
                      }}
                    >
                      {opt.label}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {/* Step 3: Expandable "Why this recommendation?" Evidence Drawer */}
            <Collapsible open={evidenceOpen} onOpenChange={setEvidenceOpen}>
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50/90 px-4 py-3 text-left text-sm font-semibold text-slate-800 transition hover:bg-slate-100/80"
                >
                  <span className="flex items-center gap-2">
                    <BarChart2 className="size-4 shrink-0 text-indigo-600" />
                    Why this recommendation? (Inspect comparison, source posts &amp; limitations)
                  </span>
                  {evidenceOpen ? (
                    <ChevronUp className="size-4 shrink-0 text-slate-500" />
                  ) : (
                    <ChevronDown className="size-4 shrink-0 text-slate-500" />
                  )}
                </button>
              </CollapsibleTrigger>

              <CollapsibleContent className="mt-3 space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                {/* Summary KPIs */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <span className="text-[11px] text-slate-500">Valid Posts Used</span>
                    <p className="mt-0.5 text-lg font-bold text-slate-900">
                      {rec.evidence.validPostsConsidered}
                      <span className="ml-1 text-xs font-normal text-slate-500">
                        / {rec.evidence.totalAccountPosts}
                      </span>
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <span className="text-[11px] text-slate-500">Excluded Rows</span>
                    <p className="mt-0.5 text-lg font-bold text-slate-900">{totalExcluded}</p>
                    <span className="text-[10px] text-slate-500">
                      {rec.evidence.excludedMissingOrZeroReach} zero/missing reach ·{" "}
                      {rec.evidence.excludedMissingGoalMetric} missing {rec.goal}
                    </span>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <span className="text-[11px] text-slate-500">Median Difference</span>
                    <p className="mt-0.5 text-lg font-bold text-indigo-700">
                      {formatPpDelta(rec.evidence.deltaPp, 1, "en")}
                    </p>
                    <span className="text-[10px] text-slate-500">
                      {rec.evidence.leader && rec.evidence.runnerUp
                        ? `${rec.evidence.leader.format} vs ${rec.evidence.runnerUp.format}`
                        : "Single format slice"}
                    </span>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <span className="text-[11px] text-slate-500">Date Range</span>
                    <p className="mt-0.5 text-xs font-semibold text-slate-900">
                      {formatShortDate(rec.evidence.dateRangeStart)} –{" "}
                      {formatShortDate(rec.evidence.dateRangeEnd)}
                    </p>
                    <span className="text-[10px] text-slate-500">
                      Window:{" "}
                      {rec.evidence.windowHoursUsed ? `~${rec.evidence.windowHoursUsed}h` : "Mixed"}
                    </span>
                  </div>
                </div>

                {/* Format Median Comparison Bar Chart + Table */}
                {chartData.length > 0 && (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div className="rounded-lg border border-slate-100 p-3">
                      <h4 className="mb-2 text-xs font-semibold text-slate-700">
                        Median {GOAL_LABELS[rec.goal].metricNameEn} by Format (%)
                      </h4>
                      <div className="h-44 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={chartData}
                            margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                            <XAxis dataKey="format" tick={{ fontSize: 12 }} />
                            <YAxis tick={{ fontSize: 11 }} unit="%" />
                            <Tooltip
                              formatter={(value: number) => [`${value}%`, "Median rate"]}
                            />
                            <Bar dataKey="medianRatePct" radius={[6, 6, 0, 0]} maxBarSize={54}>
                              {chartData.map((entry, idx) => (
                                <Cell
                                  key={entry.format}
                                  fill={idx === 0 ? "#4f46e5" : "#94a3b8"}
                                />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-100 p-3">
                      <h4 className="mb-2 text-xs font-semibold text-slate-700">
                        Group Distribution &amp; Sample Sizes
                      </h4>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-100 text-slate-500">
                              <th className="py-1.5 font-medium">Format</th>
                              <th className="py-1.5 font-medium">n</th>
                              <th className="py-1.5 font-medium">Median</th>
                              <th className="py-1.5 font-medium">Range (min–max)</th>
                              <th className="py-1.5 font-medium">Med. Reach</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {rec.evidence.formatGroups.map((g) => (
                              <tr key={g.format}>
                                <td className="py-2 font-semibold text-slate-900">
                                  {g.format}
                                  {!g.meetsExploratoryThreshold && (
                                    <span className="ml-1 text-[10px] font-normal text-amber-700">
                                      (low n)
                                    </span>
                                  )}
                                </td>
                                <td className="py-2 text-slate-700">{g.validCount}</td>
                                <td className="py-2 font-semibold text-indigo-700">
                                  {formatPct(g.medianRatePct)}
                                </td>
                                <td className="py-2 text-slate-600">
                                  {formatPct(g.minRatePct)} – {formatPct(g.maxRatePct)}
                                </td>
                                <td className="py-2 text-slate-600">
                                  {formatCompactNumber(g.medianReach)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* Comparability Conditions & Limitations */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5 text-xs">
                    <h4 className="mb-1.5 font-semibold text-slate-800">
                      Comparability Conditions
                    </h4>
                    <ul className="space-y-1 text-slate-600">
                      {rec.evidence.comparabilityConditions.map((c, idx) => (
                        <li key={idx}>• {c}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-lg border border-amber-100 bg-amber-50/50 p-3.5 text-xs">
                    <h4 className="mb-1.5 font-semibold text-amber-950">Limitations &amp; Caveats</h4>
                    <ul className="space-y-1 text-amber-900/90">
                      {rec.evidence.limitations.map((l, idx) => (
                        <li key={idx}>• {l}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Source Posts Table */}
                {rec.evidence.formatGroups.length > 0 && (
                  <div>
                    <h4 className="mb-2 text-xs font-semibold text-slate-700">
                      Source Posts Behind This Comparison
                    </h4>
                    <div className="max-h-56 overflow-auto rounded-lg border border-slate-100">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 bg-slate-50 text-slate-500">
                          <tr>
                            <th className="px-3 py-2 font-medium">Post</th>
                            <th className="px-3 py-2 font-medium">Format</th>
                            <th className="px-3 py-2 font-medium">Window</th>
                            <th className="px-3 py-2 text-right font-medium">Reach</th>
                            <th className="px-3 py-2 text-right font-medium capitalize">
                              {rec.goal}
                            </th>
                            <th className="px-3 py-2 text-right font-medium">Rate</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {rec.evidence.formatGroups
                            .flatMap((g) => g.sourcePosts)
                            .map(({ post, goalValue, goalRatePct }) => (
                              <tr key={post.id} className="hover:bg-slate-50/70">
                                <td className="px-3 py-2">
                                  <span className="block max-w-[220px] truncate font-medium text-slate-800">
                                    {post.title}
                                  </span>
                                  <span className="text-[10px] text-slate-400">
                                    {post.externalPostId} · {formatShortDate(post.publishedAt)}
                                  </span>
                                </td>
                                <td className="px-3 py-2 text-slate-700">{post.format}</td>
                                <td className="px-3 py-2 text-slate-600">
                                  {post.measurementWindowHours
                                    ? `${post.measurementWindowHours}h`
                                    : "—"}
                                </td>
                                <td className="px-3 py-2 text-right text-slate-700">
                                  {formatCompactNumber(post.reach)}
                                </td>
                                <td className="px-3 py-2 text-right text-slate-700">
                                  {goalValue}
                                </td>
                                <td className="px-3 py-2 text-right font-semibold text-indigo-700">
                                  {formatPct(goalRatePct)}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Legacy Top-5 Baseline Reference */}
                <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                  <Info className="mt-0.5 size-4 shrink-0 text-slate-400" />
                  <div>
                    <span className="font-semibold text-slate-800">
                      Legacy top-5 baseline (reference only):{" "}
                    </span>
                    {rec.legacyBaseline.sampleCount > 0 ? (
                      <span>
                        Top {rec.legacyBaseline.sampleCount} posts by total recorded actions/100
                        reach lean toward <strong>{rec.legacyBaseline.leadingFormat}</strong> (
                        {rec.legacyBaseline.leadingTopic}, median{" "}
                        {rec.legacyBaseline.medianActionsPer100Reach} actions/100 reach).{" "}
                        {rec.legacyBaseline.note}
                      </span>
                    ) : (
                      <span>{rec.legacyBaseline.note}</span>
                    )}
                  </div>
                </div>
              </CollapsibleContent>
            </Collapsible>
          </CardContent>
        </Card>
      )}

      {/* Step 4: Latest Experiment Outcome + Objective Performance Trend */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Latest Experiment Card */}
        <Card className="border-slate-200 bg-white shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base text-slate-900">
                <FlaskConical className="size-4 text-indigo-600" />
                Latest Experiment
              </CardTitle>
              <CardDescription className="text-xs">
                Measured against a frozen historical reference group
              </CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="text-xs text-indigo-600"
              onClick={() => setActiveScreen("Experiments")}
            >
              View all ({activeExperiments.length})
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {latestExperiment ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    {latestExperiment.title}
                  </span>
                  <Badge
                    variant="outline"
                    className={
                      latestExperiment.status === "completed"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-indigo-200 bg-indigo-50 text-indigo-700"
                    }
                  >
                    {latestExperiment.status === "completed" ? "Result Logged" : "Awaiting Result"}
                  </Badge>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  {latestExperiment.hypothesis}
                </p>

                <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-center">
                  <div>
                    <span className="block text-[10px] text-slate-500">Frozen Ref.</span>
                    <span className="text-sm font-bold text-slate-800">
                      {formatPct(latestExperiment.baselineSnapshot.referenceMedianPct)}
                    </span>
                    <span className="block text-[10px] text-slate-400">
                      n={latestExperiment.baselineSnapshot.referenceSampleCount}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-500">Observed</span>
                    <span className="text-sm font-bold text-slate-900">
                      {latestExperiment.outcome
                        ? formatPct(latestExperiment.outcome.actualRatePct)
                        : "Pending"}
                    </span>
                    <span className="block text-[10px] text-slate-400">
                      {latestExperiment.outcome
                        ? `${latestExperiment.outcome.measurementWindowHours}h`
                        : `${latestExperiment.plannedMeasurementWindowHours}h target`}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-500">Difference</span>
                    <span
                      className={`text-sm font-bold ${
                        latestExperiment.outcome?.deltaPp !== null &&
                        latestExperiment.outcome?.deltaPp !== undefined
                          ? latestExperiment.outcome.deltaPp >= 0
                            ? "text-emerald-700"
                            : "text-rose-700"
                          : "text-slate-500"
                      }`}
                    >
                      {latestExperiment.outcome
                        ? formatPpDelta(latestExperiment.outcome.deltaPp, 1, "en")
                        : "—"}
                    </span>
                  </div>
                </div>

                {latestExperiment.status === "completed" && (
                  <p className="text-[11px] leading-relaxed text-slate-500">
                    {CAUSAL_HUMILITY_NOTICE.en}
                  </p>
                )}
              </>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">
                <p>No experiments logged for this account yet.</p>
                <p className="mt-1">
                  Turn today&apos;s plan into a draft, then attach it to an experiment to track
                  real results.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Objective Performance Trend Card (replaces Mood / Burnout inference) */}
        <Card className="border-slate-200 bg-white shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-slate-900">
              {performanceTrend?.direction === "declining" ? (
                <TrendingDown className="size-4 text-amber-600" />
              ) : (
                <TrendingUp className="size-4 text-indigo-600" />
              )}
              Recent Performance Trend ({GOAL_LABELS[selectedGoal].metricNameEn})
            </CardTitle>
            <CardDescription className="text-xs">
              Latest 3 valid posts vs previous 3 valid posts (sorted strictly by publish date)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {performanceTrend ? (
              <>
                <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-center">
                  <div>
                    <span className="block text-[10px] text-slate-500">Latest 3 Median</span>
                    <span className="text-sm font-bold text-slate-900">
                      {formatPct(performanceTrend.recentMedianPct)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-500">Prev. 3 Median</span>
                    <span className="text-sm font-bold text-slate-700">
                      {formatPct(performanceTrend.previousMedianPct)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-500">Change</span>
                    <span className="text-sm font-bold text-indigo-700">
                      {formatPpDelta(performanceTrend.deltaPp, 1, "en")}
                    </span>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  {performanceTrend.summary}
                </p>
                <p className="text-[11px] text-slate-400">
                  Performance metrics only — AlgoMate never infers personal mood or burnout from
                  post numbers.
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
