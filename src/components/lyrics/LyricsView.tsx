import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, Mic2 } from "lucide-react";
import { LyricsResult } from "../../types";
import { useHarmonicStore } from "../../store/useHarmonicStore";
import { useLyricsClock } from "./useLyricsClock";
import { LyricLineRow } from "./LyricLineRow";
import { Interlude } from "./Interlude";
import { LyricsSkeleton } from "../Skeletons";

interface LyricsViewProps {
  lyrics: LyricsResult | null;
  loading: boolean;
  positionSecs: number;
  isPlaying: boolean;
  offsetMs: number;
  active: boolean;
  mode: "immersive" | "rail";
  compact?: boolean;
  fontSize?: "sm" | "md" | "lg" | "xl";
  reducedMotion?: boolean;
  onSeek: (targetTimeSecs: number) => void;
}

export const LyricsView: React.FC<LyricsViewProps> = ({
  lyrics,
  loading,
  positionSecs,
  isPlaying,
  offsetMs,
  active,
  mode,
  compact = false,
  fontSize = "md",
  reducedMotion = false,
  onSeek,
}) => {
  const { appSettings } = useHarmonicStore();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const scrollTargetRowRef = useRef<HTMLButtonElement | null>(null);
  const manualPauseTimerRef = useRef<number | null>(null);
  const springRafRef = useRef<number | null>(null);
  const springStateRef = useRef<{
    pos: number;
    vel: number;
    target: number;
    lastTs: number;
  }>({ pos: 0, vel: 0, target: 0, lastTs: 0 });
  const hasScrolledForIdRef = useRef<string | null>(null);
  const [userScrolling, setUserScrolling] = useState(false);

  const globalOffsetMs = appSettings.lyricsGlobalOffsetMs ?? 0;
  const totalOffsetMs = offsetMs + globalOffsetMs;
  const maxFps = appSettings.lyricsLimitFps ? appSettings.lyricsMaxFps ?? 140 : null;
  const smoothScroll = appSettings.lyricsSmoothScroll ?? true;
  const earlyScroll = appSettings.lyricsEarlyScroll ?? true;
  const earlyScrollSecs = earlyScroll ? (appSettings.lyricsEarlyScrollMs ?? 250) / 1000 : 0;
  const seekCompSecs = appSettings.lyricsSeekCompensation ?? true ? 0.3 : 0;
  const increasedSpacing = appSettings.lyricsIncreasedSpacing ?? false;
  const sizePct = appSettings.lyricsSizePct ?? 100;
  const visualStyle = appSettings.lyricsVisualStyle ?? "spring";
  const fadePast = appSettings.lyricsFadePast ?? false;
  const bgPopOut = appSettings.lyricsBgPopOut ?? true;
  const useSystemFont = appSettings.lyricsUseSystemFont ?? false;

  const stopSpringScroll = () => {
    if (springRafRef.current !== null) {
      window.cancelAnimationFrame(springRafRef.current);
      springRafRef.current = null;
    }
    springStateRef.current.vel = 0;
  };

  const clockSecs = useLyricsClock(positionSecs, isPlaying, totalOffsetMs, active, maxFps);

  // Primary active line index (prefers non-bg lines for stable scroll anchor)
  const activeLineIdx = useMemo(() => {
    if (!lyrics || !lyrics.synced || lyrics.lines.length === 0) return -1;
    let idx = -1;
    for (let i = 0; i < lyrics.lines.length; i++) {
      if (clockSecs >= lyrics.lines[i].time_secs) {
        if (!lyrics.lines[i].is_bg || idx === -1) {
          idx = i;
        }
      } else {
        break;
      }
    }
    return idx;
  }, [lyrics, clockSecs]);

  // Early Scroll lookahead index: glides smoothly slightly before the next main line is sung
  const scrollLineIdx = useMemo(() => {
    if (!lyrics || !lyrics.synced || lyrics.lines.length === 0) return -1;
    if (earlyScrollSecs <= 0) return activeLineIdx;
    const lookahead = clockSecs + earlyScrollSecs;
    let idx = -1;
    for (let i = 0; i < lyrics.lines.length; i++) {
      if (lookahead >= lyrics.lines[i].time_secs) {
        if (!lyrics.lines[i].is_bg || idx === -1) {
          idx = i;
        }
      } else {
        break;
      }
    }
    return idx;
  }, [lyrics, clockSecs, earlyScrollSecs, activeLineIdx]);

  // Detect instrumental interlude (> 3.0s gap) — only show if > 1.2s remains so clicking line 0
  // with -0.3s seek compensation NEVER flashes the interlude dots or shifts layout!
  const interlude = useMemo(() => {
    if (!lyrics || !lyrics.synced || lyrics.lines.length === 0) return null;
    const first = lyrics.lines[0];
    if (
      activeLineIdx === -1 &&
      first.time_secs > 3.5 &&
      clockSecs < first.time_secs - 1.2
    ) {
      return {
        afterIdx: -1,
        progress: Math.max(0, Math.min(1, clockSecs / Math.max(0.1, first.time_secs - 1.2))),
      };
    }
    if (activeLineIdx >= 0 && activeLineIdx + 1 < lyrics.lines.length) {
      const cur = lyrics.lines[activeLineIdx];
      const next = lyrics.lines[activeLineIdx + 1];
      const gapStart = cur.end_secs > cur.time_secs ? cur.end_secs : cur.time_secs + 4.0;
      const gapLen = next.time_secs - gapStart;
      if (gapLen > 3.0 && clockSecs >= gapStart && clockSecs < next.time_secs - 0.5) {
        return {
          afterIdx: activeLineIdx,
          progress: Math.max(0, Math.min(1, (clockSecs - gapStart) / Math.max(0.1, gapLen - 0.5))),
        };
      }
    }
    return null;
  }, [lyrics, activeLineIdx, clockSecs]);

  // Critically-damped Apple/Spicy-style spring scroll physics (accurate up to 480Hz monitors!)
  const scrollToActive = (instant = false) => {
    const container = containerRef.current;
    const el = scrollTargetRowRef.current;
    if (!container || !el) return;
    const anchorRatio = mode === "immersive" ? 0.34 : 0.34;
    const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
    const targetTop = Math.max(
      0,
      Math.min(maxScroll, el.offsetTop - container.clientHeight * anchorRatio + el.clientHeight / 2)
    );

    if (instant || reducedMotion || !smoothScroll) {
      stopSpringScroll();
      container.scrollTop = targetTop;
      springStateRef.current.pos = targetTop;
      springStateRef.current.target = targetTop;
      return;
    }

    const st = springStateRef.current;
    if (springRafRef.current === null) {
      st.pos = container.scrollTop;
      st.vel = 0;
      st.lastTs = performance.now();
    }
    st.target = targetTop;

    if (springRafRef.current !== null) return;

    // Silky Apple Music / Reference 3 spring physics: softer stiffness & organic critically-damped glide
    const stiffness = mode === "immersive" ? 58 : 76;
    const damping = mode === "immersive" ? 14.8 : 17.2;

    const tick = (now: number) => {
      const c = containerRef.current;
      if (!c) {
        springRafRef.current = null;
        return;
      }
      const dt = Math.min(0.032, Math.max(0.001, (now - st.lastTs) / 1000));
      st.lastTs = now;

      const displacement = st.target - st.pos;
      const accel = displacement * stiffness - st.vel * damping;
      st.vel += accel * dt;
      st.pos += st.vel * dt;
      c.scrollTop = st.pos;

      if (Math.abs(displacement) < 0.4 && Math.abs(st.vel) < 2.2) {
        c.scrollTop = st.target;
        st.pos = st.target;
        st.vel = 0;
        springRafRef.current = null;
        return;
      }
      springRafRef.current = window.requestAnimationFrame(tick);
    };

    springRafRef.current = window.requestAnimationFrame(tick);
  };

  useEffect(() => {
    if (!active || userScrolling || scrollLineIdx < 0) return;
    const lyricsId = lyrics?.id ?? null;
    const isFirstForTrack = hasScrolledForIdRef.current !== lyricsId;
    hasScrolledForIdRef.current = lyricsId;
    scrollToActive(isFirstForTrack);
  }, [scrollLineIdx, active, userScrolling, lyrics?.id]);

  useEffect(() => {
    stopSpringScroll();
    setUserScrolling(false);
    hasScrolledForIdRef.current = null;
    if (manualPauseTimerRef.current) {
      window.clearTimeout(manualPauseTimerRef.current);
      manualPauseTimerRef.current = null;
    }
  }, [lyrics?.id]);

  const handleManualScrollIntent = () => {
    if (!lyrics?.synced) return;
    stopSpringScroll();
    setUserScrolling(true);
    if (manualPauseTimerRef.current) {
      window.clearTimeout(manualPauseTimerRef.current);
    }
    manualPauseTimerRef.current = window.setTimeout(() => {
      setUserScrolling(false);
    }, 5500);
  };

  useEffect(() => {
    return () => {
      stopSpringScroll();
      if (manualPauseTimerRef.current) {
        window.clearTimeout(manualPauseTimerRef.current);
      }
    };
  }, []);

  if (loading) {
    return <LyricsSkeleton immersive={mode === "immersive"} />;
  }

  if (!lyrics || lyrics.lines.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center text-subtle px-6 py-12 space-y-2">
        <Mic2 className={mode === "immersive" ? "w-10 h-10 opacity-35" : "w-7 h-7 opacity-40"} />
        <div
          className={
            mode === "immersive"
              ? "text-sm font-medium text-white/75"
              : "text-xs font-medium text-muted"
          }
        >
          No lyrics available
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
      <div
        ref={containerRef}
        onWheel={handleManualScrollIntent}
        onTouchStart={handleManualScrollIntent}
        className={`relative flex-1 min-h-0 overflow-y-auto vx-lyrics-mask ${
          mode === "immersive"
            ? increasedSpacing
              ? "vx-no-scrollbar py-[28vh] px-5 sm:px-8 space-y-6"
              : "vx-no-scrollbar py-[28vh] px-5 sm:px-8 space-y-3"
            : compact
            ? "vx-no-scrollbar py-3 px-3.5 space-y-1.5"
            : "vx-scroll py-8 px-4 space-y-2"
        }`}
      >
        {interlude?.afterIdx === -1 && (
          <div className={mode === "immersive" ? "text-white" : "text-primary"}>
            <Interlude progress={interlude.progress} compact={mode === "rail"} />
          </div>
        )}

        {lyrics.lines.map((line, i) => {
          const distance = activeLineIdx >= 0 ? i - activeLineIdx : i;
          const isBlankSpacer = !line.text.trim();
          // True multi-active overlapping window (enables simultaneous main + bg + duet lines!)
          const nextMainLine = lyrics.lines.slice(i + 1).find((l) => !l.is_bg && l.text.trim());
          const fallbackEnd = nextMainLine ? nextMainLine.time_secs : line.time_secs + 4.5;
          const lineEnd = line.end_secs > line.time_secs ? line.end_secs : fallbackEnd;
          const isLineActive =
            lyrics.synced &&
            (i === activeLineIdx ||
              (clockSecs >= line.time_secs - 0.04 && clockSecs <= lineEnd + 0.12));

          return (
            <React.Fragment key={`${i}-${line.time_secs}`}>
              {!isBlankSpacer && (
                <LyricLineRow
                  line={line}
                  distance={distance}
                  isLineActive={isLineActive}
                  isSynced={lyrics.synced}
                  clockSecs={clockSecs}
                  mode={mode}
                  fontSize={fontSize}
                  sizePct={sizePct}
                  visualStyle={visualStyle}
                  fadePast={fadePast && mode === "immersive"}
                  bgPopOut={bgPopOut}
                  useSystemFont={useSystemFont}
                  reducedMotion={reducedMotion}
                  rowRef={i === scrollLineIdx ? scrollTargetRowRef : undefined}
                  onSeek={(lineTime) => {
                    setUserScrolling(false);
                    onSeek(Math.max(0, lineTime - totalOffsetMs / 1000 - seekCompSecs));
                  }}
                />
              )}
              {interlude?.afterIdx === i && (
                <div className={mode === "immersive" ? "text-white" : "text-primary"}>
                  <Interlude
                    progress={interlude.progress}
                    compact={mode === "rail"}
                    alignRight={line.voice === "v2"}
                  />
                </div>
              )}
            </React.Fragment>
          );
        })}

        {lyrics.source && lyrics.source !== "None" && (
          <div
            className={`select-none ${
              mode === "immersive"
                ? "pt-10 pb-4 text-xs font-medium text-white/38 space-y-0.5"
                : "pt-3 pb-2 text-xs font-medium text-muted/70 space-y-0.5"
            }`}
          >
            <div>Source: {lyrics.source}</div>
            <div>{lyrics.sync_type ? `${lyrics.sync_type} sync` : "Plain lyrics"}</div>
          </div>
        )}
      </div>

      {/* Floating "Back to active line" pill when user scrolls manually */}
      {userScrolling && lyrics.synced && activeLineIdx >= 0 && (
        <button
          type="button"
          onClick={() => {
            setUserScrolling(false);
            if (manualPauseTimerRef.current) {
              window.clearTimeout(manualPauseTimerRef.current);
              manualPauseTimerRef.current = null;
            }
            scrollToActive(false);
          }}
          className="absolute bottom-4 right-4 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold shadow-xl cursor-pointer text-white bg-white/15 hover:bg-white/25 border border-white/20 backdrop-blur-xl vx-interactive"
        >
          <ArrowDown className="w-3.5 h-3.5" />
          Back to active
        </button>
      )}
    </div>
  );
};
