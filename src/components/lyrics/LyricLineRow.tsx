import React from "react";
import { LyricLine } from "../../types";

interface LyricLineRowProps {
  line: LyricLine;
  distance: number; // signed: < 0 past, 0 active, > 0 upcoming
  isLineActive?: boolean; // supports simultaneous overlapping duet & background vocals!
  isSynced: boolean;
  clockSecs: number;
  mode: "immersive" | "rail";
  fontSize?: "sm" | "md" | "lg" | "xl";
  sizePct?: number;
  visualStyle?: "spring" | "bloom" | "minimal";
  fadePast?: boolean;
  bgPopOut?: boolean;
  useSystemFont?: boolean;
  reducedMotion: boolean;
  onSeek: (timeSecs: number) => void;
  rowRef?: React.Ref<HTMLButtonElement>;
}

export const LyricLineRow: React.FC<LyricLineRowProps> = ({
  line,
  distance,
  isLineActive,
  isSynced,
  clockSecs,
  mode,
  fontSize = "md",
  sizePct = 100,
  visualStyle = "spring",
  fadePast = false,
  bgPopOut = true,
  useSystemFont = false,
  reducedMotion,
  onSeek,
  rowRef,
}) => {
  const isActive = isSynced && (isLineActive ?? distance === 0);
  const isPast = isSynced && !isActive && distance < 0;
  const absDist = isActive ? 0 : Math.abs(distance);
  const isRightVoice = line.voice === "v2";
  const isBg = !!line.is_bg;

  // Exact Lyric 2.mp4 visual hierarchy: razor-sharp inactive lines (zero blur by default for crisp look & low iGPU)
  const opacity = !isSynced
    ? 0.9
    : isActive
    ? 1
    : isPast
    ? fadePast
      ? 0.04
      : Math.max(0.28, 0.44 - absDist * 0.04)
    : Math.max(0.28, 0.44 - absDist * 0.04);

  const blurPx =
    !isSynced || isActive || reducedMotion || visualStyle !== "bloom"
      ? 0
      : mode === "immersive"
      ? Math.min(3.0, absDist * 0.65)
      : Math.min(1.2, absDist * 0.3);

  // Subtle GPU-only scale (zero font-size reflow jump!)
  const scale =
    !isSynced || reducedMotion
      ? 1
      : isActive
      ? 1.02
      : visualStyle === "minimal"
      ? 0.98
      : Math.max(0.94, 0.985 - absDist * 0.008);

  const offsetY =
    !isSynced || reducedMotion || visualStyle === "minimal"
      ? 0
      : isActive
      ? 0
      : isPast
      ? -Math.min(4, absDist * 1.1)
      : Math.min(4, absDist * 1.0);

  // Apple Music staggered wave cascade
  const cascadeDelayMs =
    !isSynced || reducedMotion || visualStyle === "minimal"
      ? 0
      : isActive
      ? 0
      : Math.min(80, absDist * 18);

  const presetMult =
    fontSize === "sm" ? 0.86 : fontSize === "lg" ? 1.14 : fontSize === "xl" ? 1.28 : 1;
  const scaleFactor = presetMult * (Math.max(70, Math.min(150, sizePct)) / 100);
  const basePx = mode === "immersive" ? (isBg ? 20 : 35) : isBg ? 11.5 : 16.5;
  const computedFontPx = Math.round(basePx * scaleFactor * 10) / 10;

  const colorBase = mode === "immersive" ? "text-white" : "text-primary";

  const renderWords = () => {
    if (line.words.length === 0) {
      return <span>{line.text || "â™ª"}</span>;
    }

    // Group consecutive syllables belonging to the same word (no trailing whitespace)
    const groups: { items: { w: (typeof line.words)[number]; wi: number }[] }[] = [];
    let currentGroup: { w: (typeof line.words)[number]; wi: number }[] = [];
    line.words.forEach((w, wi) => {
      currentGroup.push({ w, wi });
      if (/\s$/.test(w.text)) {
        groups.push({ items: currentGroup });
        currentGroup = [];
      }
    });
    if (currentGroup.length > 0) {
      groups.push({ items: currentGroup });
    }

    const renderSyllable = (w: (typeof line.words)[number], wi: number) => {
      if (!isActive || reducedMotion) {
        return (
          <span key={wi} className="inline-block whitespace-pre">
            {w.text}
          </span>
        );
      }

      const wStart = w.time_secs;
      const wEnd = w.end_secs > wStart ? w.end_secs : wStart + 0.35;
      const pct = Math.max(
        0,
        Math.min(100, ((clockSecs - wStart) / Math.max(0.06, wEnd - wStart)) * 100)
      );
      const isLit = pct > 0.1 && pct < 99.9;

      if (mode === "immersive") {
        // Pure GPU-composited gradient sweep + smooth sine lift (ZERO filter: drop-shadow layer flicker!)
        const arch = isLit ? Math.sin((pct / 100) * Math.PI) : 0;
        const lift = arch * 2.0;

        if (pct <= 0.1) {
          return (
            <span
              key={wi}
              className="inline-block whitespace-pre text-white/42"
              style={{
                transform: "translate3d(0, 0, 0)",
                transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              {w.text}
            </span>
          );
        }
        if (pct >= 99.9) {
          return (
            <span
              key={wi}
              className="inline-block whitespace-pre text-white"
              style={{
                transform: "translate3d(0, 0, 0)",
                transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              {w.text}
            </span>
          );
        }
        const lead = Math.max(0, pct - 14);
        const trail = Math.min(100, pct + 14);
        return (
          <span
            key={wi}
            className="vx-word-fill inline-block whitespace-pre"
            style={{
              backgroundImage: `linear-gradient(90deg, #ffffff ${lead.toFixed(
                1
              )}%, rgba(255,255,255,0.42) ${trail.toFixed(1)}%)`,
              transform: `translate3d(0, ${(-lift).toFixed(2)}px, 0)`,
            }}
          >
            {w.text}
          </span>
        );
      }

      if (pct <= 0.1) {
        return (
          <span
            key={wi}
            className="inline-block whitespace-pre"
            style={{ color: "color-mix(in srgb, var(--vx-text) 36%, transparent)" }}
          >
            {w.text}
          </span>
        );
      }
      if (pct >= 99.9) {
        return (
          <span key={wi} className="inline-block whitespace-pre text-primary">
            {w.text}
          </span>
        );
      }
      const lead = Math.max(0, pct - 12);
      const trail = Math.min(100, pct + 12);
      const lift = Math.sin((pct / 100) * Math.PI) * 1.3;
      return (
        <span
          key={wi}
          className="vx-word-fill inline-block whitespace-pre"
          style={{
            backgroundImage: `linear-gradient(90deg, var(--vx-text) ${lead.toFixed(
              1
            )}%, color-mix(in srgb, var(--vx-text) 36%, transparent) ${trail.toFixed(1)}%)`,
            transform: isLit ? `translate3d(0, ${(-lift).toFixed(2)}px, 0)` : "translate3d(0, 0, 0)",
          }}
        >
          {w.text}
        </span>
      );
    };

    if (line.words.length === 0) {
      return <span>{line.text || "â™ª"}</span>;
    }

    return (
      <span className="inline">
        {groups.map((g, gi) => (
          <span key={gi} className="inline-block whitespace-nowrap">
            {g.items.map(({ w, wi }) => renderSyllable(w, wi))}
          </span>
        ))}
      </span>
    );
  };

  // Smooth background vocal tucking (matches 00:08 - 00:19 of reference 3.mp4)
  const tuckBg = isBg && bgPopOut && isSynced && !isActive && absDist > 1;

  return (
    <button
      ref={rowRef}
      type="button"
      onClick={() => {
        if (isSynced && line.time_secs >= 0) {
          onSeek(line.time_secs);
        }
      }}
      className={`group/line block w-full vx-lyric-line cursor-pointer ${
        isBg ? "font-semibold -mt-1.5" : "font-bold"
      } tracking-[-0.02em] leading-[1.24] ${
        useSystemFont ? "font-sans" : "vx-apple-lyrics-font"
      } ${isRightVoice ? "text-right origin-right ml-auto max-w-[88%]" : "text-left origin-left"} ${
        mode === "immersive"
          ? "rounded-2xl px-3.5 -mx-3.5 py-1 hover:bg-white/[0.09] hover:backdrop-blur-md"
          : "rounded-xl px-2.5 -mx-2.5 py-1 hover:bg-surface-3"
      } ${colorBase} hover:!blur-none`}
      style={{
        fontSize: `${computedFontPx}px`,
        opacity: tuckBg ? 0.24 : isBg && !isActive ? 0.34 : opacity,
        filter: blurPx > 0 ? `blur(${blurPx.toFixed(2)}px)` : undefined,
        transform: `translate3d(0, ${offsetY.toFixed(2)}px, 0) scale(${(tuckBg
          ? 0.92
          : scale
        ).toFixed(3)})`,
        transitionDelay: `${cascadeDelayMs}ms`,
      }}
    >
      <div>{renderWords()}</div>
      {line.translation && (
        <div
          className={`mt-1 font-sans font-normal transition-opacity duration-500 ${
            mode === "immersive"
              ? isActive
                ? "text-sm sm:text-base text-white/75"
                : "text-xs sm:text-sm text-white/42"
              : "text-xs text-subtle"
          }`}
        >
          {line.translation}
        </div>
      )}
    </button>
  );
};
