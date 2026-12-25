import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "@/app/App";
import { AccountRecord, PostRecord } from "@/domain/types";
import { DEFAULT_SETTINGS, DEMO_POSTS } from "@/storage/demoSeed";
import { IndexedDbRepository } from "@/storage/indexedDbRepository";

const ACCOUNT: AccountRecord = {
  id: "my.creator",
  handle: "@my.creator",
  displayName: "my.creator",
  datasetKind: "user",
  timezone: "Europe/Istanbul",
  createdAt: "2026-06-01T10:00:00.000Z",
};

const POST: PostRecord = {
  ...DEMO_POSTS[0],
  id: "my.creator::Q1",
  accountId: ACCOUNT.id,
  externalPostId: "Q1",
  datasetKind: "user",
  title: "Sınav planı",
  caption: "Kaydet ve dön.",
  reach: 1000,
  saves: 50,
  comments: 5,
  shares: null,
  likes: 77,
  tags: ["sinav"],
  source: "csv",
};

async function clearIndexedDb() {
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase("algomate_v2_db");
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

async function openLibrary() {
  const repo = new IndexedDbRepository();
  await repo.loadWorkspace();
  await repo.upsertAccounts([ACCOUNT]);
  await repo.upsertPosts([POST]);
  await repo.saveSettings({ ...DEFAULT_SETTINGS, activeAccountId: ACCOUNT.id });
  render(<App repository={repo} />);
  await waitFor(() => {
    expect(screen.getByText(/Today's Content Plan/i)).toBeInTheDocument();
  });
  fireEvent.click(screen.getByRole("button", { name: /Import CSV/i }));
  fireEvent.mouseDown(await screen.findByRole("tab", { name: /Post Library/i }), { button: 0 });
  await screen.findByText(POST.title);
  return repo;
}

const savedPosts = async (repo: IndexedDbRepository) =>
  (await repo.loadWorkspace()).posts.filter((p) => p.accountId === ACCOUNT.id);

describe("Editing posts in the library", () => {
  beforeEach(async () => {
    await clearIndexedDb();
  });

  it("saves changed fields and leaves everything else untouched", async () => {
    const repo = await openLibrary();
    fireEvent.click(screen.getByRole("button", { name: "Edit post Sınav planı" }));
    const dialog = await screen.findByRole("dialog");

    fireEvent.change(within(dialog).getByLabelText("Reach"), { target: { value: "2000" } });
    fireEvent.change(within(dialog).getByLabelText("Comments"), { target: { value: "" } });
    fireEvent.change(within(dialog).getByLabelText("Shares"), { target: { value: "0" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save Changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    expect(await savedPosts(repo)).toEqual([{ ...POST, reach: 2000, comments: null, shares: 0 }]);
    expect(screen.getByText("2.5%")).toBeInTheDocument();
  });

  it("saves a new publish time with the account's UTC offset", async () => {
    const repo = await openLibrary();
    fireEvent.click(screen.getByRole("button", { name: "Edit post Sınav planı" }));
    const dialog = await screen.findByRole("dialog");
    const input = within(dialog).getByLabelText(/Published At/i);
    expect(input).toHaveValue(POST.publishedAt.slice(0, 16));

    fireEvent.change(input, { target: { value: "2026-05-12T09:30" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save Changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    expect(await savedPosts(repo)).toEqual([{ ...POST, publishedAt: "2026-05-12T09:30:00+03:00" }]);
  });

  it("requires a publish time and discards changes on cancel", async () => {
    const repo = await openLibrary();
    fireEvent.click(screen.getByRole("button", { name: "Edit post Sınav planı" }));
    const dialog = await screen.findByRole("dialog");

    fireEvent.change(within(dialog).getByLabelText(/Published At/i), {
      target: { value: "" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save Changes" }));
    expect(within(dialog).getByLabelText(/Published At/i)).toBeInvalid();
    expect(await savedPosts(repo)).toEqual([POST]);

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await savedPosts(repo)).toEqual([POST]);
  });

  it("restores a deleted post with Undo", async () => {
    const repo = await openLibrary();
    fireEvent.click(screen.getByRole("button", { name: "Delete post Sınav planı" }));
    const undo = await screen.findByRole("button", { name: "Undo" });
    expect(await savedPosts(repo)).toEqual([]);

    fireEvent.click(undo);
    expect(
      await screen.findByRole("button", { name: "Edit post Sınav planı" }),
    ).toBeInTheDocument();
    expect(await savedPosts(repo)).toEqual([POST]);
  });
});
