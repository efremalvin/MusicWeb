import React, { useEffect, useRef, useState } from "react";
import { FluidMeshCanvas } from "./FluidMeshCanvas";

interface SpicyKawarpBackgroundProps {
  imageUrl: string | null;
  blurPx?: number;
  active?: boolean;
  playing?: boolean;
  reducedMotion?: boolean;
  maxFps?: number | null;
  dimOpacity?: number;
  className?: string;
}

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// Pass 1: Crossfade two album-art textures with organic Spicy Lyrics / Kawarp domain warping
const WARP_FRAG_SRC = `
precision mediump float;
varying vec2 v_uv;

uniform sampler2D u_texA;
uniform sampler2D u_texB;
uniform float u_mix;
uniform float u_time;
uniform float u_warpIntensity;

vec2 rotate2d(vec2 p, float angle) {
  float s = sin(angle);
  float c = cos(angle);
  return vec2(p.x * c - p.y * s, p.x * s + p.y * c);
}

void main() {
  // Center and gently zoom in so edges never expose clamping seams while warping
  vec2 centered = v_uv - 0.5;
  float breathe = 0.72 + 0.04 * sin(u_time * 0.21);
  vec2 p = rotate2d(centered * breathe, u_time * 0.045);

  // Two-octave sinusoidal domain warping (classic Kawarp liquid flow)
  vec2 q;
  q.x = sin(p.y * 3.1 + u_time * 0.34) * 0.095 + cos(p.x * 2.4 - u_time * 0.22) * 0.055;
  q.y = cos(p.x * 2.9 - u_time * 0.29) * 0.095 + sin(p.y * 2.6 + u_time * 0.25) * 0.055;

  vec2 r;
  r.x = sin((p.y + q.y) * 4.2 - u_time * 0.18) * 0.042;
  r.y = cos((p.x + q.x) * 3.8 + u_time * 0.23) * 0.042;

  vec2 warpedUv = clamp(p + (q + r) * u_warpIntensity + 0.5, 0.02, 0.98);
  // Flip Y to match HTML image orientation in WebGL texture space
  vec2 texUv = vec2(warpedUv.x, 1.0 - warpedUv.y);

  vec4 colA = texture2D(u_texA, texUv);
  vec4 colB = texture2D(u_texB, texUv);
  gl_FragColor = mix(colA, colB, u_mix);
}
`;

// Pass 2..N: Dual-Kawase blur kernel (smooth, fast GPU blur on low-res FBOs)
const KAWASE_FRAG_SRC = `
precision mediump float;
varying vec2 v_uv;

uniform sampler2D u_tex;
uniform vec2 u_texelSize;
uniform float u_offset;

void main() {
  vec2 d = u_texelSize * (u_offset + 0.5);
  vec4 sum = texture2D(u_tex, v_uv) * 4.0;
  sum += texture2D(u_tex, clamp(v_uv + vec2(-d.x, -d.y), 0.005, 0.995));
  sum += texture2D(u_tex, clamp(v_uv + vec2( d.x, -d.y), 0.005, 0.995));
  sum += texture2D(u_tex, clamp(v_uv + vec2(-d.x,  d.y), 0.005, 0.995));
  sum += texture2D(u_tex, clamp(v_uv + vec2( d.x,  d.y), 0.005, 0.995));
  gl_FragColor = sum / 8.0;
}
`;

