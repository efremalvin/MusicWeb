import React from "react";
import { useHarmonicStore } from "../../store/useHarmonicStore";
import { ReplayGainMode } from "../../types";

export const AudioSection: React.FC = () => {
  const { dsp, updateDsp } = useHarmonicStore();

  return (
    <div className="rounded-3xl p-5 vx-glass space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <label className="flex items-center justify-between p-3.5 rounded-2xl bg-surface-3 border border-border-subtle cursor-pointer">
          <div>
            <div className="text-xs font-semibold text-primary">Bit-Perfect Direct Bypass</div>
            <div className="text-xs text-muted">Skip all DSP stages for unmodified PCM</div>
          </div>
          <input
            type="checkbox"
            checked={dsp.bit_perfect}
            onChange={(e) => updateDsp({ bit_perfect: e.target.checked })}
          />
        </label>

        <label className="flex items-center justify-between p-3.5 rounded-2xl bg-surface-3 border border-border-subtle cursor-pointer">
          <div>
            <div className="text-xs font-semibold text-primary">WASAPI Exclusive Mode</div>
            <div className="text-xs text-muted">Bypass Windows Audio Engine mixer to DAC</div>
          </div>
          <input
            type="checkbox"
            checked={dsp.output_mode === "wasapi_exclusive"}
            onChange={(e) =>
              updateDsp({
                output_mode: e.target.checked ? "wasapi_exclusive" : "wasapi_shared",
              })
            }
          />
        </label>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-xs">
          <span className="text-muted">Default Crossfade Duration (0s = Pure Gapless)</span>
          <span className="font-mono-tech text-primary">{dsp.crossfade_secs.toFixed(1)}s</span>
        </div>
        <input
          type="range"
          aria-label="Default Crossfade Duration"
          aria-valuetext={`${dsp.crossfade_secs.toFixed(1)} seconds`}
          min={0}
          max={12}
          step={0.5}
          value={dsp.crossfade_secs}
          onChange={(e) => updateDsp({ crossfade_secs: parseFloat(e.target.value) })}
          className="w-full vx-slider"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-muted">ReplayGain Normalization</label>
        <select
          value={dsp.replay_gain_mode}
          onChange={(e) => updateDsp({ replay_gain_mode: e.target.value as ReplayGainMode })}
          className="w-full max-w-xs px-3 py-2 rounded-xl text-xs vx-input"
        >
          <option value="off">Off (Native Master Level)</option>
          <option value="track">Track Gain</option>
          <option value="album">Album Gain (Audiophile)</option>
        </select>
      </div>
    </div>
  );
};
