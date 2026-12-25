import React, { useEffect, useRef, useState } from "react";
import {
  ShieldCheck,
  Sliders,
  Sparkles,
  Headphones,
  Shuffle,
  RefreshCw,
  Save,
  Trash2,
  Camera,
  CameraOff,
  RotateCcw,
  Flame,
  Wind,
  Zap,
  Orbit,
  Download,
  Upload,
  ArrowLeftRight,
} from "lucide-react";
import { liveTelemetry, useVoxtronaStore } from "../store/useVoxtronaStore";
import { BUILTIN_EQ_PRESETS, DEFAULT_DSP_CONFIG, EQ_LABELS } from "../styles/themes";
import { DspConfig, FilterKind, PeqBand, ReplayGainMode, SpatialProfile } from "../types";

type TuningTab = "eq" | "peq" | "spatial" | "automix";

const SPATIAL_PROFILES: {
  id: SpatialProfile;
  title: string;
  subtitle: string;
  tag: string;
}[] = [
  { id: "off", title: "Direct Stereo", subtitle: "Unprocessed L/R imaging", tag: "PURE" },
  {
    id: "dolby_resonance",
    title: "Dolby Resonance",
    subtitle: "Wide phase-coherent stage with elevated air & early reflections",
    tag: "SIGNATURE",
  },
  {
    id: "virtual712",
    title: "Virtual 7.1.2 Room",
    subtitle: "Multi-tap surround & height channels mapped over headphones",
    tag: "7.1.2",
  },
  {
    id: "dirac_studio",
    title: "Dirac / Studio Crossfeed",
    subtitle: "BS2B natural speaker-in-room acoustic crossfeed (zero fatigue)",
    tag: "STUDIO",
  },
  {
    id: "concert_hall",
    title: "Concert Hall",
    subtitle: "Expansive lush acoustic hall tail for orchestral & live sets",
    tag: "HALL",
  },
  {
    id: "cinema",
    title: "Cinema Theater",
    subtitle: "Deep front-wall ambience with spacious surround width",
    tag: "CINEMA",
  },
];

const freqToX = (freq: number, width: number) => {
  const min = Math.log10(20);
  const max = Math.log10(20000);
  const clamped = Math.max(20, Math.min(20000, freq));
  return ((Math.log10(clamped) - min) / (max - min)) * width;
};

const xToFreq = (x: number, width: number) => {
  const min = Math.log10(20);
  const max = Math.log10(20000);
  const t = Math.max(0, Math.min(1, x / width));
  return Math.round(Math.pow(10, min + t * (max - min)));
};

const dbToY = (db: number, height: number) => {
  const clamped = Math.max(-15, Math.min(15, db));
  return ((15 - clamped) / 30) * height;
};

const yToDb = (y: number, height: number) => {
  const t = Math.max(0, Math.min(1, y / height));
  return Number(((1 - t) * 30 - 15).toFixed(1));
};

