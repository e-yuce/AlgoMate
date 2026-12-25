import {
  AccountRecord,
  DraftRecord,
  ExperimentRecord,
  PostRecord,
  SessionCheckIn,
  WorkspaceSettings,
} from "@/domain/types";
import {
  DEFAULT_SETTINGS,
  DEMO_ACCOUNT,
  DEMO_ACCOUNT_ID,
  DEMO_DRAFTS,
  DEMO_EXPERIMENTS,
  DEMO_POSTS,
} from "./demoSeed";
import { AlgoMateRepository, WorkspaceData, WorkspaceSnapshot } from "./repository";

const DB_NAME = "algomate_v2_db";
const DB_VERSION = 1;

const STORES = {
  accounts: "accounts",
  posts: "posts",
  drafts: "drafts",
  experiments: "experiments",
  checkIns: "checkIns",
  meta: "meta",
} as const;

type StoreName = (typeof STORES)[keyof typeof STORES];

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available in this environment."));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.accounts)) {
        db.createObjectStore(STORES.accounts, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORES.posts)) {
        db.createObjectStore(STORES.posts, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORES.drafts)) {
        db.createObjectStore(STORES.drafts, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORES.experiments)) {
        db.createObjectStore(STORES.experiments, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORES.checkIns)) {
        db.createObjectStore(STORES.checkIns, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORES.meta)) {
        db.createObjectStore(STORES.meta, { keyPath: "key" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open IndexedDB"));
  });
}

class MemoryFallbackRepository implements AlgoMateRepository {
  private accounts: AccountRecord[] = [DEMO_ACCOUNT];
  private posts: PostRecord[] = [...DEMO_POSTS];
  private drafts: DraftRecord[] = [...DEMO_DRAFTS];
  private experiments: ExperimentRecord[] = [...DEMO_EXPERIMENTS];
  private checkIns: SessionCheckIn[] = [];
  private settings: WorkspaceSettings = {
    ...DEFAULT_SETTINGS,
    sessionStartedAt: new Date().toISOString(),
  };

  async loadWorkspace(): Promise<WorkspaceSnapshot> {
    return {
      accounts: [...this.accounts],
      posts: [...this.posts],
      drafts: [...this.drafts],
      experiments: [...this.experiments],
      checkIns: [...this.checkIns],
      settings: { ...this.settings },
      storageBackend: "memory",
    };
  }

  async upsertAccounts(records: AccountRecord[]): Promise<void> {
    for (const rec of records) {
      const idx = this.accounts.findIndex((a) => a.id === rec.id);
      if (idx >= 0) this.accounts[idx] = rec;
      else this.accounts.push(rec);
    }
  }

  async upsertPosts(records: PostRecord[]): Promise<void> {
    for (const rec of records) {
      const idx = this.posts.findIndex((p) => p.id === rec.id);
      if (idx >= 0) this.posts[idx] = rec;
      else this.posts.push(rec);
    }
  }

  async deletePost(postId: string): Promise<void> {
    this.posts = this.posts.filter((p) => p.id !== postId);
  }

  async saveDraft(draft: DraftRecord): Promise<void> {
    const idx = this.drafts.findIndex((d) => d.id === draft.id);
    if (idx >= 0) this.drafts[idx] = draft;
    else this.drafts.push(draft);
  }

  async deleteDraft(draftId: string): Promise<void> {
    this.drafts = this.drafts.filter((d) => d.id !== draftId);
  }

  async saveExperiment(experiment: ExperimentRecord): Promise<void> {
    const idx = this.experiments.findIndex((e) => e.id === experiment.id);
    if (idx >= 0) this.experiments[idx] = experiment;
    else this.experiments.push(experiment);
  }

  async deleteExperiment(experimentId: string): Promise<void> {
    this.experiments = this.experiments.filter((e) => e.id !== experimentId);
  }

