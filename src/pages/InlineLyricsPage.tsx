import React, { useState } from "react";
import { Maximize2, Settings2, FileText } from "lucide-react";
import { useHarmonicStore } from "../store/useHarmonicStore";
import { AmllBackground } from "../components/lyrics/AmllBackground";
import { LyricsView } from "../components/lyrics/LyricsView";
import { LyricsSettingsModal } from "../components/lyrics/LyricsSettingsModal";
import { LocalLyricsModal } from "../components/lyrics/LocalLyricsModal";
import { artworkToUrl } from "../lib/api";

/**
 * Inline Main-Canvas Lyrics Page (matches 01:44 - 01:48 of reference video).
 * Displays large fluid lyrics with the animated swirl background directly inside
 * the central Spotify rounded panel while keeping Sidebar & Now Playing visible.
 */
export const InlineLyricsPage: React.FC = () => {
  const {
    currentTrack,
    currentYtTrack,
    playback,
    lyrics,
    lyricsLoading,
    lyricOffsetMs,
    appSettings,
    immersiveOpen,
    setImmersiveOpen,
    seek,
  } = useHarmonicStore();

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [localDbOpen, setLocalDbOpen] = useState(false);

  const artUrl =
    currentYtTrack?.thumbnail_url || artworkToUrl(currentTrack?.artwork_path) || null;
  const bgMode = appSettings.lyricsBackgroundMode ?? "dynamic";
  const bgEngine = appSettings.lyricsBackgroundEngine ?? "spicy";
  const bgBlur = appSettings.lyricsBackgroundBlur ?? 48;
  const maxFps = appSettings.lyricsLimitFps ? appSettings.lyricsMaxFps ?? 140 : null;
  const prefersReduced =
    appSettings.reduceMotion ||
    (typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

  return (
    <div className="relative h-full w-full flex flex-col overflow-hidden bg-[#07070c]">
      <AmllBackground
        imageUrl={artUrl}
        mode={bgMode}
        engine={bgEngine}
        blurPx={bgBlur}
        active={!immersiveOpen}
        playing={!immersiveOpen && playback.is_playing}
        hasLyric={!!lyrics && lyrics.lines.length > 0}
        reducedMotion={prefersReduced}
        maxFps={maxFps}
      />

      {/* Floating Subtle Action Pill (Top-Right) */}
      <div className="absolute top-3.5 right-4 z-20 inline-flex items-center gap-1 px-1.5 py-1 rounded-full bg-black/35 backdrop-blur-xl border border-white/15">
        <button
          onClick={() => setLocalDbOpen(true)}
          aria-label="LocalLyrics DB"
          title="LocalLyrics DB (TTML / LRC)"
          className="w-7 h-7 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/15 vx-interactive cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => setSettingsOpen(true)}
          aria-label="Lyrics Settings"
          title="Lyrics Settings"
          className="w-7 h-7 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/15 vx-interactive cursor-pointer"
        >
          <Settings2 className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => setImmersiveOpen(true)}
          aria-label="Cinema Fullscreen"
          title="Cinema Fullscreen (L)"
          className="w-7 h-7 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/15 vx-interactive cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Main Lyric 2.mp4-Matched Fluid Lyrics Stream */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col max-w-4xl w-full mx-auto px-4 sm:px-8">
        <LyricsView
          lyrics={lyrics}
          loading={lyricsLoading}
          positionSecs={playback.position_secs}
          isPlaying={playback.is_playing}
          offsetMs={lyricOffsetMs}
          active={!immersiveOpen}
          mode="immersive"
          fontSize={appSettings.lyricsFontSize ?? "md"}
          reducedMotion={prefersReduced}
          onSeek={(t) => seek(t)}
        />
      </div>

      <LyricsSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <LocalLyricsModal open={localDbOpen} onClose={() => setLocalDbOpen(false)} />
    </div>
  );
};
