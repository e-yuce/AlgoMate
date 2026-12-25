import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import {
  AccountRecord,
  DraftRecord,
  DraftTone,
  EnergyLevel,
  ExperimentRecord,
  GoalType,
  OutputLanguage,
  PostRecord,
  RejectionReason,
  SessionCheckIn,
  TimeBudgetMinutes,
  WorkspaceSettings,
} from "@/domain/types";
import {
  ContentRecommendation,
  generateRecommendationPlan,
  RecommendationPlanResult,
} from "@/analytics/recommender";
import {
  createBaselineSnapshot,
  ManualOutcomeInput,
  recordManualExperimentOutcome,
  recordMatchedPostOutcome,
} from "@/analytics/experiments";
import { computePerformanceTrend, PerformanceTrendResult } from "@/analytics/trend";
import { createActiveDraftGenerator } from "@/generation/llmGatewayClient";
import { DEFAULT_SETTINGS, DEMO_ACCOUNT_ID } from "@/storage/demoSeed";
import { workspaceRepository } from "@/storage/indexedDbRepository";
import { serializeBackup } from "@/storage/backup";
import { AlgoMateRepository, WorkspaceData } from "@/storage/repository";

export type AppScreen =
  | "Today's Plan"
  | "Draft Studio"
  | "Experiments"
  | "Data & Posts"
  | "Settings";

export interface WorkspaceContextValue {
  loading: boolean;
  storageBackend: "indexeddb" | "memory";
  accounts: AccountRecord[];
  activeAccount: AccountRecord | null;
  posts: PostRecord[];
  activePosts: PostRecord[];
  drafts: DraftRecord[];
  activeDrafts: DraftRecord[];
  experiments: ExperimentRecord[];
  activeExperiments: ExperimentRecord[];
  checkIns: SessionCheckIn[];
  activeCheckIns: SessionCheckIn[];
  settings: WorkspaceSettings;
  availableTopics: string[];

  // Navigation & Planner state
  activeScreen: AppScreen;
  setActiveScreen: (screen: AppScreen) => void;
  selectedGoal: GoalType;
  setSelectedGoal: (goal: GoalType) => void;
  selectedTimeBudget: TimeBudgetMinutes;
  setSelectedTimeBudget: (minutes: TimeBudgetMinutes) => void;
  selectedEnergy: EnergyLevel | null;
  setSelectedEnergy: (energy: EnergyLevel | null) => void;
  selectedTopic: string | null;
  setSelectedTopic: (topic: string | null) => void;
  outputLanguage: OutputLanguage;
  setOutputLanguage: (lang: OutputLanguage) => void;
  activeDraftId: string | null;
  setActiveDraftId: (id: string | null) => void;

  // Derived analytics
  recommendationPlan: RecommendationPlanResult | null;
  performanceTrend: PerformanceTrendResult | null;
  rejectedOptionIds: string[];
  rejectCurrentRecommendation: (reason: RejectionReason) => void;
  resetRejectedRecommendations: () => void;

