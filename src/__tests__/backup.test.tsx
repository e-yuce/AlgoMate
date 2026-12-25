import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "@/app/App";
import { AccountRecord, DraftRecord, PostRecord, SessionCheckIn } from "@/domain/types";
import { parseBackup, serializeBackup } from "@/storage/backup";
import { DEFAULT_SETTINGS, DEMO_EXPERIMENTS, DEMO_POSTS } from "@/storage/demoSeed";
import { IndexedDbRepository } from "@/storage/indexedDbRepository";
import { WorkspaceData } from "@/storage/repository";

const CREATED_AT = "2026-06-01T10:00:00.000Z";

const ACCOUNT: AccountRecord = {
  id: "sinav.kocu",
  handle: "@sinav.kocu",
  displayName: "sinav.kocu",
  datasetKind: "user",
  timezone: "Europe/Istanbul",
  createdAt: CREATED_AT,
};

const POST: PostRecord = {
  ...DEMO_POSTS[0],
  id: "sinav.kocu::TR-1",
  accountId: ACCOUNT.id,
  externalPostId: "TR-1",
  datasetKind: "user",
  title: "Sınav haftası planı",
  shares: null,
  source: "csv",
};

const DRAFT: DraftRecord = {
  id: "draft_1",
  accountId: ACCOUNT.id,
  datasetKind: "user",
  recommendationId: null,
  title: "Özet kontrol listesi",
  format: "Carousel",
  topic: "Study Productivity",
  goal: "saves",
  timeBudgetMinutes: 30,
  language: "tr",
  tone: "direct",
  generatorMode: "template",
  hook: "Sınavdan önce",
  outlineSteps: [{ stepNumber: 1, label: "Kapak", purpose: "Dikkat çek", minutes: 5 }],
  caption: "Kaydet ve dön.",
  cta: "Kaydet",
  hashtags: ["#sinav"],
  productionSteps: [{ label: "Tasarla", minutes: 20, done: true }],
  notes: "Kendi masamdan örnek ekle.",
  experimentId: null,
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
};

const CHECK_IN: SessionCheckIn = {
  id: "checkin_1",
  accountId: ACCOUNT.id,
  goal: "saves",
  timeBudgetMinutes: 30,
  energyLevel: "low",
  topicFocus: null,
  outputLanguage: "tr",
  createdAt: CREATED_AT,
};

