import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, Mic2 } from "lucide-react";
import { LyricsResult } from "../../types";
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
  fontSize = "md",
  reducedMotion = false,
  onSeek,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeRowRef = useRef<HTMLButtonElement | null>(null);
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

  const stopSpringScroll = () => {
    if (springRafRef.current !== null) {
      window.cancelAnimationFrame(springRafRef.current);
      springRafRef.current = null;
    }
    springStateRef.current.vel = 0;
  };

  const clockSecs = useLyricsClock(positionSecs, isPlaying, offsetMs, active);

  const activeLineIdx = useMemo(() => {
    if (!lyrics || !lyrics.synced || lyrics.lines.length === 0) return -1;
    let idx = -1;
    for (let i = 0; i < lyrics.lines.length; i++) {
      if (clockSecs >= lyrics.lines[i].time_secs) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [lyrics, clockSecs]);

  // Detect instrumental interlude (> 3.0s gap) either before first line or after active line ends
  const interlude = useMemo(() => {
    if (!lyrics || !lyrics.synced || lyrics.lines.length === 0) return null;
    const first = lyrics.lines[0];
    if (activeLineIdx === -1 && first.time_secs > 3.0 && clockSecs < first.time_secs) {
      return {
        afterIdx: -1,
        progress: Math.max(0, Math.min(1, clockSecs / first.time_secs)),
      };
    }
    if (activeLineIdx >= 0 && activeLineIdx + 1 < lyrics.lines.length) {
      const cur = lyrics.lines[activeLineIdx];
      const next = lyrics.lines[activeLineIdx + 1];
      const gapStart = cur.end_secs > cur.time_secs ? cur.end_secs : cur.time_secs + 4.0;
      const gapLen = next.time_secs - gapStart;
      if (gapLen > 3.0 && clockSecs >= gapStart && clockSecs < next.time_secs) {
        return {
          afterIdx: activeLineIdx,
          progress: Math.max(0, Math.min(1, (clockSecs - gapStart) / gapLen)),
        };
      }
    }
    return null;
  }, [lyrics, activeLineIdx, clockSecs]);

  // Critically-damped Apple-style 60fps spring scroll physics
  const scrollToActive = (instant = false) => {
    const container = containerRef.current;
    const el = activeRowRef.current;
    if (!container || !el) return;
    const anchorRatio = mode === "immersive" ? 0.36 : 0.34;
    const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
    const targetTop = Math.max(
      0,
      Math.min(maxScroll, el.offsetTop - container.clientHeight * anchorRatio + el.clientHeight / 2)
    );

    if (instant || reducedMotion) {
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

    if (springRafRef.current !== null) return; // Already running; seamlessly retargeted in-flight!

    // Apple Music fluid spring parameters (smooth acceleration, silky critically-damped landing)
    const stiffness = mode === "immersive" ? 78 : 96;
    const damping = mode === "immersive" ? 17.5 : 19.5;

    const tick = (now: number) => {
      const c = containerRef.current;
      if (!c) {
        springRafRef.current = null;
        return;
      }
      const dt = Math.min(0.032, Math.max(0.004, (now - st.lastTs) / 1000));
      st.lastTs = now;

      const displacement = st.target - st.pos;
      const accel = displacement * stiffness - st.vel * damping;
      st.vel += accel * dt;
      st.pos += st.vel * dt;
      c.scrollTop = st.pos;

      if (Math.abs(displacement) < 0.45 && Math.abs(st.vel) < 2.5) {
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

  // Auto-scroll ONLY the lyrics container when active line changes (unless user is manually scrolling)
  useEffect(() => {
    if (!active || userScrolling || activeLineIdx < 0) return;
    const lyricsId = lyrics?.id ?? null;
    const isFirstForTrack = hasScrolledForIdRef.current !== lyricsId;
    hasScrolledForIdRef.current = lyricsId;
    scrollToActive(isFirstForTrack);
  }, [activeLineIdx, active, userScrolling, lyrics?.id]);

  // Reset manual scroll pause & spring state when track/source changes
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
              ? "text-sm font-medium text-white/80"
              : "text-xs font-medium text-muted"
          }
        >
          No lyrics found for this track
        </div>
        <p className="text-xs max-w-xs opacity-75">
          Try clicking Refetch, or import a local <code>.lrc</code> / <code>.ttml</code> file.
        </p>
      </div>
    );
  }

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
      <div
        ref={containerRef}
        onWheel={handleManualScrollIntent}
        onTouchStart={handleManualScrollIntent}
        className={`relative flex-1 min-h-0 overflow-y-auto vx-scroll vx-lyrics-mask ${
          mode === "immersive"
            ? "py-[26vh] px-4 sm:px-6 space-y-6"
            : "py-14 px-4 space-y-3.5"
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
          return (
            <React.Fragment key={`${i}-${line.time_secs}`}>
              {!isBlankSpacer && (
                <LyricLineRow
                  line={line}
                  distance={distance}
                  isSynced={lyrics.synced}
                  clockSecs={clockSecs}
                  mode={mode}
                  fontSize={fontSize}
                  reducedMotion={reducedMotion}
                  rowRef={i === activeLineIdx ? activeRowRef : undefined}
                  onSeek={(lineTime) => {
                    setUserScrolling(false);
                    onSeek(Math.max(0, lineTime - offsetMs / 1000));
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

        {mode === "immersive" && lyrics.source && lyrics.source !== "None" && (
          <div className="pt-8 pb-4 text-xs font-medium text-white/45 space-y-1 select-none">
            <div>Source: {lyrics.source}</div>
            <div>{lyrics.synced ? "Time-synced vocals • Voxtrona Lyrics Engine" : "Plain lyrics"}</div>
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
          className="absolute bottom-4 right-4 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold shadow-xl cursor-pointer text-white border border-white/20 backdrop-blur-md transition hover:scale-105"
          style={{
            background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
          }}
        >
          <ArrowDown className="w-3.5 h-3.5" />
          Back to active line
        </button>
      )}
    </div>
  );
};
