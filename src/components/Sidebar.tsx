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
} from "lucide-react";
import { NavTab } from "../types";
import { useVoxtronaStore } from "../store/useVoxtronaStore";
import { isTauriEnv } from "../lib/api";

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  icon: React.FC<{ className?: string }>;
  dividerAfter?: boolean;
}[] = [
  { id: "discover", label: "Home", icon: Home },
  { id: "explore", label: "Explore", icon: Compass },
  { id: "ytsearch", label: "Search", icon: Search },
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
  { id: "settings", label: "Settings", icon: Settings },
];

export const Sidebar: React.FC = () => {
  const { activeTab, setActiveTab, scanning, scanFolder } = useVoxtronaStore();

  const [expanded, setExpanded] = useState(false);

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

  return (
    <aside
      aria-label="Main navigation"
      className={`${
        expanded ? "w-52" : "w-[64px]"
      } shrink-0 flex flex-col justify-between py-2.5 px-2 border-r border-border-subtle vx-chrome overflow-y-auto vx-scroll transition-[width] duration-200`}
    >
      <div className="space-y-0.5">
        <div className={`flex items-center mb-1.5 ${expanded ? "justify-end px-1" : "justify-center"}`}>
          <button
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
            title={expanded ? "Collapse" : "Expand"}
            className="w-9 h-8 rounded-xl flex items-center justify-center text-muted hover:text-primary hover:bg-surface-3 transition cursor-pointer"
          >
            {expanded ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>
        </div>

        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            activeTab === item.id ||
            (item.id === "themes" && (activeTab === "collab" || activeTab === "themestudio"));
          return (
            <React.Fragment key={item.id}>
              <button
                onClick={() => setActiveTab(item.id)}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                title={item.label}
                className={`w-full flex items-center ${
                  expanded ? "gap-3 px-3" : "justify-center"
                } h-9 rounded-xl text-[13px] font-medium transition-all cursor-pointer ${
                  active
                    ? "text-primary shadow-md"
                    : "text-muted hover:text-primary hover:bg-surface-3"
                }`}
                style={
                  active
                    ? {
                        background:
                          "linear-gradient(135deg, color-mix(in srgb, var(--vx-accent) 28%, transparent), color-mix(in srgb, var(--vx-accent-2) 14%, transparent))",
                        border: "1px solid color-mix(in srgb, var(--vx-accent) 42%, transparent)",
                      }
                    : { border: "1px solid transparent" }
                }
              >
                <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? "text-[var(--vx-accent)]" : ""}`} />
                {expanded && <span className="truncate">{item.label}</span>}
              </button>
              {item.dividerAfter && <div className="my-1.5 mx-2 border-t border-border-subtle" />}
            </React.Fragment>
          );
        })}
      </div>

      <div className="pt-2 mt-2 border-t border-border-subtle">
        <button
          onClick={handleAddFolder}
          disabled={scanning}
          aria-label="Import Music Folder"
          title="Import Folder"
          className={`w-full flex items-center ${
            expanded ? "gap-2.5 px-3" : "justify-center"
          } h-9 rounded-xl text-xs font-medium bg-surface-3 hover:bg-surface-hover text-primary transition cursor-pointer disabled:opacity-50`}
        >
          <FolderPlus className="w-4 h-4 text-[var(--vx-accent-2)] shrink-0" />
          {expanded && <span className="truncate">{scanning ? "Scanning..." : "Import"}</span>}
        </button>
      </div>
    </aside>
  );
};
