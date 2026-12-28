import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { Mic2 } from "lucide-react";
import { LyricPlayer, type LyricPlayerRef } from "@applemusic-like-lyrics/react";
import type { LyricLine as AmllLyricLine } from "@applemusic-like-lyrics/core";
import { LyricsResult } from "../../types";
import { useHarmonicStore } from "../../store/useHarmonicStore";
import { LyricsView } from "./LyricsView";
import { LyricsSkeleton } from "../Skeletons";

const AUDIO_LATENCY_COMP_SECS = 0.22;
const SPRING_X = { mass: 1, stiffness: 170, damping: 24, soft: false };
const SPRING_Y = { mass: 1, stiffness: 165, damping: 24, soft: false };
const SPRING_SCALE = { mass: 1, stiffness: 175, damping: 23, soft: false };
const PLAYER_STYLE: React.CSSProperties = { width: "100%", height: "100%" };

interface AmllLyricsStageProps {
  lyrics: LyricsResult | null;
  loading: boolean;
  positionSecs: number;
  isPlaying: boolean;
  offsetMs: number;
  active: boolean;
  reducedMotion?: boolean;
  onSeek: (targetTimeSecs: number) => void;
}

/**
 * Zero-React-re-render Apple Music-Like Lyrics (@applemusic-like-lyrics/react) stage.
 * Drives AMLL's native DOM/spring engine directly via `lyricPlayerRef.current.lyricPlayer.setCurrentTime()`
 * instead of triggering React state reconciliation 60-240x/sec, slashing CPU & iGPU overhead.
 */
