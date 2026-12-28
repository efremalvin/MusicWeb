import React from "react";
import { RotateCcw, Flame, Wind, Zap } from "lucide-react";
import { useHarmonicStore } from "../../store/useHarmonicStore";
import { BUILTIN_EQ_PRESETS, EQ_LABELS } from "../../styles/themes";

export const EqTonePanel: React.FC = () => {
  const { dsp, updateDsp } = useHarmonicStore();

  const setEqBand = (idx: number, val: number) => {
    const next = [...dsp.eq_bands];
    next[idx] = val;
    updateDsp({ eq_bands: next, bit_perfect: false, eq_enabled: true });
  };

  return (
    <div
      className={`space-y-6 transition ${
        dsp.bit_perfect ? "opacity-45 pointer-events-none" : ""
      }`}
    >
      {/* Built-in Preset Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => updateDsp({ eq_enabled: !dsp.eq_enabled })}
          className={`px-3 py-1.5 rounded-lg text-xs font-mono-tech font-bold border cursor-pointer ${
            dsp.eq_enabled
              ? "vx-badge-success"
              : "bg-surface-3 border-border-strong text-subtle"
          }`}
        >
          EQ {dsp.eq_enabled ? "ON" : "OFF"}
        </button>
        {Object.entries(BUILTIN_EQ_PRESETS).map(([key, p]) => (
          <button
            key={key}
            onClick={() =>
              updateDsp({
                bit_perfect: false,
                eq_enabled: true,
                eq_bands: [...p.bands],
                ...(p.patch ?? {}),
              })
            }
            className="px-3 py-1.5 rounded-full text-xs font-medium bg-surface-3 hover:bg-surface-3 text-primary border border-border-subtle transition cursor-pointer"
          >
            {p.label}
          </button>
        ))}
        <button
          onClick={() => updateDsp({ eq_bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] })}
          className="px-3 py-1.5 rounded-full text-xs font-medium bg-surface-3 hover:bg-surface-hover text-muted hover:text-primary border border-border-subtle transition cursor-pointer inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3 h-3" /> Reset EQ Bands
        </button>
      </div>

      {/* 10-Band Vertical Faders */}
      <div className="rounded-3xl p-6 vx-glass">
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-3 items-end">
          {EQ_LABELS.map((label, idx) => {
            const val = dsp.eq_bands[idx] ?? 0;
            return (
              <div key={label} className="flex flex-col items-center gap-2">
                <span
                  className={`text-xs font-mono-tech font-semibold ${
                    val > 0.1
                      ? "text-info"
                      : val < -0.1
                      ? "text-accent-2"
                      : "text-subtle"
                  }`}
                >
                  {val > 0 ? `+${val.toFixed(1)}` : val.toFixed(1)}
                </span>
                <input
                  type="range"
                  aria-label={`EQ band ${label}`}
                  aria-valuetext={`${val > 0 ? "+" : ""}${val.toFixed(1)} dB`}
                  min={-12}
                  max={12}
                  step={0.5}
                  value={val}
                  onChange={(e) => setEqBand(idx, parseFloat(e.target.value))}
                  onDoubleClick={() => setEqBand(idx, 0)}
                  className="vx-vertical"
                  title={`${label} (double-click to reset)`}
                />
                <span className="text-xs font-mono-tech text-muted">{label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tone & Character Rack (Harmonic Signature Controls) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Clean Boost & Pre-Amp */}
        <div className="rounded-2xl p-5 vx-glass space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-primary">Pre-Amp &amp; Clean Boost</h3>
            <button
              onClick={() => updateDsp({ clean_boost: !dsp.clean_boost })}
              className={`px-2.5 py-0.5 rounded-full text-xs font-mono-tech font-bold border cursor-pointer ${
                dsp.clean_boost
                  ? "vx-badge-info"
                  : "bg-surface-3 border-border-strong text-subtle"
              }`}
            >
              CLEAN BOOST {dsp.clean_boost ? "ON" : "OFF"}
            </button>
          </div>
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-muted">Pre-Amp Gain</span>
              <span className="font-mono-tech text-primary">
                {dsp.pre_amp_db > 0 ? `+${dsp.pre_amp_db.toFixed(1)}` : dsp.pre_amp_db.toFixed(1)} dB
              </span>
            </div>
            <input
              type="range"
              aria-label="Pre-Amp Gain"
              aria-valuetext={`${dsp.pre_amp_db > 0 ? "+" : ""}${dsp.pre_amp_db.toFixed(1)} dB`}
              min={-12}
              max={12}
              step={0.5}
              value={dsp.pre_amp_db}
              onChange={(e) => updateDsp({ pre_amp_db: parseFloat(e.target.value) })}
              className="w-full vx-slider"
            />
          </div>
          <label className="flex items-center justify-between text-xs text-muted pt-1 cursor-pointer">
            <span>True-Peak Brickwall Limiter (-0.3 dBFS)</span>
            <input
              type="checkbox"
              checked={dsp.limiter_enabled}
              onChange={(e) => updateDsp({ limiter_enabled: e.target.checked })}
            />
          </label>
        </div>

        {/* Bass Boost + Tube Warmth */}
        <div className="rounded-2xl p-5 vx-glass space-y-4">
          <h3 className="text-sm font-bold text-primary flex items-center gap-2">
            <Flame className="w-4 h-4 text-warn" /> Analog Warmth &amp; Bass
          </h3>
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-muted">Sub-Bass Boost (65 Hz)</span>
              <span className="font-mono-tech text-warn">
                +{dsp.bass_boost_db.toFixed(1)} dB
              </span>
            </div>
            <input
              type="range"
              aria-label="Sub-Bass Boost"
              aria-valuetext={`+${dsp.bass_boost_db.toFixed(1)} dB`}
              min={0}
              max={12}
              step={0.5}
              value={dsp.bass_boost_db}
              onChange={(e) => updateDsp({ bass_boost_db: parseFloat(e.target.value) })}
              className="w-full vx-slider"
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-muted">Vacuum Tube Warmth (2nd/3rd Harmonics)</span>
              <span className="font-mono-tech text-warn">
                {Math.round(dsp.tube_warmth * 100)}%
              </span>
            </div>
            <input
              type="range"
              aria-label="Vacuum Tube Warmth"
              aria-valuetext={`${Math.round(dsp.tube_warmth * 100)}%`}
              min={0}
              max={1}
              step={0.02}
              value={dsp.tube_warmth}
              onChange={(e) => updateDsp({ tube_warmth: parseFloat(e.target.value) })}
              className="w-full vx-slider"
            />
          </div>
        </div>

        {/* Punch, Ring-Out, Add Air, Stereo Width */}
        <div className="rounded-2xl p-5 vx-glass space-y-3">
          <h3 className="text-sm font-bold text-primary flex items-center gap-2">
            <Zap className="w-4 h-4 text-info" /> Transient, Air &amp; Width
          </h3>
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-muted">Punch (Attack Transient)</span>
              <span className="font-mono-tech text-info">
                {dsp.punch > 0 ? `+${Math.round(dsp.punch * 100)}` : Math.round(dsp.punch * 100)}%
              </span>
            </div>
            <input
              type="range"
              aria-label="Punch (Attack Transient)"
              aria-valuetext={`${dsp.punch > 0 ? "+" : ""}${Math.round(dsp.punch * 100)}%`}
              min={-1}
              max={1}
              step={0.05}
              value={dsp.punch}
              onChange={(e) => updateDsp({ punch: parseFloat(e.target.value) })}
              className="w-full vx-slider"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-muted">Ring-Out (Sustain / Decay)</span>
              <span className="font-mono-tech text-info">
                {dsp.ring_out > 0 ? `+${Math.round(dsp.ring_out * 100)}` : Math.round(dsp.ring_out * 100)}%
              </span>
            </div>
            <input
              type="range"
              aria-label="Ring-Out (Sustain / Decay)"
              aria-valuetext={`${dsp.ring_out > 0 ? "+" : ""}${Math.round(dsp.ring_out * 100)}%`}
              min={-1}
              max={1}
              step={0.05}
              value={dsp.ring_out}
              onChange={(e) => updateDsp({ ring_out: parseFloat(e.target.value) })}
              className="w-full vx-slider"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted flex items-center gap-1">
                  <Wind className="w-3 h-3" /> Add Air
                </span>
                <span className="font-mono-tech text-primary">{Math.round(dsp.add_air * 100)}%</span>
              </div>
              <input
                type="range"
                aria-label="Add Air"
                aria-valuetext={`${Math.round(dsp.add_air * 100)}%`}
                min={0}
                max={1}
                step={0.02}
                value={dsp.add_air}
                onChange={(e) => updateDsp({ add_air: parseFloat(e.target.value) })}
                className="w-full vx-slider"
              />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted">Stereo Width</span>
                <span className="font-mono-tech text-primary">
                  {Math.round(dsp.stereo_width * 100)}%
                </span>
              </div>
              <input
                type="range"
                aria-label="Stereo Width"
                aria-valuetext={`${Math.round(dsp.stereo_width * 100)}%`}
                min={0}
                max={2}
                step={0.05}
                value={dsp.stereo_width}
                onChange={(e) => updateDsp({ stereo_width: parseFloat(e.target.value) })}
                className="w-full vx-slider"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
