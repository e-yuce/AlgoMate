import React from "react";
import { Toaster } from "sonner";
import { AlertCircle, BarChart3, RotateCcw } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { AppShell } from "@/features/layout/AppShell";
import { WorkspaceProvider, useWorkspace } from "@/features/workspace/WorkspaceContext";
import { TodayPlanPage } from "@/features/today/TodayPlanPage";
import { DraftStudioPage } from "@/features/drafts/DraftStudioPage";
import { ExperimentsPage } from "@/features/experiments/ExperimentsPage";
import { DataPostsPage } from "@/features/data/DataPostsPage";
import { SettingsPage } from "@/features/settings/SettingsPage";
import { AlgoMateRepository } from "@/storage/repository";

class WorkspaceErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; errorMessage: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      errorMessage: error?.message || "An unexpected error occurred in AlgoMate.",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <AlertCircle className="size-6" />
            </div>
            <h1 className="text-lg font-bold text-slate-900">Something went wrong</h1>
            <p className="mt-1.5 text-sm text-slate-600">{this.state.errorMessage}</p>
            <p className="mt-2 text-xs text-slate-500">
              Your saved drafts and imported posts remain stored safely in IndexedDB.
            </p>
            <Button
              className="mt-5 gap-2 bg-indigo-600 text-white hover:bg-indigo-700"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: "" });
                window.location.reload();
              }}
            >
              <RotateCcw className="size-4" />
              Reload Workspace
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

function ActiveWorkspaceRouter() {
  const { loading, activeScreen } = useWorkspace();

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 text-slate-600">
        <div className="rounded-xl bg-indigo-600 p-2.5 shadow-sm">
          <BarChart3 className="size-6 text-white" />
        </div>
        <p className="text-sm font-medium text-slate-700">Loading your local AlgoMate workspace…</p>
      </div>
    );
  }

  return (
    <AppShell>
      {activeScreen === "Today's Plan" && <TodayPlanPage />}
      {activeScreen === "Draft Studio" && <DraftStudioPage />}
      {activeScreen === "Experiments" && <ExperimentsPage />}
      {activeScreen === "Data & Posts" && <DataPostsPage />}
      {activeScreen === "Settings" && <SettingsPage />}
    </AppShell>
  );
}

export default function App({ repository }: { repository?: AlgoMateRepository }) {
  return (
    <WorkspaceErrorBoundary>
      <WorkspaceProvider repository={repository}>
        <ActiveWorkspaceRouter />
        <Toaster
          theme="light"
          position="top-center"
          mobileOffset={{ top: 8 }}
          closeButton
          richColors
        />
      </WorkspaceProvider>
    </WorkspaceErrorBoundary>
  );
}
