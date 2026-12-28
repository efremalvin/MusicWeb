import React from "react";
import { BackgroundRender, MeshGradientRenderer } from "@applemusic-like-lyrics/react";
import { FluidMeshCanvas } from "./FluidMeshCanvas";
import { SpicyKawarpBackground } from "./SpicyKawarpBackground";

interface AmllBackgroundProps {
  imageUrl: string | null;
  mode?: "dynamic" | "cover" | "none";
  engine?: "spicy" | "amll";
  blurPx?: number;
  active?: boolean;
  playing?: boolean;
  hasLyric?: boolean;
  reducedMotion?: boolean;
  maxFps?: number | null;
  dimOpacity?: number;
  className?: string;
}

class WebGLBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { failed: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) return this.props.fallback;
    return this.props.children;
  }
}

/**
 * Dynamic lyrics background supporting:
 * - "spicy" (default): Spicy Lyrics / Kawarp WebGL domain-warped Dual-Kawase blur shader
 * - "amll": Apple Music Like Lyrics WebGL MeshGradientRenderer
 * Automatically falls back to FluidMeshCanvas if WebGL is unavailable.
 */
export const AmllBackground: React.FC<AmllBackgroundProps> = ({
  imageUrl,
  mode = "dynamic",
  engine = "spicy",
  blurPx = 48,
  active = true,
  playing = true,
  hasLyric = true,
  reducedMotion = false,
  maxFps = null,
  dimOpacity = 0.36,
  className = "",
}) => {
  const [docVisible, setDocVisible] = React.useState(
    () => typeof document === "undefined" || !document.hidden
  );
  const [windowFocused, setWindowFocused] = React.useState(
    () => typeof document === "undefined" || document.hasFocus()
  );

  React.useEffect(() => {
    const onVis = () => setDocVisible(!document.hidden);
    const onFocus = () => setWindowFocused(true);
    const onBlur = () => setWindowFocused(false);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  if (mode === "none") return null;

  // Keep flowing even when audio is paused; ONLY pause when minimized/hidden or covered by another app!
  const shouldAnimate = active && docVisible && windowFocused && !reducedMotion;

  if (mode === "cover" || !imageUrl) {
    return (
      <FluidMeshCanvas
        imageUrl={imageUrl}
        mode={mode}
        blurPx={blurPx}
        active={shouldAnimate}
        reducedMotion={reducedMotion}
        maxFps={maxFps}
        dimOpacity={dimOpacity}
        className={className}
      />
    );
  }

  // Default: Spicy Lyrics Kawarp WebGL shader (Dual-Kawase blur + domain warping + crossfade)
  if (engine === "spicy") {
    return (
      <SpicyKawarpBackground
        imageUrl={imageUrl}
        blurPx={blurPx}
        active={active && docVisible && windowFocused}
        playing={playing}
        reducedMotion={reducedMotion}
        maxFps={maxFps}
        dimOpacity={dimOpacity}
        className={className}
      />
    );
  }

  // Fluid mesh gradients move slowly: 24 FPS + 0.25 renderScale cuts iGPU WebGL load by ~8x
  const targetFps = reducedMotion
    ? 1
    : maxFps && maxFps > 0
    ? Math.min(30, Math.max(15, maxFps))
    : 24;

  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      <WebGLBoundary
        fallback={
          <FluidMeshCanvas
            imageUrl={imageUrl}
            mode="dynamic"
            blurPx={blurPx}
            active={shouldAnimate}
            reducedMotion={reducedMotion}
            maxFps={15}
            dimOpacity={dimOpacity}
          />
        }
      >
        <div
          className="absolute inset-0"
          style={{
            transform: "scale(1.28)",
            filter: `blur(${Math.max(64, blurPx)}px) saturate(1.42) contrast(1.05)`,
            willChange: "transform",
          }}
        >
          <BackgroundRender
            renderer={MeshGradientRenderer}
            album={imageUrl}
            playing={shouldAnimate}
            fps={targetFps}
            flowSpeed={2.0}
            hasLyric={hasLyric}
            renderScale={0.25}
            staticMode={reducedMotion || !active}
          />
        </div>
      </WebGLBoundary>

      {/* Subtle vignette scrim that preserves vivid neon glow from album art while keeping white text crisp */}
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(circle at 60% 45%, rgba(4,4,8,${Math.max(
            0.08,
            dimOpacity - 0.24
          )}), rgba(4,4,8,${Math.min(0.62, dimOpacity + 0.14)}))`,
        }}
      />
    </div>
  );
};
