import React from "react";

export const CardGridSkeleton: React.FC<{ count?: number }> = ({ count = 8 }) => (
  <div className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-3.5">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="rounded-2xl p-3 vx-glass space-y-2.5 animate-pulse">
        <div className="aspect-square rounded-xl bg-surface-3" />
        <div className="h-3.5 w-3/4 rounded-md bg-surface-3" />
        <div className="h-2.5 w-1/2 rounded-md bg-surface-3" />
      </div>
    ))}
  </div>
);

export const TrackListSkeleton: React.FC<{ rows?: number; compact?: boolean }> = ({
  rows = 7,
  compact = false,
}) => (
  <div className={compact ? "space-y-2 p-2" : "rounded-3xl vx-glass p-3 space-y-2"}>
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="flex items-center gap-3 p-1.5 animate-pulse">
        <div
          className={`${
            compact ? "w-9 h-9" : "w-10 h-10"
          } rounded-lg bg-surface-3 shrink-0`}
        />
        <div className="flex-1 space-y-1.5 min-w-0">
          <div className="h-3 w-3/5 rounded bg-surface-3" />
          <div className="h-2.5 w-2/5 rounded bg-surface-3" />
        </div>
        {!compact && <div className="w-10 h-2.5 rounded bg-surface-3 shrink-0" />}
      </div>
    ))}
  </div>
);

export const LyricsSkeleton: React.FC<{ immersive?: boolean }> = ({ immersive = false }) => (
  <div
    className={`flex-1 flex flex-col justify-center ${
      immersive ? "px-6 space-y-6" : "px-4 space-y-4"
    } animate-pulse`}
  >
    {[72, 58, 84, 48, 66, 54].map((w, i) => (
      <div
        key={i}
        className={`rounded-xl ${
          immersive ? "h-8 bg-white/15" : "h-4 bg-surface-3"
        }`}
        style={{ width: `${w}%` }}
      />
    ))}
  </div>
);