export const AmllLyricsStage: React.FC<AmllLyricsStageProps> = ({
  lyrics,
  loading,
  positionSecs,
  isPlaying,
  offsetMs,
  active,
  reducedMotion = false,
  onSeek,
}) => {
  const { appSettings } = useHarmonicStore();
  const playerRef = useRef<LyricPlayerRef | null>(null);

  const globalOffsetMs = appSettings.lyricsGlobalOffsetMs ?? 0;
  const totalOffsetMs = offsetMs + globalOffsetMs;
  const maxFps = appSettings.lyricsLimitFps ? appSettings.lyricsMaxFps ?? 60 : null;
  const smoothScroll = appSettings.lyricsSmoothScroll ?? true;
  const seekCompSecs = appSettings.lyricsSeekCompensation ?? true ? 0.3 : 0;
  const sizePct = appSettings.lyricsSizePct ?? 100;
  const visualStyle = appSettings.lyricsVisualStyle ?? "spring";
  const fadePast = appSettings.lyricsFadePast ?? false;
  const useSystemFont = appSettings.lyricsUseSystemFont ?? false;

  // Imperative clock anchor (zero React setState per frame!)
  const anchorPosRef = useRef<number>(
    Math.max(0, positionSecs - AUDIO_LATENCY_COMP_SECS + totalOffsetMs / 1000)
  );
  const anchorPerfRef = useRef<number>(performance.now());
  const lastPushedMsRef = useRef<number>(0);

  // Sync anchor on backend 10Hz ticks; hard-snap on user seeks (> 0.35s)
  useEffect(() => {
    const target = Math.max(0, positionSecs - AUDIO_LATENCY_COMP_SECS + totalOffsetMs / 1000);
    const now = performance.now();
    const predicted =
      anchorPosRef.current + (isPlaying ? Math.min(0.4, (now - anchorPerfRef.current) / 1000) : 0);
    const drift = target - predicted;

    if (!isPlaying || Math.abs(drift) > 0.35) {
      anchorPosRef.current = target;
      anchorPerfRef.current = now;
      const ms = Math.max(0, Math.round(target * 1000));
      const jumped = Math.abs(ms - lastPushedMsRef.current) > 450;
      lastPushedMsRef.current = ms;
      playerRef.current?.lyricPlayer?.setCurrentTime(ms, jumped);
    } else {
      anchorPosRef.current = predicted + drift * 0.45;
      anchorPerfRef.current = now;
    }
  }, [positionSecs, totalOffsetMs, isPlaying]);

  // Sync immediately whenever lyrics track changes or view becomes active
  useEffect(() => {
    if (!active || !lyrics?.synced) return;
    const ms = Math.max(
      0,
      Math.round((positionSecs - AUDIO_LATENCY_COMP_SECS + totalOffsetMs / 1000) * 1000)
    );
    lastPushedMsRef.current = ms;
    const raf = window.requestAnimationFrame(() => {
      playerRef.current?.lyricPlayer?.setCurrentTime(ms, true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [active, lyrics?.id, lyrics?.synced]);
  // Lightweight imperative rAF loop pushing integer ms directly to AMLL (0 React renders!)
  useEffect(() => {
    if (!active || !isPlaying || !lyrics?.synced) return;

    let rafId = 0;
    let lastEmit = 0;
    // Default 60Hz push (AMLL interpolates internally); respects user FPS cap if set
    const minFrameMs = maxFps && maxFps > 0 ? 1000 / Math.min(120, Math.max(24, maxFps)) : 16;

    const tick = (now: number) => {
      if (!document.hidden && now - lastEmit >= minFrameMs) {
        lastEmit = now;
        const elapsed = Math.max(0, Math.min((now - anchorPerfRef.current) / 1000, 0.45));
        const ms = Math.max(0, Math.round((anchorPosRef.current + elapsed) * 1000));
        if (ms !== lastPushedMsRef.current) {
          lastPushedMsRef.current = ms;
          playerRef.current?.lyricPlayer?.setCurrentTime(ms, false);
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [active, isPlaying, lyrics?.synced, lyrics?.id, maxFps]);

  const amllLines = useMemo<AmllLyricLine[]>(() => {
    if (!lyrics || !lyrics.synced || lyrics.lines.length === 0) return [];
    const out: AmllLyricLine[] = [];
    for (let i = 0; i < lyrics.lines.length; i++) {
      const ln = lyrics.lines[i];
      if (!ln.text.trim() && ln.words.length === 0) continue;

      const startMs = Math.max(0, Math.round(ln.time_secs * 1000));
      const nextStartMs =
        i + 1 < lyrics.lines.length
          ? Math.max(startMs + 400, Math.round(lyrics.lines[i + 1].time_secs * 1000))
          : startMs + 4500;
      const endMs =
        ln.end_secs > ln.time_secs
          ? Math.round(ln.end_secs * 1000)
          : nextStartMs;

      const words =
        ln.words.length > 0
          ? ln.words.map((w) => {
              const ws = Math.max(0, Math.round(w.time_secs * 1000));
              const we =
                w.end_secs > w.time_secs ? Math.round(w.end_secs * 1000) : ws + 260;
              return {
                startTime: ws,
                endTime: Math.max(ws + 40, we),
                word: w.text,
              };
            })
          : [
              {
                startTime: startMs,
                endTime: Math.max(startMs + 200, endMs),
                word: ln.text,
              },
            ];

      out.push({
        words,
        translatedLyric: ln.translation ?? "",
        romanLyric: "",
        startTime: startMs,
        endTime: Math.max(startMs + 200, endMs),
        isBG: !!ln.is_bg,
        isDuet: ln.voice === "v2",
      });
    }
    return out;
  }, [lyrics]);

  const amllLinesRef = useRef<AmllLyricLine[]>(amllLines);
  amllLinesRef.current = amllLines;
  const seekMetaRef = useRef({ totalOffsetMs, seekCompSecs, onSeek });
  seekMetaRef.current = { totalOffsetMs, seekCompSecs, onSeek };

  const handleLineClick = useCallback((evt: { lineIndex: number }) => {
    const targetLine = amllLinesRef.current[evt.lineIndex];
    if (!targetLine) return;
    const { totalOffsetMs: off, seekCompSecs: comp, onSeek: doSeek } = seekMetaRef.current;
    const targetSecs = targetLine.startTime / 1000 - off / 1000 - comp;
    doSeek(Math.max(0, targetSecs));
  }, []);

  if (loading) {
    return <LyricsSkeleton immersive />;
  }

  if (!lyrics || lyrics.lines.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center text-white/60 px-6 py-12 space-y-2">
        <Mic2 className="w-10 h-10 opacity-35" />
        <div className="text-sm font-medium text-white/75">No lyrics available</div>
      </div>
    );
  }

  if (!lyrics.synced || amllLines.length === 0) {
    return (
      <LyricsView
        lyrics={lyrics}
        loading={false}
        positionSecs={positionSecs}
        isPlaying={isPlaying}
        offsetMs={offsetMs}
        active={active}
        mode="immersive"
        fontSize={appSettings.lyricsFontSize ?? "md"}
        reducedMotion={reducedMotion}
        onSeek={onSeek}
      />
    );
  }

  const baseFontPx = Math.round(38 * (Math.max(70, Math.min(150, sizePct)) / 100));

  return (
    <div
      className={`vx-amll-host vx-lyrics-mask relative flex-1 min-h-0 w-full h-full overflow-hidden ${
        useSystemFont ? "font-sans" : "vx-apple-lyrics-font"
      }`}
      style={
        {
          "--amll-lp-font-size": `${baseFontPx}px`,
          "--amll-lp-color": "#ffffff",
          fontSize: `${baseFontPx}px`,
        } as React.CSSProperties
      }
    >
      <LyricPlayer
        ref={playerRef}
        disabled={!active}
        playing={active && isPlaying}
        lyricLines={amllLines}
        alignAnchor="center"
        alignPosition={0.4}
        enableSpring={smoothScroll && !reducedMotion}
        enableBlur={visualStyle === "bloom" && !reducedMotion}
        enableScale={!reducedMotion}
        hidePassedLines={fadePast}
        wordFadeWidth={0.5}
        linePosXSpringParams={SPRING_X}
        linePosYSpringParams={SPRING_Y}
        lineScaleSpringParams={SPRING_SCALE}
        onLyricLineClick={handleLineClick}
        bottomLine={
          lyrics.source && lyrics.source !== "None" ? (
            <div className="pt-8 pb-6 text-xs font-medium text-white/40 space-y-0.5 select-none">
              <div>{lyrics.source}</div>
              <div>{lyrics.sync_type ? `${lyrics.sync_type} sync • AMLL Engine` : "Synced lyrics"}</div>
            </div>
          ) : null
        }
        style={PLAYER_STYLE}
      />
    </div>
  );
};
