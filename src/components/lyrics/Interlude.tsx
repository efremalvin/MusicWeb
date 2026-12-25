import React from "react";

interface InterludeProps {
  /** Progress from 0 to 1 across the instrumental break */
  progress: number;
  compact?: boolean;
  alignRight?: boolean;
}

/**
 * Apple Music-style 3 pulsing dots shown during instrumental breaks (> 3s).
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
      className={`vx-interlude-enter flex items-center gap-2.5 py-2.5 ${
        alignRight ? "justify-end" : "justify-start"
      }`}
    >
      {dots.map((i) => {
        const segStart = i / 3;
        const segEnd = (i + 1) / 3;
        const dotFill = Math.max(0, Math.min(1, (clamped - segStart) / (segEnd - segStart)));
        const eased = dotFill * dotFill * (3 - 2 * dotFill);
        const scale = 0.8 + eased * 0.42;
        const liftY = -eased * 2.5;
        const opacity = 0.22 + eased * 0.78;
        return (
          <span
            key={i}
            className={`rounded-full bg-current vx-interlude-dot ${
              compact ? "w-1.5 h-1.5" : "w-2.5 h-2.5"
            }`}
            style={{
              opacity,
              transform: `translate3d(0, ${liftY.toFixed(2)}px, 0) scale(${scale.toFixed(3)})`,
              transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease-out",
            }}
          />
        );
      })}
    </div>
  );
};
