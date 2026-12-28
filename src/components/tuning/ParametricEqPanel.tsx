import React, { useState } from "react";
import { useHarmonicStore } from "../../store/useHarmonicStore";
import { FilterKind, PeqBand } from "../../types";

const SVG_W = 760;
const SVG_H = 220;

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

export const ParametricEqPanel: React.FC = () => {
  const { dsp, eqCurve, updateDsp } = useHarmonicStore();
  const [draggingPeqIdx, setDraggingPeqIdx] = useState<number | null>(null);

  const setPeqBand = (idx: number, patch: Partial<PeqBand>) => {
    const next = dsp.peq_bands.map((b, i) => (i === idx ? { ...b, ...patch } : b));
    updateDsp({ peq_bands: next, bit_perfect: false, peq_enabled: true });
  };

  const curvePath =
    eqCurve.length > 0
      ? eqCurve
          .map((pt, idx) => {
            const x = freqToX(pt.freq_hz, SVG_W);
            const y = dbToY(pt.gain_db, SVG_H);
            return `${idx === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
          })
          .join(" ")
      : `M 0 ${SVG_H / 2} L ${SVG_W} ${SVG_H / 2}`;

  const handlePeqPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingPeqIdx === null) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const y = ((e.clientY - rect.top) / rect.height) * SVG_H;
    setPeqBand(draggingPeqIdx, {
      freq_hz: xToFreq(x, SVG_W),
      gain_db: Math.max(-12, Math.min(12, yToDb(y, SVG_H))),
      enabled: true,
    });
  };

  return (
    <div
      className={`space-y-5 ${dsp.bit_perfect ? "opacity-45 pointer-events-none" : ""}`}
    >
      <div className="rounded-3xl p-5 vx-glass space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-primary">
              Interactive Frequency Response Curve (20 Hz – 20 kHz)
            </h3>
            <p className="text-xs text-muted">
              Drag any numbered node to sculpt exact frequency &amp; gain in real time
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
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="w-full h-56 rounded-2xl vx-input touch-none"
          onPointerMove={handlePeqPointerMove}
          onPointerUp={() => setDraggingPeqIdx(null)}
          onPointerLeave={() => setDraggingPeqIdx(null)}
        >
          {/* Frequency Gridlines */}
          {[30, 60, 125, 250, 500, 1000, 2000, 4000, 8000, 16000].map((f) => {
            const x = freqToX(f, SVG_W);
            return (
              <g key={f}>
                <line x1={x} y1={0} x2={x} y2={SVG_H} stroke="rgba(255,255,255,0.06)" />
                <text x={x + 3} y={SVG_H - 6} fill="#71717a" fontSize={9} fontFamily="monospace">
                  {f >= 1000 ? `${f / 1000}k` : f}
                </text>
              </g>
            );
          })}
          {/* dB Gridlines */}
          {[-12, -6, 0, 6, 12].map((db) => {
            const y = dbToY(db, SVG_H);
            return (
              <g key={db}>
                <line
                  x1={0}
                  y1={y}
                  x2={SVG_W}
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
            d={`${curvePath} L ${SVG_W} ${SVG_H / 2} L 0 ${SVG_H / 2} Z`}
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
            const cx = freqToX(b.freq_hz, SVG_W);
            const cy = dbToY(b.gain_db, SVG_H);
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
                aria-label={`Enable parametric EQ band ${idx + 1}`}
                checked={b.enabled}
                onChange={(e) => setPeqBand(idx, { enabled: e.target.checked })}
              />
            </div>
            <select
              aria-label={`Filter type for band ${idx + 1}`}
              value={b.kind}
              onChange={(e) => setPeqBand(idx, { kind: e.target.value as FilterKind })}
              className="w-full px-2 py-1 rounded-lg text-xs vx-input text-primary"
            >
              <option value="peaking">Peaking Bell</option>
              <option value="low_shelf">Low Shelf</option>
              <option value="high_shelf">High Shelf</option>
              <option value="high_pass">High Pass</option>
              <option value="low_pass">Low Pass</option>
            </select>
            <div className="space-y-0.5">
              <div className="flex justify-between text-xs font-mono-tech text-muted">
                <span>Freq</span>
                <span className="text-primary">{Math.round(b.freq_hz)} Hz</span>
              </div>
              <input
                type="range"
                aria-label={`Band ${idx + 1} frequency`}
                aria-valuetext={`${Math.round(b.freq_hz)} Hz`}
                min={20}
                max={20000}
                step={5}
                value={b.freq_hz}
                onChange={(e) => setPeqBand(idx, { freq_hz: parseFloat(e.target.value) })}
                className="w-full vx-slider"
              />
            </div>
            <div className="space-y-0.5">
              <div className="flex justify-between text-xs font-mono-tech text-muted">
                <span>Gain</span>
                <span className="text-info">
                  {b.gain_db > 0 ? `+${b.gain_db.toFixed(1)}` : b.gain_db.toFixed(1)} dB
                </span>
              </div>
              <input
                type="range"
                aria-label={`Band ${idx + 1} gain`}
                aria-valuetext={`${b.gain_db > 0 ? "+" : ""}${b.gain_db.toFixed(1)} dB`}
                min={-12}
                max={12}
                step={0.5}
                value={b.gain_db}
                onChange={(e) => setPeqBand(idx, { gain_db: parseFloat(e.target.value) })}
                className="w-full vx-slider"
              />
            </div>
            <div className="space-y-0.5">
              <div className="flex justify-between text-xs font-mono-tech text-muted">
                <span>Q Bandwidth</span>
                <span className="text-primary">{b.q.toFixed(2)}</span>
              </div>
              <input
                type="range"
                aria-label={`Band ${idx + 1} Q bandwidth`}
                aria-valuetext={b.q.toFixed(2)}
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
  );
};
