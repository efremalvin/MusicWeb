import React, { useState } from "react";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Volume2,
  VolumeX,
  Heart,
  Maximize2,
  ListOrdered,
  Mic2,
  Loader2,
  Download,
  Gauge,
  Check,
} from "lucide-react";
import { useHarmonicStore } from "../store/useHarmonicStore";
import { ArtworkImage } from "./ArtworkImage";
import { artworkToUrl, formatTime } from "../lib/api";
import { AUDIO_QUALITY_TIERS, getQualityTierInfo } from "../lib/audioQuality";

export const PlayerBar: React.FC = () => {
  const {
    currentTrack,
    currentYtTrack,
    currentRadio,
    ytResolvingId,
    ytDownloadingIds,
    ytFavoriteIds,
    playback,
    shuffle,
    repeatMode,
    togglePlayPause,
    nextTrack,
    prevTrack,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    toggleFavorite,
    toggleYtFavorite,
    downloadYtTrackFlac,
    activeTab,
    setActiveTab,
    immersiveOpen,
    setImmersiveOpen,
    rightPanelOpen,
    setRightPanelOpen,
    bridgeConfig,
    updateBridgeConfig,
    playYtTrack,
  } = useHarmonicStore();

  const [draggingPos, setDraggingPos] = useState<number | null>(null);
  const [qualityMenuOpen, setQualityMenuOpen] = useState(false);
  const activeTier = getQualityTierInfo(bridgeConfig.stream_quality);

  const artUrl =
    currentYtTrack?.thumbnail_url || artworkToUrl(currentTrack?.artwork_path) || null;
  const displayPos = ytResolvingId ? 0 : draggingPos ?? playback.position_secs;
  const duration =
    playback.duration_secs ||
    currentYtTrack?.duration_secs ||
    currentTrack?.duration_secs ||
    0;
  const progressPct = duration > 0 ? Math.min(100, (displayPos / duration) * 100) : 0;

  const title =
    currentYtTrack?.title ?? currentTrack?.title ?? currentRadio?.name ?? "Harmonic";
  const subtitle =
    currentYtTrack?.artist ?? currentTrack?.artist ?? currentRadio?.genre ?? "";

  const isResolving = !!ytResolvingId;
  const downloading = currentYtTrack ? !!ytDownloadingIds[currentYtTrack.video_id] : false;
  const isFav = currentTrack
    ? currentTrack.is_favorite
    : currentYtTrack
    ? !!ytFavoriteIds[currentYtTrack.video_id]
    : false;

  return (
    <footer className="h-[74px] mb-14 md:mb-0 shrink-0 px-3 sm:px-4 flex items-center justify-between gap-3 sm:gap-4 border-t border-border-subtle vx-chrome z-30">
      {/* Left: Artwork + Title + Artist + Compact Icons */}
      <div className="flex items-center gap-2.5 sm:gap-3 w-[160px] sm:w-[230px] lg:w-[280px] shrink-0">
        <button
          onClick={() => setImmersiveOpen(true)}
          aria-label="Open Fullscreen Lyrics"
          title="Fullscreen Lyrics (L)"
          className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-xl overflow-hidden shrink-0 border border-border-strong group cursor-pointer shadow-md vx-interactive"
        >
          <ArtworkImage
            src={artUrl}
            videoId={currentYtTrack?.video_id}
            alt={title}
            iconClassName="w-6 h-6 text-white/80"
            spin={playback.is_playing}
            loading="eager"
          />
          <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
            <Maximize2 className="w-4 h-4 text-white" />
          </div>
        </button>

        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-primary truncate" title={title}>
            {title}
          </div>
          <div className="text-xs text-muted truncate" title={subtitle}>
            {subtitle}
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {(currentTrack || currentYtTrack) && (
            <button
              onClick={() => {
                if (currentTrack) toggleFavorite(currentTrack.id);
                else if (currentYtTrack) toggleYtFavorite(currentYtTrack);
              }}
              aria-label="Favorite"
              title="Love Track"
              className="p-1.5 rounded-lg hover:bg-surface-3 transition cursor-pointer"
            >
              <Heart
                className={`w-4 h-4 ${
                  isFav ? "fill-danger text-danger" : "text-muted hover:text-primary"
                }`}
              />
            </button>
          )}
          {currentYtTrack && (
            <button
              onClick={() => downloadYtTrackFlac(currentYtTrack)}
              disabled={downloading}
              aria-label="Save Offline FLAC"
              title="Save Offline as 24-bit FLAC"
              className="p-1.5 rounded-lg text-muted hover:text-primary hover:bg-surface-3 transition cursor-pointer"
            >
              {downloading ? (
                <Loader2 className="w-4 h-4 animate-spin text-info" />
              ) : (
                <Download className="w-4 h-4" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Center: Transport + Sleek Scrubber */}
      <div className="flex-1 max-w-xl flex flex-col items-center gap-1">
        <div className="flex items-center gap-4">
          <button
            onClick={toggleShuffle}
            aria-label="Shuffle"
            title="Shuffle"
            className={`p-1.5 rounded-lg transition cursor-pointer ${
              shuffle ? "text-[var(--vx-accent-2)]" : "text-muted hover:text-primary"
            }`}
          >
            <Shuffle className="w-4 h-4" />
          </button>

          <button
            onClick={() => prevTrack()}
            aria-label="Previous"
            title="Previous (Ctrl+←)"
            className="p-1.5 rounded-lg text-primary hover:bg-surface-3 transition cursor-pointer"
          >
            <SkipBack className="w-4 h-4 fill-current" />
          </button>

          <button
            onClick={() => togglePlayPause()}
            aria-label={playback.is_playing ? "Pause" : "Play"}
            title="Play / Pause (Space)"
            className="w-9 h-9 rounded-full flex items-center justify-center bg-primary text-[var(--vx-bg)] shadow-md transition hover:scale-105 active:scale-95 cursor-pointer"
          >
            {isResolving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : playback.is_playing ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            onClick={() => nextTrack()}
            aria-label="Next"
            title="Next (Ctrl+→)"
            className="p-1.5 rounded-lg text-primary hover:bg-surface-3 transition cursor-pointer"
          >
            <SkipForward className="w-4 h-4 fill-current" />
          </button>

          <button
            onClick={cycleRepeat}
            aria-label={`Repeat: ${repeatMode}`}
            title={`Repeat: ${repeatMode}`}
            className={`p-1.5 rounded-lg transition cursor-pointer ${
              repeatMode !== "off" ? "text-[var(--vx-accent-2)]" : "text-muted hover:text-primary"
            }`}
          >
            {repeatMode === "one" ? (
              <Repeat1 className="w-4 h-4" />
            ) : (
              <Repeat className="w-4 h-4" />
            )}
          </button>
        </div>

        <div className="w-full flex items-center gap-2">
          <span className="text-xs font-mono-tech text-muted w-9 text-right">
            {currentRadio ? "LIVE" : formatTime(displayPos)}
          </span>
          <div className="relative flex-1 h-3.5 flex items-center group">
            <div className="w-full h-1 rounded-full bg-surface-3 overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-75"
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
                aria-label="Seek"
                onChange={(e) => setDraggingPos(parseFloat(e.target.value))}
                onMouseUp={(e) => {
                  const val = parseFloat((e.target as HTMLInputElement).value);
                  setDraggingPos(null);
                  seek(val);
                }}
                onKeyUp={(e) => {
                  const val = parseFloat((e.target as HTMLInputElement).value);
                  setDraggingPos(null);
                  seek(val);
                }}
                className="absolute inset-0 w-full opacity-0 cursor-pointer"
              />
            )}
          </div>
          <span className="text-xs font-mono-tech text-muted w-9">
            {currentRadio ? "∞" : formatTime(duration)}
          </span>
        </div>
      </div>

      {/* Right: Clean Icon-Only Controls (Consistent Active Accent Fill) + Volume */}
      <div className="hidden sm:flex items-center justify-end gap-1 shrink-0">
        <div className="relative">
          <button
            onClick={() => setQualityMenuOpen((v) => !v)}
            aria-label={`Audio Quality: ${activeTier.label}`}
            title={`Quality: ${activeTier.label} (${activeTier.dataUsage})`}
            className={`p-2 rounded-lg vx-interactive cursor-pointer ${
              qualityMenuOpen
                ? "text-[var(--vx-accent)]"
                : "text-muted hover:text-primary hover:bg-surface-3"
            }`}
            style={
              qualityMenuOpen
                ? { background: "color-mix(in srgb, var(--vx-accent) 18%, transparent)" }
                : undefined
            }
          >
            <Gauge className="w-4 h-4" />
          </button>

          {qualityMenuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setQualityMenuOpen(false)} />
              <div className="absolute right-0 bottom-11 z-50 w-72 rounded-2xl vx-glass-strong border border-border-strong shadow-2xl p-2 space-y-1">
                <div className="px-2.5 py-1.5 border-b border-border-subtle flex items-center justify-between">
                  <span className="text-xs font-bold text-primary">Streaming Quality</span>
                  <span className="text-xs font-mono-tech text-muted">
                    {activeTier.dataUsage}
                  </span>
                </div>
                {AUDIO_QUALITY_TIERS.map((tier) => {
                  const selected = bridgeConfig.stream_quality === tier.id;
                  return (
                    <button
                      key={tier.id}
                      onClick={async () => {
                        await updateBridgeConfig({ stream_quality: tier.id });
                        setQualityMenuOpen(false);
                      }}
                      className={`w-full text-left p-2 rounded-xl transition cursor-pointer flex items-start gap-2 ${
                        selected
                          ? "bg-[var(--vx-accent)]/18 border border-[var(--vx-accent)]/50"
                          : "vx-hover border border-transparent"
                      }`}
                    >
                      <div className="mt-0.5 w-4 shrink-0">
                        {selected && <Check className="w-3.5 h-3.5 text-accent-2" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-primary">{tier.label}</span>
                          <span className="text-xs font-mono-tech text-muted">
                            {tier.dataUsage}
                          </span>
                        </div>
                        <div className="text-xs text-muted leading-snug mt-0.5">
                          {tier.bitrateLabel}
                        </div>
                      </div>
                    </button>
                  );
                })}
                {currentYtTrack && (
                  <button
                    onClick={() => {
                      setQualityMenuOpen(false);
                      playYtTrack(currentYtTrack, undefined, false);
                    }}
                    className="w-full mt-1 py-1.5 rounded-xl text-xs font-semibold bg-surface-3 hover:bg-surface-hover text-primary border border-border-subtle cursor-pointer"
                  >
                    Apply to Current Track
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        <button
          onClick={() => setActiveTab(activeTab === "lyrics" ? "discover" : "lyrics")}
          aria-label="Lyrics"
          title="Inline Lyrics"
          className={`p-2 rounded-lg vx-interactive cursor-pointer ${
            activeTab === "lyrics"
              ? "text-[var(--vx-accent)]"
              : "text-muted hover:text-primary hover:bg-surface-3"
          }`}
          style={
            activeTab === "lyrics"
              ? { background: "color-mix(in srgb, var(--vx-accent) 18%, transparent)" }
              : undefined
          }
        >
          <Mic2 className="w-4 h-4" />
        </button>

        <button
          onClick={() => setRightPanelOpen(!rightPanelOpen)}
          aria-label="Queue"
          title="Queue & Related"
          className={`p-2 rounded-lg vx-interactive cursor-pointer ${
            rightPanelOpen
              ? "text-[var(--vx-accent)]"
              : "text-muted hover:text-primary hover:bg-surface-3"
          }`}
          style={
            rightPanelOpen
              ? { background: "color-mix(in srgb, var(--vx-accent) 18%, transparent)" }
              : undefined
          }
        >
          <ListOrdered className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1 pl-1">
          <button
            onClick={() => toggleMute()}
            aria-label={playback.muted ? "Unmute" : "Mute"}
            title="Mute (M)"
            className="p-1.5 rounded-lg text-muted hover:text-primary vx-interactive cursor-pointer"
          >
            {playback.muted || playback.volume === 0 ? (
              <VolumeX className="w-4 h-4 text-danger" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={playback.muted ? 0 : playback.volume}
            onChange={(e) => setVolume(parseFloat(e.target.value))}
            className="w-20 h-1 vx-slider"
            aria-label="Volume"
          />
        </div>

        <button
          onClick={() => setImmersiveOpen(!immersiveOpen)}
          aria-label="Fullscreen"
          title="Fullscreen (L)"
          className={`p-2 rounded-lg vx-interactive cursor-pointer ${
            immersiveOpen
              ? "text-[var(--vx-accent)]"
              : "text-muted hover:text-primary hover:bg-surface-3"
          }`}
          style={
            immersiveOpen
              ? { background: "color-mix(in srgb, var(--vx-accent) 18%, transparent)" }
              : undefined
          }
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>
    </footer>
  );
};
