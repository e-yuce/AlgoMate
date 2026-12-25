import React, { useEffect, useState } from "react";
import {
  Clock,
  Globe,
  HardDrive,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/app/components/ui/select";
import { DraftTone, OutputLanguage } from "@/domain/types";
import { BackupControls } from "@/features/settings/BackupControls";
import { useWorkspace } from "@/features/workspace/WorkspaceContext";

const COMMON_TIMEZONES = [
  "Europe/Istanbul",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Los_Angeles",
  "Asia/Dubai",
  "Asia/Tokyo",
  "UTC",
];

export function SettingsPage() {
  const {
    activeAccount,
    activeCheckIns,
    storageBackend,
    settings,
    updateAccountTimezone,
    updateSettings,
    clearOptionalCheckIns,
    resetDemoWorkspace,
    clearAllUserData,
  } = useWorkspace();

  const [voiceInput, setVoiceInput] = useState(settings.voiceAnchors.join("\n"));
  const [windowInput, setWindowInput] = useState(String(settings.defaultMeasurementWindowHours));
  const [confirmClear, setConfirmClear] = useState(false);

  // Restoring or clearing data changes settings while this page is open.
  useEffect(() => {
    setVoiceInput(settings.voiceAnchors.join("\n"));
  }, [settings.voiceAnchors]);
  useEffect(() => {
    setWindowInput(String(settings.defaultMeasurementWindowHours));
  }, [settings.defaultMeasurementWindowHours]);

  const handleSavePreferences = async () => {
    const anchors = voiceInput
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 3);
    const parsedWindow = Number(windowInput);
    await updateSettings({
      voiceAnchors: anchors,
      defaultMeasurementWindowHours:
        Number.isFinite(parsedWindow) && parsedWindow > 0 ? Math.round(parsedWindow) : 48,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Settings &amp; Local Privacy
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure account timezone, output language, voice notes, and manage all data stored on
          this device.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Account & Planning Defaults */}
        <Card className="border-slate-200 bg-white shadow-xs">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-slate-900">
              <Globe className="size-4 text-indigo-600" />
              Account &amp; Planning Defaults
            </CardTitle>
            <CardDescription className="text-xs">
              Timezone directly governs circular posting-time window calculations.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {activeAccount && (
              <div>
                <label
                  htmlFor="settings-timezone"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Active Account Timezone ({activeAccount.handle})
                </label>
                <Select
                  value={activeAccount.timezone}
                  onValueChange={(tz) => void updateAccountTimezone(activeAccount.id, tz)}
                >
                  <SelectTrigger id="settings-timezone">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {COMMON_TIMEZONES.map((tz) => (
                      <SelectItem key={tz} value={tz}>
                        {tz}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="settings-language"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Default Draft Language
                </label>
                <Select
                  value={settings.defaultLanguage}
                  onValueChange={(lang) =>
                    void updateSettings({ defaultLanguage: lang as OutputLanguage })
                  }
                >
                  <SelectTrigger id="settings-language">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="en">English</SelectItem>
                    <SelectItem value="tr">Türkçe</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label
                  htmlFor="settings-tone"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Default Draft Tone
                </label>
                <Select
                  value={settings.defaultTone}
                  onValueChange={(tone) =>
                    void updateSettings({ defaultTone: tone as DraftTone })
                  }
                >
                  <SelectTrigger id="settings-tone">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="friendly">Friendly</SelectItem>
                    <SelectItem value="educational">Educational</SelectItem>
                    <SelectItem value="direct">Direct</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <label
                htmlFor="settings-window"
                className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-slate-700"
              >
                <Clock className="size-3.5 text-slate-400" />
                Default Experiment Measurement Window (hours)
              </label>
              <Input
                id="settings-window"
                type="number"
                min={1}
                value={windowInput}
                onChange={(e) => setWindowInput(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="settings-voice"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Optional Voice Anchors (up to 3 short style cues, one per line)
              </label>
              <textarea
                id="settings-voice"
                rows={3}
                value={voiceInput}
                onChange={(e) => setVoiceInput(e.target.value)}
                placeholder="e.g. Keep sentences short and calm; avoid clickbait hype."
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <Button
              size="sm"
              className="bg-indigo-600 text-white hover:bg-indigo-700"
              onClick={() => void handleSavePreferences()}
            >
              Save Preferences
            </Button>
          </CardContent>
        </Card>

        {/* Local Storage, Privacy & Data Deletion */}
        <Card className="border-slate-200 bg-white shadow-xs">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-slate-900">
              <ShieldCheck className="size-4 text-emerald-600" />
              Storage Scope &amp; Privacy Controls
            </CardTitle>
            <CardDescription className="text-xs">
              Your posts, drafts, experiments, and optional energy check-ins stay on this device.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
              <div className="mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-semibold text-slate-800">
                  <HardDrive className="size-3.5 text-indigo-600" />
                  Storage Engine
                </span>
                <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700">
                  {storageBackend === "indexeddb" ? "Browser IndexedDB" : "Session Memory Fallback"}
                </Badge>
              </div>
              <p className="leading-relaxed">
                No backend database login is required in v2.0 local mode. Optional energy check-ins
                are never sent to third-party services and can be deleted below at any time.
              </p>
            </div>

            <BackupControls />

            {/* Delete Optional Energy Check-ins */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5">
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  Optional Energy Check-Ins ({activeCheckIns.length} saved locally)
                </p>
                <p className="text-[11px] text-slate-500">
                  Skip or delete anytime — never inferred from post performance.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={activeCheckIns.length === 0}
                onClick={() => void clearOptionalCheckIns()}
              >
                Delete Check-Ins
              </Button>
            </div>

            {/* Reset Demo Data */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5">
              <div>
                <p className="text-xs font-semibold text-slate-900">Reset Demo Account</p>
                <p className="text-[11px] text-slate-500">
                  Restores @ege.creator sample posts without deleting your own imported accounts.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => void resetDemoWorkspace()}
              >
                <RotateCcw className="size-3.5" />
                Reset Demo
              </Button>
            </div>

            {/* Delete All Local User Data */}
            <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-rose-900">
                    Clear All Local Workspace Data
                  </p>
                  <p className="text-[11px] text-rose-700">
                    Permanently erases imported accounts, posts, drafts, experiments, and check-ins
                    from IndexedDB on this browser.
                  </p>
                </div>
                {!confirmClear ? (
                  <Button
                    variant="destructive"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => setConfirmClear(true)}
                  >
                    <Trash2 className="size-3.5" />
                    Clear Local Data
                  </Button>
                ) : (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmClear(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={async () => {
                        await clearAllUserData();
                        setConfirmClear(false);
                      }}
                    >
                      Confirm Erase
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Explicit Unconnected Integrations Status */}
      <Card className="border-slate-200 bg-white shadow-xs">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-slate-900">
            <Lock className="size-4 text-slate-500" />
            Integrations &amp; Upcoming Capabilities (Explicitly Unconnected in Local v2.0)
          </CardTitle>
          <CardDescription className="text-xs">
            AlgoMate never pretends mock features are live. CSV import and offline Template Mode
            work right now without external credentials.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900">
                Official Instagram Graph API Sync
              </span>
              <Badge variant="outline" className="border-slate-300 text-slate-600">
                Not Connected Yet
              </Badge>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Planned for the multi-user server phase with OAuth and Meta App Review for eligible
              Professional (Creator/Business) accounts. CSV import will remain permanently supported.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <Sparkles className="size-3.5 text-indigo-500" />
                Server-Proxied AI Draft Gateway
              </span>
              <Badge variant="outline" className="border-indigo-200 bg-indigo-50 text-indigo-700">
                Template Mode Active
              </Badge>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Draft Studio uses a swappable generator interface (<code>DraftGeneratorPort</code>).
              When a server-side gateway is later attached, keys stay strictly on the server with
              automatic fallback to Template Mode so drafts are never lost.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
