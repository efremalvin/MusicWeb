import React, { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  Home,
  Compass,
  Search,
  Heart,
  Library,
  ListMusic,
  Clock,
  Radio,
  SlidersHorizontal,
  Palette,
  Sparkles,
  Server,
  Smartphone,
  Settings,
  FolderPlus,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
} from "lucide-react";
import { NavTab } from "../types";
import { useHarmonicStore } from "../store/useHarmonicStore";
import { isTauriEnv } from "../lib/api";

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  icon: React.FC<{ className?: string }>;
  dividerAfter?: boolean;
}[] = [
  { id: "discover", label: "Home", icon: Home },
  { id: "explore", label: "Explore", icon: Compass },
  { id: "radio", label: "FLAC Radio", icon: Radio, dividerAfter: true },
  { id: "favorites", label: "Favorites", icon: Heart },
  { id: "playlists", label: "Playlists", icon: ListMusic },
  { id: "library", label: "Library", icon: Library },
  { id: "history", label: "History", icon: Clock },
  { id: "wrapped", label: "Wrapped", icon: Sparkles, dividerAfter: true },
  { id: "tuning", label: "Audio Tuning", icon: SlidersHorizontal },
  { id: "sources", label: "Lossless Bridge", icon: Server },
  { id: "sync", label: "Mobile Sync", icon: Smartphone },
  { id: "themes", label: "Themes", icon: Palette },
];

const MOBILE_TABS: {
  id: NavTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: "discover", label: "Home", icon: Home },
  { id: "explore", label: "Explore", icon: Compass },
  { id: "ytsearch", label: "Search", icon: Search },
  { id: "library", label: "Library", icon: Library },
  { id: "settings", label: "Settings", icon: Settings },
];