// Final Pass: Saturation, contrast tuning, subtle adaptive darkening, and anti-banding dither
const COMPOSITE_FRAG_SRC = `
precision mediump float;
varying vec2 v_uv;

uniform sampler2D u_tex;
uniform float u_saturation;
uniform float u_contrast;
uniform float u_brightness;
uniform float u_dim;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec3 col = texture2D(u_tex, v_uv).rgb;

  // Saturation boost for vivid album-art glow
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, u_saturation);

  // Mild contrast & brightness shaping (protects readability on very bright covers)
  col = (col - 0.5) * u_contrast + 0.5;
  float highlightClamp = smoothstep(0.62, 1.0, luma);
  col *= u_brightness * mix(1.0, 0.76, highlightClamp);

  // Soft radial vignette scrim
  float dist = length((v_uv - vec2(0.5, 0.46)) * vec2(1.15, 1.0));
  float vig = smoothstep(0.15, 1.05, dist);
  float scrim = mix(max(0.08, u_dim - 0.18), min(0.68, u_dim + 0.18), vig);
  col = mix(max(col, vec3(0.0)), vec3(0.016, 0.016, 0.028), scrim);

  // Anti-banding 8-bit micro-dither
  col += (hash12(gl_FragCoord.xy) - 0.5) / 255.0;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(
  gl: WebGLRenderingContext,
  vsSource: string,
  fsSource: string
): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function createTexture(gl: WebGLRenderingContext, width?: number, height?: number): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  if (width && height) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  } else {
    // 1x1 deep dark-violet fallback seed pixel so the shader never samples uninitialized memory
    const seed = new Uint8Array([14, 12, 24, 255]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, seed);
  }
  return tex;
}

function createFbo(gl: WebGLRenderingContext, width: number, height: number) {
  const texture = createTexture(gl, width, height);
  const fbo = gl.createFramebuffer();
  if (!texture || !fbo) {
    if (texture) gl.deleteTexture(texture);
    if (fbo) gl.deleteFramebuffer(fbo);
    return null;
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, texture, width, height };
}

/**
 * Spicy Lyrics-inspired Kawarp WebGL background renderer.
 * Performs album-art crossfade, multi-octave domain warping, and multi-pass
 * Dual-Kawase blur directly on compact GPU framebuffers for smooth, low-overhead
 * liquid gradients with anti-banding dithering.
 */
export const SpicyKawarpBackground: React.FC<SpicyKawarpBackgroundProps> = ({
  imageUrl,
  blurPx = 48,
  active = true,
  playing = true,
  reducedMotion = false,
  maxFps = null,
  dimOpacity = 0.36,
  className = "",
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  // Latest prop values read inside the animation loop without recreating WebGL state
  const propsRef = useRef({ blurPx, active, playing, reducedMotion, maxFps, dimOpacity });
  propsRef.current = { blurPx, active, playing, reducedMotion, maxFps, dimOpacity };

  const glStateRef = useRef<{
    gl: WebGLRenderingContext;
    texA: WebGLTexture;
    texB: WebGLTexture;
    hasImage: boolean;
    mix: number;
    transitionStart: number;
    activeUrl: string | null;
    uploadPending: (url: string, img: HTMLImageElement) => void;
    requestStaticDraw: () => void;
  } | null>(null);

  // Initialize WebGL pipeline once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      setWebglFailed(true);
      return;
    }

    const warpProg = createProgram(gl, VERT_SRC, WARP_FRAG_SRC);
    const kawaseProg = createProgram(gl, VERT_SRC, KAWASE_FRAG_SRC);
    const compProg = createProgram(gl, VERT_SRC, COMPOSITE_FRAG_SRC);
    if (!warpProg || !kawaseProg || !compProg) {
      if (warpProg) gl.deleteProgram(warpProg);
      if (kawaseProg) gl.deleteProgram(kawaseProg);
      if (compProg) gl.deleteProgram(compProg);
      setWebglFailed(true);
      return;
    }

    // Fullscreen triangle-strip quad
    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const texA = createTexture(gl);
    const texB = createTexture(gl);
    const FBO_W = 192;
    const FBO_H = 192;
    const fbo0 = createFbo(gl, FBO_W, FBO_H);
    const fbo1 = createFbo(gl, FBO_W, FBO_H);

    if (!quadBuf || !texA || !texB || !fbo0 || !fbo1) {
      setWebglFailed(true);
      return;
    }

    const bindQuad = (prog: WebGLProgram) => {
      const loc = gl.getAttribLocation(prog, "a_pos");
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    };

    const warpLoc = {
      texA: gl.getUniformLocation(warpProg, "u_texA"),
      texB: gl.getUniformLocation(warpProg, "u_texB"),
      mix: gl.getUniformLocation(warpProg, "u_mix"),
      time: gl.getUniformLocation(warpProg, "u_time"),
      warpIntensity: gl.getUniformLocation(warpProg, "u_warpIntensity"),
    };
    const kawaseLoc = {
      tex: gl.getUniformLocation(kawaseProg, "u_tex"),
      texelSize: gl.getUniformLocation(kawaseProg, "u_texelSize"),
      offset: gl.getUniformLocation(kawaseProg, "u_offset"),
    };
    const compLoc = {
      tex: gl.getUniformLocation(compProg, "u_tex"),
      saturation: gl.getUniformLocation(compProg, "u_saturation"),
      contrast: gl.getUniformLocation(compProg, "u_contrast"),
      brightness: gl.getUniformLocation(compProg, "u_brightness"),
      dim: gl.getUniformLocation(compProg, "u_dim"),
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    canvas.addEventListener("webglcontextlost", handleContextLost);

    let disposed = false;
    let rafId = 0;
    let lastTs = performance.now();
    let lastDraw = 0;
    let simTime = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      // Keep canvas buffer modest (max 0.55x CSS size, clamped) for silky performance
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const scale = 0.5 * dpr;
      const w = Math.max(128, Math.min(960, Math.round(rect.width * scale)));
      const h = Math.max(128, Math.min(640, Math.round(rect.height * scale)));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    const renderFrame = (now: number) => {
      const state = glStateRef.current;
      if (!state || disposed) return;
      const p = propsRef.current;

      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      if (!p.reducedMotion && p.active) {
        // Gentle motion even when paused; slightly livelier while music is playing
        simTime += dt * (p.playing ? 1.0 : 0.42);
      }

      // Smooth crossfade curve (~900ms)
      if (state.mix < 1.0) {
        const elapsed = (now - state.transitionStart) / 900;
        const linear = Math.max(0, Math.min(1, elapsed));
        state.mix = linear * linear * (3 - 2 * linear); // smoothstep
      }

      resize();

      // 1) Domain-warped artwork blend into fbo0
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo0.fbo);
      gl.viewport(0, 0, FBO_W, FBO_H);
      gl.useProgram(warpProg);
      bindQuad(warpProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, state.texA);
      gl.uniform1i(warpLoc.texA, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, state.texB);
      gl.uniform1i(warpLoc.texB, 1);
      gl.uniform1f(warpLoc.mix, state.mix);
      gl.uniform1f(warpLoc.time, p.reducedMotion ? 0 : simTime);
      gl.uniform1f(warpLoc.warpIntensity, p.reducedMotion ? 0.35 : 1.0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // 2) Multi-pass Dual-Kawase blur ping-pong between fbo0 and fbo1
      const blurStrength = Math.max(0.4, Math.min(3.2, p.blurPx / 26));
      const passes = blurStrength > 1.9 ? 6 : 4;
      gl.useProgram(kawaseProg);
      bindQuad(kawaseProg);
      gl.uniform2f(kawaseLoc.texelSize, 1.0 / FBO_W, 1.0 / FBO_H);

      let srcFbo = fbo0;
      let dstFbo = fbo1;
      for (let i = 0; i < passes; i++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, dstFbo.fbo);
        gl.viewport(0, 0, FBO_W, FBO_H);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, srcFbo.texture);
        gl.uniform1i(kawaseLoc.tex, 0);
        gl.uniform1f(kawaseLoc.offset, (i * 0.85 + 0.5) * blurStrength);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        const tmp = srcFbo;
        srcFbo = dstFbo;
        dstFbo = tmp;
      }

      // 3) Final composite with saturation, highlight safety, vignette scrim & dither
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(compProg);
      bindQuad(compProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, srcFbo.texture);
      gl.uniform1i(compLoc.tex, 0);
      gl.uniform1f(compLoc.saturation, 1.48);
      gl.uniform1f(compLoc.contrast, 1.06);
      gl.uniform1f(compLoc.brightness, 0.96);
      gl.uniform1f(compLoc.dim, p.dimOpacity);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    const state = {
      gl,
      texA,
      texB,
      hasImage: false,
      mix: 1.0,
      transitionStart: performance.now(),
      activeUrl: null as string | null,
      uploadPending: (url: string, img: HTMLImageElement) => {
        if (disposed || state.activeUrl === url) return;
        try {
          if (!state.hasImage) {
            gl.bindTexture(gl.TEXTURE_2D, state.texA);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
            gl.bindTexture(gl.TEXTURE_2D, state.texB);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
            state.hasImage = true;
            state.mix = 1.0;
          } else {
            // Swap so texA holds the previous cover and texB receives the new cover
            const prev = state.texA;
            state.texA = state.texB;
            state.texB = prev;
            gl.bindTexture(gl.TEXTURE_2D, state.texB);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
            state.mix = 0.0;
            state.transitionStart = performance.now();
          }
          state.activeUrl = url;
          renderFrame(performance.now());
        } catch {
          // CORS-tainted image: gracefully fall back to FluidMeshCanvas
          setWebglFailed(true);
        }
      },
      requestStaticDraw: () => renderFrame(performance.now()),
    };

    glStateRef.current = state;

    const loop = (now: number) => {
      if (disposed) return;
      const p = propsRef.current;
      const visible = !document.hidden && document.hasFocus();
      const targetFps = p.reducedMotion
        ? 4
        : p.maxFps && p.maxFps > 0
        ? Math.min(60, Math.max(15, p.maxFps))
        : 30;
      const minFrameMs = 1000 / targetFps;

      if (p.active && visible && (!p.reducedMotion || state.mix < 1.0)) {
        if (now - lastDraw >= minFrameMs || lastDraw === 0) {
          lastDraw = now;
          renderFrame(now);
        }
      } else {
        lastTs = now;
      }
      rafId = window.requestAnimationFrame(loop);
    };

    renderFrame(performance.now());
    rafId = window.requestAnimationFrame(loop);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      gl.deleteTexture(state.texA);
      gl.deleteTexture(state.texB);
      gl.deleteTexture(fbo0.texture);
      gl.deleteTexture(fbo1.texture);
      gl.deleteFramebuffer(fbo0.fbo);
      gl.deleteFramebuffer(fbo1.fbo);
      gl.deleteBuffer(quadBuf);
      gl.deleteProgram(warpProg);
      gl.deleteProgram(kawaseProg);
      gl.deleteProgram(compProg);
      glStateRef.current = null;
    };
  }, []);

  // Load album art whenever imageUrl changes
  useEffect(() => {
    if (!imageUrl || webglFailed) return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      glStateRef.current?.uploadPending(imageUrl, img);
    };
    img.onerror = () => {
      // Keep previous artwork visible rather than flashing black
    };
    img.src = imageUrl;
    return () => {
      cancelled = true;
    };
  }, [imageUrl, webglFailed]);

  // Redraw static frame when blur/dim/reducedMotion changes
  useEffect(() => {
    glStateRef.current?.requestStaticDraw();
  }, [blurPx, dimOpacity, reducedMotion, active]);

  if (webglFailed) {
    return (
      <FluidMeshCanvas
        imageUrl={imageUrl}
        mode="dynamic"
        blurPx={blurPx}
        active={active}
        reducedMotion={reducedMotion}
        maxFps={maxFps}
        dimOpacity={dimOpacity}
        className={className}
      />
    );
  }

  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden bg-[#07070c] ${className}`}>
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};
