import React from "react";
import { Sun, Moon, Monitor, Paintbrush } from "lucide-react";
import { useHarmonicStore } from "../../store/useHarmonicStore";
import { ColorSchemeMode } from "../../types";

export const AppearanceSection: React.FC = () => {
  const {
    colorSchemeMode,
    setColorSchemeMode,
    appSettings,
    updateAppSettings,
    setActiveTab,
  } = useHarmonicStore();

  return (
    <div className="space-y-4">
      <div className="rounded-3xl p-5 vx-glass space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-primary">Color Scheme Mode</h2>
            <p className="text-xs text-muted">
              Switch between Dark, Light, or automatically follow Windows system appearance
            </p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-surface-3 border border-border-subtle">
            {(
              [
                ["dark", "Dark", Moon],
                ["light", "Light", Sun],
                ["auto", "Auto", Monitor],
              ] as [ColorSchemeMode, string, React.FC<{ className?: string }>][]
            ).map(([m, label, Icon]) => (
              <button
                key={m}
                onClick={() => setColorSchemeMode(m)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  colorSchemeMode === m
                    ? "bg-surface-2 text-primary shadow"
                    : "text-muted hover:text-primary"
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border-subtle">
          <div>
            <div className="text-xs font-bold text-primary">Custom Colors, Wallpaper & Fonts</div>
            <div className="text-xs text-muted">
              Build and export your own custom Harmonic themes with live preview
            </div>
          </div>
          <button
            onClick={() => setActiveTab("themestudio")}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
            style={{ background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))" }}
          >
            <Paintbrush className="w-3.5 h-3.5" /> Open Theme Studio
          </button>
        </div>
      </div>

      <div className="rounded-3xl p-5 vx-glass space-y-3">
        <label className="flex items-center justify-between p-3 rounded-2xl bg-surface-3 border border-border-subtle cursor-pointer">
          <div>
            <div className="text-xs font-semibold text-primary">Adaptive Artwork Accent Colors</div>
            <div className="text-xs text-muted">
              Extract vibrant colors from the currently playing album cover for dynamic UI accents
            </div>
          </div>
          <input
            type="checkbox"
            checked={appSettings.adaptiveArtworkColors}
            onChange={(e) => updateAppSettings({ adaptiveArtworkColors: e.target.checked })}
          />
        </label>

        <label className="flex items-center justify-between p-3 rounded-2xl bg-surface-3 border border-border-subtle cursor-pointer">
          <div>
            <div className="text-xs font-semibold text-primary">Reduce Motion & Ambient Animations</div>
            <div className="text-xs text-muted">
              Disables background glow pulses and heavy transitions (also respects Windows OS Reduce Motion)
            </div>
          </div>
          <input
            type="checkbox"
            checked={appSettings.reduceMotion}
            onChange={(e) => updateAppSettings({ reduceMotion: e.target.checked })}
          />
        </label>
      </div>
    </div>
  );
};