export const Sidebar: React.FC = () => {
  const { activeTab, setActiveTab, scanning, scanFolder } = useHarmonicStore();

  const [expanded, setExpanded] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const handleAddFolder = async () => {
    if (!isTauriEnv()) return;
    const selected = await open({
      directory: true,
      multiple: false,
      title: "Select Local Music Folder",
    });
    if (typeof selected === "string" && selected) {
      await scanFolder(selected);
    }
  };

  const isSettingsActive = activeTab === "settings";

  return (
    <>
      {/* Desktop / Tablet Slim Fixed Left Sidebar (Spotify Desktop + macOS Source List) */}
      <aside
        aria-label="Main navigation"
        className={`hidden md:flex ${
          expanded ? "w-52" : "w-[60px]"
        } shrink-0 flex-col justify-between py-2.5 px-2 bg-transparent select-none transition-[width] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] overflow-hidden`}
      >
        {/* Top: Collapse Toggle + Scrollable Destinations */}
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex items-center mb-1.5 shrink-0 pl-[4px]">
            <button
              onClick={() => setExpanded((v) => !v)}
              aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
              title={expanded ? "Collapse sidebar" : "Expand sidebar"}
              className="w-9 h-8 rounded-xl flex items-center justify-center text-muted hover:text-primary hover:bg-surface-3 vx-interactive cursor-pointer"
            >
              {expanded ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" />
              )}
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden vx-no-scrollbar space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                activeTab === item.id ||
                (item.id === "themes" &&
                  (activeTab === "collab" || activeTab === "themestudio"));
              return (
                <React.Fragment key={item.id}>
                  <button
                    onClick={() => setActiveTab(item.id)}
                    aria-label={item.label}
                    aria-current={active ? "page" : undefined}
                    title={item.label}
                    className={`w-full flex items-center pl-[12px] pr-2.5 h-9 rounded-xl text-[13px] font-medium vx-interactive cursor-pointer overflow-hidden ${
                      active
                        ? "bg-surface-active text-primary border border-border-strong shadow-sm"
                        : "text-muted hover:text-primary hover:bg-surface-3 border border-transparent"
                    }`}
                  >
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 ${
                        active ? "text-primary" : ""
                      }`}
                    />
                    <span
                      className={`truncate whitespace-nowrap transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        expanded
                          ? "opacity-100 translate-x-0 max-w-[140px] ml-3"
                          : "opacity-0 -translate-x-2 max-w-0 ml-0 pointer-events-none"
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                  {item.dividerAfter && (
                    <div className="my-2 mx-2 border-t border-border-subtle" />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Bottom-Left Pinned Utility Dock: Import + Settings anchored at the very bottom-left */}
        <div className="pt-2 mt-2 border-t border-border-subtle space-y-1 shrink-0">
          <button
            onClick={handleAddFolder}
            disabled={scanning}
            aria-label="Import Music Folder"
            title={scanning ? "Scanning folder..." : "Import Folder"}
            className="w-full flex items-center pl-[12px] pr-2.5 h-9 rounded-xl text-[13px] font-medium text-muted hover:text-primary hover:bg-surface-3 vx-interactive cursor-pointer disabled:opacity-50 overflow-hidden"
          >
            <FolderPlus className="w-[18px] h-[18px] shrink-0" />
            <span
              className={`truncate whitespace-nowrap transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                expanded
                  ? "opacity-100 translate-x-0 max-w-[140px] ml-3"
                  : "opacity-0 -translate-x-2 max-w-0 ml-0 pointer-events-none"
              }`}
            >
              {scanning ? "Scanning..." : "Import"}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("settings")}
            aria-label="Settings"
            aria-current={isSettingsActive ? "page" : undefined}
            title="Settings"
            className={`w-full flex items-center pl-[12px] pr-2.5 h-9 rounded-xl text-[13px] font-medium vx-interactive cursor-pointer overflow-hidden ${
              isSettingsActive
                ? "bg-surface-active text-primary border border-border-strong shadow-sm"
                : "text-muted hover:text-primary hover:bg-surface-3 border border-transparent"
            }`}
          >
            <Settings
              className={`w-[18px] h-[18px] shrink-0 ${
                isSettingsActive ? "text-primary" : ""
              }`}
            />
            <span
              className={`truncate whitespace-nowrap transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                expanded
                  ? "opacity-100 translate-x-0 max-w-[140px] ml-3"
                  : "opacity-0 -translate-x-2 max-w-0 ml-0 pointer-events-none"
              }`}
            >
              Settings
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile Compact Bottom Navigation Bar (with direct 1-tap Settings + More Drawer) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 px-2 vx-chrome border-t border-border-subtle flex items-center justify-around"
      >
        {MOBILE_TABS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setMobileDrawerOpen(false);
                setActiveTab(item.id);
              }}
              aria-label={item.label}
              aria-current={active ? "page" : undefined}
              title={item.label}
              className={`flex flex-col items-center justify-center gap-0.5 w-12 h-11 rounded-xl vx-interactive cursor-pointer ${
                active ? "text-primary bg-surface-3" : "text-muted hover:text-primary"
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
              <span className="text-xs font-medium leading-none">{item.label}</span>
            </button>
          );
        })}

        <button
          onClick={() => setMobileDrawerOpen((v) => !v)}
          aria-label="More navigation"
          title="More"
          className={`flex flex-col items-center justify-center gap-0.5 w-12 h-11 rounded-xl vx-interactive cursor-pointer ${
            mobileDrawerOpen ? "text-primary bg-surface-3" : "text-muted hover:text-primary"
          }`}
        >
          {mobileDrawerOpen ? <X className="w-[18px] h-[18px]" /> : <Menu className="w-[18px] h-[18px]" />}
          <span className="text-xs font-medium leading-none">More</span>
        </button>
      </nav>

      {/* Mobile Slide-Up Drawer for Secondary Pages */}
      {mobileDrawerOpen && (
        <div className="md:hidden fixed inset-0 z-40 flex flex-col justify-end pb-14">
          <div
            className="absolute inset-0 bg-black/55 backdrop-blur-sm"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative mx-2 mb-2 rounded-2xl vx-glass-strong border border-border-strong p-3 shadow-2xl vx-apple-tab-enter">
            <div className="grid grid-cols-3 gap-1.5">
              {NAV_ITEMS.filter(
                (i) => !MOBILE_TABS.some((m) => m.id === i.id)
              ).map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileDrawerOpen(false);
                    }}
                    className={`flex flex-col items-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-medium vx-interactive cursor-pointer ${
                      active
                        ? "bg-surface-active text-primary border border-border-strong"
                        : "text-muted hover:text-primary hover:bg-surface-3 border border-transparent"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="truncate max-w-full">{item.label}</span>
                  </button>
                );
              })}
              <button
                onClick={() => {
                  setMobileDrawerOpen(false);
                  handleAddFolder();
                }}
                disabled={scanning}
                className="flex flex-col items-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-medium text-muted hover:text-primary hover:bg-surface-3 vx-interactive cursor-pointer disabled:opacity-50"
              >
                <FolderPlus className="w-4 h-4" />
                <span className="truncate">Import</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
