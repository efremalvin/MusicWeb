import React from "react";
import { useHarmonicStore } from "../../store/useHarmonicStore";
import { ReplayGainMode } from "../../types";

export const AutomixPanel: React.FC = () => {
  const { dsp, updateDsp } = useHarmonicStore();

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      <div className="rounded-3xl p-6 vx-glass space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-primary">Smart Automix &amp; Crossfade</h3>
            <p className="text-xs text-muted">
              Equal-power constant-energy track transitions with DJ Bass-Swap
            </p>
          </div>
          <button
            onClick={() => updateDsp({ automix_enabled: !dsp.automix_enabled })}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              dsp.automix_enabled
                ? "vx-badge-accent"
                : "bg-surface-3 border-border-strong text-muted"
            }`}
          >
            AUTOMIX {dsp.automix_enabled ? "ON" : "OFF"}
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex justify-between text-xs">
            <span className="text-muted">Crossfade Duration (0s = Pure Gapless)</span>
            <span className="font-mono-tech text-info">
              {dsp.crossfade_secs === 0
                ? "Gapless (0s)"
                : `${dsp.crossfade_secs.toFixed(1)} sec`}
            </span>
          </div>
          <input
            type="range"
            aria-label="Crossfade Duration"
            aria-valuetext={
              dsp.crossfade_secs === 0
                ? "Gapless (0 seconds)"
                : `${dsp.crossfade_secs.toFixed(1)} seconds`
            }
            min={0}
            max={12}
            step={0.5}
            value={dsp.crossfade_secs}
            onChange={(e) => updateDsp({ crossfade_secs: parseFloat(e.target.value) })}
            className="w-full vx-slider"
          />
        </div>

        <label className="flex items-center justify-between p-3.5 rounded-2xl bg-surface-3 border border-border-subtle cursor-pointer">
          <div>
            <div className="text-xs font-semibold text-primary">DJ Bass-Swap Transition</div>
            <div className="text-xs text-muted">
              Cleanly hands off low-end frequencies at crossfade midpoint to prevent bass mud
            </div>
          </div>
          <input
            type="checkbox"
            checked={dsp.bass_swap_enabled}
            onChange={(e) => updateDsp({ bass_swap_enabled: e.target.checked })}
          />
        </label>
      </div>

      <div className="rounded-3xl p-6 vx-glass space-y-4">
        <div>
          <h3 className="text-base font-bold text-primary">ReplayGain Loudness Normalization</h3>
          <p className="text-xs text-muted">
            Reads embedded ReplayGain metadata tags to maintain consistent album or track volume without compression
          </p>
        </div>
        <div className="space-y-2">
          {(
            [
              ["off", "Off (Native Master Level)", "Preserves raw track mastering loudness"],
              ["track", "Track Gain", "Normalizes every individual song to equal perceived loudness"],
              ["album", "Album Gain (Audiophile)", "Preserves dynamic differences between quiet & loud tracks within an album"],
            ] as [ReplayGainMode, string, string][]
          ).map(([mode, title, desc]) => (
            <button
              key={mode}
              onClick={() => updateDsp({ replay_gain_mode: mode })}
              className={`w-full p-3.5 rounded-2xl text-left border transition cursor-pointer ${
                dsp.replay_gain_mode === mode
                  ? "bg-[var(--vx-accent)]/15 border-[var(--vx-accent)] text-primary"
                  : "bg-surface-3 border-border-subtle text-muted vx-hover"
              }`}
            >
              <div className="text-xs font-bold">{title}</div>
              <div className="text-xs text-muted mt-0.5">{desc}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
