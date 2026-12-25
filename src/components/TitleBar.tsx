import React, { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Minus,
  Square,
  X,
  Search,
  AudioWaveform,
  Sun,
  Moon,
  Monitor,
  Home,
  Play,
} from "lucide-react";
import { useVoxtronaStore } from "../store/useVoxtronaStore";
import { ArtworkImage } from "./ArtworkImage";
import { TrackListSkeleton } from "./Skeletons";
import { api, isTauriEnv } from "../lib/api";
import { YtTrack } from "../types";

export const TitleBar: React.FC = () => {
  const {
    ytQuery,
    setYtQuery,
    activeTab,
    setActiveTab,
    searchYtMusic,
    playYtTrack,
    colorSchemeMode,
    cycleColorSchemeMode,
    appSettings,
  } = useVoxtronaStore();

  const [instantOpen, setInstantOpen] = useState(false);
  const [instantLoading, setInstantLoading] = useState(false);
  const [instantResults, setInstantResults] = useState<YtTrack[]>([]);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const reqSeqRef = useRef(0);

  // Instant search-as-you-type (starts from 1 character!)
  useEffect(() => {
    const q = ytQuery.trim();
    if (q.length < 1) {
      setInstantResults([]);
      setInstantLoading(false);
      return;
    }
    if (!isTauriEnv()) return;

    const seq = ++reqSeqRef.current;
    setInstantLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const found = await api.ytSearch(q, "songs");
        if (reqSeqRef.current === seq) {
          setInstantResults(found.slice(0, 6));
          setInstantLoading(false);
        }
      } catch {
        if (reqSeqRef.current === seq) {
          setInstantLoading(false);
        }
      }
    }, 220);

    return () => window.clearTimeout(timer);
  }, [ytQuery]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!instantOpen) return;
    const onDown = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setInstantOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [instantOpen]);

  const handleMinimize = () => {
    if (isTauriEnv()) getCurrentWindow().minimize();
  };
  const handleMaximize = () => {
    if (isTauriEnv()) getCurrentWindow().toggleMaximize();
  };
  const handleClose = () => {
    if (!isTauriEnv()) return;
    if (appSettings.closeToTray) {
      getCurrentWindow().hide();
    } else {
      getCurrentWindow().close();
    }
  };

  const handleOmniboxSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ytQuery.trim()) return;
    setInstantOpen(false);
    setActiveTab("ytsearch");
    searchYtMusic(ytQuery.trim(), "songs");
  };

  const handleDragMouseDown = (e: React.MouseEvent<HTMLElement>) => {
    if (e.button !== 0 || e.detail >= 2) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, input, a, select, textarea")) return;
    e.preventDefault();
    if (isTauriEnv()) {
      api.startWindowDrag().catch(() => {
        getCurrentWindow().startDragging().catch(() => {});
      });
    }
  };

  const handleTitleBarDoubleClick = (e: React.MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, input, a, select, textarea")) return;
    handleMaximize();
  };

  return (
    <header
      onMouseDown={handleDragMouseDown}
      onDoubleClick={handleTitleBarDoubleClick}
      className="h-12 shrink-0 flex items-center justify-between px-3.5 border-b border-border-subtle vx-chrome z-40 select-none cursor-grab active:cursor-grabbing"
    >
      {/* Left: Minimal Brand Mark */}
      <div className="flex items-center gap-2 shrink-0">
        <div
          className="w-7 h-7 rounded-lg flex items-center justify-center shadow-md shrink-0"
          style={{
            background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
          }}
        >
          <AudioWaveform className="w-4 h-4 text-white" />
        </div>
        <span className="font-display font-bold text-sm tracking-wide text-primary hidden sm:inline">
          Voxtrona
        </span>
      </div>

      {/* Center: Home Icon + Live Instant Search Bar */}
      <div ref={searchBoxRef} className="relative flex items-center gap-2 flex-1 max-w-lg mx-4">
        <button
          onClick={() => setActiveTab("discover")}
          aria-label="Home"
          title="Home"
          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
            activeTab === "discover"
              ? "bg-surface-3 text-primary"
              : "bg-surface-3/60 text-muted hover:text-primary"
          }`}
        >
          <Home className="w-4 h-4" />
        </button>

        <form onSubmit={handleOmniboxSubmit} className="flex-1 min-w-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="What do you want to play?"
              value={ytQuery}
              onFocus={() => setInstantOpen(true)}
              onChange={(e) => {
                setYtQuery(e.target.value);
                setInstantOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") setInstantOpen(false);
              }}
              placeholder="What do you want to play?"
              className="w-full h-8 pl-9 pr-8 rounded-full text-xs bg-surface-3 border border-border-subtle text-primary placeholder:text-subtle focus:outline-none focus:border-[var(--vx-accent-2)] transition"
            />
            {ytQuery && (
              <button
                type="button"
                onClick={() => {
                  setYtQuery("");
                  setInstantResults([]);
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-primary cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </form>

        {/* Live Top Songs Dropdown (from >= 1 char) */}
        {instantOpen && ytQuery.trim().length >= 1 && (
          <div className="absolute left-10 right-0 top-10 z-50 rounded-2xl vx-glass-strong border border-border-strong shadow-2xl overflow-hidden">
            {instantLoading && instantResults.length === 0 ? (
              <TrackListSkeleton rows={4} compact />
            ) : instantResults.length === 0 ? (
              <div className="p-4 text-center text-xs text-muted">
                Press Enter to search "{ytQuery.trim()}"
              </div>
            ) : (
              <div className="p-1.5 space-y-0.5 max-h-80 overflow-y-auto vx-scroll">
                {instantResults.map((track) => (
                  <button
                    key={track.video_id}
                    type="button"
                    onClick={() => {
                      setInstantOpen(false);
                      playYtTrack(track, instantResults, true);
                    }}
                    className="group w-full flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-surface-3 text-left transition cursor-pointer"
                  >
                    <div className="relative w-9 h-9 rounded-lg overflow-hidden bg-surface-3 shrink-0">
                      <ArtworkImage
                        src={track.thumbnail_url}
                        videoId={track.video_id}
                        alt={track.title}
                        iconClassName="w-4 h-4 text-white/60"
                      />
                      <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                        <Play className="w-3.5 h-3.5 text-white fill-current" />
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-primary truncate">
                        {track.title}
                      </div>
                      <div className="text-[11px] text-muted truncate">{track.artist}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: ONLY Theme Mode Toggle + Windows Navigation Controls */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          onClick={cycleColorSchemeMode}
          aria-label={`Appearance: ${colorSchemeMode}`}
          title={`Mode: ${colorSchemeMode.toUpperCase()}`}
          className="w-8 h-8 rounded-full flex items-center justify-center text-muted hover:text-primary hover:bg-surface-3 transition cursor-pointer"
        >
          {colorSchemeMode === "light" ? (
            <Sun className="w-4 h-4 text-warn" />
          ) : colorSchemeMode === "auto" ? (
            <Monitor className="w-4 h-4 text-info" />
          ) : (
            <Moon className="w-4 h-4 text-accent" />
          )}
        </button>

        <div className="w-px h-4 bg-border-subtle mx-1" />

        <div className="flex items-center">
          <button
            onClick={handleMinimize}
            aria-label="Minimize"
            className="w-8 h-8 flex items-center justify-center rounded-md text-muted hover:text-primary hover:bg-surface-3 transition cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleMaximize}
            aria-label="Maximize"
            className="w-8 h-8 flex items-center justify-center rounded-md text-muted hover:text-primary hover:bg-surface-3 transition cursor-pointer"
          >
            <Square className="w-3 h-3" />
          </button>
          <button
            onClick={handleClose}
            aria-label="Close"
            className="w-8 h-8 flex items-center justify-center rounded-md text-muted hover:text-white hover:bg-rose-500/85 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
