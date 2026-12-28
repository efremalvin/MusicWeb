import React, { useEffect, useRef, useState } from "react";

interface MarqueeTextProps {
  text: string;
  className?: string;
  speedPxPerSec?: number;
}

/**
 * Smooth Spotify / Apple Music horizontal marquee that ONLY animates
 * when the text actually overflows its container width.
 */
export const MarqueeText: React.FC<MarqueeTextProps> = ({
  text,
  className = "",
  speedPxPerSec = 34,
}) => {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLSpanElement | null>(null);
  const [overflowPx, setOverflowPx] = useState(0);

  useEffect(() => {
    const measure = () => {
      const outer = outerRef.current;
      const inner = innerRef.current;
      if (!outer || !inner) return;
      const diff = Math.ceil(inner.scrollWidth - outer.clientWidth);
      setOverflowPx(diff > 6 ? diff : 0);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (outerRef.current) ro.observe(outerRef.current);
    return () => ro.disconnect();
  }, [text]);

  const durationSecs = overflowPx > 0 ? Math.max(7, (overflowPx + 48) / speedPxPerSec) : 0;

  return (
    <div
      ref={outerRef}
      title={text}
      className={`relative overflow-hidden whitespace-nowrap ${
        overflowPx > 0 ? "vx-marquee-mask" : ""
      } ${className}`}
    >
      <span
        ref={innerRef}
        className={`inline-block whitespace-nowrap ${overflowPx > 0 ? "vx-marquee-run" : ""}`}
        style={
          overflowPx > 0
            ? ({
                "--vx-marquee-shift": `-${overflowPx + 24}px`,
                animationDuration: `${durationSecs.toFixed(1)}s`,
              } as React.CSSProperties)
            : undefined
        }
      >
        {text}
      </span>
    </div>
  );
};
