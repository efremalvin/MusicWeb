import React, { useEffect, useRef } from "react";
import { liveTelemetry, useHarmonicStore } from "../store/useHarmonicStore";
import { VisualizerStyle } from "../types";

interface Props {
  styleOverride?: VisualizerStyle;
  height?: number;
  className?: string;
}

export const AudioVisualizer: React.FC<Props> = ({
  styleOverride,
  height = 180,
  className = "",
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStyle = useHarmonicStore((s) => styleOverride ?? s.visualizerStyle);
  const activeTheme = useHarmonicStore((s) => s.activeTheme);
  const isPlaying = useHarmonicStore((s) => s.playback.is_playing);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;

    const render = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth || 600;
      const h = canvas.clientHeight || height;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const spec = liveTelemetry.current.spectrum;
      const accent1 = activeTheme.accent;
      const accent2 = activeTheme.accent2;
      phase += isPlaying ? 0.03 : 0.008;

      if (activeStyle === "bars") {
        const count = 48;
        const gap = 4;
        const barW = Math.max(2, (w - gap * (count - 1)) / count);
        const grad = ctx.createLinearGradient(0, h, 0, 0);
        grad.addColorStop(0, accent1);
        grad.addColorStop(1, accent2);
        ctx.fillStyle = grad;

        for (let i = 0; i < count; i++) {
          const val = spec[Math.floor((i / count) * spec.length)] ?? 0;
          const idle = isPlaying ? 0.04 : 0.025 + 0.015 * Math.sin(phase + i * 0.35);
          const mag = Math.max(idle, val);
          const barH = Math.max(4, mag * (h - 10));
          const x = i * (barW + gap);
          const y = h - barH;
          ctx.beginPath();
          ctx.roundRect(x, y, barW, barH, [4, 4, 1, 1]);
          ctx.fill();
        }
      } else if (activeStyle === "orb") {
        const cx = w / 2;
        const cy = h / 2;
        const baseR = Math.min(w, h) * 0.28;
        const bass = ((spec[1] ?? 0) + (spec[2] ?? 0) + (spec[3] ?? 0)) / 3;

        const glow = ctx.createRadialGradient(cx, cy, baseR * 0.2, cx, cy, baseR * (1.45 + bass * 0.5));
        glow.addColorStop(0, accent2 + "55");
        glow.addColorStop(0.6, accent1 + "25");
        glow.addColorStop(1, "transparent");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy, baseR * (1.45 + bass * 0.5), 0, Math.PI * 2);
        ctx.fill();

        const pts = 64;
        ctx.beginPath();
        for (let i = 0; i <= pts; i++) {
          const idx = i % pts;
          const angle = (idx / pts) * Math.PI * 2 + phase * 0.4;
          const v = spec[idx] ?? 0;
          const r = baseR + v * (Math.min(w, h) * 0.2) + Math.sin(angle * 4 + phase) * 3;
          const x = cx + Math.cos(angle) * r;
          const y = cy + Math.sin(angle) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        const strokeGrad = ctx.createLinearGradient(cx - baseR, cy - baseR, cx + baseR, cy + baseR);
        strokeGrad.addColorStop(0, accent1);
        strokeGrad.addColorStop(1, accent2);
        ctx.strokeStyle = strokeGrad;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else if (activeStyle === "cybergrid") {
        // Retro-futuristic synthwave horizon grid + neon peaks
        const horizon = h * 0.48;
        ctx.strokeStyle = accent2 + "35";
        ctx.lineWidth = 1;
        for (let row = 0; row < 8; row++) {
          const t = ((row + (phase * 1.4) % 1) / 8);
          const y = horizon + t * t * (h - horizon);
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
        for (let col = -6; col <= 6; col++) {
          ctx.beginPath();
          ctx.moveTo(w / 2 + col * 18, horizon);
          ctx.lineTo(w / 2 + col * 95, h);
          ctx.stroke();
        }
        // Neon spectrum skyline above horizon
        const grad = ctx.createLinearGradient(0, 0, w, 0);
        grad.addColorStop(0, accent1);
        grad.addColorStop(0.5, accent2);
        grad.addColorStop(1, accent1);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let i = 0; i < 64; i++) {
          const x = (i / 63) * w;
          const v = spec[i] ?? 0;
          const y = horizon - v * (horizon - 10) - 2;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else {
        // Smooth organic audio ribbon wave
        const mid = h / 2;
        for (let layer = 0; layer < 2; layer++) {
          ctx.beginPath();
          for (let i = 0; i < 64; i++) {
            const x = (i / 63) * w;
            const v = spec[i] ?? 0;
            const amp = (v * (h * 0.38) + 4) * (layer === 0 ? 1 : -0.75);
            const y = mid + Math.sin(i * 0.35 + phase * (layer === 0 ? 2 : -1.5)) * amp;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = layer === 0 ? accent1 : accent2 + "cc";
          ctx.lineWidth = layer === 0 ? 2.5 : 1.8;
          ctx.stroke();
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [activeStyle, activeTheme, height, isPlaying]);

  return (
    <canvas
      ref={canvasRef}
      style={{ height }}
      className={`w-full block ${className}`}
    />
  );
};
