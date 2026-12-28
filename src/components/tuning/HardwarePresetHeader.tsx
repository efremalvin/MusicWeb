import React, { useEffect, useRef, useState } from "react";
import {
  ShieldCheck,
  Sliders,
  RefreshCw,
  Save,
  Trash2,
  RotateCcw,
  Download,
  Upload,
  ArrowLeftRight,
} from "lucide-react";
import { liveTelemetry, useHarmonicStore } from "../../store/useHarmonicStore";
import { DEFAULT_DSP_CONFIG } from "../../styles/themes";
import { DspConfig } from "../../types";

export const HardwarePresetHeader: React.FC = () => {
  const {
    dsp,
    devices,
    customPresets,
    playback,
    updateDsp,
    refreshDevices,
    savePreset,
    deletePreset,
    showToast,
  } = useHarmonicStore();

  const [presetInput, setPresetInput] = useState("");
  const [abBypassed, setAbBypassed] = useState(false);
  const [abSnapshot, setAbSnapshot] = useState<DspConfig | null>(null);
  const presetFileInputRef = useRef<HTMLInputElement | null>(null);
  const vuCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = vuCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;

    const draw = () => {
      const t = liveTelemetry.current;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const drawMeter = (y: number, peak: number, rms: number, label: string) => {
        ctx.fillStyle = "rgba(255,255,255,0.07)";
        ctx.beginPath();
        ctx.roundRect(22, y, w - 26, 9, 4);
        ctx.fill();

        const grad = ctx.createLinearGradient(22, 0, w - 4, 0);
        grad.addColorStop(0, "#10b981");
        grad.addColorStop(0.72, "#38bdf8");
        grad.addColorStop(0.9, "#f59e0b");
        grad.addColorStop(1, "#f43f5e");

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(22, y, Math.max(2, (w - 26) * Math.min(1, rms * 1.35)), 9, 4);
        ctx.fill();

        const peakX = 22 + (w - 26) * Math.min(1, peak);
        ctx.fillStyle = peak > 0.96 ? "#f43f5e" : "#ffffff";
        ctx.fillRect(peakX - 1, y - 1, 2.5, 11);

        ctx.fillStyle = "#a1a1aa";
        ctx.font = "600 10px 'JetBrains Mono', monospace";
        ctx.fillText(label, 4, y + 8);
      };

      drawMeter(5, t.peak_l, t.rms_l, "L");
      drawMeter(20, t.peak_r, t.rms_r, "R");
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const toggleAbCompare = () => {
    if (!abBypassed) {
      setAbSnapshot({ ...dsp });
      setAbBypassed(true);
      updateDsp({ bit_perfect: true });
      showToast("A/B Compare: Reference (B — Flat Bypass)");
    } else {
      if (abSnapshot) {
        updateDsp({ ...abSnapshot, bit_perfect: false });
      } else {
        updateDsp({ bit_perfect: false });
      }
      setAbBypassed(false);
      showToast("A/B Compare: Tuned (A — Active DSP)");
    }
  };

  const handleExportDspJson = () => {
    const blob = new Blob([JSON.stringify(dsp, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "harmonic-dsp-preset.json";
    a.click();
    URL.revokeObjectURL(url);
    showToast("Exported DSP preset JSON");
  };

  const handleImportDspJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed && Array.isArray(parsed.eq_bands)) {
          updateDsp({
            ...parsed,
            device_name: dsp.device_name,
            output_mode: dsp.output_mode,
          });
          showToast(`Imported DSP preset "${file.name}"`);
        } else {
          showToast("Invalid DSP preset JSON format");
        }
      } catch {
        showToast("Failed to parse DSP preset JSON");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  return (
    <>
      {/* Header + Master Bit-Perfect & Hardware Output Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl text-primary flex items-center gap-2.5">
            <Sliders className="w-6 h-6 text-[var(--vx-accent-2)]" />
            Audio Tuning Studio
          </h1>
          <p className="text-xs text-muted mt-0.5">
            Real-time 64-bit floating-point audiophile DSP engine + Windows WASAPI Exclusive bypass
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={toggleAbCompare}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              abBypassed
                ? "vx-badge-warn"
                : "bg-surface-3 border-border-strong text-primary hover:bg-surface-hover"
            }`}
            title="Instant A/B comparison between your DSP tuning and flat bypass"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            {abBypassed ? "A/B: Flat (B)" : "A/B Compare"}
          </button>

          <button
            onClick={() => {
              setAbBypassed(false);
              updateDsp({ bit_perfect: !dsp.bit_perfect });
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              dsp.bit_perfect
                ? "vx-badge-success shadow-lg shadow-emerald-500/15"
                : "bg-surface-3 border-border-strong text-muted hover:text-primary"
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            {dsp.bit_perfect ? "Bit-Perfect: ON" : "Bit-Perfect"}
          </button>

          <button
            onClick={handleExportDspJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-surface-3 hover:bg-surface-hover text-primary border border-border-strong cursor-pointer"
            title="Export DSP Preset JSON"
          >
            <Download className="w-3.5 h-3.5" /> Export
          </button>

          <button
            onClick={() => presetFileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-surface-3 hover:bg-surface-hover text-primary border border-border-strong cursor-pointer"
            title="Import DSP Preset JSON"
          >
            <Upload className="w-3.5 h-3.5" /> Import
          </button>
          <input
            ref={presetFileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportDspJson}
            className="hidden"
          />

          <button
            onClick={() => {
              setAbBypassed(false);
              updateDsp({
                ...DEFAULT_DSP_CONFIG,
                device_name: dsp.device_name,
                output_mode: dsp.output_mode,
              });
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-surface-3 hover:bg-surface-hover text-muted border border-border-strong cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset All
          </button>
        </div>
      </div>

      {/* Hardware Output + Live VU Meter + Preset Strip */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-5 rounded-2xl p-4 vx-glass space-y-2.5 min-w-0 overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted truncate">
              Hardware Output &amp; DAC Routing
            </span>
            <button
              onClick={() => refreshDevices()}
              className="text-xs text-info hover:underline flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> Refresh
            </button>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <select
              aria-label="Audio output device"
              value={dsp.device_name ?? ""}
              onChange={(e) =>
                updateDsp({ device_name: e.target.value ? e.target.value : null })
              }
              className="flex-1 min-w-0 w-full truncate px-3 py-2 rounded-xl text-xs vx-input text-primary focus:outline-none focus:border-[var(--vx-accent)]"
            >
              <option value="">System Default Audio Device</option>
              {devices.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.name} ({Math.round(d.max_sample_rate / 1000)} kHz)
                </option>
              ))}
            </select>
            <button
              onClick={() =>
                updateDsp({
                  output_mode:
                    dsp.output_mode === "wasapi_exclusive"
                      ? "wasapi_shared"
                      : "wasapi_exclusive",
                })
              }
              className={`px-2.5 py-2 rounded-xl text-xs font-mono-tech font-semibold border transition shrink-0 cursor-pointer ${
                dsp.output_mode === "wasapi_exclusive"
                  ? "vx-badge-warn"
                  : "bg-surface-3 border-border-strong text-muted hover:text-primary"
              }`}
              title="Bypasses Windows Audio Engine Mixer for bit-perfect hardware output"
            >
              {dsp.output_mode === "wasapi_exclusive" ? "WASAPI EXCL" : "WASAPI SHARED"}
            </button>
          </div>
        </div>

        {/* Live Stereo VU & Clean Boost Headroom Telemetry */}
        <div className="xl:col-span-4 rounded-2xl p-4 vx-glass flex flex-col justify-between min-w-0 overflow-hidden">
          <div className="flex items-center justify-between gap-2 text-xs font-mono-tech">
            <span className="text-muted truncate">TRUE-PEAK METERS</span>
            <span className="text-info whitespace-nowrap shrink-0">
              Headroom: {playback.headroom_reduction_db.toFixed(1)} dB
            </span>
          </div>
          <canvas ref={vuCanvasRef} width={320} height={34} className="w-full h-9 mt-1" />
        </div>

        {/* Save Custom Preset */}
        <div className="xl:col-span-3 rounded-2xl p-4 vx-glass space-y-2 min-w-0 overflow-hidden">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted">
            Save Tuning Profile
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              aria-label="Tuning profile name"
              value={presetInput}
              onChange={(e) => setPresetInput(e.target.value)}
              placeholder="e.g. Sennheiser HD650"
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs vx-input text-primary focus:outline-none focus:border-[var(--vx-accent)]"
            />
            <button
              onClick={() => {
                if (presetInput.trim()) {
                  savePreset(presetInput.trim());
                  setPresetInput("");
                }
              }}
              aria-label="Save tuning profile"
              title="Save tuning profile"
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
              style={{ background: "var(--vx-accent)" }}
            >
              <Save className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Saved Custom Presets Bar */}
      {customPresets.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-subtle uppercase tracking-wider font-semibold mr-1">
            Your Presets:
          </span>
          {customPresets.map((p) => (
            <div
              key={p.id}
              className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-full bg-surface-3 border border-border-strong text-xs text-primary"
            >
              <button
                onClick={() => updateDsp(p.config)}
                className="hover:text-[var(--vx-accent-2)] cursor-pointer"
              >
                {p.name}
              </button>
              <button
                onClick={() => deletePreset(p.name)}
                aria-label={`Delete preset ${p.name}`}
                title={`Delete preset ${p.name}`}
                className="p-0.5 text-subtle hover:text-danger cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
};