async function clearIndexedDb() {
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase("algomate_v2_db");
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

async function seedUserData(repo: IndexedDbRepository) {
  await repo.loadWorkspace();
  await repo.upsertAccounts([ACCOUNT]);
  await repo.upsertPosts([POST]);
  await repo.saveDraft(DRAFT);
  await repo.saveExperiment({
    ...DEMO_EXPERIMENTS[0],
    id: "exp_1",
    accountId: ACCOUNT.id,
    datasetKind: "user",
    status: "planned",
    outcome: null,
  });
  await repo.saveCheckIn(CHECK_IN);
  await repo.saveSettings({
    ...DEFAULT_SETTINGS,
    activeAccountId: ACCOUNT.id,
    defaultLanguage: "tr",
    voiceAnchors: ["Kısa cümleler kur"],
  });
  return repo.loadWorkspace();
}

function backupFile(content: string): File {
  const file = new File([content], "backup.json", { type: "application/json" });
  Object.defineProperty(file, "text", { value: async () => content });
  return file;
}

beforeEach(async () => {
  await clearIndexedDb();
});

describe("Backup file and storage", () => {
  it("restores every record and setting after local data is cleared", async () => {
    const repo = new IndexedDbRepository();
    const before = await seedUserData(repo);
    const text = serializeBackup(before);

    const cleared = await repo.clearAllUserData();
    expect(cleared.accounts.some((a) => a.id === ACCOUNT.id)).toBe(false);

    const result = parseBackup(text);
    if (!result.ok) throw new Error(result.error);
    await repo.replaceWorkspace(result.backup.data);

    expect(await new IndexedDbRepository().loadWorkspace()).toEqual(before);
  });

  it("keeps existing data when a restore fails partway through", async () => {
    const repo = new IndexedDbRepository();
    const before = await seedUserData(repo);
    const broken = {
      ...before,
      drafts: [{ ...DRAFT, id: undefined }],
    } as unknown as WorkspaceData;

    await expect(repo.replaceWorkspace(broken)).rejects.toThrow();
    expect(await repo.loadWorkspace()).toEqual(before);
  });

  it("rejects damaged, foreign, newer and inconsistent files", async () => {
    const valid = serializeBackup(await seedUserData(new IndexedDbRepository()));
    const errorFor = (change: (file: any) => void) => {
      const file = JSON.parse(valid);
      change(file);
      const result = parseBackup(JSON.stringify(file));
      return result.ok ? null : result.error;
    };

    expect(errorFor(() => {})).toBeNull();
    expect(parseBackup(valid.slice(0, -20))).toMatchObject({ ok: false });
    expect(parseBackup("null")).toMatchObject({ ok: false });
    expect(errorFor((f) => (f.format = "other"))).toMatch(/not an AlgoMate backup/i);
    expect(errorFor((f) => (f.version = 2))).toMatch(/newer version/i);
    expect(errorFor((f) => delete f.data.drafts)).toMatch(/missing its "drafts"/i);
    expect(errorFor((f) => (f.data.posts[0].reach = -1))).toMatch(/invalid reach/i);
    expect(errorFor((f) => (f.data.posts[0].publishedAt = "yesterday"))).toMatch(/publishedAt/);
    expect(errorFor((f) => (f.data.posts[0].accountId = "ghost"))).toMatch(/not in the backup/i);
    expect(errorFor((f) => f.data.posts.push(f.data.posts[0]))).toMatch(/same id twice/i);
    expect(errorFor((f) => (f.data.experiments[0].baselineSnapshot = {}))).toMatch(
      /baselineSnapshot/,
    );
    expect(errorFor((f) => (f.data.settings.defaultTone = "loud"))).toMatch(/defaultTone/);
  });
});

describe("Backup controls in Settings", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function openSettings() {
    render(<App repository={new IndexedDbRepository()} />);
    await waitFor(() => {
      expect(screen.getByText(/Today's Content Plan/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /^Settings/i }));
    return screen.findByLabelText("Backup file");
  }

  it("downloads a backup that can be read back", async () => {
    const before = await seedUserData(new IndexedDbRepository());
    const parts: string[] = [];
    vi.stubGlobal(
      "Blob",
      class {
        constructor(content: string[]) {
          parts.push(...content);
        }
      },
    );
    URL.createObjectURL = vi.fn(() => "blob:backup");
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    await openSettings();
    fireEvent.click(screen.getByRole("button", { name: /Download Backup/i }));

    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    const { storageBackend: _backend, ...data } = before;
    const result = parseBackup(parts.join(""));
    expect(result.ok && result.backup.data).toEqual(data);
  });

  it("changes nothing until a valid file is confirmed", async () => {
    const repo = new IndexedDbRepository();
    const text = serializeBackup(await seedUserData(repo));
    const cleared = await repo.clearAllUserData();
    const input = await openSettings();

    fireEvent.change(input, { target: { files: [backupFile("{broken")] } });
    expect(await screen.findByRole("alert")).toHaveTextContent(/not valid JSON/i);

    fireEvent.change(input, { target: { files: [backupFile(text)] } });
    let dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("row", { name: "Drafts 0 1" })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await repo.loadWorkspace()).toEqual(cleared);

    fireEvent.change(input, { target: { files: [backupFile(text)] } });
    dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /Replace My Data/i }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    expect(screen.getByDisplayValue("Kısa cümleler kur")).toBeInTheDocument();
    expect((await repo.loadWorkspace()).drafts).toEqual([DRAFT]);
  });
});
