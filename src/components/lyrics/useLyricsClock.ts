import { useEffect, useRef, useState } from "react";

/**
 * Default audio output pipeline latency compensation (ring buffer + WASAPI shared mixer).
 * Keeps visual lyric highlights dead-on with the singer's voice instead of leading early.
 */
const AUDIO_LATENCY_COMP_SECS = 0.22;

/**
 * 60fps interpolated playback clock for Apple Music-grade vocal sync.
 * Smoothly converges to backend 10 Hz `positionSecs` ticks without jitter,
 * hard-snaps immediately on user seek, and stops `requestAnimationFrame` when paused.
 */
export function useLyricsClock(
  positionSecs: number,
  isPlaying: boolean,
  offsetMs: number,
  active: boolean,
  maxFps?: number | null
): number {
  const effectiveTarget = (pos: number) =>
    Math.max(0, pos - AUDIO_LATENCY_COMP_SECS + offsetMs / 1000);

  const anchorPosRef = useRef(effectiveTarget(positionSecs));
  const anchorPerfRef = useRef(performance.now());
  const [nowSecs, setNowSecs] = useState(effectiveTarget(positionSecs));

  // Resync anchor smoothly on 10 Hz ticks, hard-snap on seeks (> 0.35s jump)
  useEffect(() => {
    const target = effectiveTarget(positionSecs);
    const now = performance.now();
    const predicted =
      anchorPosRef.current + (isPlaying ? Math.min(0.4, (now - anchorPerfRef.current) / 1000) : 0);
    const drift = target - predicted;

    if (!isPlaying || Math.abs(drift) > 0.35) {
      anchorPosRef.current = target;
      anchorPerfRef.current = now;
      setNowSecs(target);
    } else {
      // Gentle 45% drift correction prevents micro-stutters in word sweeps
      anchorPosRef.current = predicted + drift * 0.45;
      anchorPerfRef.current = now;
    }
  }, [positionSecs, offsetMs, isPlaying]);

  useEffect(() => {
    if (!active || !isPlaying) {
      setNowSecs(anchorPosRef.current);
      return;
    }

    let rafId = 0;
    let lastEmit = 0;
    const minFrameMs = maxFps && maxFps > 0 ? 1000 / Math.min(240, Math.max(24, maxFps)) : 0;

    const tick = (now: number) => {
      if (minFrameMs === 0 || now - lastEmit >= minFrameMs) {
        lastEmit = now;
        const elapsed = (now - anchorPerfRef.current) / 1000;
        const clampedElapsed = Math.max(0, Math.min(elapsed, 0.45));
        setNowSecs(anchorPosRef.current + clampedElapsed);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [active, isPlaying, offsetMs, maxFps]);

  return nowSecs;
}
