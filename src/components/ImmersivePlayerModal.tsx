import React, { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  X,
  Minus,
  Square,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Heart,
  ListOrdered,
  Compass,
  ListPlus,
  Wand2,
  Trash2,
  ArrowUp,
  ArrowDown,
  Settings2,
  FileText,
  PanelTop,
  Columns2,
  Maximize,
  Minimize,
} from "lucide-react";
import { useHarmonicStore } from "../store/useHarmonicStore";
import { ArtworkImage } from "./ArtworkImage";
import { MarqueeText } from "./MarqueeText";
import { LyricsView } from "./lyrics/LyricsView";
import { AmllBackground } from "./lyrics/AmllBackground";
import { LyricsSettingsModal } from "./lyrics/LyricsSettingsModal";
import { LocalLyricsModal } from "./lyrics/LocalLyricsModal";
import { Modal } from "./Modal";
import { TrackListSkeleton } from "./Skeletons";
import { api, artworkToUrl, formatTime, isTauriEnv } from "../lib/api";

export const ImmersivePlayerModal: React.FC = () => {
  const {
    immersiveOpen,
    setImmersiveOpen,
    currentTrack,
    currentYtTrack,
    currentRadio,
    ytFavoriteIds,
    playback,
    shuffle,
    repeatMode,
    queue,
    queueIndex,
    lyrics,
    lyricsLoading,
    lyricOffsetMs,
    relatedTracks,
    relatedLoading,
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
    toggleShuffle,
    cycleRepeat,
    toggleFavorite,
    toggleYtFavorite,
    nextTrack,
    prevTrack,
    seek,
    setVolume,
  } = useHarmonicStore();

  const [panelTab, setPanelTab] = useState<"lyrics" | "queue" | "related">("lyrics");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [localDbOpen, setLocalDbOpen] = useState(false);
  const [draggingPos, setDraggingPos] = useState<number | null>(null);
  const [osFullscreen, setOsFullscreen] = useState(false);
  const [mouseActive, setMouseActive] = useState(false);
  const mouseIdleTimerRef = React.useRef<number | null>(null);

  const handleStageMouseMove = () => {
    setMouseActive(true);
    if (mouseIdleTimerRef.current) window.clearTimeout(mouseIdleTimerRef.current);
    mouseIdleTimerRef.current = window.setTimeout(() => {
      setMouseActive(false);
    }, 2200);
  };

  useEffect(() => {
    return () => {
      if (mouseIdleTimerRef.current) window.clearTimeout(mouseIdleTimerRef.current);
    };
  }, []);

  const toggleOsFullscreen = async () => {
    if (!isTauriEnv()) return;
    try {
      const win = getCurrentWindow();
      const next = !(await win.isFullscreen());
      await win.setFullscreen(next);
      setOsFullscreen(next);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!immersiveOpen) {
      if (isTauriEnv() && osFullscreen) {
        getCurrentWindow()
          .setFullscreen(false)
          .then(() => setOsFullscreen(false))
          .catch(() => {});
      }
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F11") {
        e.preventDefault();
        toggleOsFullscreen();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [immersiveOpen, osFullscreen]);

  const prefersReduced =
    appSettings.reduceMotion ||
    (typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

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
      setSettingsOpen(false);
      setLocalDbOpen(false);
      if (prefersReduced) {
        setMounted(false);
        return;
      }
      const timer = window.setTimeout(() => {
        setMounted(false);
      }, 250);
      return () => window.clearTimeout(timer);
    }
  }, [immersiveOpen, prefersReduced]);

  if (!mounted) return null;

  const layoutMode = appSettings.immersiveLayoutMode ?? "split";
  const bgMode = appSettings.lyricsBackgroundMode ?? "dynamic";
  const bgEngine = appSettings.lyricsBackgroundEngine ?? "spicy";
  const bgBlur = appSettings.lyricsBackgroundBlur ?? 48;
  const maxFps = appSettings.lyricsLimitFps ? appSettings.lyricsMaxFps ?? 140 : null;

  const artUrl =
    currentYtTrack?.thumbnail_url || artworkToUrl(currentTrack?.artwork_path) || null;
  const title =
    currentYtTrack?.title ?? currentTrack?.title ?? currentRadio?.name ?? "Harmonic";
  const artist =
    currentYtTrack?.artist ?? currentTrack?.artist ?? currentRadio?.genre ?? "";

  const isFav = currentTrack
    ? currentTrack.is_favorite
    : currentYtTrack
    ? !!ytFavoriteIds[currentYtTrack.video_id]
    : false;

  const duration =
    playback.duration_secs ||
    currentYtTrack?.duration_secs ||
    currentTrack?.duration_secs ||
    0;
  const displayPos = draggingPos ?? playback.position_secs;
  const progressPct = duration > 0 ? Math.min(100, (displayPos / duration) * 100) : 0;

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

  const handleToggleFav = () => {
    if (currentTrack) toggleFavorite(currentTrack.id);
    else if (currentYtTrack) toggleYtFavorite(currentYtTrack);
  };

  const toggleLayoutMode = () => {
    updateAppSettings({
      immersiveLayoutMode: layoutMode === "split" ? "compact" : "split",
    });
  };

  // Reference-style Album Cover with Hover-Only Glass Overlay (Top Pill, Center Heart, Vertical Volume, Bottom Transport)
  const coverCard = (
    <div
      className="lg:col-span-5 flex flex-col items-center justify-center px-4 vx-immersive-art"
      style={{
        opacity: visible ? 1 : 0,
        transform: visible
          ? "translate3d(0, 0, 0) scale(1)"
          : "translate3d(0, 22px, 0) scale(0.92)",
      }}
    >
      <div className="w-80 sm:w-[448px] max-w-full space-y-4">
        {/* Square Rounded Cover Art + Hover Controls Overlay */}
        <div
          className="group/art relative aspect-square w-full rounded-2xl overflow-hidden shadow-2xl border border-white/12 bg-black/40"
          style={{ boxShadow: "0 28px 70px -16px rgba(0,0,0,0.72)" }}
        >
          <ArtworkImage
            src={artUrl}
            videoId={currentYtTrack?.video_id}
            alt={title}
            iconClassName="w-24 h-24 text-white/70"
            loading="eager"
          />

          {/* Hover-Only Glass Overlay — Group 1: Playback, Queue, Fullscreen, Exit */}
          <div className="absolute inset-0 bg-black/45 opacity-0 group-hover/art:opacity-100 transition-opacity duration-200 flex flex-col justify-between p-4">
            {/* Top Action Pill Row (Grouped cleanly: Queue, Related, True Fullscreen, Exit) */}
            <div className="flex items-center justify-center">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/50 backdrop-blur-xl border border-white/15 shadow-lg">
                <button
                  onClick={() => setPanelTab(panelTab === "queue" ? "lyrics" : "queue")}
                  aria-label="Up Next"
                  title="Up Next"
                  className={`w-8 h-8 rounded-full flex items-center justify-center vx-interactive cursor-pointer ${
                    panelTab === "queue"
                      ? "bg-white text-black"
                      : "text-white/80 hover:text-white hover:bg-white/15"
                  }`}
                >
                  <ListOrdered className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setPanelTab(panelTab === "related" ? "lyrics" : "related")}
                  aria-label="Related"
                  title="Related"
                  className={`w-8 h-8 rounded-full flex items-center justify-center vx-interactive cursor-pointer ${
                    panelTab === "related"
                      ? "bg-white text-black"
                      : "text-white/80 hover:text-white hover:bg-white/15"
                  }`}
                >
                  <Compass className="w-4 h-4" />
                </button>
                <div className="w-px h-4 bg-white/15 mx-0.5" />
                <button
                  onClick={toggleOsFullscreen}
                  aria-label="Toggle Monitor Fullscreen"
                  title={osFullscreen ? "Windowed Fullscreen (F11)" : "True Fullscreen (F11)"}
                  className={`w-8 h-8 rounded-full flex items-center justify-center vx-interactive cursor-pointer ${
                    osFullscreen
                      ? "bg-white text-black"
                      : "text-white/80 hover:text-white hover:bg-white/15"
                  }`}
                >
                  {osFullscreen ? (
                    <Minimize className="w-4 h-4" />
                  ) : (
                    <Maximize className="w-4 h-4" />
                  )}
                </button>
                <button
                  onClick={() => setImmersiveOpen(false)}
                  aria-label="Exit Cinema View"
                  title="Exit (Esc)"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/20 vx-interactive cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Center: Big Translucent Heart + Right Vertical Volume Bar */}
            <div className="relative flex-1 flex items-center justify-center">
              {(currentTrack || currentYtTrack) && (
                <button
                  onClick={handleToggleFav}
                  aria-label="Favorite"
                  title={isFav ? "Remove from Favorites" : "Add to Favorites"}
                  className="p-3 rounded-full vx-interactive cursor-pointer"
                >
                  <Heart
                    className={`w-28 h-28 drop-shadow-2xl transition-all duration-200 ${
                      isFav
                        ? "fill-white text-white scale-105"
                        : "fill-white/35 text-white/60 hover:fill-white/60"
                    }`}
                  />
                </button>
              )}

              {/* Vertical Volume Slider on Right Edge */}
              <div
                className="absolute right-1.5 top-1/2 -translate-y-1/2 h-36 w-4 rounded-full bg-white/20 backdrop-blur-md flex items-end overflow-hidden p-0.5 cursor-pointer"
                title={`Volume: ${Math.round((playback.muted ? 0 : playback.volume) * 100)}%`}
              >
                <div
                  className="w-full rounded-full bg-white transition-[height] duration-75"
                  style={{ height: `${(playback.muted ? 0 : playback.volume) * 100}%` }}
                />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={playback.muted ? 0 : playback.volume}
                  onChange={(e) => setVolume(parseFloat(e.target.value))}
                  aria-label="Volume"
                  className="absolute inset-0 opacity-0 cursor-pointer"
                  style={{ writingMode: "vertical-lr", direction: "rtl" }}
                />
              </div>
            </div>

            {/* Bottom Transport Row inside Cover Hover (+25% larger) */}
            <div className="flex items-center justify-center gap-5 pb-1">
              <button
                onClick={toggleShuffle}
                aria-label="Shuffle"
                className={`p-2 rounded-full vx-interactive cursor-pointer ${
                  shuffle ? "text-white" : "text-white/55 hover:text-white"
                }`}
              >
                <Shuffle className="w-5 h-5" />
              </button>
              <button
                onClick={() => prevTrack()}
                aria-label="Previous"
                className="p-2 rounded-full text-white/90 hover:text-white vx-interactive cursor-pointer"
              >
                <SkipBack className="w-6 h-6 fill-current" />
              </button>
              <button
                onClick={() => togglePlayPause()}
                aria-label={playback.is_playing ? "Pause" : "Play"}
                className="w-14 h-14 rounded-full bg-white/95 text-black flex items-center justify-center shadow-xl hover:scale-105 vx-interactive cursor-pointer"
              >
                {playback.is_playing ? (
                  <Pause className="w-6 h-6 fill-current" />
                ) : (
                  <Play className="w-6 h-6 fill-current ml-0.5" />
                )}
              </button>
              <button
                onClick={() => nextTrack()}
                aria-label="Next"
                className="p-2 rounded-full text-white/90 hover:text-white vx-interactive cursor-pointer"
              >
                <SkipForward className="w-6 h-6 fill-current" />
              </button>
              <button
                onClick={cycleRepeat}
                aria-label="Repeat"
                className={`p-2 rounded-full vx-interactive cursor-pointer ${
                  repeatMode !== "off" ? "text-white" : "text-white/55 hover:text-white"
                }`}
              >
                {repeatMode === "one" ? (
                  <Repeat1 className="w-5 h-5" />
                ) : (
                  <Repeat className="w-5 h-5" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Sleek Minimal Progress Bar right below Cover (+25% scaled) */}
        <div className="space-y-1.5">
          <div className="relative h-3.5 flex items-center group">
            <div className="w-full h-1.5 rounded-full bg-white/20 overflow-hidden">
              <div
                className="h-full rounded-full bg-white transition-[width] duration-75"
                style={{ width: `${currentRadio ? 100 : progressPct}%` }}
              />
            </div>
            {!currentRadio && duration > 0 && (
              <input
                type="range"
                min={0}
                max={duration}
                step={0.1}
                value={displayPos}
                onChange={(e) => setDraggingPos(parseFloat(e.target.value))}
                onMouseUp={(e) => {
                  const val = parseFloat((e.target as HTMLInputElement).value);
                  setDraggingPos(null);
                  seek(val);
                }}
                aria-label="Seek"
                className="absolute inset-0 w-full opacity-0 cursor-pointer"
              />
            )}
          </div>
          <div className="flex items-center justify-between text-xs font-mono-tech text-white/65">
            <span>{currentRadio ? "LIVE" : formatTime(displayPos)}</span>
            <span>{currentRadio ? "∞" : formatTime(duration)}</span>
          </div>
        </div>

        {/* Marquee Title & Artist (+25% larger) */}
        <div className="space-y-1">
          <MarqueeText
            text={title}
            className="font-display font-bold text-2xl sm:text-[26px] text-white tracking-tight"
          />
          <MarqueeText text={artist} className="text-base text-white/65" />
        </div>
      </div>
    </div>
  );

  // Compact Top Header Layout (matches 01:24 - 01:26 of reference video)
  const compactHeader = (
    <div className="max-w-4xl w-full mx-auto px-4 pt-1 pb-3 flex items-center justify-between gap-4 shrink-0">
      <div className="flex items-center gap-3.5 min-w-0 flex-1">
        <div className="w-12 h-12 rounded-xl overflow-hidden shadow-lg border border-white/15 shrink-0">
          <ArtworkImage
            src={artUrl}
            videoId={currentYtTrack?.video_id}
            alt={title}
            iconClassName="w-5 h-5 text-white/70"
            loading="eager"
          />
        </div>
        <div className="min-w-0 flex-1">
          <MarqueeText text={title} className="font-display font-bold text-base text-white" />
          <MarqueeText text={artist} className="text-xs text-white/65" />
        </div>
      </div>

      <div className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white/[0.1] backdrop-blur-xl border border-white/15 shrink-0">
        <button
          onClick={() => togglePlayPause()}
          aria-label={playback.is_playing ? "Pause" : "Play"}
          className="w-7 h-7 rounded-full bg-white text-black flex items-center justify-center vx-interactive cursor-pointer"
        >
          {playback.is_playing ? (
            <Pause className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
          )}
        </button>
        <button
          onClick={() => setPanelTab(panelTab === "queue" ? "lyrics" : "queue")}
          aria-label="Up Next"
          title="Up Next"
          className={`w-7 h-7 rounded-full flex items-center justify-center vx-interactive cursor-pointer ${
            panelTab === "queue" ? "bg-white text-black" : "text-white/80 hover:bg-white/15"
          }`}
        >
          <ListOrdered className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={toggleLayoutMode}
          aria-label="Switch to Split Layout"
          title="Switch to Split Layout"
          className="w-7 h-7 rounded-full flex items-center justify-center text-white/80 hover:bg-white/15 vx-interactive cursor-pointer"
        >
          <Columns2 className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => setLocalDbOpen(true)}
          aria-label="LocalLyrics DB"
          title="LocalLyrics DB"
          className="w-7 h-7 rounded-full flex items-center justify-center text-white/80 hover:bg-white/15 vx-interactive cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => setSettingsOpen(true)}
          aria-label="Lyrics Settings"
          title="Lyrics Settings"
          className="w-7 h-7 rounded-full flex items-center justify-center text-white/80 hover:bg-white/15 vx-interactive cursor-pointer"
        >
          <Settings2 className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={toggleOsFullscreen}
          aria-label="Toggle Monitor Fullscreen"
          title={osFullscreen ? "Windowed Fullscreen (F11)" : "True Fullscreen (F11)"}
          className={`w-7 h-7 rounded-full flex items-center justify-center vx-interactive cursor-pointer ${
            osFullscreen ? "bg-white text-black" : "text-white/80 hover:bg-white/15"
          }`}
        >
          {osFullscreen ? (
            <Minimize className="w-3.5 h-3.5" />
          ) : (
            <Maximize className="w-3.5 h-3.5" />
          )}
        </button>
        <button
          onClick={() => setImmersiveOpen(false)}
          aria-label="Exit Cinema View"
          title="Exit (Esc)"
          className="w-7 h-7 rounded-full flex items-center justify-center text-white/80 hover:bg-white/20 vx-interactive cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );

  const stagePanel = (
    <div
      className={`${
        layoutMode === "split" ? "lg:col-span-7" : "max-w-4xl w-full mx-auto flex-1"
      } relative h-full min-h-0 overflow-hidden flex flex-col vx-immersive-sheet`}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible
          ? "translate3d(0, 0, 0) scale(1)"
          : "translate3d(0, 26px, 0) scale(0.97)",
      }}
    >
      {/* Group 2: Lyrics & Layout Floating Pill on Lyrics Side (ONLY appears on mouse movement!) */}
      {layoutMode === "split" && (
        <div
          className={`absolute top-2 right-2 z-20 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-black/45 backdrop-blur-xl border border-white/15 shadow-lg transition-all duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            mouseActive
              ? "opacity-100 translate-y-0 pointer-events-auto"
              : "opacity-0 -translate-y-1.5 pointer-events-none"
          }`}
        >
          <button
            onClick={toggleLayoutMode}
            aria-label="Switch Layout"
            title="Switch Split / Compact Layout"
            className="w-7 h-7 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/15 vx-interactive cursor-pointer"
          >
            <PanelTop className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setLocalDbOpen(true)}
            aria-label="LocalLyrics DB"
            title="LocalLyrics DB (TTML / LRC)"
            className="w-7 h-7 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/15 vx-interactive cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setSettingsOpen(true)}
            aria-label="Lyrics Settings"
            title="Lyrics Settings"
            className="w-7 h-7 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/15 vx-interactive cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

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
            fontSize={appSettings.lyricsFontSize ?? "md"}
            reducedMotion={prefersReduced}
            onSeek={(t) => seek(t)}
          />
        </div>
      ) : panelTab === "queue" ? (
        <div key="tab-queue" className="vx-apple-tab-enter flex-1 min-h-0 flex flex-col py-6 px-2">
          <div className="flex items-center justify-between pb-3">
            <div>
              <div className="text-base font-display font-bold text-white">Up Next</div>
              <div className="text-xs uppercase tracking-wider text-white/45 font-semibold">
                Autoplay • {queue.length}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => refreshSmartUpNext()}
                title="Match Vibe"
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white vx-interactive cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
              </button>
              {queue.length > 0 && (
                <button
                  onClick={() => clearQueue()}
                  title="Clear Queue"
                  className="p-2 rounded-full bg-white/10 hover:bg-rose-500/40 text-white vx-interactive cursor-pointer"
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
                      openContextMenu(e.clientX, e.clientY, {
                        kind: "local",
                        track: item.localTrack,
                      });
                    }
                  }}
                  className={`group flex items-center gap-3 p-2.5 rounded-2xl vx-interactive cursor-pointer ${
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
        <div
          key="tab-related"
          className="vx-apple-tab-enter flex-1 min-h-0 flex flex-col py-6 px-2"
        >
          <div className="pb-3 text-base font-display font-bold text-white">
            Related ({relatedTracks.length})
          </div>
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
                  className="group flex items-center gap-3 p-2.5 rounded-2xl hover:bg-white/10 vx-interactive cursor-pointer"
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
                    aria-label={`Add ${rt.title} to Queue`}
                    className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white opacity-0 group-hover:opacity-100 vx-interactive cursor-pointer"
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
    <Modal
      open={immersiveOpen}
      keepMounted={mounted}
      onClose={() => setImmersiveOpen(false)}
      title={`Cinema View — ${title}`}
      backdropClassName={null}
      initialFocus="panel"
      onPanelMouseMove={handleStageMouseMove}
      className={`fixed inset-0 z-50 bg-[#07070c] flex flex-col overflow-hidden vx-immersive-backdrop ${
        visible ? "pointer-events-auto" : "pointer-events-none"
      }`}
      panelStyle={{
        opacity: visible ? 1 : 0,
        transform: visible
          ? "translate3d(0, 0, 0) scale(1)"
          : "translate3d(0, 14px, 0) scale(0.985)",
      }}
    >
      {/* Dynamic Lyrics Background (Spicy Kawarp / AMLL WebGL) */}
      <AmllBackground
        imageUrl={artUrl}
        mode={bgMode}
        engine={bgEngine}
        blurPx={bgBlur}
        active={immersiveOpen}
        playing={playback.is_playing}
        hasLyric={!!lyrics && lyrics.lines.length > 0}
        reducedMotion={prefersReduced}
        maxFps={maxFps}
      />

      {/* Slim Invisible Top Drag Strip + Window Nav Buttons */}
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
        className="group/topbar relative z-30 h-10 px-3 flex items-center justify-end shrink-0 select-none cursor-grab active:cursor-grabbing"
      >
        {/* Top-Right Window Nav: Hidden by default, smoothly revealed on hover */}
        <div className="flex items-center opacity-0 group-hover/topbar:opacity-100 hover:opacity-100 transition-opacity duration-200">
          <button
            onClick={handleMinimize}
            aria-label="Minimize"
            className="w-8 h-8 flex items-center justify-center rounded-md text-white/65 hover:text-white hover:bg-white/15 vx-interactive cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleMaximize}
            aria-label="Maximize"
            className="w-8 h-8 flex items-center justify-center rounded-md text-white/65 hover:text-white hover:bg-white/15 vx-interactive cursor-pointer"
          >
            <Square className="w-3 h-3" />
          </button>
          <button
            onClick={handleCloseWindow}
            aria-label="Close App"
            className="w-8 h-8 flex items-center justify-center rounded-md text-white/65 hover:text-white hover:bg-rose-500/85 vx-interactive cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Compact Top Header when in Compact Layout */}
      {layoutMode === "compact" && <div className="relative z-20">{compactHeader}</div>}

      {/* Main Content Stage */}
      <div
        className={`relative z-10 flex-1 min-h-0 overflow-hidden px-6 sm:px-12 pb-6 ${
          layoutMode === "split"
            ? "grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
            : "flex flex-col"
        }`}
      >
        {layoutMode === "split" && coverCard}
        {stagePanel}
      </div>

      {/* Floating Frosted Lyrics Settings & LocalLyrics DB Modals */}
      <LyricsSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <LocalLyricsModal open={localDbOpen} onClose={() => setLocalDbOpen(false)} />
    </Modal>
  );
};