  // Actions
  switchActiveAccount: (accountId: string) => Promise<void>;
  updateAccountTimezone: (accountId: string, timezone: string) => Promise<void>;
  importPostsAndAccounts: (accounts: AccountRecord[], posts: PostRecord[]) => Promise<void>;
  addManualPost: (post: PostRecord, newAccount?: AccountRecord) => Promise<void>;
  updatePost: (post: PostRecord) => Promise<void>;
  deletePost: (postId: string) => Promise<void>;
  createDraftFromRecommendation: (
    recommendation: ContentRecommendation,
    tone?: DraftTone,
  ) => Promise<DraftRecord>;
  regenerateDraftContent: (
    draft: DraftRecord,
    nextTone: DraftTone,
    nextLanguage: OutputLanguage,
  ) => Promise<DraftRecord>;
  saveDraft: (draft: DraftRecord, silent?: boolean) => Promise<void>;
  deleteDraft: (draftId: string) => Promise<void>;
  createExperimentFromDraft: (params: {
    draft: DraftRecord;
    hypothesis: string;
    plannedWindowHours: number;
    recommendation?: ContentRecommendation | null;
  }) => Promise<ExperimentRecord>;
  logManualExperimentResult: (
    experimentId: string,
    input: ManualOutcomeInput,
  ) => Promise<{ ok: boolean; error: string | null }>;
  logMatchedPostExperimentResult: (
    experimentId: string,
    post: PostRecord,
    notes?: string,
  ) => Promise<{ ok: boolean; error: string | null }>;
  deleteExperiment: (experimentId: string) => Promise<void>;
  recordSessionCheckIn: () => Promise<void>;
  clearOptionalCheckIns: () => Promise<void>;
  updateSettings: (partial: Partial<WorkspaceSettings>) => Promise<void>;
  clearAllUserData: () => Promise<void>;
  resetDemoWorkspace: () => Promise<void>;
  createBackup: () => Promise<string>;
  restoreBackup: (data: WorkspaceData) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function WorkspaceProvider({
  children,
  repository = workspaceRepository,
}: {
  children: React.ReactNode;
  repository?: AlgoMateRepository;
}) {
  const [loading, setLoading] = useState(true);
  const [storageBackend, setStorageBackend] = useState<"indexeddb" | "memory">("indexeddb");
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [posts, setPosts] = useState<PostRecord[]>([]);
  const [drafts, setDrafts] = useState<DraftRecord[]>([]);
  const [experiments, setExperiments] = useState<ExperimentRecord[]>([]);
  const [checkIns, setCheckIns] = useState<SessionCheckIn[]>([]);
  const [settings, setSettings] = useState<WorkspaceSettings>(DEFAULT_SETTINGS);

  const [activeScreen, setActiveScreen] = useState<AppScreen>("Today's Plan");
  const [selectedGoal, setSelectedGoal] = useState<GoalType>("saves");
  const [selectedTimeBudget, setSelectedTimeBudget] = useState<TimeBudgetMinutes>(30);
  const [selectedEnergy, setSelectedEnergy] = useState<EnergyLevel | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  const [outputLanguage, setOutputLanguageState] = useState<OutputLanguage>("en");
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [rejectedOptionIds, setRejectedOptionIds] = useState<string[]>([]);
  const [rejectionReasons, setRejectionReasons] = useState<RejectionReason[]>([]);

  const generator = useMemo(() => createActiveDraftGenerator(), []);

  useEffect(() => {
    let mounted = true;
    repository
      .loadWorkspace()
      .then((snapshot) => {
        if (!mounted) return;
        setAccounts(snapshot.accounts);
        setPosts(snapshot.posts);
        setDrafts(snapshot.drafts);
        setExperiments(snapshot.experiments);
        setCheckIns(snapshot.checkIns);
        setSettings(snapshot.settings);
        setOutputLanguageState(snapshot.settings.defaultLanguage);
        setStorageBackend(snapshot.storageBackend);
        const initialDrafts = snapshot.drafts.filter(
          (d) => d.accountId === snapshot.settings.activeAccountId,
        );
        if (initialDrafts.length > 0) {
          const newest = [...initialDrafts].sort((a, b) =>
            b.updatedAt.localeCompare(a.updatedAt),
          )[0];
          setActiveDraftId(newest.id);
        }
      })
      .catch(() => {
        if (mounted) toast.error("Could not load local workspace; starting fresh.");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [repository]);

  const activeAccount = useMemo(
    () => accounts.find((a) => a.id === settings.activeAccountId) ?? accounts[0] ?? null,
    [accounts, settings.activeAccountId],
  );

  const activeAccountId = activeAccount?.id ?? DEMO_ACCOUNT_ID;

  const activePosts = useMemo(
    () => posts.filter((p) => p.accountId === activeAccountId),
    [posts, activeAccountId],
  );

  const activeDrafts = useMemo(
    () =>
      drafts
        .filter((d) => d.accountId === activeAccountId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [drafts, activeAccountId],
  );

  const activeExperiments = useMemo(
    () =>
      experiments
        .filter((e) => e.accountId === activeAccountId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [experiments, activeAccountId],
  );

  const activeCheckIns = useMemo(
    () =>
      checkIns
        .filter((c) => c.accountId === activeAccountId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [checkIns, activeAccountId],
  );

  const availableTopics = useMemo(
    () =>
      Array.from(new Set(activePosts.map((p) => p.topic.trim()).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b),
      ),
    [activePosts],
  );

  // Lets a delayed "Undo" check the current data instead of the data at deletion time.
  const latestRef = useRef({ accounts, posts });
  useEffect(() => {
    latestRef.current = { accounts, posts };
  }, [accounts, posts]);

  // Editing or deleting posts can remove the topic that was selected.
  useEffect(() => {
    if (selectedTopic && !availableTopics.includes(selectedTopic)) setSelectedTopic(null);
  }, [availableTopics, selectedTopic]);

  // Reset rejection list whenever goal, account, topic, or time budget changes
  useEffect(() => {
    setRejectedOptionIds([]);
    setRejectionReasons([]);
  }, [activeAccountId, selectedGoal, selectedTopic, selectedTimeBudget]);

  const recommendationPlan = useMemo(() => {
    if (!activeAccount) return null;
    return generateRecommendationPlan(activePosts, {
      accountId: activeAccount.id,
      accountTimezone: activeAccount.timezone,
      goal: selectedGoal,
      timeBudgetMinutes: selectedTimeBudget,
      energyLevel: selectedEnergy,
      topicFocus: selectedTopic,
      outputLanguage,
      rejectedIds: rejectedOptionIds,
      rejectionReasons,
    });
  }, [
    activeAccount,
    activePosts,
    selectedGoal,
    selectedTimeBudget,
    selectedEnergy,
    selectedTopic,
    outputLanguage,
    rejectedOptionIds,
    rejectionReasons,
  ]);

  const performanceTrend = useMemo(() => {
    if (!activeAccount) return null;
    return computePerformanceTrend(activePosts, activeAccount.id, selectedGoal);
  }, [activeAccount, activePosts, selectedGoal]);

  const setOutputLanguage = useCallback(
    (lang: OutputLanguage) => {
      setOutputLanguageState(lang);
      setSettings((prev) => {
        const next = { ...prev, defaultLanguage: lang };
        void repository.saveSettings(next);
        return next;
      });
    },
    [repository],
  );

  const switchActiveAccount = useCallback(
    async (accountId: string) => {
      setSelectedTopic(null);
      setRejectedOptionIds([]);
      setRejectionReasons([]);
      const nextSettings: WorkspaceSettings = {
        ...settings,
        activeAccountId: accountId,
      };
      setSettings(nextSettings);
      await repository.saveSettings(nextSettings);

      const acctDrafts = drafts
        .filter((d) => d.accountId === accountId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      setActiveDraftId(acctDrafts[0]?.id ?? null);
    },
    [drafts, repository, settings],
  );

  const updateAccountTimezone = useCallback(
    async (accountId: string, timezone: string) => {
      const target = accounts.find((a) => a.id === accountId);
      if (!target) return;
      const updated = { ...target, timezone };
      setAccounts((prev) => prev.map((a) => (a.id === accountId ? updated : a)));
      await repository.upsertAccounts([updated]);
      toast.success(`Timezone updated to ${timezone}.`);
    },
    [accounts, repository],
  );

  const importPostsAndAccounts = useCallback(
    async (newAccounts: AccountRecord[], newPosts: PostRecord[]) => {
      // Known accounts keep their stored settings, such as timezone.
      const unknownAccounts = newAccounts.filter((n) => !accounts.some((a) => a.id === n.id));
      if (unknownAccounts.length > 0) {
        await repository.upsertAccounts(unknownAccounts);
        setAccounts((prev) => {
          const map = new Map(prev.map((a) => [a.id, a]));
          for (const acct of unknownAccounts) {
            if (!map.has(acct.id)) map.set(acct.id, acct);
          }
          return Array.from(map.values());
        });
      }

      if (newPosts.length > 0) {
        await repository.upsertPosts(newPosts);
        setPosts((prev) => {
          const map = new Map(prev.map((p) => [p.id, p]));
          for (const p of newPosts) map.set(p.id, p);
          return Array.from(map.values());
        });
      }

      const firstUserAccount = newAccounts.find((a) => a.datasetKind === "user") ?? newAccounts[0];
      if (firstUserAccount) {
        const nextSettings: WorkspaceSettings = {
          ...settings,
          activeAccountId: firstUserAccount.id,
        };
        setSettings(nextSettings);
        setSelectedTopic(null);
        await repository.saveSettings(nextSettings);
      }

      toast.success(`Imported ${newPosts.length} post(s) locally.`);
    },
    [accounts, repository, settings],
  );

  const addManualPost = useCallback(
    async (post: PostRecord, newAccount?: AccountRecord) => {
      if (newAccount && !accounts.some((a) => a.id === newAccount.id)) {
        await repository.upsertAccounts([newAccount]);
        setAccounts((prev) => {
          if (prev.some((a) => a.id === newAccount.id)) return prev;
          return [...prev, newAccount];
        });
      }
      await repository.upsertPosts([post]);
      setPosts((prev) => {
        const filtered = prev.filter((p) => p.id !== post.id);
        return [post, ...filtered];
      });
      if (newAccount && newAccount.id !== settings.activeAccountId) {
        const nextSettings = { ...settings, activeAccountId: newAccount.id };
        setSettings(nextSettings);
        await repository.saveSettings(nextSettings);
      }
      toast.success("Post added to your library.");
    },
    [accounts, repository, settings],
  );

  const updatePost = useCallback(
    async (post: PostRecord) => {
      await repository.upsertPosts([post]);
      setPosts((prev) => prev.map((p) => (p.id === post.id ? post : p)));
      toast.success("Post updated.");
    },
    [repository],
  );

  const deletePost = useCallback(
    async (postId: string) => {
      const removed = posts.find((p) => p.id === postId);
      if (!removed) return;
      await repository.deletePost(postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));

      const undo = async () => {
        const current = latestRef.current;
        const idTaken = current.posts.some(
          (p) =>
            p.accountId === removed.accountId &&
            p.externalPostId.toLowerCase() === removed.externalPostId.toLowerCase(),
        );
        if (idTaken || !current.accounts.some((a) => a.id === removed.accountId)) {
          toast.error("Could not restore the post because your data has changed since.");
          return;
        }
        try {
          await repository.upsertPosts([removed]);
          setPosts((prev) => [removed, ...prev.filter((p) => p.id !== postId)]);
        } catch {
          toast.error("Could not restore the post.");
        }
      };
      toast.success("Post removed.", {
        duration: 8000,
        action: { label: "Undo", onClick: () => void undo() },
      });
    },
    [posts, repository],
  );

  const rejectCurrentRecommendation = useCallback(
    (reason: RejectionReason) => {
      if (!recommendationPlan) return;
      const currentId = recommendationPlan.active.id;
      const nextRejected = [...rejectedOptionIds, currentId];
      if (nextRejected.length >= recommendationPlan.allCandidatesCount) {
        setRejectedOptionIds([]);
        setRejectionReasons([]);
        toast.info("Cycled through all options — returning to top-ranked recommendation.");
        return;
      }
      setRejectedOptionIds(nextRejected);
      setRejectionReasons((prev) => [...prev, reason]);
      toast.info("Switched to an alternative content option.");
    },
    [recommendationPlan, rejectedOptionIds],
  );

  const resetRejectedRecommendations = useCallback(() => {
    setRejectedOptionIds([]);
    setRejectionReasons([]);
  }, []);

  const recordSessionCheckIn = useCallback(async () => {
    if (!activeAccount) return;
    const entry: SessionCheckIn = {
      id: makeId("checkin"),
      accountId: activeAccount.id,
      goal: selectedGoal,
      timeBudgetMinutes: selectedTimeBudget,
      energyLevel: selectedEnergy,
      topicFocus: selectedTopic,
      outputLanguage,
      createdAt: new Date().toISOString(),
    };
    await repository.saveCheckIn(entry);
    setCheckIns((prev) => [entry, ...prev]);
  }, [
    activeAccount,
    outputLanguage,
    repository,
    selectedEnergy,
    selectedGoal,
    selectedTimeBudget,
    selectedTopic,
  ]);

  const createDraftFromRecommendation = useCallback(
    async (recommendation: ContentRecommendation, tone?: DraftTone): Promise<DraftRecord> => {
      const chosenTone = tone ?? settings.defaultTone;
      const generated = await generator.generateDraft({
        title: recommendation.title,
        format: recommendation.format,
        topic: recommendation.topic,
        goal: recommendation.goal,
        timeBudgetMinutes: selectedTimeBudget,
        language: recommendation.language,
        tone: chosenTone,
        openingHookSeed: recommendation.openingHook,
        closingCtaSeed: recommendation.closingCta,
        outlineSeed: recommendation.outlineSteps,
        productionSeed: recommendation.productionSteps,
        voiceAnchors: settings.voiceAnchors,
      });

      const now = new Date().toISOString();
      const draft: DraftRecord = {
        id: makeId("draft"),
        accountId: activeAccountId,
        datasetKind: activeAccount?.datasetKind ?? "demo",
        recommendationId: recommendation.id,
        title: generated.title,
        format: recommendation.format,
        topic: recommendation.topic,
        goal: recommendation.goal,
        timeBudgetMinutes: selectedTimeBudget,
        language: recommendation.language,
        tone: chosenTone,
        generatorMode: generated.generatorMode,
        hook: generated.hook,
        outlineSteps: generated.outlineSteps,
        caption: generated.caption,
        cta: generated.cta,
        hashtags: generated.hashtags,
        productionSteps: generated.productionSteps,
        notes: "",
        experimentId: null,
        createdAt: now,
        updatedAt: now,
      };

      await repository.saveDraft(draft);
      setDrafts((prev) => [draft, ...prev]);
      setActiveDraftId(draft.id);

      // Record optional session check-in locally when turning plan into draft
      if (selectedEnergy !== null) {
        await recordSessionCheckIn();
      }

      if (!settings.firstDraftSavedAt) {
        const nextSettings = { ...settings, firstDraftSavedAt: now };
        setSettings(nextSettings);
        await repository.saveSettings(nextSettings);
      }

      setActiveScreen("Draft Studio");
      if (generated.usedFallback && generated.fallbackNotice) {
        toast.info(generated.fallbackNotice);
      } else {
        toast.success("Draft created and saved locally.");
      }
      return draft;
    },
    [
      activeAccount?.datasetKind,
      activeAccountId,
      generator,
      recordSessionCheckIn,
      repository,
      selectedEnergy,
      selectedTimeBudget,
      settings,
    ],
  );

  const regenerateDraftContent = useCallback(
    async (
      draft: DraftRecord,
      nextTone: DraftTone,
      nextLanguage: OutputLanguage,
    ): Promise<DraftRecord> => {
      // Rebuild language-appropriate recommendation seed so language switches transform all text naturally
      const seededPlan = generateRecommendationPlan(activePosts, {
        accountId: draft.accountId,
        accountTimezone: activeAccount?.timezone ?? "Europe/Istanbul",
        goal: draft.goal,
        timeBudgetMinutes: draft.timeBudgetMinutes,
        energyLevel: selectedEnergy,
        topicFocus: draft.topic,
        outputLanguage: nextLanguage,
      });

      const matchingCandidate =
        [seededPlan.active, ...seededPlan.alternatives].find((c) => c.format === draft.format) ??
        seededPlan.active;

      const generated = await generator.generateDraft({
        title: matchingCandidate.title,
        format: draft.format,
        topic: draft.topic,
        goal: draft.goal,
        timeBudgetMinutes: draft.timeBudgetMinutes,
        language: nextLanguage,
        tone: nextTone,
        openingHookSeed: matchingCandidate.openingHook,
        closingCtaSeed: matchingCandidate.closingCta,
        outlineSeed: matchingCandidate.outlineSteps,
        productionSeed: matchingCandidate.productionSteps,
        voiceAnchors: settings.voiceAnchors,
      });

      const updated: DraftRecord = {
        ...draft,
        title: generated.title,
        tone: nextTone,
        language: nextLanguage,
        generatorMode: generated.generatorMode,
        hook: generated.hook,
        outlineSteps: generated.outlineSteps,
        caption: generated.caption,
        cta: generated.cta,
        hashtags: generated.hashtags,
        productionSteps: generated.productionSteps,
        updatedAt: new Date().toISOString(),
      };

      await repository.saveDraft(updated);
      setDrafts((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      return updated;
    },
    [activeAccount?.timezone, activePosts, generator, repository, selectedEnergy, settings.voiceAnchors],
  );

  const saveDraft = useCallback(
    async (draft: DraftRecord, silent = false) => {
      const now = new Date().toISOString();
      const updated = { ...draft, updatedAt: now };
      await repository.saveDraft(updated);
      setDrafts((prev) => {
        const exists = prev.some((d) => d.id === updated.id);
        return exists ? prev.map((d) => (d.id === updated.id ? updated : d)) : [updated, ...prev];
      });
      if (!settings.firstDraftSavedAt) {
        const nextSettings = { ...settings, firstDraftSavedAt: now };
        setSettings(nextSettings);
        await repository.saveSettings(nextSettings);
      }
      if (!silent) {
        toast.success("Draft saved locally.");
      }
    },
    [repository, settings],
  );

  const deleteDraft = useCallback(
    async (draftId: string) => {
      await repository.deleteDraft(draftId);
      setDrafts((prev) => {
        const remaining = prev.filter((d) => d.id !== draftId);
        if (activeDraftId === draftId) {
          const next = remaining.find((d) => d.accountId === activeAccountId);
          setActiveDraftId(next?.id ?? null);
        }
        return remaining;
      });
      toast.success("Draft deleted.");
    },
    [activeAccountId, activeDraftId, repository],
  );

  const createExperimentFromDraft = useCallback(
    async (params: {
      draft: DraftRecord;
      hypothesis: string;
      plannedWindowHours: number;
      recommendation?: ContentRecommendation | null;
    }): Promise<ExperimentRecord> => {
      const { draft, hypothesis, plannedWindowHours, recommendation } = params;
      const evidence =
        recommendation?.evidence ??
        generateRecommendationPlan(activePosts, {
          accountId: draft.accountId,
          accountTimezone: activeAccount?.timezone ?? "Europe/Istanbul",
          goal: draft.goal,
          timeBudgetMinutes: draft.timeBudgetMinutes,
          energyLevel: null,
          topicFocus: draft.topic,
          outputLanguage: draft.language,
        }).active.evidence;

      const snapshot = createBaselineSnapshot({
        evidence,
        format: draft.format,
        topic: draft.topic,
        measurementWindowHours: plannedWindowHours,
      });

      const now = new Date().toISOString();
      const experiment: ExperimentRecord = {
        id: makeId("exp"),
        accountId: draft.accountId,
        datasetKind: draft.datasetKind,
        draftId: draft.id,
        title: draft.title,
        hypothesis: hypothesis.trim(),
        goal: draft.goal,
        format: draft.format,
        topic: draft.topic,
        plannedMeasurementWindowHours: plannedWindowHours,
        baselineSnapshot: snapshot,
        status: "planned",
        outcome: null,
        createdAt: now,
        updatedAt: now,
      };

      const linkedDraft: DraftRecord = {
        ...draft,
        experimentId: experiment.id,
        updatedAt: now,
      };

      await repository.saveExperiment(experiment);
      await repository.saveDraft(linkedDraft);

      setExperiments((prev) => [experiment, ...prev]);
      setDrafts((prev) => prev.map((d) => (d.id === linkedDraft.id ? linkedDraft : d)));
      toast.success("Experiment created with frozen baseline reference.");
      return experiment;
    },
    [activeAccount?.timezone, activePosts, repository],
  );

  const logManualExperimentResult = useCallback(
    async (experimentId: string, input: ManualOutcomeInput) => {
      const exp = experiments.find((e) => e.id === experimentId);
      if (!exp) return { ok: false, error: "Experiment not found." };
      const { updatedExperiment, error } = recordManualExperimentOutcome(exp, input);
      if (error) return { ok: false, error };

      await repository.saveExperiment(updatedExperiment);
      setExperiments((prev) => prev.map((e) => (e.id === experimentId ? updatedExperiment : e)));
      toast.success("Experiment outcome recorded against frozen reference.");
      return { ok: true, error: null };
    },
    [experiments, repository],
  );

  const logMatchedPostExperimentResult = useCallback(
    async (experimentId: string, post: PostRecord, notes = "") => {
      const exp = experiments.find((e) => e.id === experimentId);
      if (!exp) return { ok: false, error: "Experiment not found." };
      const { updatedExperiment, error } = recordMatchedPostOutcome(exp, post, notes);
      if (error) return { ok: false, error };

      await repository.saveExperiment(updatedExperiment);
      setExperiments((prev) => prev.map((e) => (e.id === experimentId ? updatedExperiment : e)));
      toast.success("Published post matched to experiment outcome.");
      return { ok: true, error: null };
    },
    [experiments, repository],
  );

  const deleteExperiment = useCallback(
    async (experimentId: string) => {
      await repository.deleteExperiment(experimentId);
      setExperiments((prev) => prev.filter((e) => e.id !== experimentId));
      toast.success("Experiment removed.");
    },
    [repository],
  );

  const clearOptionalCheckIns = useCallback(async () => {
    await repository.clearCheckIns(activeAccountId);
    setCheckIns((prev) => prev.filter((c) => c.accountId !== activeAccountId));
    setSelectedEnergy(null);
    toast.success("Optional energy & session check-ins deleted from this device.");
  }, [activeAccountId, repository]);

  const updateSettings = useCallback(
    async (partial: Partial<WorkspaceSettings>) => {
      const next = { ...settings, ...partial };
      setSettings(next);
      if (partial.defaultLanguage) setOutputLanguageState(partial.defaultLanguage);
      await repository.saveSettings(next);
      toast.success("Settings saved locally.");
    },
    [repository, settings],
  );

  const clearAllUserData = useCallback(async () => {
    const snapshot = await repository.clearAllUserData();
    setAccounts(snapshot.accounts);
    setPosts(snapshot.posts);
    setDrafts(snapshot.drafts);
    setExperiments(snapshot.experiments);
    setCheckIns(snapshot.checkIns);
    setSettings(snapshot.settings);
    setActiveDraftId(null);
    setSelectedTopic(null);
    setSelectedEnergy(null);
    setRejectedOptionIds([]);
    setRejectionReasons([]);
    toast.success("All local user data cleared. Demo workspace restored.");
  }, [repository]);

  const resetDemoWorkspace = useCallback(async () => {
    const snapshot = await repository.resetDemoWorkspace();
    setAccounts(snapshot.accounts);
    setPosts(snapshot.posts);
    setDrafts(snapshot.drafts);
    setExperiments(snapshot.experiments);
    setCheckIns(snapshot.checkIns);
    toast.success("Demo account sample data reset.");
  }, [repository]);

  const createBackup = useCallback(async () => {
    const snapshot = await repository.loadWorkspace();
    // A failed read falls back to demo data in memory, which must not be saved as the user's backup.
    if (snapshot.storageBackend !== storageBackend) {
      throw new Error("Could not read the saved workspace.");
    }
    return serializeBackup(snapshot);
  }, [repository, storageBackend]);

  const restoreBackup = useCallback(
    async (data: WorkspaceData) => {
      const snapshot = await repository.replaceWorkspace(data);
      const newestDraft = snapshot.drafts
        .filter((d) => d.accountId === snapshot.settings.activeAccountId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
      setAccounts(snapshot.accounts);
      setPosts(snapshot.posts);
      setDrafts(snapshot.drafts);
      setExperiments(snapshot.experiments);
      setCheckIns(snapshot.checkIns);
      setSettings(snapshot.settings);
      setStorageBackend(snapshot.storageBackend);
      setOutputLanguageState(snapshot.settings.defaultLanguage);
      setActiveDraftId(newestDraft?.id ?? null);
      setSelectedTopic(null);
      setSelectedEnergy(null);
      setRejectedOptionIds([]);
      setRejectionReasons([]);
      toast.success("Backup restored.");
    },
    [repository],
  );

  const value: WorkspaceContextValue = {
    loading,
    storageBackend,
    accounts,
    activeAccount,
    posts,
    activePosts,
    drafts,
    activeDrafts,
    experiments,
    activeExperiments,
    checkIns,
    activeCheckIns,
    settings,
    availableTopics,
    activeScreen,
    setActiveScreen,
    selectedGoal,
    setSelectedGoal,
    selectedTimeBudget,
    setSelectedTimeBudget,
    selectedEnergy,
    setSelectedEnergy,
    selectedTopic,
    setSelectedTopic,
    outputLanguage,
    setOutputLanguage,
    activeDraftId,
    setActiveDraftId,
    recommendationPlan,
    performanceTrend,
    rejectedOptionIds,
    rejectCurrentRecommendation,
    resetRejectedRecommendations,
    switchActiveAccount,
    updateAccountTimezone,
    importPostsAndAccounts,
    addManualPost,
    updatePost,
    deletePost,
    createDraftFromRecommendation,
    regenerateDraftContent,
    saveDraft,
    deleteDraft,
    createExperimentFromDraft,
    logManualExperimentResult,
    logMatchedPostExperimentResult,
    deleteExperiment,
    recordSessionCheckIn,
    clearOptionalCheckIns,
    updateSettings,
    clearAllUserData,
    resetDemoWorkspace,
    createBackup,
    restoreBackup,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used within WorkspaceProvider.");
  return ctx;
}
