import React, { useEffect } from "react";
import { Disc3, Search, Library, Settings, AlertTriangle } from "lucide-react";
import { MobileTab, useMobileStore } from "./store/useMobileStore";
import { PairingPage } from "./pages/PairingPage";
import { NowPlayingPage } from "./pages/NowPlayingPage";
import { SearchPage } from "./pages/SearchPage";
import { LibraryPage } from "./pages/LibraryPage";
import { SettingsPage } from "./pages/SettingsPage";

class MobileErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-[100dvh] w-full bg-[#090b10] text-zinc-100 flex items-center justify-center p-6">
          <div className="max-w-sm w-full rounded-2xl p-5 bg-zinc-900 border border-rose-500/30 space-y-3 text-center">
            <AlertTriangle className="w-8 h-8 text-rose-400 mx-auto" />
            <h2 className="text-sm font-bold text-white">Something went wrong</h2>
            <p className="text-xs text-rose-300 font-mono break-words">
              {this.state.error.message || "Unexpected rendering error"}
            </p>
            <button
              onClick={() => {
                window.localStorage.removeItem("vx_mobile_creds_v1");
                window.location.reload();
              }}
              className="w-full py-2.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-xs font-semibold text-white"
            >
              Reset Pairing & Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const TABS: { id: MobileTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: "player", label: "Player", icon: Disc3 },
  { id: "search", label: "Search", icon: Search },
  { id: "library", label: "Library", icon: Library },
  { id: "settings", label: "Settings", icon: Settings },
];

const MobileAppShell: React.FC = () => {
  const { creds, activeTab, setActiveTab, connectWs, toast } = useMobileStore();

  useEffect(() => {
    if (creds) {
      connectWs();
    }
  }, [creds, connectWs]);

  if (!creds) {
    return (
      <div className="min-h-[100dvh] h-[100dvh] w-full relative overflow-y-auto">
        <PairingPage />
        {toast && (
          <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-zinc-900/95 border border-white/15 text-xs font-medium text-white shadow-2xl max-w-[90vw] truncate">
            {toast}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] h-[100dvh] w-full flex flex-col bg-[#07070a] relative overflow-hidden">
      {/* Main Content */}
      <main className="flex-1 min-h-0 safe-pt overflow-hidden">
        <div key={activeTab} className="vx-mobile-tab-enter h-full">
          {activeTab === "player" && <NowPlayingPage />}
          {activeTab === "search" && <SearchPage />}
          {activeTab === "library" && <LibraryPage />}
          {activeTab === "settings" && <SettingsPage />}
        </div>
      </main>

      {/* Bottom Navigation Bar */}
      <nav aria-label="Mobile navigation" className="shrink-0 vx-glass border-t border-white/8 px-3 pt-2 safe-pb">
        <div className="grid grid-cols-4 gap-1 max-w-md mx-auto">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                aria-label={t.label}
                aria-current={active ? "page" : undefined}
                title={t.label}
                className={`flex flex-col items-center gap-1 py-1.5 rounded-2xl vx-interactive ${
                  active
                    ? "text-white bg-white/10"
                    : "text-zinc-500 hover:text-zinc-200"
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-semibold">{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast */}
      {toast && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-zinc-900/95 border border-white/15 text-xs font-medium text-white shadow-2xl max-w-[90vw] truncate">
          {toast}
        </div>
      )}
    </div>
  );
};

export const App: React.FC = () => (
  <MobileErrorBoundary>
    <MobileAppShell />
  </MobileErrorBoundary>
);

export default App;
