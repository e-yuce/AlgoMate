import React, { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/app/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/app/components/ui/dialog";
import { downloadFile } from "@/features/shared/downloadFile";
import { useWorkspace } from "@/features/workspace/WorkspaceContext";
import { ParsedBackup, parseBackup } from "@/storage/backup";

export function BackupControls() {
  const {
    accounts,
    posts,
    drafts,
    experiments,
    checkIns,
    storageBackend,
    createBackup,
    restoreBackup,
  } = useWorkspace();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pending, setPending] = useState<ParsedBackup | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  const handleDownload = async () => {
    try {
      const content = await createBackup();
      const date = new Date().toLocaleDateString("sv-SE");
      downloadFile(`algomate-backup-${date}.json`, content, "application/json");
      toast.success("Backup file created.");
    } catch {
      toast.error("Could not create the backup. Reload the page and try again.");
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setFileError(null);
    try {
      const result = parseBackup(await file.text());
      if (result.ok) setPending(result.backup);
      else setFileError(result.error);
    } catch {
      setFileError("Could not read this file.");
    } finally {
      input.value = "";
    }
  };

  const handleRestore = async () => {
    if (!pending) return;
    setRestoring(true);
    try {
      await restoreBackup(pending.data);
      setPending(null);
    } catch {
      toast.error("Could not restore the backup. Your current data was not changed.");
    } finally {
      setRestoring(false);
    }
  };

  const rows = pending
    ? [
        { label: "Accounts", current: accounts.length, backup: pending.data.accounts.length },
        { label: "Posts", current: posts.length, backup: pending.data.posts.length },
        { label: "Drafts", current: drafts.length, backup: pending.data.drafts.length },
        {
          label: "Experiments",
          current: experiments.length,
          backup: pending.data.experiments.length,
        },
        { label: "Check-ins", current: checkIns.length, backup: pending.data.checkIns.length },
      ]
    : [];

  return (
    <div className="rounded-xl border border-slate-200 p-3.5">
      <p className="text-xs font-semibold text-slate-900">Backup &amp; Restore</p>
      <p className="text-[11px] text-slate-500">
        Save all accounts, posts, drafts, experiments, check-ins, and settings to one file. The file
        is not encrypted, so keep it somewhere private.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => void handleDownload()}
        >
          <Download className="size-3.5" />
          Download Backup
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="size-3.5" />
          Restore from Backup
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          aria-label="Backup file"
          className="hidden"
          onChange={(e) => void handleFileChange(e)}
        />
      </div>
      {fileError && (
        <p role="alert" className="mt-2 text-xs text-rose-700">
          {fileError} Your current data was not changed.
        </p>
      )}

      <Dialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open && !restoring) setPending(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Restore this backup?</DialogTitle>
            <DialogDescription>
              {pending && `Created ${new Date(pending.createdAt).toLocaleString("en-US")}. `}
              This replaces everything AlgoMate has stored in this browser and cannot be undone. To
              keep your current data, cancel and download a backup first.
            </DialogDescription>
          </DialogHeader>
          <table className="w-full text-left text-sm text-slate-700">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-1.5 font-medium">Data</th>
                <th className="py-1.5 text-right font-medium">Now</th>
                <th className="py-1.5 text-right font-medium">In backup</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className="border-b border-slate-100">
                  <th scope="row" className="py-1.5 font-normal">
                    {row.label}
                  </th>
                  <td className="py-1.5 text-right">{row.current}</td>
                  <td className="py-1.5 text-right font-semibold">{row.backup}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {storageBackend === "memory" && (
            <p className="text-xs text-amber-700">
              This browser is not saving data, so the restored data will be lost when you close or
              reload the page.
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={restoring} onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={restoring}
              onClick={() => void handleRestore()}
            >
              Replace My Data
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
