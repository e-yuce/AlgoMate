import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "@/app/App";
import { AccountRecord } from "@/domain/types";
import { DEFAULT_SETTINGS } from "@/storage/demoSeed";
import { IndexedDbRepository } from "@/storage/indexedDbRepository";

const ACCOUNT: AccountRecord = {
  id: "my.creator",
  handle: "@my.creator",
  displayName: "my.creator",
  datasetKind: "user",
  timezone: "Asia/Tokyo",
  createdAt: "2026-06-01T10:00:00.000Z",
};

async function clearIndexedDb() {
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase("algomate_v2_db");
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

function fillField(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

async function openQuickLog(repo: IndexedDbRepository) {
  render(<App repository={repo} />);
  await waitFor(() => {
    expect(screen.getByText(/Today's Content Plan/i)).toBeInTheDocument();
  });
  fireEvent.click(screen.getByRole("button", { name: /Import CSV/i }));
  const tab = await screen.findByRole("tab", { name: /Quick-Log/i });
  fireEvent.mouseDown(tab, { button: 0 });
  await screen.findByLabelText(/Post ID \(optional\)/i);
}

describe("60s Quick-Log", () => {
  beforeEach(async () => {
    await clearIndexedDb();
  });

  it("uses the account timezone for the default and saved publish time", async () => {
    const repo = new IndexedDbRepository();
    await repo.loadWorkspace();
    await repo.upsertAccounts([ACCOUNT]);
    await openQuickLog(repo);

    const input = screen.getByLabelText(/Published At/i) as HTMLInputElement;
    expect(screen.getByText("Account time zone: Asia/Tokyo")).toBeInTheDocument();
    const defaultTime = new Date(`${input.value}:00+09:00`).getTime();
    expect(Math.abs(Date.now() - defaultTime)).toBeLessThan(2 * 60_000);

    fillField(/Published At/i, "2026-05-12T20:00");
    fillField(/Post ID \(optional\)/i, "T1");
    fillField(/Reach \*/i, "1000");
    fireEvent.click(screen.getByRole("button", { name: /Add Post Locally/i }));
    await waitFor(() => {
      expect(screen.getByLabelText(/Post ID \(optional\)/i)).toHaveValue("");
    });

    const saved = (await repo.loadWorkspace()).posts.find((p) => p.externalPostId === "T1");
    expect(saved).toMatchObject({
      publishedAt: "2026-05-12T20:00:00+09:00",
      hasExplicitTimezone: true,
    });
  });

  it("refuses a repeated post ID and keeps the account timezone", async () => {
    const repo = new IndexedDbRepository();
    await repo.loadWorkspace();
    await repo.upsertAccounts([ACCOUNT]);
    await repo.saveSettings({ ...DEFAULT_SETTINGS });
    await openQuickLog(repo);

    fillField(/Post ID \(optional\)/i, "Q1");
    fillField(/Post Title/i, "Sınav planı");
    fillField(/Reach \*/i, "1000");
    fillField(/^Saves$/i, "50");
    fireEvent.click(screen.getByRole("button", { name: /Add Post Locally/i }));
    await waitFor(() => {
      expect(screen.getByLabelText(/Post ID \(optional\)/i)).toHaveValue("");
    });

    fillField(/Post ID \(optional\)/i, "q1");
    fillField(/Post Title/i, "Başka gönderi");
    fillField(/Reach \*/i, "2000");
    fireEvent.click(screen.getByRole("button", { name: /Add Post Locally/i }));
    expect(await screen.findByText(/already exists for this account/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Post Title/i)).toHaveValue("Başka gönderi");

    const saved = await repo.loadWorkspace();
    const userPosts = saved.posts.filter((p) => p.accountId === ACCOUNT.id);
    expect(userPosts).toHaveLength(1);
    expect(userPosts[0]).toMatchObject({ title: "Sınav planı", reach: 1000, saves: 50 });
    expect(saved.accounts.find((a) => a.id === ACCOUNT.id)?.timezone).toBe("Asia/Tokyo");
  });
});
