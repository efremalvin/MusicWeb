import React, { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  X,
  Minus,
  Square,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Mic2,
  Plus,
  RefreshCw,
  Upload,
  ListOrdered,
  Compass,
  ListPlus,
  Wand2,
  Trash2,
  ArrowUp,
  ArrowDown,
  Settings2,
} from "lucide-react";
import { useVoxtronaStore } from "../store/useVoxtronaStore";
import { ArtworkImage } from "./ArtworkImage";
import { LyricsView } from "./lyrics/LyricsView";
import { TrackListSkeleton } from "./Skeletons";
import { api, artworkToUrl, formatTime, isTauriEnv } from "../lib/api";

export const ImmersivePlayerModal: React.FC = () => {
  const {
    immersiveOpen,
    setImmersiveOpen,
    currentTrack,
    currentYtTrack,
    currentRadio,
    playback,
    queue,
    queueIndex,
    lyrics,
    lyricsCandidates,
    lyricsLoading,
    lyricOffsetMs,
    relatedTracks,
    relatedLoading,
    setLyricOffsetMs,
    refetchLyrics,
    selectLyricsCandidate,
    importManualLyrics,
    playQueueIndex,
    playYtTrack,
    addYtToQueue,
    removeFromQueue,
    moveQueueItem,
    clearQueue,
    refreshSmartUpNext,
    openContextMenu,
    appSettings,
    updateAppSettings,
    togglePlayPause,
    nextTrack,
    prevTrack,
    seek,
  } = useVoxtronaStore();

  const [panelTab, setPanelTab] = useState<"lyrics" | "queue" | "related">("lyrics");
  const [lyricsSettingsOpen, setLyricsSettingsOpen] = useState(false);
  const manualLyricsInputRef = useRef<HTMLInputElement | null>(null);

  const prefersReduced =
    appSettings.reduceMotion ||
    (typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

  // Smooth Apple-UI mount/unmount lifecycle so both enter & exit animate fluidly
  const [mounted, setMounted] = useState(immersiveOpen);
  const [visible, setVisible] = useState(immersiveOpen);

  useEffect(() => {
    if (immersiveOpen) {
      setMounted(true);
      if (prefersReduced) {
        setVisible(true);
        return;
      }
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setVisible(true);
        });
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        window.cancelAnimationFrame(raf2);
      };
    } else {
      setVisible(false);
      setLyricsSettingsOpen(false);
      if (prefersReduced) {
        setMounted(false);
        return;
      }
      const timer = window.setTimeout(() => {
        setMounted(false);
      }, 380);
      return () => window.clearTimeout(timer);
    }
  }, [immersiveOpen, prefersReduced]);

  const handleManualLyricsFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      importManualLyrics(String(reader.result ?? ""));
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  if (!mounted) return null;

  const showCover = appSettings.immersiveShowCover ?? true;
  const coverSide = appSettings.immersiveCoverSide ?? "left";
  const fontSize = appSettings.lyricsFontSize ?? "md";

  const artUrl =
    currentYtTrack?.thumbnail_url || artworkToUrl(currentTrack?.artwork_path) || null;
  const title =
    currentYtTrack?.title ?? currentTrack?.title ?? currentRadio?.name ?? "Voxtrona";
  const artist =
    currentYtTrack?.artist ?? currentTrack?.artist ?? currentRadio?.genre ?? "";

  const handleMinimize = () => {
    if (isTauriEnv()) getCurrentWindow().minimize();
  };
  const handleMaximize = () => {
    if (isTauriEnv()) getCurrentWindow().toggleMaximize();
  };
  const handleCloseWindow = () => {
    if (!isTauriEnv()) return;
    if (appSettings.closeToTray) getCurrentWindow().hide();
    else getCurrentWindow().close();
  };

  const coverPanel = (
    <div
      className="lg:col-span-5 flex flex-col items-center justify-center gap-5 px-4 vx-immersive-art"
      style={{
        opacity: visible ? 1 : 0,
        transform: visible
          ? "translate3d(0, 0, 0) scale(1)"
          : "translate3d(0, 26px, 0) scale(0.9)",
      }}
    >
      <div
        className="w-64 h-64 sm:w-80 sm:h-80 rounded-3xl overflow-hidden shadow-2xl border border-white/15"
        style={{ boxShadow: "0 24px 64px -12px var(--vx-accent-glow)" }}
      >
        <ArtworkImage
          src={artUrl}
          videoId={currentYtTrack?.video_id}
          alt={title}
          iconClassName="w-20 h-20 text-white/75"
          spin={playback.is_playing}
          loading="eager"
        />
      </div>

      <div className="text-center space-y-0.5 max-w-sm">
        <h2 className="font-display font-bold text-2xl text-white truncate">{title}</h2>
        <p className="text-sm text-white/70 truncate">{artist}</p>
      </div>

      <div className="w-full max-w-sm space-y-2.5">
        <div className="flex items-center gap-2.5 text-[11px] font-mono-tech text-white/60">
          <span className="w-9 text-right">{formatTime(playback.position_secs)}</span>
          <input
            type="range"
            min={0}
            max={playback.duration_secs || 1}
            step={0.1}
            value={playback.position_secs}
            onChange={(e) => seek(parseFloat(e.target.value))}
            className="flex-1 h-1 vx-slider"
          />
          <span className="w-9">{formatTime(playback.duration_secs)}</span>
        </div>
        <div className="flex items-center justify-center gap-5">
          <button
            onClick={() => prevTrack()}
            aria-label="Previous"
            className="p-2.5 rounded-full text-white/85 hover:bg-white/10 cursor-pointer"
          >
            <SkipBack className="w-5 h-5 fill-current" />
          </button>
          <button
            onClick={() => togglePlayPause()}
            aria-label={playback.is_playing ? "Pause" : "Play"}
            className="w-12 h-12 rounded-full bg-white text-black flex items-center justify-center shadow-2xl hover:scale-105 transition cursor-pointer"
          >
            {playback.is_playing ? (
              <Pause className="w-5 h-5 fill-current" />
            ) : (
              <Play className="w-5 h-5 fill-current ml-0.5" />
            )}
          </button>
          <button
            onClick={() => nextTrack()}
            aria-label="Next"
            className="p-2.5 rounded-full text-white/85 hover:bg-white/10 cursor-pointer"
          >
            <SkipForward className="w-5 h-5 fill-current" />
          </button>
        </div>
      </div>
    </div>
  );

  const stagePanel = (
    <div
      className={`${
        showCover ? "lg:col-span-7" : "max-w-4xl w-full mx-auto"
      } h-full min-h-0 overflow-hidden flex flex-col vx-immersive-sheet`}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible
          ? "translate3d(0, 0, 0) scale(1)"
          : "translate3d(0, 30px, 0) scale(0.96)",
      }}
    >
      {panelTab === "lyrics" ? (
        <div key="tab-lyrics" className="vx-apple-tab-enter flex-1 min-h-0 flex flex-col">
          <LyricsView
            lyrics={lyrics}
            loading={lyricsLoading}
            positionSecs={playback.position_secs}
            isPlaying={playback.is_playing}
            offsetMs={lyricOffsetMs}
            active={immersiveOpen && panelTab === "lyrics"}
            mode="immersive"
            fontSize={fontSize}
            reducedMotion={prefersReduced}
            onSeek={(t) => seek(t)}
          />
        </div>
      ) : panelTab === "queue" ? (
        <div key="tab-queue" className="vx-apple-tab-enter flex-1 min-h-0 flex flex-col py-4">
          <div className="flex items-center justify-between pb-3">
            <span className="text-sm font-bold text-white">Up Next ({queue.length})</span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => refreshSmartUpNext()}
                title="Match Vibe"
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
              </button>
              {queue.length > 0 && (
                <button
                  onClick={() => clearQueue()}
                  title="Clear Queue"
                  className="p-2 rounded-full bg-white/10 hover:bg-rose-500/40 text-white cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto vx-scroll space-y-1 pr-1">
            {queue.map((item, idx) => {
              const active = idx === queueIndex;
              return (
                <div
                  key={`${item.id}-${idx}`}
                  onClick={() => playQueueIndex(idx)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    if (item.kind === "yt" && item.ytTrack) {
                      openContextMenu(e.clientX, e.clientY, { kind: "yt", track: item.ytTrack });
                    } else if (item.kind === "local" && item.localTrack) {
                      openContextMenu(e.clientX, e.clientY, { kind: "local", track: item.localTrack });
                    }
                  }}
                  className={`group flex items-center gap-3 p-2.5 rounded-2xl transition cursor-pointer ${
                    active ? "bg-white/15" : "hover:bg-white/10"
                  }`}
                >
                  <div className="w-10 h-10 rounded-lg overflow-hidden bg-white/10 shrink-0">
                    <ArtworkImage
                      src={item.artwork_url}
                      videoId={item.ytTrack?.video_id}
                      alt={item.title}
                      iconClassName="w-4 h-4 text-white/60"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-white truncate">{item.title}</div>
                    <div className="text-xs text-white/60 truncate">{item.artist}</div>
                  </div>
                  <div className="hidden group-hover:flex items-center gap-1">
                    {idx > 0 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          moveQueueItem(idx, idx - 1);
                        }}
                        className="p-1.5 rounded-lg hover:bg-white/15 text-white/80 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {idx < queue.length - 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          moveQueueItem(idx, idx + 1);
                        }}
                        className="p-1.5 rounded-lg hover:bg-white/15 text-white/80 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFromQueue(idx);
                      }}
                      className="p-1.5 rounded-lg hover:bg-rose-500/30 text-white/80 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <span className="group-hover:hidden text-xs font-mono-tech text-white/50">
                    {item.duration_secs > 0 ? formatTime(item.duration_secs) : ""}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div key="tab-related" className="vx-apple-tab-enter flex-1 min-h-0 flex flex-col py-4">
          <div className="pb-3 text-sm font-bold text-white">Related ({relatedTracks.length})</div>
          <div className="flex-1 min-h-0 overflow-y-auto vx-scroll space-y-1 pr-1">
            {relatedLoading ? (
              <TrackListSkeleton rows={6} compact />
            ) : (
              relatedTracks.map((rt) => (
                <div
                  key={rt.video_id}
                  onClick={() => playYtTrack(rt, undefined, true)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    openContextMenu(e.clientX, e.clientY, { kind: "yt", track: rt });
                  }}
                  className="group flex items-center gap-3 p-2.5 rounded-2xl hover:bg-white/10 transition cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-lg overflow-hidden bg-white/10 shrink-0">
                    <ArtworkImage
                      src={rt.thumbnail_url}
                      videoId={rt.video_id}
                      alt={rt.title}
                      iconClassName="w-4 h-4 text-white/60"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-white truncate">{rt.title}</div>
                    <div className="text-xs text-white/60 truncate">{rt.artist}</div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      addYtToQueue(rt);
                    }}
                    className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white opacity-0 group-hover:opacity-100 transition cursor-pointer"
                    title="Add to Queue"
                  >
                    <ListPlus className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div
      className={`fixed inset-0 z-50 bg-[#07070c] flex flex-col overflow-hidden vx-immersive-backdrop ${
        visible ? "pointer-events-auto" : "pointer-events-none"
      }`}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? "translate3d(0, 0, 0) scale(1)" : "translate3d(0, 18px, 0) scale(0.985)",
      }}
    >
      {/* Apple Music Full-Bleed Rich Blurred Artwork Mesh Background */}
      {artUrl ? (
        <div
          className="absolute inset-0 bg-cover bg-center blur-[110px] saturate-150 opacity-55 vx-mesh-bg pointer-events-none"
          style={{ backgroundImage: `url(${artUrl})` }}
        />
      ) : null}
      <div
        className="absolute inset-0 opacity-35 vx-mesh-bg pointer-events-none"
        style={{
          background:
            "radial-gradient(circle at 22% 30%, var(--vx-accent), transparent 55%), radial-gradient(circle at 76% 70%, var(--vx-accent-2), transparent 55%)",
        }}
      />
      <div className="absolute inset-0 bg-black/48 pointer-events-none" />

      {/* Top Draggable Bar: Centered Floating Pill Toolbar + Top-Right Window Navigation Buttons */}
      <div
        onMouseDown={(e) => {
          if (e.button !== 0 || e.detail >= 2) return;
          if ((e.target as HTMLElement | null)?.closest("button, input, a")) return;
          e.preventDefault();
          if (isTauriEnv()) api.startWindowDrag().catch(() => {});
        }}
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement | null)?.closest("button, input, a")) return;
          handleMaximize();
        }}
        className="relative z-30 h-14 px-4 flex items-center justify-between shrink-0 select-none cursor-grab active:cursor-grabbing"
      >
        <div className="w-24 shrink-0" />

        {/* Centered Floating Glass Pill Toolbar */}
        <div
          className="relative inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white/[0.11] backdrop-blur-2xl border border-white/15 shadow-2xl vx-immersive-pill"
          style={{
            opacity: visible ? 1 : 0,
            transform: visible ? "translate3d(0, 0, 0) scale(1)" : "translate3d(0, -14px, 0) scale(0.94)",
          }}
        >
          <button
            onClick={() => setPanelTab("lyrics")}
            aria-label="Lyrics"
            title="Lyrics"
            className={`w-9 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
              panelTab === "lyrics"
                ? "bg-white text-black shadow"
                : "text-white/75 hover:text-white hover:bg-white/10"
            }`}
          >
            <Mic2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => setPanelTab("queue")}
            aria-label="Up Next"
            title={`Up Next (${queue.length})`}
            className={`w-9 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
              panelTab === "queue"
                ? "bg-white text-black shadow"
                : "text-white/75 hover:text-white hover:bg-white/10"
            }`}
          >
            <ListOrdered className="w-4 h-4" />
          </button>
          <button
            onClick={() => setPanelTab("related")}
            aria-label="Related"
            title={`Related (${relatedTracks.length})`}
            className={`w-9 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
              panelTab === "related"
                ? "bg-white text-black shadow"
                : "text-white/75 hover:text-white hover:bg-white/10"
            }`}
          >
            <Compass className="w-4 h-4" />
          </button>

          <div className="w-px h-4 bg-white/15 mx-0.5" />

          <button
            onClick={() => setLyricsSettingsOpen((v) => !v)}
            aria-label="Lyrics & Layout Settings"
            title="Layout, Font Size & Sync"
            className={`w-9 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
              lyricsSettingsOpen
                ? "bg-white/25 text-white"
                : "text-white/75 hover:text-white hover:bg-white/10"
            }`}
          >
            <Settings2 className="w-4 h-4" />
          </button>

          <button
            onClick={() => setImmersiveOpen(false)}
            aria-label="Exit Full Lyrics"
            title="Back (Esc)"
            className="w-9 h-8 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/15 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Popover: Cover Layout (Left / Right / Hide), Font Size, Sync Offset & Sources */}
          {lyricsSettingsOpen && (
            <div className="absolute top-12 right-0 z-50 w-76 rounded-2xl bg-[#10121b]/95 backdrop-blur-2xl border border-white/15 shadow-2xl p-3.5 space-y-3 text-left">
              {/* Cover Panel Position / Hide */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-white/70">Cover & Controls</div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ["left", "Left"],
                      ["right", "Right"],
                      ["hide", "Hidden"],
                    ] as const
                  ).map(([opt, label]) => {
                    const active =
                      (opt === "hide" && !showCover) ||
                      (opt !== "hide" && showCover && coverSide === opt);
                    return (
                      <button
                        key={opt}
                        onClick={() => {
                          if (opt === "hide") {
                            updateAppSettings({ immersiveShowCover: false });
                          } else {
                            updateAppSettings({
                              immersiveShowCover: true,
                              immersiveCoverSide: opt,
                            });
                          }
                        }}
                        className={`py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                          active
                            ? "bg-white text-black"
                            : "bg-white/10 text-white/75 hover:bg-white/20"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Lyrics Font Size */}
              <div className="space-y-1.5 pt-2 border-t border-white/10">
                <div className="text-[11px] font-semibold text-white/70">Lyrics Font Size</div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      ["sm", "S"],
                      ["md", "M"],
                      ["lg", "L"],
                      ["xl", "XL"],
                    ] as const
                  ).map(([sz, label]) => (
                    <button
                      key={sz}
                      onClick={() => updateAppSettings({ lyricsFontSize: sz })}
                      className={`py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                        fontSize === sz
                          ? "bg-white text-black"
                          : "bg-white/10 text-white/75 hover:bg-white/20"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Vocal Sync Offset */}
              <div className="flex items-center justify-between pt-2 border-t border-white/10">
                <span className="text-[11px] font-semibold text-white/70">Vocal Sync</span>
                <div className="flex items-center gap-1 text-[11px] font-mono-tech">
                  <button
                    onClick={() => setLyricOffsetMs(lyricOffsetMs - 100)}
                    className="p-1 rounded-md bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => setLyricOffsetMs(0)}
                    className="w-14 text-center text-white hover:text-sky-300 cursor-pointer"
                  >
                    {lyricOffsetMs >= 0 ? `+${lyricOffsetMs}` : lyricOffsetMs}ms
                  </button>
                  <button
                    onClick={() => setLyricOffsetMs(lyricOffsetMs + 100)}
                    className="p-1 rounded-md bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Sources (Priority: Syllable > Word > Line > Unsynced) */}
              {lyricsCandidates.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  <div className="text-[11px] font-semibold text-white/70">
                    Sync Priority: Syllable → Word → Line
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {lyricsCandidates.map((cand) => (
                      <button
                        key={cand.id}
                        onClick={() => selectLyricsCandidate(cand.id)}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-semibold transition cursor-pointer ${
                          lyrics?.id === cand.id
                            ? "bg-white text-black"
                            : "bg-white/10 text-zinc-200 hover:bg-white/20"
                        }`}
                      >
                        {cand.source}
                        {cand.sync_type ? ` (${cand.sync_type})` : ""}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                <button
                  onClick={() => refetchLyrics()}
                  disabled={lyricsLoading}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] text-white cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${lyricsLoading ? "animate-spin" : ""}`} />
                  Refetch
                </button>
                <button
                  onClick={() => manualLyricsInputRef.current?.click()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] text-white cursor-pointer"
                >
                  <Upload className="w-3 h-3" />
                  Import .lrc
                </button>
                <input
                  ref={manualLyricsInputRef}
                  type="file"
                  accept=".lrc,.ttml,.xml,.txt"
                  onChange={handleManualLyricsFile}
                  className="hidden"
                />
              </div>
            </div>
          )}
        </div>

        {/* Top-Right Windows Navigation Controls */}
        <div className="flex items-center justify-end w-24 shrink-0">
          <button
            onClick={handleMinimize}
            aria-label="Minimize"
            className="w-8 h-8 flex items-center justify-center rounded-md text-white/70 hover:text-white hover:bg-white/15 transition cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleMaximize}
            aria-label="Maximize"
            className="w-8 h-8 flex items-center justify-center rounded-md text-white/70 hover:text-white hover:bg-white/15 transition cursor-pointer"
          >
            <Square className="w-3 h-3" />
          </button>
          <button
            onClick={handleCloseWindow}
            aria-label="Close App"
            className="w-8 h-8 flex items-center justify-center rounded-md text-white/70 hover:text-white hover:bg-rose-500/85 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Content Stage: Split (Cover Left or Right) OR Full-Width when Cover Hidden */}
      <div
        className={`relative z-10 flex-1 min-h-0 overflow-hidden px-6 sm:px-10 py-2 ${
          showCover ? "grid grid-cols-1 lg:grid-cols-12 gap-8 items-center" : "flex flex-col"
        }`}
      >
        {showCover && coverSide === "left" && coverPanel}
        {stagePanel}
        {showCover && coverSide === "right" && coverPanel}
      </div>

      {/* Compact Bottom Transport Dock ONLY when Cover Panel is Hidden */}
      {!showCover && (
        <div className="relative z-20 px-6 py-3 border-t border-white/[0.08] bg-black/35 backdrop-blur-xl shrink-0">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-6">
            <div className="flex items-center gap-3 w-56 min-w-0">
              <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 border border-white/15">
                <ArtworkImage src={artUrl} videoId={currentYtTrack?.video_id} alt={title} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">{title}</div>
                <div className="text-[11px] text-white/60 truncate">{artist}</div>
              </div>
            </div>
            <div className="flex-1 max-w-lg flex flex-col items-center gap-1">
              <div className="flex items-center gap-5">
                <button
                  onClick={() => prevTrack()}
                  className="p-1 text-white/80 hover:text-white cursor-pointer"
                >
                  <SkipBack className="w-4 h-4 fill-current" />
                </button>
                <button
                  onClick={() => togglePlayPause()}
                  className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center cursor-pointer"
                >
                  {playback.is_playing ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  )}
                </button>
                <button
                  onClick={() => nextTrack()}
                  className="p-1 text-white/80 hover:text-white cursor-pointer"
                >
                  <SkipForward className="w-4 h-4 fill-current" />
                </button>
              </div>
              <div className="w-full flex items-center gap-2 text-[10px] font-mono-tech text-white/55">
                <span>{formatTime(playback.position_secs)}</span>
                <input
                  type="range"
                  min={0}
                  max={playback.duration_secs || 1}
                  step={0.1}
                  value={playback.position_secs}
                  onChange={(e) => seek(parseFloat(e.target.value))}
                  className="flex-1 h-1 vx-slider"
                />
                <span>{formatTime(playback.duration_secs)}</span>
              </div>
            </div>
            <div className="w-20 hidden sm:block" />
          </div>
        </div>
      )}
    </div>
  );
};
