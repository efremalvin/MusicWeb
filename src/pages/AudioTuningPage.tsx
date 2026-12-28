import React, { useEffect, useRef, useState } from "react";
import { Sliders, Sparkles, Headphones, Shuffle } from "lucide-react";
import { useHarmonicStore } from "../store/useHarmonicStore";
import { HardwarePresetHeader } from "../components/tuning/HardwarePresetHeader";
import { EqTonePanel } from "../components/tuning/EqTonePanel";
import { ParametricEqPanel } from "../components/tuning/ParametricEqPanel";
import { SpatialPanel } from "../components/tuning/SpatialPanel";
import { AutomixPanel } from "../components/tuning/AutomixPanel";

type TuningTab = "eq" | "peq" | "spatial" | "automix";

export const AudioTuningPage: React.FC = () => {
  const { updateDsp, showToast } = useHarmonicStore();

  const [tab, setTab] = useState<TuningTab>("eq");
  const [camActive, setCamActive] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const camCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);

  // Local Private Webcam Head-Yaw Tracking Loop (zero cloud upload; stays alive across DSP sub-tabs)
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
  }, [camActive, updateDsp, showToast]);

  const handleToggleCam = () => {
    const next = !camActive;
    setCamActive(next);
    updateDsp({ head_tracking_enabled: next, head_yaw_deg: 0 });
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <HardwarePresetHeader />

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

      {tab === "eq" && <EqTonePanel />}
      {tab === "peq" && <ParametricEqPanel />}
      {tab === "spatial" && (
        <SpatialPanel camActive={camActive} onToggleCam={handleToggleCam} />
      )}
      {tab === "automix" && <AutomixPanel />}

      {/* Hidden local webcam head-tracking elements kept mounted across sub-tab switches */}
      <video ref={videoRef} className="hidden" muted playsInline />
      <canvas ref={camCanvasRef} width={80} height={60} className="hidden" />
    </div>
  );
};
