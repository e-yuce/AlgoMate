import React, { useEffect, useState } from "react";
import {
  Check,
  CheckSquare,
  Copy,
  FlaskConical,
  PenTool,
  RefreshCw,
  Save,
  Sparkles,
  Square,
  Trash2,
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/app/components/ui/dialog";
import { DraftRecord, DraftTone, GOAL_LABELS, OutputLanguage } from "@/domain/types";
import { useWorkspace } from "@/features/workspace/WorkspaceContext";

const TONE_OPTIONS: Array<{ value: DraftTone; label: string }> = [
  { value: "friendly", label: "Friendly" },
  { value: "educational", label: "Educational" },
  { value: "direct", label: "Direct" },
];

export function DraftStudioPage() {
  const {
    activeDrafts,
    activeDraftId,
    setActiveDraftId,
    recommendationPlan,
    createDraftFromRecommendation,
    regenerateDraftContent,
    saveDraft,
    deleteDraft,
    createExperimentFromDraft,
    setActiveScreen,
    settings,
  } = useWorkspace();

  const activeDraft = activeDrafts.find((d) => d.id === activeDraftId) ?? activeDrafts[0] ?? null;

  const [editing, setEditing] = useState<DraftRecord | null>(activeDraft);
  const [regenerating, setRegenerating] = useState(false);
  const [copiedKey, setCopiedKey] = useState<"caption" | "full" | null>(null);
  const [expModalOpen, setExpModalOpen] = useState(false);
  const [expHypothesis, setExpHypothesis] = useState("");
  const [expWindowHours, setExpWindowHours] = useState(
    String(settings.defaultMeasurementWindowHours || 48),
  );

  useEffect(() => {
    setEditing(activeDraft);
  }, [activeDraft?.id, activeDraft?.updatedAt]);

  const handleToneOrLanguageChange = async (
    nextTone: DraftTone,
    nextLanguage: OutputLanguage,
  ) => {
    if (!editing) return;
    setRegenerating(true);
    try {
      const updated = await regenerateDraftContent(editing, nextTone, nextLanguage);
      setEditing(updated);
      toast.success(
        `Draft updated (${nextTone} · ${nextLanguage === "tr" ? "Türkçe" : "English"}).`,
      );
    } finally {
      setRegenerating(false);
    }
  };

  const handleSave = async () => {
    if (!editing) return;
    await saveDraft(editing);
  };

  const handleCopy = async (mode: "caption" | "full") => {
    if (!editing) return;
    const text =
      mode === "caption"
        ? `${editing.caption}\n\n${editing.hashtags.join(" ")}`
        : [
            `Title: ${editing.title}`,
            `Format: ${editing.format} | Topic: ${editing.topic} | Goal: ${editing.goal}`,
            "",
            `Hook: ${editing.hook}`,
            "",
            "Outline:",
            ...editing.outlineSteps.map((s) => `- ${s.label}: ${s.purpose}`),
            "",
            "Caption:",
            editing.caption,
            "",
            `CTA: ${editing.cta}`,
            `Hashtags: ${editing.hashtags.join(" ")}`,
          ].join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(mode);
      toast.success(mode === "caption" ? "Caption copied to clipboard." : "Full draft copied.");
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      toast.error("Clipboard access blocked by browser. You can still select and copy text.");
    }
  };

  const openExperimentDialog = () => {
    if (!editing) return;
    const goalText =
      editing.language === "tr"
        ? editing.goal === "saves"
          ? "kaydetme oranında"
          : editing.goal === "comments"
            ? "yorum oranında"
            : "paylaşım oranında"
        : GOAL_LABELS[editing.goal].metricNameEn.toLowerCase();

    setExpHypothesis(
      editing.language === "tr"
        ? `"${editing.title}" (${editing.format}) gönderisi, ${expWindowHours} saat sonunda "${editing.topic}" ${goalText} mevcut referansı yakalayabilir veya geçebilir.`
        : `Publishing "${editing.title}" (${editing.format}) on "${editing.topic}" will match or outperform the frozen ${goalText} reference at ${expWindowHours}h.`,
    );
    setExpModalOpen(true);
  };

  const handleCreateExperiment = async () => {
    if (!editing) return;
    const hours = Number(expWindowHours);
    const validHours = Number.isFinite(hours) && hours > 0 ? Math.round(hours) : 48;
    // Save latest edits first so draft & experiment stay in sync
    await saveDraft(editing, true);
    await createExperimentFromDraft({
      draft: editing,
      hypothesis: expHypothesis || `Testing ${editing.format} on ${editing.topic}`,
      plannedWindowHours: validHours,
      recommendation:
        recommendationPlan && recommendationPlan.active.id === editing.recommendationId
          ? recommendationPlan.active
          : null,
    });
    setExpModalOpen(false);
    setActiveScreen("Experiments");
  };

  if (!editing) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Draft Studio</h1>
          <p className="mt-1 text-sm text-slate-600">
            Adapt hooks, slide outlines, captions, and CTAs in your own voice — saved locally across
            reloads.
          </p>
        </div>
        <Card className="border-dashed border-slate-300 bg-white">
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="mb-3 rounded-full bg-indigo-50 p-3 text-indigo-600">
              <PenTool className="size-6" />
            </div>
            <h2 className="text-base font-semibold text-slate-900">No drafts saved yet</h2>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              Start from Today&apos;s Plan to generate a structured draft backed by your account&apos;s
              comparable posts.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              {recommendationPlan && (
                <Button
                  className="gap-2 bg-indigo-600 text-white hover:bg-indigo-700"
                  onClick={() => void createDraftFromRecommendation(recommendationPlan.active)}
                >
                  <Sparkles className="size-4" />
                  Create Draft from Today&apos;s Plan
                </Button>
              )}
              <Button variant="outline" onClick={() => setActiveScreen("Today's Plan")}>
                Go to Today&apos;s Plan
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Draft Studio</h1>
            <Badge
              variant="outline"
              className="border-indigo-200 bg-indigo-50 text-xs font-medium text-indigo-700"
            >
              {editing.generatorMode === "template"
                ? "Template Mode (Offline · No API Key Needed)"
                : "Server AI Gateway"}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Edit any field, switch tone or language, copy your caption, and link directly to an
            experiment.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => void handleSave()}>
            <Save className="size-3.5 text-indigo-600" />
            Save Draft
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => void handleCopy("caption")}
          >
            {copiedKey === "caption" ? (
              <Check className="size-3.5 text-emerald-600" />
            ) : (
              <Copy className="size-3.5" />
            )}
            Copy Caption
          </Button>
          <Button
            size="sm"
            className="gap-1.5 bg-indigo-600 text-white hover:bg-indigo-700"
            onClick={openExperimentDialog}
          >
            <FlaskConical className="size-3.5" />
            {editing.experimentId ? "Log Another Experiment" : "Track as Experiment"}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Sidebar: Saved Drafts List */}
        <div className="space-y-3 lg:col-span-4">
          <Card className="border-slate-200 bg-white shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold text-slate-900">
                Saved Drafts ({activeDrafts.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Persisted locally in IndexedDB across page reloads
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {activeDrafts.map((draft) => {
                const selected = draft.id === editing.id;
                return (
                  <div
                    key={draft.id}
                    className={`group flex items-start justify-between gap-2 rounded-xl border p-3 transition ${
                      selected
                        ? "border-indigo-500 bg-indigo-50/70"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveDraftId(draft.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-sm font-semibold text-slate-900">{draft.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                        <span>{draft.format}</span>
                        <span>·</span>
                        <span>{draft.language.toUpperCase()}</span>
                        <span>·</span>
                        <span className="capitalize">{draft.tone}</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete draft ${draft.title}`}
                      onClick={() => void deleteDraft(draft.id)}
                      className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Production Checklist */}
          <Card className="border-slate-200 bg-white shadow-xs">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold text-slate-900">
                Production Checklist (~{editing.timeBudgetMinutes} min)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {editing.productionSteps.map((step, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    const updatedSteps = editing.productionSteps.map((s, i) =>
                      i === idx ? { ...s, done: !s.done } : s,
                    );
                    const next = { ...editing, productionSteps: updatedSteps };
                    setEditing(next);
                    void saveDraft(next, true);
                  }}
                  className="flex w-full items-start gap-2.5 rounded-lg border border-slate-100 bg-slate-50/60 p-2.5 text-left text-xs transition hover:bg-slate-100/70"
                >
                  {step.done ? (
                    <CheckSquare className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                  ) : (
                    <Square className="mt-0.5 size-4 shrink-0 text-slate-400" />
                  )}
                  <span
                    className={`flex-1 ${
                      step.done ? "text-slate-400 line-through" : "text-slate-700"
                    }`}
                  >
                    {step.label}
                  </span>
                  <span className="shrink-0 text-[11px] font-medium text-slate-500">
                    {step.minutes}m
                  </span>
                </button>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Right Main Editor */}
        <div className="space-y-4 lg:col-span-8">
          {/* Tone & Language Switcher (genuinely regenerates copy) */}
          <Card className="border-slate-200 bg-white shadow-xs">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="space-y-1">
                <span className="block text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                  Tone (regenerates hook, caption &amp; CTA)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {TONE_OPTIONS.map((t) => (
                    <Button
                      key={t.value}
                      type="button"
                      size="sm"
                      disabled={regenerating}
                      variant={editing.tone === t.value ? "default" : "outline"}
                      className={
                        editing.tone === t.value
                          ? "bg-indigo-600 text-white hover:bg-indigo-700"
                          : "bg-white text-slate-700"
                      }
                      onClick={() => void handleToneOrLanguageChange(t.value, editing.language)}
                    >
                      {t.label}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <span className="block text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                  Draft Language
                </span>
                <div className="flex gap-1.5">
                  {(["en", "tr"] as OutputLanguage[]).map((lang) => (
                    <Button
                      key={lang}
                      type="button"
                      size="sm"
                      disabled={regenerating}
                      variant={editing.language === lang ? "default" : "outline"}
                      className={
                        editing.language === lang
                          ? "bg-indigo-600 text-white hover:bg-indigo-700"
                          : "bg-white text-slate-700"
                      }
                      onClick={() => void handleToneOrLanguageChange(editing.tone, lang)}
                    >
                      {lang === "en" ? "English" : "Türkçe"}
                    </Button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Editable Draft Form */}
          <Card className="border-slate-200 bg-white shadow-xs">
            <CardContent className="space-y-4 p-5">
              <div>
                <label htmlFor="draft-title" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Draft Title
                </label>
                <Input
                  id="draft-title"
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  className="font-medium"
                />
              </div>

              <div>
                <label htmlFor="draft-hook" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Opening Hook
                </label>
                <Textarea
                  id="draft-hook"
                  rows={2}
                  value={editing.hook}
                  onChange={(e) => setEditing({ ...editing, hook: e.target.value })}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {editing.format === "Carousel" ? "Slide Outline" : "Content Beats"}
                </label>
                <div className="space-y-2">
                  {editing.outlineSteps.map((step, idx) => (
                    <div
                      key={step.stepNumber}
                      className="grid grid-cols-1 gap-2 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 sm:grid-cols-12"
                    >
                      <Input
                        aria-label={`Step ${step.stepNumber} label`}
                        value={step.label}
                        onChange={(e) => {
                          const updatedSteps = editing.outlineSteps.map((s, i) =>
                            i === idx ? { ...s, label: e.target.value } : s,
                          );
                          setEditing({ ...editing, outlineSteps: updatedSteps });
                        }}
                        className="bg-white text-xs font-semibold sm:col-span-4"
                      />
                      <Input
                        aria-label={`Step ${step.stepNumber} purpose`}
                        value={step.purpose}
                        onChange={(e) => {
                          const updatedSteps = editing.outlineSteps.map((s, i) =>
                            i === idx ? { ...s, purpose: e.target.value } : s,
                          );
                          setEditing({ ...editing, outlineSteps: updatedSteps });
                        }}
                        className="bg-white text-xs sm:col-span-8"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="draft-caption"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Caption
                </label>
                <Textarea
                  id="draft-caption"
                  rows={7}
                  value={editing.caption}
                  onChange={(e) => setEditing({ ...editing, caption: e.target.value })}
                  className="leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="draft-cta"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Call to Action (CTA)
                  </label>
                  <Input
                    id="draft-cta"
                    value={editing.cta}
                    onChange={(e) => setEditing({ ...editing, cta: e.target.value })}
                  />
                </div>
                <div>
                  <label
                    htmlFor="draft-hashtags"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Hashtags (space separated)
                  </label>
                  <Input
                    id="draft-hashtags"
                    value={editing.hashtags.join(" ")}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        hashtags: e.target.value
                          .split(/\s+/)
                          .map((h) => h.trim())
                          .filter(Boolean),
                      })
                    }
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="draft-notes"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Personal Voice / Editing Notes
                </label>
                <Textarea
                  id="draft-notes"
                  rows={2}
                  placeholder="Optional filming reminder, personal anecdote, or visual tweak..."
                  value={editing.notes}
                  onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="gap-1.5 text-xs text-slate-600"
                  onClick={() => void handleCopy("full")}
                >
                  {copiedKey === "full" ? (
                    <Check className="size-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                  Copy Full Brief
                </Button>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={regenerating}
                    className="gap-1.5 text-xs"
                    onClick={() =>
                      void handleToneOrLanguageChange(editing.tone, editing.language)
                    }
                  >
                    <RefreshCw className="size-3.5" />
                    Reset Template Text
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="gap-1.5 bg-indigo-600 text-white hover:bg-indigo-700"
                    onClick={() => void handleSave()}
                  >
                    <Save className="size-3.5" />
                    Save Changes
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Create Experiment Dialog */}
      <Dialog open={expModalOpen} onOpenChange={setExpModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FlaskConical className="size-4 text-indigo-600" />
              Track Draft as an Experiment
            </DialogTitle>
            <DialogDescription>
              AlgoMate will freeze your current historical reference group right now so your new
              post is never mixed into its own baseline.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <label
                htmlFor="exp-hypothesis"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Hypothesis Being Tested
              </label>
              <Textarea
                id="exp-hypothesis"
                rows={3}
                value={expHypothesis}
                onChange={(e) => setExpHypothesis(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="exp-window-hours"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Measurement Window (hours)
                </label>
                <Input
                  id="exp-window-hours"
                  type="number"
                  min={1}
                  value={expWindowHours}
                  onChange={(e) => setExpWindowHours(e.target.value)}
                />
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs">
                <span className="block text-slate-500">Target Metric</span>
                <span className="font-semibold text-slate-900">
                  {GOAL_LABELS[editing.goal].metricNameEn} ({editing.format})
                </span>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setExpModalOpen(false)}>
              Cancel
            </Button>
            <Button
              className="bg-indigo-600 text-white hover:bg-indigo-700"
              onClick={() => void handleCreateExperiment()}
            >
              Freeze Baseline &amp; Start Experiment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
