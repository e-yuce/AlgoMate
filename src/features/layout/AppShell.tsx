import React from "react";
import {
  BarChart3,
  Database,
  FlaskConical,
  Globe,
  HardDrive,
  PenTool,
  Settings,
  Sparkles,
  Upload,
} from "lucide-react";
import { Badge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/app/components/ui/select";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/app/components/ui/sidebar";
import { AppScreen, useWorkspace } from "@/features/workspace/WorkspaceContext";

const NAV_ITEMS: Array<{
  name: AppScreen;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { name: "Today's Plan", subtitle: "Goal, evidence & next post", icon: Sparkles },
  { name: "Draft Studio", subtitle: "Hook, outline & caption", icon: PenTool },
  { name: "Experiments", subtitle: "Log & compare outcomes", icon: FlaskConical },
  { name: "Data & Posts", subtitle: "CSV import & post rates", icon: Database },
  { name: "Settings", subtitle: "Timezone, voice & privacy", icon: Settings },
];

function SidebarNav() {
  const { activeScreen, setActiveScreen, activeDrafts, activeExperiments, activePosts } =
    useWorkspace();
  const { isMobile, setOpenMobile } = useSidebar();

  const counts: Partial<Record<AppScreen, number>> = {
    "Draft Studio": activeDrafts.length,
    Experiments: activeExperiments.length,
    "Data & Posts": activePosts.length,
  };

  const handleSelect = (screen: AppScreen) => {
    setActiveScreen(screen);
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar className="border-r border-slate-200 bg-white">
      <SidebarHeader className="border-b border-slate-100 p-5">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-indigo-600 p-1.5 shadow-sm">
            <BarChart3 className="size-5 text-white" />
          </div>
          <div>
            <span className="block text-lg font-bold tracking-tight text-slate-900">
              AlgoMate
            </span>
            <span className="block text-[11px] font-medium text-slate-500">
              2.0 · Evidence-First Planner
            </span>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent className="px-3 py-4">
        <SidebarMenu>
          {NAV_ITEMS.map((item) => {
            const isActive = activeScreen === item.name;
            const badgeCount = counts[item.name];
            return (
              <SidebarMenuItem key={item.name} className="mb-1">
                <SidebarMenuButton
                  isActive={isActive}
                  onClick={() => handleSelect(item.name)}
                  className={`flex h-auto items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left transition-all ${
                    isActive
                      ? "bg-indigo-50 font-semibold text-indigo-700"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <item.icon
                      className={`size-4 shrink-0 ${
                        isActive ? "text-indigo-600" : "text-slate-400"
                      }`}
                    />
                    <div className="min-w-0">
                      <span className="block truncate text-sm">{item.name}</span>
                      <span className="block truncate text-[11px] font-normal text-slate-400">
                        {item.subtitle}
                      </span>
                    </div>
                  </div>
                  {badgeCount !== undefined && badgeCount > 0 && (
                    <Badge
                      variant="secondary"
                      className={`shrink-0 text-[11px] ${
                        isActive
                          ? "bg-indigo-100 text-indigo-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {badgeCount}
                    </Badge>
                  )}
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarContent>

      <SidebarFooter className="border-t border-slate-100 p-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
          <div className="mb-1 flex items-center gap-1.5 font-semibold text-slate-800">
            <HardDrive className="size-3.5 text-indigo-600" />
            Local Workspace
          </div>
          <p className="leading-relaxed text-slate-500">
            Stored in your browser (IndexedDB). No account login or API key required.
          </p>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

function TopBar() {
  const {
    accounts,
    activeAccount,
    switchActiveAccount,
    outputLanguage,
    setOutputLanguage,
    setActiveScreen,
  } = useWorkspace();

  const isDemo = activeAccount?.datasetKind === "demo";

  return (
    <header className="sticky top-0 z-30 flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 py-2 backdrop-blur-md sm:px-6">
      <div className="flex items-center gap-3">
        <SidebarTrigger
          aria-label="Toggle navigation sidebar"
          className="text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        />
        <div className="flex items-center gap-2">
          <Select
            value={activeAccount?.id ?? ""}
            onValueChange={(val) => void switchActiveAccount(val)}
          >
            <SelectTrigger
              aria-label="Active Instagram account"
              className="h-9 min-w-[180px] max-w-[240px] border-slate-200 bg-slate-50 text-sm font-medium text-slate-800"
            >
              <SelectValue placeholder="Select account" />
            </SelectTrigger>
            <SelectContent>
              {accounts.map((acct) => (
                <SelectItem key={acct.id} value={acct.id}>
                  <span className="flex items-center gap-2">
                    <span>{acct.handle}</span>
                    <span className="text-xs text-slate-400">
                      ({acct.datasetKind === "demo" ? "Demo" : "Your CSV"})
                    </span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Badge
            variant="outline"
            className={
              isDemo
                ? "hidden border-amber-200 bg-amber-50 text-amber-800 xl:inline-flex"
                : "hidden border-emerald-200 bg-emerald-50 text-emerald-700 xl:inline-flex"
            }
          >
            {isDemo ? "Demo Sample Data" : "Your Imported Data"}
          </Badge>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <div
          role="group"
          aria-label="Draft and recommendation language"
          className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs"
        >
          <span className="hidden items-center gap-1 px-2 text-slate-500 lg:inline-flex">
            <Globe className="size-3.5" />
            Draft:
          </span>
          <button
            type="button"
            aria-pressed={outputLanguage === "en"}
            onClick={() => setOutputLanguage("en")}
            className={`rounded-md px-2.5 py-1 font-semibold transition ${
              outputLanguage === "en"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            EN
          </button>
          <button
            type="button"
            aria-pressed={outputLanguage === "tr"}
            onClick={() => setOutputLanguage("tr")}
            className={`rounded-md px-2.5 py-1 font-semibold transition ${
              outputLanguage === "tr"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            TR
          </button>
        </div>

        <Button
          size="sm"
          variant="outline"
          aria-label="Import CSV"
          className="gap-1.5 border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          onClick={() => setActiveScreen("Data & Posts")}
        >
          <Upload className="size-3.5 text-indigo-600" />
          <span className="hidden sm:inline">Import CSV</span>
        </Button>
      </div>
    </header>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { activeAccount, setActiveScreen } = useWorkspace();

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full bg-slate-50/70">
        <SidebarNav />
        <SidebarInset className="flex min-w-0 flex-1 flex-col bg-slate-50/70">
          <TopBar />
          {activeAccount?.datasetKind === "demo" && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/80 bg-amber-50/70 px-4 py-2 text-xs text-amber-900 sm:px-6">
              <span>
                <strong>Demo workspace active ({activeAccount.handle}):</strong> Sample posts are
                kept strictly separate from your own data.
              </span>
              <button
                type="button"
                onClick={() => setActiveScreen("Data & Posts")}
                className="font-semibold text-indigo-700 underline underline-offset-2 hover:text-indigo-800"
              >
                Upload your CSV or quick-log posts →
              </button>
            </div>
          )}
          <div className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6 lg:p-8">{children}</div>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}
