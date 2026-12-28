import React from "react";

interface InterludeProps {
  /** Progress from 0 to 1 across the instrumental break */
  progress: number;
  compact?: boolean;
  alignRight?: boolean;
}

/**
 * Apple Music / Spicy Lyrics 3-dot instrumental interlude (matches 00:07-00:14 of Lyric 2.mp4).
 * Dots illuminate sequentially with a gentle scale pop and luminous white glow.
 */
export const Interlude: React.FC<InterludeProps> = ({
  progress,
  compact = false,
  alignRight = false,
}) => {
  const clamped = Math.max(0, Math.min(1, progress));
  const dots = [0, 1, 2];

  return (
    <div
      aria-label="Instrumental interlude"
      className={`vx-interlude-enter flex items-center gap-3 py-2 ${
        alignRight ? "justify-end" : "justify-start"
      }`}
    >
      {dots.map((i) => {
        const segStart = i / 3;
        const segEnd = (i + 1) / 3;
        const dotFill = Math.max(0, Math.min(1, (clamped - segStart) / (segEnd - segStart)));
        const eased = dotFill * dotFill * (3 - 2 * dotFill);
        const scale = 0.85 + eased * 0.48;
        const liftY = -eased * 1.8;
        const opacity = 0.26 + eased * 0.74;
        const glowAlpha = (eased * 0.72).toFixed(2);
        return (
          <span
            key={i}
            className={`rounded-full bg-current vx-interlude-dot ${
              compact ? "w-1.5 h-1.5" : "w-2.5 h-2.5"
            }`}
            style={{
              opacity,
              transform: `translate3d(0, ${liftY.toFixed(2)}px, 0) scale(${scale.toFixed(3)})`,
              boxShadow:
                eased > 0.15
                  ? `0 0 ${compact ? 8 : 14}px rgba(255, 255, 255, ${glowAlpha})`
                  : undefined,
              transition:
                "transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease-out, box-shadow 260ms ease-out",
            }}
          />
        );
      })}
    </div>
  );
};