export const AudioTuningPage: React.FC = () => {
  const {
    dsp,
    devices,
    eqCurve,
    customPresets,
    playback,
    updateDsp,
    refreshDevices,
    savePreset,
    deletePreset,
    showToast,
  } = useVoxtronaStore();

  const [tab, setTab] = useState<TuningTab>("eq");
  const [presetInput, setPresetInput] = useState("");
  const [draggingPeqIdx, setDraggingPeqIdx] = useState<number | null>(null);
  const [draggingPad, setDraggingPad] = useState(false);
  const [abBypassed, setAbBypassed] = useState(false);
  const [abSnapshot, setAbSnapshot] = useState<DspConfig | null>(null);
  const presetFileInputRef = useRef<HTMLInputElement | null>(null);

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
    a.download = `voxtrona-dsp-preset.json`;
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

  // Live Stereo VU Meter Canvas
  const vuCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Opt-in Local Webcam Head-Yaw Tracker
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const camCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [camActive, setCamActive] = useState(false);
  const camStreamRef = useRef<MediaStream | null>(null);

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

  // Local Private Webcam Head-Yaw Tracking Loop (zero cloud upload)
  useEffect(() => {
    if (!camActive) {
      if (camStreamRef.current) {
        camStreamRef.current.getTracks().forEach((tr) => tr.stop());
        camStreamRef.current = null;
      }
      return;
    }

    let cancelled = false;
    let raf = 0;
    let baselineX: number | null = null;
    let smoothedYaw = 0;

    navigator.mediaDevices
      ?.getUserMedia({ video: { width: 160, height: 120, facingMode: "user" } })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        camStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }

        const tick = () => {
          if (cancelled) return;
          const v = videoRef.current;
          const c = camCanvasRef.current;
          if (v && c && v.readyState >= 2) {
            const ctx = c.getContext("2d", { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, 80, 60);
              const img = ctx.getImageData(0, 0, 80, 60).data;
              // Lightweight skin-tone & central luminance centroid estimation
              let sumX = 0;
              let weight = 0;
              for (let y = 8; y < 52; y++) {
                for (let x = 10; x < 70; x++) {
                  const i = (y * 80 + x) * 4;
                  const r = img[i];
                  const g = img[i + 1];
                  const b = img[i + 2];
                  if (r > 75 && g > 40 && b > 20 && r > g && r > b && r - Math.min(g, b) > 15) {
                    const w = (r - b) / 255;
                    sumX += x * w;
                    weight += w;
                  }
                }
              }
              if (weight > 12) {
                const cx = sumX / weight;
                if (baselineX === null) baselineX = cx;
                // Mirror horizontal shift into yaw angle [-65..65 deg]
                const rawYaw = Math.max(-65, Math.min(65, (baselineX - cx) * 3.4));
                smoothedYaw = smoothedYaw * 0.8 + rawYaw * 0.2;
                updateDsp({
                  head_tracking_enabled: true,
                  head_yaw_deg: Number(smoothedYaw.toFixed(1)),
                });
              }
            }
          }
          raf = window.setTimeout(tick, 90) as unknown as number;
        };
        tick();
      })
      .catch(() => {
        showToast("Camera permission unavailable — you can still test Head Yaw with the manual dial.");
        setCamActive(false);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(raf);
      if (camStreamRef.current) {
        camStreamRef.current.getTracks().forEach((tr) => tr.stop());
        camStreamRef.current = null;
      }
    };
  }, [camActive]);

  const setEqBand = (idx: number, val: number) => {
    const next = [...dsp.eq_bands];
    next[idx] = val;
    updateDsp({ eq_bands: next, bit_perfect: false, eq_enabled: true });
  };

  const setPeqBand = (idx: number, patch: Partial<PeqBand>) => {
    const next = dsp.peq_bands.map((b, i) => (i === idx ? { ...b, ...patch } : b));
    updateDsp({ peq_bands: next, bit_perfect: false, peq_enabled: true });
  };

  const svgW = 760;
  const svgH = 220;

  const curvePath =
    eqCurve.length > 0
      ? eqCurve
          .map((pt, idx) => {
            const x = freqToX(pt.freq_hz, svgW);
            const y = dbToY(pt.gain_db, svgH);
            return `${idx === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
          })
          .join(" ")
      : `M 0 ${svgH / 2} L ${svgW} ${svgH / 2}`;

  const handlePeqPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingPeqIdx === null) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * svgW;
    const y = ((e.clientY - rect.top) / rect.height) * svgH;
    setPeqBand(draggingPeqIdx, {
      freq_hz: xToFreq(x, svgW),
      gain_db: Math.max(-12, Math.min(12, yToDb(y, svgH))),
      enabled: true,
    });
  };

  const handlePadPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = 1 - ((e.clientY - rect.top) / rect.height) * 2;
    updateDsp({
      bit_perfect: false,
      spatial_pad_enabled: true,
      orbit_enabled: false,
      listener_x: Number(Math.max(-1, Math.min(1, nx)).toFixed(2)),
      listener_y: Number(Math.max(-1, Math.min(1, ny)).toFixed(2)),
    });
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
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
              updateDsp({ ...DEFAULT_DSP_CONFIG, device_name: dsp.device_name, output_mode: dsp.output_mode });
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
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted truncate">
              Hardware Output & DAC Routing
            </span>
            <button
              onClick={() => refreshDevices()}
              className="text-[11px] text-info hover:underline flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> Refresh
            </button>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <select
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
              className={`px-2.5 py-2 rounded-xl text-[11px] font-mono-tech font-semibold border transition shrink-0 cursor-pointer ${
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
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tech">
            <span className="text-muted truncate">TRUE-PEAK METERS</span>
            <span className="text-info whitespace-nowrap shrink-0">
              Headroom: {playback.headroom_reduction_db.toFixed(1)} dB
            </span>
          </div>
          <canvas ref={vuCanvasRef} width={320} height={34} className="w-full h-9 mt-1" />
        </div>

        {/* Save Custom Preset */}
        <div className="xl:col-span-3 rounded-2xl p-4 vx-glass space-y-2 min-w-0 overflow-hidden">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Save Tuning Profile
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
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
          <span className="text-[11px] text-subtle uppercase tracking-wider font-semibold mr-1">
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
                className="p-0.5 text-subtle hover:text-danger cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Studio Sub-Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-border-subtle pb-3">
        {(
          [
            ["eq", "10-Band EQ & Tone", Sliders],
            ["peq", "Precision PEQ (5-Band)", Sparkles],
            ["spatial", "Spatial 7.1.2 & 3D Orbit", Headphones],
            ["automix", "Automix & ReplayGain", Shuffle],
          ] as [TuningTab, string, React.FC<{ className?: string }>][]
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              tab === id
                ? "text-white shadow-lg"
                : "bg-surface-3 text-muted hover:text-primary hover:bg-surface-3"
            }`}
            style={
              tab === id
                ? {
                    background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
                  }
                : undefined
            }
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: 10-BAND STUDIO EQ + TONE & CHARACTER RACK */}
      {tab === "eq" && (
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
                      className={`text-[11px] font-mono-tech font-semibold ${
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
                      min={-12}
                      max={12}
                      step={0.5}
                      value={val}
                      onChange={(e) => setEqBand(idx, parseFloat(e.target.value))}
                      onDoubleClick={() => setEqBand(idx, 0)}
                      className="vx-vertical"
                      title={`${label} (double-click to reset)`}
                    />
                    <span className="text-[10px] font-mono-tech text-muted">{label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Tone & Character Rack (Voxtrona Signature Controls) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Clean Boost & Pre-Amp */}
            <div className="rounded-2xl p-5 vx-glass space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-primary">Pre-Amp & Clean Boost</h3>
                <button
                  onClick={() => updateDsp({ clean_boost: !dsp.clean_boost })}
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono-tech font-bold border cursor-pointer ${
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
                <Flame className="w-4 h-4 text-warn" /> Analog Warmth & Bass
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
                <Zap className="w-4 h-4 text-info" /> Transient, Air & Width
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
                  <div className="flex justify-between text-[11px]">
                    <span className="text-muted flex items-center gap-1">
                      <Wind className="w-3 h-3" /> Add Air
                    </span>
                    <span className="font-mono-tech text-primary">{Math.round(dsp.add_air * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={dsp.add_air}
                    onChange={(e) => updateDsp({ add_air: parseFloat(e.target.value) })}
                    className="w-full vx-slider"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-muted">Stereo Width</span>
                    <span className="font-mono-tech text-primary">
                      {Math.round(dsp.stereo_width * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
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
      )}

      {/* TAB 2: PRECISION 5-BAND PARAMETRIC EQ + INTERACTIVE SVG CURVE */}
      {tab === "peq" && (
        <div
          className={`space-y-5 ${dsp.bit_perfect ? "opacity-45 pointer-events-none" : ""}`}
        >
          <div className="rounded-3xl p-5 vx-glass space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-primary">
                  Interactive Frequency Response Curve (20 Hz – 20 kHz)
                </h3>
                <p className="text-[11px] text-muted">
                  Drag any numbered node to sculpt exact frequency & gain in real time
                </p>
              </div>
              <button
                onClick={() => updateDsp({ peq_enabled: !dsp.peq_enabled })}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-mono-tech font-bold border cursor-pointer ${
                  dsp.peq_enabled
                    ? "vx-badge-success"
                    : "bg-surface-3 border-border-strong text-muted"
                }`}
              >
                PRECISION PEQ {dsp.peq_enabled ? "ACTIVE" : "OFF"}
              </button>
            </div>

            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-56 rounded-2xl vx-input touch-none"
              onPointerMove={handlePeqPointerMove}
              onPointerUp={() => setDraggingPeqIdx(null)}
              onPointerLeave={() => setDraggingPeqIdx(null)}
            >
              {/* Frequency Gridlines */}
              {[30, 60, 125, 250, 500, 1000, 2000, 4000, 8000, 16000].map((f) => {
                const x = freqToX(f, svgW);
                return (
                  <g key={f}>
                    <line x1={x} y1={0} x2={x} y2={svgH} stroke="rgba(255,255,255,0.06)" />
                    <text x={x + 3} y={svgH - 6} fill="#71717a" fontSize={9} fontFamily="monospace">
                      {f >= 1000 ? `${f / 1000}k` : f}
                    </text>
                  </g>
                );
              })}
              {/* dB Gridlines */}
              {[-12, -6, 0, 6, 12].map((db) => {
                const y = dbToY(db, svgH);
                return (
                  <g key={db}>
                    <line
                      x1={0}
                      y1={y}
                      x2={svgW}
                      y2={y}
                      stroke={db === 0 ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.06)"}
                      strokeDasharray={db === 0 ? undefined : "4 4"}
                    />
                    <text x={6} y={y - 3} fill="#71717a" fontSize={9} fontFamily="monospace">
                      {db > 0 ? `+${db}dB` : `${db}dB`}
                    </text>
                  </g>
                );
              })}

              {/* Combined Response Curve */}
              <path
                d={`${curvePath} L ${svgW} ${svgH / 2} L 0 ${svgH / 2} Z`}
                fill="var(--vx-accent)"
                fillOpacity={0.14}
              />
              <path
                d={curvePath}
                fill="none"
                stroke="var(--vx-accent-2)"
                strokeWidth={2.5}
              />

              {/* Draggable PEQ Control Handles */}
              {dsp.peq_bands.map((b, idx) => {
                const cx = freqToX(b.freq_hz, svgW);
                const cy = dbToY(b.gain_db, svgH);
                return (
                  <g
                    key={idx}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setDraggingPeqIdx(idx);
                    }}
                    className="cursor-grab active:cursor-grabbing"
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={11}
                      fill={b.enabled && dsp.peq_enabled ? "var(--vx-accent)" : "#3f3f46"}
                      stroke="#ffffff"
                      strokeWidth={2}
                    />
                    <text
                      x={cx}
                      y={cy + 3.5}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize={10}
                      fontWeight={700}
                    >
                      {idx + 1}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* 5-Band Numeric Controls */}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            {dsp.peq_bands.map((b, idx) => (
              <div key={idx} className="rounded-2xl p-4 vx-glass space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-primary">Band {idx + 1}</span>
                  <input
                    type="checkbox"
                    checked={b.enabled}
                    onChange={(e) => setPeqBand(idx, { enabled: e.target.checked })}
                  />
                </div>
                <select
                  value={b.kind}
                  onChange={(e) => setPeqBand(idx, { kind: e.target.value as FilterKind })}
                  className="w-full px-2 py-1 rounded-lg text-[11px] vx-input text-primary"
                >
                  <option value="peaking">Peaking Bell</option>
                  <option value="low_shelf">Low Shelf</option>
                  <option value="high_shelf">High Shelf</option>
                  <option value="high_pass">High Pass</option>
                  <option value="low_pass">Low Pass</option>
                </select>
                <div className="space-y-0.5">
                  <div className="flex justify-between text-[10px] font-mono-tech text-muted">
                    <span>Freq</span>
                    <span className="text-primary">{Math.round(b.freq_hz)} Hz</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={20000}
                    step={5}
                    value={b.freq_hz}
                    onChange={(e) => setPeqBand(idx, { freq_hz: parseFloat(e.target.value) })}
                    className="w-full vx-slider"
                  />
                </div>
                <div className="space-y-0.5">
                  <div className="flex justify-between text-[10px] font-mono-tech text-muted">
                    <span>Gain</span>
                    <span className="text-info">
                      {b.gain_db > 0 ? `+${b.gain_db.toFixed(1)}` : b.gain_db.toFixed(1)} dB
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={b.gain_db}
                    onChange={(e) => setPeqBand(idx, { gain_db: parseFloat(e.target.value) })}
                    className="w-full vx-slider"
                  />
                </div>
                <div className="space-y-0.5">
                  <div className="flex justify-between text-[10px] font-mono-tech text-muted">
                    <span>Q Bandwidth</span>
                    <span className="text-primary">{b.q.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={10}
                    step={0.1}
                    value={b.q}
                    onChange={(e) => setPeqBand(idx, { q: parseFloat(e.target.value) })}
                    className="w-full vx-slider"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: SPATIAL AUDIO 7.1.2, 3D ROOM PAD, 8D ORBIT & WEBCAM HEAD-TRACKING */}
      {tab === "spatial" && (
        <div
          className={`space-y-6 ${dsp.bit_perfect ? "opacity-45 pointer-events-none" : ""}`}
        >
          {/* Spatial Profile Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {SPATIAL_PROFILES.map((sp) => {
              const active = dsp.spatial_profile === sp.id;
              return (
                <button
                  key={sp.id}
                  onClick={() => updateDsp({ spatial_profile: sp.id, bit_perfect: false })}
                  className={`rounded-2xl p-4 text-left vx-glass transition cursor-pointer ${
                    active ? "ring-2 ring-[var(--vx-accent-2)] bg-surface-2" : "vx-hover"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-sm font-bold text-primary">{sp.title}</span>
                    <span className="text-[10px] font-mono-tech px-2 py-0.5 rounded bg-surface-3 text-info font-semibold">
                      {sp.tag}
                    </span>
                  </div>
                  <p className="text-xs text-muted leading-relaxed">{sp.subtitle}</p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Interactive 3D Soundstage Pad */}
            <div className="lg:col-span-5 rounded-3xl p-5 vx-glass space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-primary">3D Soundstage Positioning</h3>
                  <p className="text-[11px] text-muted">
                    Drag sound orb around your head (ITD + ILD binaural engine)
                  </p>
                </div>
                <button
                  onClick={() =>
                    updateDsp({ spatial_pad_enabled: !dsp.spatial_pad_enabled })
                  }
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-mono-tech font-bold border cursor-pointer ${
                    dsp.spatial_pad_enabled
                      ? "vx-badge-info"
                      : "bg-surface-3 border-border-strong text-muted"
                  }`}
                >
                  {dsp.spatial_pad_enabled ? "3D PAD ON" : "OFF"}
                </button>
              </div>

              <div
                onPointerDown={(e) => {
                  setDraggingPad(true);
                  handlePadPointer(e);
                }}
                onPointerMove={(e) => {
                  if (draggingPad) handlePadPointer(e);
                }}
                onPointerUp={() => setDraggingPad(false)}
                onPointerLeave={() => setDraggingPad(false)}
                className="relative aspect-square max-h-64 mx-auto rounded-full vx-input cursor-crosshair overflow-hidden touch-none"
              >
                {/* Concentric Stage Rings */}
                <div className="absolute inset-8 rounded-full border border-dashed border-border-strong pointer-events-none" />
                <div className="absolute inset-16 rounded-full border border-dashed border-border-strong pointer-events-none" />
                <div className="absolute left-1/2 top-0 bottom-0 w-px bg-surface-3 pointer-events-none" />
                <div className="absolute top-1/2 left-0 right-0 h-px bg-surface-3 pointer-events-none" />

                {/* Listener Head at Center */}
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-surface-3 border border-border-strong flex items-center justify-center pointer-events-none">
                  <Headphones className="w-5 h-5 text-primary" />
                </div>

                {/* Draggable Virtual Audio Source Orb */}
                <div
                  className="absolute w-7 h-7 -ml-3.5 -mt-3.5 rounded-full shadow-xl border-2 border-white pointer-events-none transition-transform"
                  style={{
                    left: `${((dsp.listener_x + 1) / 2) * 100}%`,
                    top: `${((1 - dsp.listener_y) / 2) * 100}%`,
                    background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
                    boxShadow: "0 0 22px var(--vx-accent)",
                  }}
                />
              </div>
            </div>

            {/* Room Depth, 8D Orbit & Opt-in Desktop Head-Tracking */}
            <div className="lg:col-span-7 space-y-4">
              <div className="rounded-3xl p-5 vx-glass space-y-4">
                <h3 className="text-sm font-bold text-primary">Room Acoustics & 8D Orbit</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted">Virtual Room Size</span>
                      <span className="font-mono-tech text-primary">
                        {Math.round(dsp.spatial_room_size * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={dsp.spatial_room_size}
                      onChange={(e) =>
                        updateDsp({ spatial_room_size: parseFloat(e.target.value) })
                      }
                      className="w-full vx-slider"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted">Spatial Depth / Ambience</span>
                      <span className="font-mono-tech text-primary">
                        {Math.round(dsp.spatial_depth * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={dsp.spatial_depth}
                      onChange={(e) => updateDsp({ spatial_depth: parseFloat(e.target.value) })}
                      className="w-full vx-slider"
                    />
                  </div>
                </div>

                {/* 8D Orbit */}
                <div className="pt-3 border-t border-border-subtle flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Orbit className={`w-5 h-5 text-accent-2 ${dsp.orbit_enabled ? "animate-spin" : ""}`} />
                    <div>
                      <div className="text-xs font-bold text-primary">8D Orbit Auto-Rotation</div>
                      <div className="text-[11px] text-muted">
                        Continuously orbits the stereo stage 360° around your head
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => updateDsp({ orbit_enabled: !dsp.orbit_enabled })}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                      dsp.orbit_enabled
                        ? "vx-badge-accent"
                        : "bg-surface-3 border-border-strong text-muted"
                    }`}
                  >
                    {dsp.orbit_enabled ? "ORBIT ACTIVE" : "Enable Orbit"}
                  </button>
                </div>
                {dsp.orbit_enabled && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted">Orbit Speed</span>
                      <span className="font-mono-tech text-accent-2">
                        {dsp.orbit_speed_hz.toFixed(2)} Hz
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={0.8}
                      step={0.01}
                      value={dsp.orbit_speed_hz}
                      onChange={(e) => updateDsp({ orbit_speed_hz: parseFloat(e.target.value) })}
                      className="w-full vx-slider"
                    />
                  </div>
                )}
              </div>

              {/* Opt-in Private Webcam Head Tracking */}
              <div className="rounded-3xl p-5 vx-glass space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-primary flex items-center gap-2">
                      {camActive ? (
                        <Camera className="w-4 h-4 text-success" />
                      ) : (
                        <CameraOff className="w-4 h-4 text-muted" />
                      )}
                      Dynamic Head-Tracking (Opt-In Webcam)
                    </h3>
                    <p className="text-[11px] text-muted">
                      100% local on-device yaw tracking anchors the virtual stage as you turn your head
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      const next = !camActive;
                      setCamActive(next);
                      updateDsp({ head_tracking_enabled: next, head_yaw_deg: 0 });
                    }}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                      camActive
                        ? "vx-badge-success"
                        : "bg-surface-3 border-border-strong text-muted hover:bg-surface-3"
                    }`}
                  >
                    {camActive ? "Stop Camera" : "Start Webcam Track"}
                  </button>
                </div>

                <video ref={videoRef} className="hidden" muted playsInline />
                <canvas ref={camCanvasRef} width={80} height={60} className="hidden" />

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-muted">Head Yaw Angle (Manual / Live)</span>
                    <span className="font-mono-tech text-info">
                      {dsp.head_yaw_deg.toFixed(0)}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-75}
                    max={75}
                    step={1}
                    value={dsp.head_yaw_deg}
                    onChange={(e) =>
                      updateDsp({
                        head_tracking_enabled: Math.abs(parseFloat(e.target.value)) > 0.5 || camActive,
                        head_yaw_deg: parseFloat(e.target.value),
                      })
                    }
                    className="w-full vx-slider"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: AUTOMIX, CROSSFADE & REPLAYGAIN */}
      {tab === "automix" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="rounded-3xl p-6 vx-glass space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-primary">Smart Automix & Crossfade</h3>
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
                <div className="text-[11px] text-muted">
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
                  <div className="text-[11px] text-muted mt-0.5">{desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
