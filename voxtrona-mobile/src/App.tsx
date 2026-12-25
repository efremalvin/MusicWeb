import React, { useEffect } from "react";
import { Disc3, Search, Library, Settings } from "lucide-react";
import { MobileTab, useMobileStore } from "./store/useMobileStore";
import { PairingPage } from "./pages/PairingPage";
import { NowPlayingPage } from "./pages/NowPlayingPage";
import { SearchPage } from "./pages/SearchPage";
import { LibraryPage } from "./pages/LibraryPage";
import { SettingsPage } from "./pages/SettingsPage";

const TABS: { id: MobileTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: "player", label: "Player", icon: Disc3 },
  { id: "search", label: "Search", icon: Search },
  { id: "library", label: "Library", icon: Library },
  { id: "settings", label: "Cloud", icon: Settings },
];

export const App: React.FC = () => {
  const { creds, activeTab, setActiveTab, connectWs, toast } = useMobileStore();

  useEffect(() => {
    if (creds) {
      connectWs();
    }
  }, [creds, connectWs]);

  if (!creds) {
    return (
      <div className="h-full w-full relative">
        <PairingPage />
        {toast && (
          <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-zinc-900/95 border border-white/15 text-xs font-medium text-white shadow-2xl">
            {toast}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="h-full w-full flex flex-col bg-[#090b10] relative overflow-hidden">
      {/* Main Content */}
      <main className="flex-1 min-h-0 safe-pt overflow-hidden">
        {activeTab === "player" && <NowPlayingPage />}
        {activeTab === "search" && <SearchPage />}
        {activeTab === "library" && <LibraryPage />}
        {activeTab === "settings" && <SettingsPage />}
      </main>

      {/* Bottom Navigation Bar */}
      <nav className="shrink-0 vx-glass border-t border-white/10 px-3 pt-2 safe-pb">
        <div className="grid grid-cols-4 gap-1 max-w-md mx-auto">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`flex flex-col items-center gap-1 py-1.5 rounded-2xl transition ${
                  active ? "text-cyan-400" : "text-zinc-500"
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

export default App;