  async saveCheckIn(checkIn: SessionCheckIn): Promise<void> {
    const idx = this.checkIns.findIndex((c) => c.id === checkIn.id);
    if (idx >= 0) this.checkIns[idx] = checkIn;
    else this.checkIns.push(checkIn);
  }

  async clearCheckIns(accountId?: string): Promise<void> {
    this.checkIns = accountId
      ? this.checkIns.filter((c) => c.accountId !== accountId)
      : [];
  }

  async saveSettings(settings: WorkspaceSettings): Promise<void> {
    this.settings = { ...settings };
  }

  async clearAllUserData(): Promise<WorkspaceSnapshot> {
    this.accounts = [DEMO_ACCOUNT];
    this.posts = [...DEMO_POSTS];
    this.drafts = [];
    this.experiments = [...DEMO_EXPERIMENTS];
    this.checkIns = [];
    this.settings = {
      ...DEFAULT_SETTINGS,
      activeAccountId: DEMO_ACCOUNT_ID,
      sessionStartedAt: new Date().toISOString(),
    };
    return this.loadWorkspace();
  }

  async resetDemoWorkspace(): Promise<WorkspaceSnapshot> {
    this.accounts = [DEMO_ACCOUNT, ...this.accounts.filter((a) => a.datasetKind === "user")];
    this.posts = [...DEMO_POSTS, ...this.posts.filter((p) => p.datasetKind === "user")];
    this.drafts = this.drafts.filter((d) => d.datasetKind === "user");
    this.experiments = [...DEMO_EXPERIMENTS, ...this.experiments.filter((e) => e.datasetKind === "user")];
    this.checkIns = this.checkIns.filter((c) => c.accountId !== DEMO_ACCOUNT_ID);
    return this.loadWorkspace();
  }

  async replaceWorkspace(data: WorkspaceData): Promise<WorkspaceSnapshot> {
    this.accounts = [...data.accounts];
    this.posts = [...data.posts];
    this.drafts = [...data.drafts];
    this.experiments = [...data.experiments];
    this.checkIns = [...data.checkIns];
    this.settings = { ...data.settings };
    return this.loadWorkspace();
  }
}

export class IndexedDbRepository implements AlgoMateRepository {
  private fallback = new MemoryFallbackRepository();
  private useFallback = false;

  private async withDb<T>(fn: (db: IDBDatabase) => Promise<T>): Promise<T> {
    const db = await openDatabase();
    try {
      return await fn(db);
    } finally {
      db.close();
    }
  }

  private async getAll<T>(db: IDBDatabase, store: StoreName): Promise<T[]> {
    const tx = db.transaction(store, "readonly");
    const req = tx.objectStore(store).getAll();
    const result = await requestToPromise(req);
    return result as T[];
  }

  private async putMany<T>(db: IDBDatabase, store: StoreName, records: T[]): Promise<void> {
    if (records.length === 0) return;
    const tx = db.transaction(store, "readwrite");
    const objectStore = tx.objectStore(store);
    for (const rec of records) {
      objectStore.put(rec);
    }
    await transactionDone(tx);
  }

