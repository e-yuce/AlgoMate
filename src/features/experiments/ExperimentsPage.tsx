import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Link2,
  Lock,
  PlusCircle,
  Trash2,
} from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/app/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/app/components/ui/tabs";
import { ExperimentRecord, GOAL_LABELS } from "@/domain/types";
import { CAUSAL_HUMILITY_NOTICE, getEligibleOutcomePosts } from "@/analytics/experiments";
import { formatCompactNumber, formatPct, formatPpDelta } from "@/analytics/metrics";
import { useWorkspace } from "@/features/workspace/WorkspaceContext";

export function ExperimentsPage() {
  const {
    activeExperiments,
    activePosts,
    logManualExperimentResult,
    logMatchedPostExperimentResult,
    deleteExperiment,
    setActiveScreen,
  } = useWorkspace();

  const [selectedExp, setSelectedExp] = useState<ExperimentRecord | null>(null);
  const [entryMode, setEntryMode] = useState<"manual" | "match">("manual");
  const [reachInput, setReachInput] = useState("");
  const [goalCountInput, setGoalCountInput] = useState("");
  const [windowInput, setWindowInput] = useState("48");
  const [matchedPostId, setMatchedPostId] = useState("");
  const [notesInput, setNotesInput] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const openLogDialog = (exp: ExperimentRecord) => {
    setSelectedExp(exp);
    setEntryMode("manual");
    setReachInput(exp.outcome ? String(exp.outcome.reach) : "");
    setGoalCountInput(exp.outcome ? String(exp.outcome.goalCount) : "");
    setWindowInput(String(exp.outcome?.measurementWindowHours ?? exp.plannedMeasurementWindowHours));
    setMatchedPostId("");
    setNotesInput(exp.outcome?.notes ?? "");
    setFormError(null);
  };

  const eligiblePosts = selectedExp ? getEligibleOutcomePosts(activePosts, selectedExp) : [];

  const handleSubmitOutcome = async () => {
    if (!selectedExp) return;
    setFormError(null);

    if (entryMode === "manual") {
      const reach = Number(reachInput);
      const goalCount = Number(goalCountInput);
      const windowHours = Number(windowInput);

      const res = await logManualExperimentResult(selectedExp.id, {
        reach,
        goalCount,
        measurementWindowHours: windowHours,
        notes: notesInput,
      });
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      setSelectedExp(null);
    } else {
      const post = eligiblePosts.find((p) => p.id === matchedPostId);
      if (!post) {
        setFormError("Please select a published post to match.");
        return;
      }
      const res = await logMatchedPostExperimentResult(selectedExp.id, post, notesInput);
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      setSelectedExp(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Experiments</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track whether a planned post outperformed its frozen historical baseline at the same
            measurement window.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5 self-start sm:self-auto"
          onClick={() => setActiveScreen("Draft Studio")}
        >
          <PlusCircle className="size-4 text-indigo-600" />
          Start Experiment from Draft
        </Button>
      </div>

      {activeExperiments.length === 0 ? (
        <Card className="border-dashed border-slate-300 bg-white">
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="mb-3 rounded-full bg-indigo-50 p-3 text-indigo-600">
              <FlaskConical className="size-6" />
            </div>
            <h2 className="text-base font-semibold text-slate-900">No experiments tracked yet</h2>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              Turn a recommendation into a draft, then click &ldquo;Track as Experiment&rdquo; to
              freeze its historical comparison group before you publish.
            </p>
            <Button
              className="mt-5 bg-indigo-600 text-white hover:bg-indigo-700"
              onClick={() => setActiveScreen("Today's Plan")}
            >
              Go to Today&apos;s Plan
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {activeExperiments.map((exp) => {
            const refPct = exp.baselineSnapshot.referenceMedianPct;
            const outcome = exp.outcome;
            const goalInfo = GOAL_LABELS[exp.goal];

            return (
              <Card key={exp.id} className="border-slate-200 bg-white shadow-xs">
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="outline"
                          className={
                            exp.status === "completed"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-indigo-200 bg-indigo-50 text-indigo-700"
                          }
                        >
                          {exp.status === "completed" ? (
                            <>
                              <CheckCircle2 className="mr-1 size-3" />
                              Outcome Recorded
                            </>
                          ) : (
                            "Planned · Awaiting Outcome"
                          )}
                        </Badge>
                        <Badge variant="outline" className="border-slate-200 text-slate-700">
                          {exp.format}
                        </Badge>
                        <Badge variant="outline" className="border-slate-200 text-slate-600">
                          {exp.topic}
                        </Badge>
                        <Badge variant="outline" className="border-slate-200 text-slate-600">
                          Target: {goalInfo.metricNameEn} @ {exp.plannedMeasurementWindowHours}h
                        </Badge>
                      </div>
                      <CardTitle className="text-lg text-slate-900">{exp.title}</CardTitle>
                      <CardDescription className="text-xs leading-relaxed text-slate-600">
                        {exp.hypothesis}
                      </CardDescription>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant={exp.status === "completed" ? "outline" : "default"}
                        className={
                          exp.status === "completed"
                            ? ""
                            : "bg-indigo-600 text-white hover:bg-indigo-700"
                        }
                        onClick={() => openLogDialog(exp)}
                      >
                        {exp.status === "completed" ? "Update Outcome" : "Record Outcome"}
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Delete experiment ${exp.title}`}
                        className="text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        onClick={() => void deleteExperiment(exp.id)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Frozen Reference vs Observed Outcome */}
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                        <span className="flex items-center gap-1">
                          <Lock className="size-3 text-slate-500" />
                          Frozen Reference Group
                        </span>
                        <span className="text-[11px] font-normal text-slate-500">
                          n={exp.baselineSnapshot.referenceSampleCount}
                        </span>
                      </div>
                      <p className="mt-1.5 text-2xl font-bold text-slate-900">
                        {formatPct(refPct)}
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                        {exp.baselineSnapshot.comparatorSummary}
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                      <span className="text-xs font-semibold text-slate-600">
                        Observed New Post Result
                      </span>
                      {outcome ? (
                        <>
                          <p className="mt-1.5 text-2xl font-bold text-slate-900">
                            {formatPct(outcome.actualRatePct)}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-500">
                            {outcome.goalCount} {exp.goal} / {formatCompactNumber(outcome.reach)}{" "}
                            reach · measured at {outcome.measurementWindowHours}h
                          </p>
                          {!outcome.windowMatched && (
                            <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-amber-700">
                              <AlertTriangle className="size-3" />
                              Window differs from {exp.plannedMeasurementWindowHours}h plan
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="mt-2 text-sm text-slate-400">
                          Publish your post, wait ~{exp.plannedMeasurementWindowHours}h, then match
                          the imported post or enter reach &amp; {exp.goal} manually.
                        </p>
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                      <span className="text-xs font-semibold text-slate-600">
                        Difference (Percentage Points)
                      </span>
                      {outcome ? (
                        <>
                          <p
                            className={`mt-1.5 text-2xl font-bold ${
                              outcome.deltaPp !== null
                                ? outcome.deltaPp >= 0
                                  ? "text-emerald-700"
                                  : "text-rose-700"
                                : "text-slate-600"
                            }`}
                          >
                            {formatPpDelta(outcome.deltaPp, 1, "en")}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-500">
                            New post excluded from reference group (baseline stayed{" "}
                            {formatPct(refPct)}).
                          </p>
                        </>
                      ) : (
                        <p className="mt-2 text-sm text-slate-400">—</p>
                      )}
                    </div>
                  </div>

                  {outcome?.notes && (
                    <div className="rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
                      <span className="font-semibold text-slate-900">Outcome note: </span>
                      {outcome.notes}
                    </div>
                  )}

                  {outcome && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50/60 px-3.5 py-2.5 text-xs text-amber-900">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
                      <span>{CAUSAL_HUMILITY_NOTICE.en}</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Record Outcome Dialog */}
      <Dialog open={selectedExp !== null} onOpenChange={(open) => !open && setSelectedExp(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Record Experiment Outcome</DialogTitle>
            <DialogDescription>
              Compare your published result against the frozen reference (
              {formatPct(selectedExp?.baselineSnapshot.referenceMedianPct ?? null)}). The frozen
              reference group will remain unchanged.
            </DialogDescription>
          </DialogHeader>

          {selectedExp && (
            <Tabs
              value={entryMode}
              onValueChange={(v) => {
                setEntryMode(v as "manual" | "match");
                setFormError(null);
              }}
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="manual">Enter Metrics Manually</TabsTrigger>
                <TabsTrigger value="match">
                  <Link2 className="mr-1.5 size-3.5" />
                  Match Imported Post ({eligiblePosts.length})
                </TabsTrigger>
              </TabsList>

              <TabsContent value="manual" className="mt-4 space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="outcome-reach"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Reach *
                    </label>
                    <Input
                      id="outcome-reach"
                      type="number"
                      min={1}
                      placeholder="e.g. 1000"
                      value={reachInput}
                      onChange={(e) => setReachInput(e.target.value)}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="outcome-goal-count"
                      className="mb-1 block text-xs font-semibold capitalize text-slate-700"
                    >
                      {selectedExp.goal} *
                    </label>
                    <Input
                      id="outcome-goal-count"
                      type="number"
                      min={0}
                      placeholder="e.g. 50"
                      value={goalCountInput}
                      onChange={(e) => setGoalCountInput(e.target.value)}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="outcome-window"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Window (hours) *
                    </label>
                    <Input
                      id="outcome-window"
                      type="number"
                      min={1}
                      value={windowInput}
                      onChange={(e) => setWindowInput(e.target.value)}
                    />
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="match" className="mt-4 space-y-3">
                {eligiblePosts.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 p-4 text-xs text-slate-500">
                    No new eligible posts found in this account. (Posts already inside the frozen
                    reference group are strictly excluded.) Import your latest CSV or switch to
                    manual entry.
                  </p>
                ) : (
                  <div>
                    <label
                      htmlFor="match-post-select"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Select Published Post (baseline posts excluded)
                    </label>
                    <Select value={matchedPostId} onValueChange={setMatchedPostId}>
                      <SelectTrigger id="match-post-select">
                        <SelectValue placeholder="Choose a post..." />
                      </SelectTrigger>
                      <SelectContent>
                        {eligiblePosts.map((post) => (
                          <SelectItem key={post.id} value={post.id}>
                            {post.title} ({post.format} · {post.externalPostId} · Reach{" "}
                            {post.reach})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </TabsContent>
            </Tabs>
          )}

          <div className="space-y-2">
            <label
              htmlFor="outcome-notes"
              className="block text-xs font-semibold text-slate-700"
            >
              Takeaway / Context Notes (optional)
            </label>
            <Textarea
              id="outcome-notes"
              rows={2}
              placeholder="e.g. Exam week timing or stronger Slide 1 headline..."
              value={notesInput}
              onChange={(e) => setNotesInput(e.target.value)}
            />
          </div>

          {formError && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </p>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedExp(null)}>
              Cancel
            </Button>
            <Button
              className="bg-indigo-600 text-white hover:bg-indigo-700"
              onClick={() => void handleSubmitOutcome()}
            >
              Save Outcome
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
