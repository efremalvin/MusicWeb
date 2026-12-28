import React from "react";
import { Sparkles } from "lucide-react";

export const QUICK_PALETTES = [
  { name: "Electric Violet", bg: "#08080f", surface: "#12121e", accent: "#8b5cf6", accent2: "#38bdf8", scheme: "dark" as const },
  { name: "Emerald Audiophile", bg: "#050d0a", surface: "#0e1e18", accent: "#10b981", accent2: "#34d399", scheme: "dark" as const },
  { name: "Crimson Velvet", bg: "#10060a", surface: "#200d15", accent: "#f43f5e", accent2: "#fb923c", scheme: "dark" as const },
  { name: "Amber Vinyl", bg: "#0e0a06", surface: "#1e160e", accent: "#f59e0b", accent2: "#f97316", scheme: "dark" as const },
  { name: "Daylight Indigo", bg: "#f4f6fb", surface: "#ffffff", accent: "#4f46e5", accent2: "#0284c7", scheme: "light" as const },
  { name: "Warm Ivory", bg: "#faf7f2", surface: "#ffffff", accent: "#c2410c", accent2: "#d97706", scheme: "light" as const },
  { name: "Mint Gallery", bg: "#f2faf7", surface: "#ffffff", accent: "#059669", accent2: "#0d9488", scheme: "light" as const },
  { name: "Rose Quartz", bg: "#fdf4f8", surface: "#ffffff", accent: "#db2777", accent2: "#9333ea", scheme: "light" as const },
];

interface ColorsSectionProps {
  accent: string;
  accent2: string;
  bg: string;
  surfaceHex: string;
  surfaceOpacity: number;
  blurPx: number;
  adaptiveArtworkColors: boolean;
  onChangeAccent: (v: string) => void;
  onChangeAccent2: (v: string) => void;
  onChangeBg: (v: string) => void;
  onChangeSurfaceHex: (v: string) => void;
  onChangeSurfaceOpacity: (v: number) => void;
  onChangeBlurPx: (v: number) => void;
  onToggleAdaptiveArtwork: (checked: boolean) => void;
}

export const ColorsSection: React.FC<ColorsSectionProps> = ({
  accent,
  accent2,
  bg,
  surfaceHex,
  surfaceOpacity,
  blurPx,
  adaptiveArtworkColors,
  onChangeAccent,
  onChangeAccent2,
  onChangeBg,
  onChangeSurfaceHex,
  onChangeSurfaceOpacity,
  onChangeBlurPx,
  onToggleAdaptiveArtwork,
}) => {
  return (
    <div className="lg:col-span-6 rounded-3xl p-5 vx-glass space-y-4">
      <h2 className="font-display font-bold text-base text-primary">Colors &amp; Surfaces</h2>

      <div className="grid grid-cols-2 gap-3.5">
        {(
          [
            ["Primary Accent", accent, onChangeAccent],
            ["Secondary Accent", accent2, onChangeAccent2],
            ["Canvas Background", bg, onChangeBg],
            ["Card Surface Tint", surfaceHex, onChangeSurfaceHex],
          ] as [string, string, (v: string) => void][]
        ).map(([label, value, setter]) => (
          <div key={label} className="p-3 rounded-2xl bg-surface-3 border border-border-subtle space-y-2">
            <div className="text-xs font-semibold text-muted">{label}</div>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={value.startsWith("#") ? value : "#8b5cf6"}
                onChange={(e) => setter(e.target.value)}
                aria-label={label}
                className="w-9 h-9 rounded-lg border border-border-strong bg-transparent cursor-pointer shrink-0"
              />
              <input
                type="text"
                aria-label={`${label} hex value`}
                value={value}
                onChange={(e) => setter(e.target.value)}
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs font-mono-tech vx-input"
              />
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-3 pt-1">
        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-muted">Card Surface Opacity</span>
            <span className="font-mono-tech text-primary">{Math.round(surfaceOpacity * 100)}%</span>
          </div>
          <input
            type="range"
            aria-label="Card Surface Opacity"
            aria-valuetext={`${Math.round(surfaceOpacity * 100)}%`}
            min={0.35}
            max={0.98}
            step={0.02}
            value={surfaceOpacity}
            onChange={(e) => onChangeSurfaceOpacity(parseFloat(e.target.value))}
            className="w-full vx-slider"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-muted">Glass Backdrop Blur</span>
            <span className="font-mono-tech text-primary">{blurPx}px</span>
          </div>
          <input
            type="range"
            aria-label="Glass Backdrop Blur"
            aria-valuetext={`${blurPx} pixels`}
            min={0}
            max={36}
            step={2}
            value={blurPx}
            onChange={(e) => onChangeBlurPx(parseInt(e.target.value, 10))}
            className="w-full vx-slider"
          />
        </div>

        <label className="flex items-center justify-between p-3 rounded-2xl bg-surface-3 border border-border-subtle cursor-pointer">
          <div>
            <div className="text-xs font-semibold text-primary flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-accent" /> Adaptive Album Artwork Accent
            </div>
            <div className="text-xs text-muted">
              Automatically tint accents from currently playing song&apos;s cover art
            </div>
          </div>
          <input
            type="checkbox"
            checked={adaptiveArtworkColors}
            onChange={(e) => onToggleAdaptiveArtwork(e.target.checked)}
          />
        </label>
      </div>
    </div>
  );
};
