import React from "react";
import { Image as ImageIcon } from "lucide-react";
import { DISPLAY_FONT_OPTIONS } from "../../styles/themes";
import { CollabTheme, VisualizerStyle } from "../../types";

interface AtmosphereSectionProps {
  fontDisplay: string;
  fontScale: number;
  radiusPx: number;
  density: "compact" | "comfortable" | "spacious";
  pattern: CollabTheme["pattern"];
  visualizer: VisualizerStyle;
  wallpaperUrl: string;
  wallpaperOpacity: number;
  wallpaperBlur: number;
  onChangeFontDisplay: (v: string) => void;
  onChangeFontScale: (v: number) => void;
  onChangeRadiusPx: (v: number) => void;
  onChangeDensity: (v: "compact" | "comfortable" | "spacious") => void;
  onChangePattern: (v: CollabTheme["pattern"]) => void;
  onChangeVisualizer: (v: VisualizerStyle) => void;
  onChangeWallpaperUrl: (v: string) => void;
  onChangeWallpaperOpacity: (v: number) => void;
  onChangeWallpaperBlur: (v: number) => void;
  onPickWallpaper: () => void;
}

export const AtmosphereSection: React.FC<AtmosphereSectionProps> = ({
  fontDisplay,
  fontScale,
  radiusPx,
  density,
  pattern,
  visualizer,
  wallpaperUrl,
  wallpaperOpacity,
  wallpaperBlur,
  onChangeFontDisplay,
  onChangeFontScale,
  onChangeRadiusPx,
  onChangeDensity,
  onChangePattern,
  onChangeVisualizer,
  onChangeWallpaperUrl,
  onChangeWallpaperOpacity,
  onChangeWallpaperBlur,
  onPickWallpaper,
}) => {
  return (
    <div className="lg:col-span-6 space-y-5">
      <div className="rounded-3xl p-5 vx-glass space-y-4">
        <h2 className="font-display font-bold text-base text-primary">
          Typography, Geometry &amp; Atmosphere
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted">Display Font</label>
            <select
              aria-label="Display Font"
              value={fontDisplay}
              onChange={(e) => onChangeFontDisplay(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-xs vx-input"
            >
              {DISPLAY_FONT_OPTIONS.map((f) => (
                <option key={f.id} value={f.stack}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted">Backdrop Pattern</label>
            <select
              aria-label="Backdrop Pattern"
              value={pattern}
              onChange={(e) => onChangePattern(e.target.value as CollabTheme["pattern"])}
              className="w-full px-3 py-2 rounded-xl text-xs vx-input"
            >
              <option value="glow">Ambient Glow Orbs</option>
              <option value="cybergrid">Cyberpunk Perspective Grid</option>
              <option value="aurora">Deep Aurora</option>
              <option value="vinyl">Warm Studio Matte</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-muted">Font Scale</span>
              <span className="font-mono-tech text-primary">{Math.round(fontScale * 100)}%</span>
            </div>
            <input
              type="range"
              aria-label="Font Scale"
              aria-valuetext={`${Math.round(fontScale * 100)}%`}
              min={0.85}
              max={1.15}
              step={0.02}
              value={fontScale}
              onChange={(e) => onChangeFontScale(parseFloat(e.target.value))}
              className="w-full vx-slider"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-muted">Corner Radius</span>
              <span className="font-mono-tech text-primary">{radiusPx}px</span>
            </div>
            <input
              type="range"
              aria-label="Corner Radius"
              aria-valuetext={`${radiusPx} pixels`}
              min={6}
              max={28}
              step={2}
              value={radiusPx}
              onChange={(e) => onChangeRadiusPx(parseInt(e.target.value, 10))}
              className="w-full vx-slider"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted">UI Density</label>
            <select
              aria-label="UI Density"
              value={density}
              onChange={(e) => onChangeDensity(e.target.value as "compact" | "comfortable" | "spacious")}
              className="w-full px-3 py-2 rounded-xl text-xs vx-input"
            >
              <option value="compact">Compact</option>
              <option value="comfortable">Comfortable</option>
              <option value="spacious">Spacious</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted">Default Visualizer</label>
            <select
              aria-label="Default Visualizer"
              value={visualizer}
              onChange={(e) => onChangeVisualizer(e.target.value as VisualizerStyle)}
              className="w-full px-3 py-2 rounded-xl text-xs vx-input"
            >
              <option value="bars">Spectrum Bars</option>
              <option value="orb">Radial Pulse Orb</option>
              <option value="cybergrid">Cyberpunk Horizon</option>
              <option value="wave">Organic Ribbon Wave</option>
            </select>
          </div>
        </div>
      </div>

      {/* Custom Wallpaper */}
      <div className="rounded-3xl p-5 vx-glass space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-base text-primary flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-info" /> Custom Background Wallpaper
          </h2>
          {wallpaperUrl && (
            <button
              onClick={() => onChangeWallpaperUrl("")}
              className="text-xs text-danger hover:underline cursor-pointer"
            >
              Remove
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            aria-label="Wallpaper URL or file path"
            value={wallpaperUrl}
            onChange={(e) => onChangeWallpaperUrl(e.target.value)}
            placeholder="Local file path or https://... image URL"
            className="flex-1 px-3 py-2 rounded-xl text-xs font-mono-tech vx-input"
          />
          <button
            type="button"
            onClick={onPickWallpaper}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-surface-3 vx-hover text-primary border border-border-subtle cursor-pointer"
          >
            Browse
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-muted">Wallpaper Opacity</span>
              <span className="font-mono-tech text-primary">{Math.round(wallpaperOpacity * 100)}%</span>
            </div>
            <input
              type="range"
              aria-label="Wallpaper Opacity"
              aria-valuetext={`${Math.round(wallpaperOpacity * 100)}%`}
              min={0.05}
              max={0.65}
              step={0.02}
              value={wallpaperOpacity}
              onChange={(e) => onChangeWallpaperOpacity(parseFloat(e.target.value))}
              className="w-full vx-slider"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-muted">Wallpaper Blur</span>
              <span className="font-mono-tech text-primary">{wallpaperBlur}px</span>
            </div>
            <input
              type="range"
              aria-label="Wallpaper Blur"
              aria-valuetext={`${wallpaperBlur} pixels`}
              min={0}
              max={24}
              step={1}
              value={wallpaperBlur}
              onChange={(e) => onChangeWallpaperBlur(parseInt(e.target.value, 10))}
              className="w-full vx-slider"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