  private async deleteKey(db: IDBDatabase, store: StoreName, key: string): Promise<void> {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).delete(key);
    await transactionDone(tx);
  }

  async loadWorkspace(): Promise<WorkspaceSnapshot> {
    if (this.useFallback) return this.fallback.loadWorkspace();

    try {
      return await this.withDb(async (db) => {
        const metaRows = await this.getAll<{ key: string; value: unknown }>(db, STORES.meta);
        const seededFlag = metaRows.find((m) => m.key === "demo_seeded_v2")?.value;
        const storedSettings = metaRows.find((m) => m.key === "settings")?.value as
          | WorkspaceSettings
          | undefined;

        if (!seededFlag) {
          await this.putMany(db, STORES.accounts, [DEMO_ACCOUNT]);
          await this.putMany(db, STORES.posts, DEMO_POSTS);
          await this.putMany(db, STORES.experiments, DEMO_EXPERIMENTS);
          await this.putMany(db, STORES.meta, [
            { key: "demo_seeded_v2", value: true },
            {
              key: "settings",
              value: storedSettings ?? {
                ...DEFAULT_SETTINGS,
                sessionStartedAt: new Date().toISOString(),
              },
            },
          ]);
        }

        const [accounts, posts, drafts, experiments, checkIns, refreshedMeta] = await Promise.all([
          this.getAll<AccountRecord>(db, STORES.accounts),
          this.getAll<PostRecord>(db, STORES.posts),
          this.getAll<DraftRecord>(db, STORES.drafts),
          this.getAll<ExperimentRecord>(db, STORES.experiments),
          this.getAll<SessionCheckIn>(db, STORES.checkIns),
          this.getAll<{ key: string; value: unknown }>(db, STORES.meta),
        ]);

        const settings = (refreshedMeta.find((m) => m.key === "settings")?.value as
          | WorkspaceSettings
          | undefined) ?? {
          ...DEFAULT_SETTINGS,
          sessionStartedAt: new Date().toISOString(),
        };

        // Ensure activeAccountId always points to an existing account
        const validActiveId = accounts.some((a) => a.id === settings.activeAccountId)
          ? settings.activeAccountId
          : accounts[0]?.id ?? DEMO_ACCOUNT_ID;

        return {
          accounts,
          posts,
          drafts,
          experiments,
          checkIns,
          settings: {
            ...DEFAULT_SETTINGS,
            ...settings,
            activeAccountId: validActiveId,
          },
          storageBackend: "indexeddb" as const,
        };
      });
    } catch {
      this.useFallback = true;
      return this.fallback.loadWorkspace();
    }
  }

  async upsertAccounts(accounts: AccountRecord[]): Promise<void> {
    if (this.useFallback) return this.fallback.upsertAccounts(accounts);
    await this.withDb((db) => this.putMany(db, STORES.accounts, accounts));
  }

  async upsertPosts(posts: PostRecord[]): Promise<void> {
    if (this.useFallback) return this.fallback.upsertPosts(posts);
    await this.withDb((db) => this.putMany(db, STORES.posts, posts));
  }

  async deletePost(postId: string): Promise<void> {
    if (this.useFallback) return this.fallback.deletePost(postId);
    await this.withDb((db) => this.deleteKey(db, STORES.posts, postId));
  }

  async saveDraft(draft: DraftRecord): Promise<void> {
    if (this.useFallback) return this.fallback.saveDraft(draft);
    await this.withDb((db) => this.putMany(db, STORES.drafts, [draft]));
  }

  async deleteDraft(draftId: string): Promise<void> {
    if (this.useFallback) return this.fallback.deleteDraft(draftId);
    await this.withDb((db) => this.deleteKey(db, STORES.drafts, draftId));
  }

  async saveExperiment(experiment: ExperimentRecord): Promise<void> {
    if (this.useFallback) return this.fallback.saveExperiment(experiment);
    await this.withDb((db) => this.putMany(db, STORES.experiments, [experiment]));
  }

  async deleteExperiment(experimentId: string): Promise<void> {
    if (this.useFallback) return this.fallback.deleteExperiment(experimentId);
    await this.withDb((db) => this.deleteKey(db, STORES.experiments, experimentId));
  }

  async saveCheckIn(checkIn: SessionCheckIn): Promise<void> {
    if (this.useFallback) return this.fallback.saveCheckIn(checkIn);
    await this.withDb((db) => this.putMany(db, STORES.checkIns, [checkIn]));
  }

  async clearCheckIns(accountId?: string): Promise<void> {
    if (this.useFallback) return this.fallback.clearCheckIns(accountId);
    await this.withDb(async (db) => {
      if (!accountId) {
        const tx = db.transaction(STORES.checkIns, "readwrite");
        tx.objectStore(STORES.checkIns).clear();
        await transactionDone(tx);
        return;
      }
      const all = await this.getAll<SessionCheckIn>(db, STORES.checkIns);
      const tx = db.transaction(STORES.checkIns, "readwrite");
      const store = tx.objectStore(STORES.checkIns);
      for (const item of all) {
        if (item.accountId === accountId) {
          store.delete(item.id);
        }
      }
      await transactionDone(tx);
    });
  }

  async saveSettings(settings: WorkspaceSettings): Promise<void> {
    if (this.useFallback) return this.fallback.saveSettings(settings);
    await this.withDb((db) =>
      this.putMany(db, STORES.meta, [{ key: "settings", value: settings }]),
    );
  }

  async clearAllUserData(): Promise<WorkspaceSnapshot> {
    if (this.useFallback) return this.fallback.clearAllUserData();
    await this.withDb(async (db) => {
      const storeNames: StoreName[] = [
        STORES.accounts,
        STORES.posts,
        STORES.drafts,
        STORES.experiments,
        STORES.checkIns,
        STORES.meta,
      ];
      const tx = db.transaction(storeNames, "readwrite");
      for (const name of storeNames) {
        tx.objectStore(name).clear();
      }
      await transactionDone(tx);
    });
    return this.loadWorkspace();
  }

  async resetDemoWorkspace(): Promise<WorkspaceSnapshot> {
    if (this.useFallback) return this.fallback.resetDemoWorkspace();
    await this.withDb(async (db) => {
      const [posts, drafts, experiments, checkIns] = await Promise.all([
        this.getAll<PostRecord>(db, STORES.posts),
        this.getAll<DraftRecord>(db, STORES.drafts),
        this.getAll<ExperimentRecord>(db, STORES.experiments),
        this.getAll<SessionCheckIn>(db, STORES.checkIns),
      ]);

      const tx = db.transaction(
        [STORES.accounts, STORES.posts, STORES.drafts, STORES.experiments, STORES.checkIns],
        "readwrite",
      );
      tx.objectStore(STORES.accounts).put(DEMO_ACCOUNT);

      const postStore = tx.objectStore(STORES.posts);
      for (const p of posts) {
        if (p.datasetKind === "demo") postStore.delete(p.id);
      }
      for (const p of DEMO_POSTS) postStore.put(p);

      const draftStore = tx.objectStore(STORES.drafts);
      for (const d of drafts) {
        if (d.datasetKind === "demo") draftStore.delete(d.id);
      }

      const expStore = tx.objectStore(STORES.experiments);
      for (const e of experiments) {
        if (e.datasetKind === "demo") expStore.delete(e.id);
      }
      for (const e of DEMO_EXPERIMENTS) expStore.put(e);

      const ciStore = tx.objectStore(STORES.checkIns);
      for (const c of checkIns) {
        if (c.accountId === DEMO_ACCOUNT_ID) ciStore.delete(c.id);
      }

      await transactionDone(tx);
    });
    return this.loadWorkspace();
  }

  async replaceWorkspace(data: WorkspaceData): Promise<WorkspaceSnapshot> {
    if (this.useFallback) return this.fallback.replaceWorkspace(data);
    await this.withDb(async (db) => {
      const records: Record<StoreName, unknown[]> = {
        accounts: data.accounts,
        posts: data.posts,
        drafts: data.drafts,
        experiments: data.experiments,
        checkIns: data.checkIns,
        meta: [
          { key: "demo_seeded_v2", value: true },
          { key: "settings", value: data.settings },
        ],
      };
      const storeNames = Object.values(STORES);
      const tx = db.transaction(storeNames, "readwrite");
      const done = transactionDone(tx);
      try {
        for (const name of storeNames) {
          const store = tx.objectStore(name);
          store.clear();
          for (const record of records[name]) store.put(record);
        }
      } catch (error) {
        // Without an explicit abort, the queued clear() calls would still commit.
        tx.abort();
        await done.catch(() => undefined);
        throw error;
      }
      await done;
    });
    return this.loadWorkspace();
  }
}

export const workspaceRepository = new IndexedDbRepository();
