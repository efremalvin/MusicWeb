import React from "react";
import { Keyboard, Info } from "lucide-react";
import { useHarmonicStore } from "../../store/useHarmonicStore";

const SHORTCUTS = [
  ["Space", "Play / Pause current track"],
  ["Ctrl + →", "Next track in queue / YT Radio"],
  ["Ctrl + ←", "Previous track / restart track"],
  ["M", "Mute / Unmute audio"],
  ["L", "Toggle Fullscreen Immersive Lyrics & Visualizer"],
  ["Esc", "Close Immersive Mode or Dialogs"],
  ["Enter (Search Bar)", "Search YouTube Music immediately"],
  ["Double-Click EQ Slider", "Reset frequency band to 0.0 dB"],
];

export const SystemSection: React.FC = () => {
  const { appSettings, updateAppSettings } = useHarmonicStore();

  return (
    <div className="space-y-4">
      <div className="rounded-3xl p-5 vx-glass space-y-3">
        <div className="flex items-center justify-between p-3 rounded-2xl bg-surface-3 border border-border-subtle">
          <div>
            <div className="text-xs font-semibold text-primary">Interface Language</div>
            <div className="text-xs text-muted">Preferred language for menus & hints</div>
          </div>
          <select
            value={appSettings.language}
            onChange={(e) =>
              updateAppSettings({ language: e.target.value as "en" | "id" })
            }
            className="px-3 py-1.5 rounded-xl text-xs vx-input"
          >
            <option value="en">English</option>
            <option value="id">Bahasa Indonesia</option>
          </select>
        </div>

        <label className="flex items-center justify-between p-3 rounded-2xl bg-surface-3 border border-border-subtle cursor-pointer">
          <div>
            <div className="text-xs font-semibold text-primary">Minimize to System Tray on Close</div>
            <div className="text-xs text-muted">
              Keep music playing in background when clicking window close (use Tray → Quit to exit)
            </div>
          </div>
          <input
            type="checkbox"
            checked={appSettings.closeToTray}
            onChange={(e) => updateAppSettings({ closeToTray: e.target.checked })}
          />
        </label>
      </div>

      {/* Keyboard Shortcuts Table */}
      <div className="rounded-3xl p-5 vx-glass space-y-3">
        <h2 className="text-sm font-bold text-primary flex items-center gap-2">
          <Keyboard className="w-4 h-4 text-info" /> Keyboard Shortcuts
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {SHORTCUTS.map(([keys, desc]) => (
            <div
              key={keys}
              className="flex items-center justify-between p-2.5 rounded-xl bg-surface-3 border border-border-subtle text-xs"
            >
              <span className="text-muted">{desc}</span>
              <kbd className="px-2 py-0.5 rounded-md font-mono-tech text-xs font-bold bg-surface-2 text-primary border border-border-strong shrink-0 ml-2">
                {keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>

      {/* About */}
      <div className="rounded-3xl p-5 vx-glass flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl vx-badge-accent flex items-center justify-center">
            <Info className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-primary">Harmonic Music Desktop v2.2</div>
            <div className="text-xs text-muted">
              Tauri v2 • 64-Bit Rust Native DSP • Symphonia Lossless • FFmpeg libsoxr • WASAPI Exclusive
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
