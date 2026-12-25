import React from "react";
import { LyricLine } from "../../types";

interface LyricLineRowProps {
  line: LyricLine;
  distance: number; // signed: < 0 past, 0 active, > 0 upcoming
  isSynced: boolean;
  clockSecs: number;
  mode: "immersive" | "rail";
  fontSize?: "sm" | "md" | "lg" | "xl";
  reducedMotion: boolean;
  onSeek: (timeSecs: number) => void;
  rowRef?: React.Ref<HTMLButtonElement>;
}

export const LyricLineRow: React.FC<LyricLineRowProps> = ({
  line,
  distance,
  isSynced,
  clockSecs,
  mode,
  fontSize = "md",
  reducedMotion,
  onSeek,
  rowRef,
}) => {
  const isActive = isSynced && distance === 0;
  const isPast = isSynced && distance < 0;
  const absDist = Math.abs(distance);
  const isRightVoice = line.voice === "v2";
  const isBg = !!line.is_bg;

  // Distance-based Apple Music depth curve (smooth GPU-only transform, zero font-size layout jump!)
  const opacity = !isSynced
    ? 0.9
    : isActive
    ? 1
    : isPast
    ? Math.max(0.16, 0.42 - absDist * 0.065)
    : Math.max(0.22, 0.58 - absDist * 0.075);

  const blurPx =
    !isSynced || isActive || reducedMotion
      ? 0
      : mode === "immersive"
      ? Math.min(3.6, absDist * 0.82)
      : Math.min(1.6, absDist * 0.38);

  // Use consistent base typography + smooth GPU scale so lines NEVER jump/reflow on activation
  const scale =
    !isSynced || reducedMotion
      ? 1
      : isActive
      ? 1.04
      : Math.max(0.86, 0.94 - absDist * 0.016);

  // Subtle organic vertical float: past lines drift softly up, active line centers, upcoming lines settle down
  const offsetY =
    !isSynced || reducedMotion
      ? 0
      : isActive
      ? 0
      : isPast
      ? -Math.min(6, absDist * 1.6)
      : Math.min(6, absDist * 1.4);

  // Apple Music wave cascade: tiny staggered transition delay proportional to distance
  const cascadeDelayMs =
    !isSynced || reducedMotion
      ? 0
      : isActive
      ? 0
      : Math.min(110, absDist * 26);

  const railBaseSize =
    fontSize === "sm"
      ? "text-[14.5px]"
      : fontSize === "lg"
      ? "text-[19.5px]"
      : fontSize === "xl"
      ? "text-[22px]"
      : "text-[17px]";

  const immBaseSize =
    fontSize === "sm"
      ? "text-2xl sm:text-[30px]"
      : fontSize === "lg"
      ? "text-3xl sm:text-[42px]"
      : fontSize === "xl"
      ? "text-4xl sm:text-[49px]"
      : "text-3xl sm:text-[37px]";

  const textSizeClass =
    mode === "immersive"
      ? isBg
        ? "text-xl sm:text-2xl font-bold tracking-[-0.02em] leading-[1.28]"
        : `${immBaseSize} font-extrabold tracking-[-0.026em] leading-[1.22]`
      : isBg
      ? "text-xs font-semibold"
      : `${railBaseSize} font-extrabold leading-snug tracking-[-0.018em]`;

  const colorBase = mode === "immersive" ? "text-white" : "text-primary";

  const renderWords = () => {
    if (!isActive || line.words.length === 0 || reducedMotion) {
      return <span>{line.text || "♪"}</span>;
    }

    return (
      <span className="inline">
        {line.words.map((w, wi) => {
          const wStart = w.time_secs;
          const wEnd = w.end_secs > wStart ? w.end_secs : wStart + 0.35;
          const pct = Math.max(
            0,
            Math.min(100, ((clockSecs - wStart) / Math.max(0.08, wEnd - wStart)) * 100)
          );
          const isLit = pct > 0.1 && pct < 99.9;

          if (mode === "immersive") {
            if (pct <= 0.1) {
              return (
                <span
                  key={wi}
                  className="inline-block whitespace-pre-wrap text-white/32 transition-transform duration-300 ease-out"
                >
                  {w.text}
                </span>
              );
            }
            if (pct >= 99.9) {
              return (
                <span
                  key={wi}
                  className="inline-block whitespace-pre-wrap text-white transition-transform duration-300 ease-out"
                  style={{ transform: "translate3d(0, 0, 0)" }}
                >
                  {w.text}
                </span>
              );
            }
            const lead = Math.max(0, pct - 9);
            const trail = Math.min(100, pct + 9);
            // Smooth sine arch lift while word is actively being sung
            const lift = Math.sin((pct / 100) * Math.PI) * 2.1;
            return (
              <span
                key={wi}
                className="vx-word-fill inline-block whitespace-pre-wrap"
                style={{
                  backgroundImage: `linear-gradient(90deg, #ffffff ${lead.toFixed(
                    1
                  )}%, rgba(255,255,255,0.34) ${trail.toFixed(1)}%)`,
                  transform: isLit
                    ? `translate3d(0, ${(-lift).toFixed(2)}px, 0) scale(1.015)`
                    : "translate3d(0, 0, 0) scale(1)",
                  filter: isLit ? "drop-shadow(0 0 12px rgba(255,255,255,0.32))" : undefined,
                }}
              >
                {w.text}
              </span>
            );
          }

          // Rail mode: SAME silky 60fps gradient sweep adapted to Light & Dark themes
          if (pct <= 0.1) {
            return (
              <span
                key={wi}
                className="inline-block whitespace-pre-wrap transition-transform duration-300 ease-out"
                style={{ color: "color-mix(in srgb, var(--vx-text) 34%, transparent)" }}
              >
                {w.text}
              </span>
            );
          }
          if (pct >= 99.9) {
            return (
              <span
                key={wi}
                className="inline-block whitespace-pre-wrap text-primary transition-transform duration-300 ease-out"
              >
                {w.text}
              </span>
            );
          }
          const lead = Math.max(0, pct - 9);
          const trail = Math.min(100, pct + 9);
          const lift = Math.sin((pct / 100) * Math.PI) * 1.4;
          return (
            <span
              key={wi}
              className="vx-word-fill inline-block whitespace-pre-wrap"
              style={{
                backgroundImage: `linear-gradient(90deg, var(--vx-text) ${lead.toFixed(
                  1
                )}%, color-mix(in srgb, var(--vx-text) 34%, transparent) ${trail.toFixed(1)}%)`,
                transform: isLit ? `translate3d(0, ${(-lift).toFixed(2)}px, 0)` : "translate3d(0, 0, 0)",
              }}
            >
              {w.text}
            </span>
          );
        })}
      </span>
    );
  };

  return (
    <button
      ref={rowRef}
      type="button"
      onClick={() => {
        if (isSynced && line.time_secs >= 0) {
          onSeek(line.time_secs);
        }
      }}
      className={`group/line block w-full vx-apple-lyrics-font vx-lyric-line cursor-pointer ${
        isRightVoice ? "text-right origin-right" : "text-left origin-left"
      } ${textSizeClass} ${colorBase} hover:!opacity-100 hover:!blur-none`}
      style={{
        opacity,
        filter: blurPx > 0 ? `blur(${blurPx.toFixed(2)}px)` : "blur(0px)",
        transform: `translate3d(0, ${offsetY.toFixed(2)}px, 0) scale(${scale.toFixed(3)})`,
        transitionDelay: `${cascadeDelayMs}ms`,
        textShadow:
          isActive && mode === "immersive"
            ? "0 0 32px var(--vx-accent-glow)"
            : "0 0 0px transparent",
      }}
    >
      <div>{renderWords()}</div>
      {line.translation && (
        <div
          className={`mt-1 font-sans font-normal transition-opacity duration-500 ${
            mode === "immersive"
              ? isActive
                ? "text-sm sm:text-base text-white/78"
                : "text-xs sm:text-sm text-white/45"
              : "text-[10px] text-subtle"
          }`}
        >
          {line.translation}
        </div>
      )}
    </button>
  );
};
