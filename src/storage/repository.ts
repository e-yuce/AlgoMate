import {
  AccountRecord,
  DraftRecord,
  ExperimentRecord,
  PostRecord,
  SessionCheckIn,
  WorkspaceSettings,
} from "@/domain/types";

export interface WorkspaceSnapshot {
  accounts: AccountRecord[];
  posts: PostRecord[];
  drafts: DraftRecord[];
  experiments: ExperimentRecord[];
  checkIns: SessionCheckIn[];
  settings: WorkspaceSettings;
  storageBackend: "indexeddb" | "memory";
}

export type WorkspaceData = Omit<WorkspaceSnapshot, "storageBackend">;

export interface AlgoMateRepository {
  loadWorkspace(): Promise<WorkspaceSnapshot>;
  upsertAccounts(accounts: AccountRecord[]): Promise<void>;
  upsertPosts(posts: PostRecord[]): Promise<void>;
  deletePost(postId: string): Promise<void>;
  saveDraft(draft: DraftRecord): Promise<void>;
  deleteDraft(draftId: string): Promise<void>;
  saveExperiment(experiment: ExperimentRecord): Promise<void>;
  deleteExperiment(experimentId: string): Promise<void>;
  saveCheckIn(checkIn: SessionCheckIn): Promise<void>;
  clearCheckIns(accountId?: string): Promise<void>;
  saveSettings(settings: WorkspaceSettings): Promise<void>;
  clearAllUserData(): Promise<WorkspaceSnapshot>;
  resetDemoWorkspace(): Promise<WorkspaceSnapshot>;
  /** Replaces all stored data. If it fails, the existing data must stay unchanged. */
  replaceWorkspace(data: WorkspaceData): Promise<WorkspaceSnapshot>;
}
