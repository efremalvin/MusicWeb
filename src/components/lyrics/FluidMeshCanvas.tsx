import React, { useEffect, useRef } from "react";

interface FluidMeshCanvasProps {
  imageUrl: string | null;
  mode?: "dynamic" | "cover" | "none";
  blurPx?: number;
  active?: boolean;
  reducedMotion?: boolean;
  maxFps?: number | null;
  dimOpacity?: number;
  className?: string;
}

/**
 * Kewarp / Apple Music-style dynamic swirling artwork background.
 * Draws 4 slowly orbiting warped layers of the album artwork onto a lightweight
 * 220x220 offscreen-sized canvas and lets the GPU compositor handle the smooth blur.
 */
export const FluidMeshCanvas: React.FC<FluidMeshCanvasProps> = ({
  imageUrl,
  mode = "dynamic",
  blurPx = 48,
  active = true,
  reducedMotion = false,
  maxFps = null,
  dimOpacity = 0.42,
  className = "",
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!imageUrl || mode !== "dynamic") {
      imgRef.current = null;
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (!cancelled) imgRef.current = img;
    };
    img.onerror = () => {
      if (!cancelled) imgRef.current = null;
    };
    img.src = imageUrl;
    return () => {
      cancelled = true;
    };
  }, [imageUrl, mode]);

  useEffect(() => {
    if (mode !== "dynamic" || !active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const W = 220;
    const H = 220;
    canvas.width = W;
    canvas.height = H;

    let rafId = 0;
    let lastDraw = 0;
    const minFrameMs = maxFps && maxFps > 0 ? 1000 / Math.min(240, Math.max(20, maxFps)) : 1000 / 30;
    const startTs = performance.now();

    const drawFrame = (now: number) => {
      if (document.hidden || !document.hasFocus()) {
        rafId = window.requestAnimationFrame(drawFrame);
        return;
      }
      if (now - lastDraw < minFrameMs && lastDraw !== 0) {
        rafId = window.requestAnimationFrame(drawFrame);
        return;
      }
      lastDraw = now;
      const t = reducedMotion ? 0 : (now - startTs) / 1000;

      ctx.fillStyle = "#08070d";
      ctx.fillRect(0, 0, W, H);

      const img = imgRef.current;
      if (img && img.naturalWidth > 0) {
        // Base soft wash
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.translate(W / 2, H / 2);
        ctx.rotate(t * 0.045);
        ctx.drawImage(img, -W * 0.82, -H * 0.82, W * 1.64, H * 1.64);
        ctx.restore();

        // Orbiting swirl layer 1 (bright top-right bloom)
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = 0.55;
        ctx.translate(W * (0.5 + Math.cos(t * 0.24) * 0.24), H * (0.45 + Math.sin(t * 0.19) * 0.22));
        ctx.rotate(-t * 0.09);
        ctx.drawImage(img, -W * 0.68, -H * 0.68, W * 1.36, H * 1.36);
        ctx.restore();

        // Orbiting swirl layer 2 (deep counter-orbit)
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.28;
        ctx.translate(W * (0.5 + Math.sin(t * 0.17 + 1.8) * 0.28), H * (0.55 + Math.cos(t * 0.22) * 0.24));
        ctx.rotate(t * 0.11 + 1.2);
        ctx.drawImage(img, -W * 0.62, -H * 0.62, W * 1.24, H * 1.24);
        ctx.restore();
      } else {
        // Fallback organic dual-accent swirl when artwork hasn't loaded or is blocked by CORS
        const g1 = ctx.createRadialGradient(
          W * (0.35 + Math.cos(t * 0.3) * 0.18),
          H * (0.35 + Math.sin(t * 0.25) * 0.18),
          10,
          W * 0.5,
          H * 0.5,
          W * 0.85
        );
        g1.addColorStop(0, "rgba(168, 85, 247, 0.72)");
        g1.addColorStop(0.55, "rgba(236, 72, 153, 0.36)");
        g1.addColorStop(1, "rgba(8, 7, 13, 0)");
        ctx.fillStyle = g1;
        ctx.fillRect(0, 0, W, H);

        const g2 = ctx.createRadialGradient(
          W * (0.68 + Math.sin(t * 0.22) * 0.16),
          H * (0.65 + Math.cos(t * 0.28) * 0.16),
          10,
          W * 0.5,
          H * 0.5,
          W * 0.8
        );
        g2.addColorStop(0, "rgba(56, 189, 248, 0.45)");
        g2.addColorStop(1, "rgba(8, 7, 13, 0)");
        ctx.fillStyle = g2;
        ctx.fillRect(0, 0, W, H);
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [mode, active, reducedMotion, maxFps, imageUrl]);

  if (mode === "none") {
    return null;
  }

  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      {mode === "dynamic" ? (
        <canvas
          ref={canvasRef}
          className="w-full h-full object-cover scale-125"
          style={{
            filter: `blur(${Math.max(24, blurPx)}px) saturate(1.55) contrast(1.06)`,
          }}
        />
      ) : imageUrl ? (
        <div
          className="absolute inset-0 bg-cover bg-center scale-115"
          style={{
            backgroundImage: `url(${imageUrl})`,
            filter: `blur(${blurPx}px) saturate(1.35)`,
          }}
        />
      ) : null}

      {/* Contrast scrim so white lyrics always exceed 7:1 contrast */}
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 45%, rgba(6,6,11,${Math.max(
            0.22,
            dimOpacity - 0.12
          )}), rgba(5,5,9,${Math.min(0.82, dimOpacity + 0.22)}))`,
        }}
      />
    </div>
  );
};
