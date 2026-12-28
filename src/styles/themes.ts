import { CollabTheme, ColorSchemeMode, DspConfig } from "../types";

export const DEFAULT_DSP_CONFIG: DspConfig = {
  bit_perfect: false,
  output_mode: "wasapi_shared",
  device_name: null,
  pre_amp_db: 0,
  clean_boost: true,
  limiter_enabled: true,
  eq_enabled: true,
  eq_bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  peq_enabled: false,
  peq_bands: [
    { enabled: true, freq_hz: 60, gain_db: 0, q: 1.0, kind: "low_shelf" },
    { enabled: true, freq_hz: 250, gain_db: 0, q: 1.4, kind: "peaking" },
    { enabled: true, freq_hz: 1200, gain_db: 0, q: 1.4, kind: "peaking" },
    { enabled: true, freq_hz: 4500, gain_db: 0, q: 1.4, kind: "peaking" },
    { enabled: true, freq_hz: 12000, gain_db: 0, q: 0.9, kind: "high_shelf" },
  ],
  bass_boost_db: 0,
  tube_warmth: 0,
  punch: 0,
  ring_out: 0,
  add_air: 0,
  stereo_width: 1.0,
  spatial_profile: "off",
  spatial_room_size: 0.45,
  spatial_depth: 0.5,
  orbit_enabled: false,
  orbit_speed_hz: 0.18,
  spatial_pad_enabled: false,
  listener_x: 0,
  listener_y: 0.65,
  head_tracking_enabled: false,
  head_yaw_deg: 0,
  head_pitch_deg: 0,
  crossfade_secs: 0,
  automix_enabled: false,
  bass_swap_enabled: true,
  replay_gain_mode: "off",
};

export const EQ_LABELS = [
  "31 Hz",
  "62 Hz",
  "125 Hz",
  "250 Hz",
  "500 Hz",
  "1 kHz",
  "2 kHz",
  "4 kHz",
  "8 kHz",
  "16 kHz",
];

export const BUILTIN_EQ_PRESETS: Record<string, { label: string; bands: number[]; patch?: Partial<DspConfig> }> = {
  flat: {
    label: "Studio Flat",
    bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    patch: { bass_boost_db: 0, tube_warmth: 0, add_air: 0, punch: 0, ring_out: 0 },
  },
  audiophile: {
    label: "Audiophile Harman",
    bands: [2.5, 2.0, 0.5, -0.5, 0.0, 0.5, 1.5, 2.2, 1.5, 1.0],
    patch: { bass_boost_db: 1.0, tube_warmth: 0.15, add_air: 0.25, clean_boost: true },
  },
  basshead: {
    label: "Sub-Bass Impact",
    bands: [5.5, 4.5, 3.0, 1.0, -0.5, 0.0, 1.0, 1.5, 2.0, 1.5],
    patch: { bass_boost_db: 4.0, punch: 0.35, clean_boost: true },
  },
  vocal: {
    label: "Intimate Vocal",
    bands: [-1.5, -1.0, 0.0, 1.5, 3.0, 3.5, 2.5, 1.5, 0.5, 0.0],
    patch: { tube_warmth: 0.25, add_air: 0.2 },
  },
  rock: {
    label: "Rock Arena",
    bands: [3.5, 2.5, 1.0, -1.0, -0.5, 1.0, 2.5, 3.5, 3.0, 2.0],
    patch: { punch: 0.3, stereo_width: 1.15 },
  },
  electronic: {
    label: "Electronic / EDM",
    bands: [4.5, 4.0, 2.0, 0.0, -1.0, 0.5, 1.5, 2.5, 3.5, 3.0],
    patch: { bass_boost_db: 2.5, punch: 0.4, add_air: 0.35, stereo_width: 1.2 },
  },
  jazz: {
    label: "Warm Jazz Club",
    bands: [1.5, 2.0, 1.5, 1.0, 0.5, 0.0, 1.0, 1.5, 1.0, 0.5],
    patch: { tube_warmth: 0.55, ring_out: 0.2, spatial_profile: "dirac_studio" },
  },
  classical: {
    label: "Symphony Hall",
    bands: [1.0, 0.5, 0.0, 0.0, 0.5, 0.5, 1.0, 1.5, 2.0, 2.5],
    patch: { add_air: 0.35, spatial_profile: "concert_hall", spatial_depth: 0.45 },
  },
  night: {
    label: "Late Night Warmth",
    bands: [2.0, 1.5, 1.0, 0.5, 0.0, -0.5, -1.0, -2.0, -2.5, -3.0],
    patch: { tube_warmth: 0.45, punch: -0.2, spatial_profile: "dirac_studio" },
  },
};

export const COLLAB_THEMES: CollabTheme[] = [
  {
    id: "harmonic-midnight",
    name: "Harmonic Midnight",
    tagline: "Obsidian glass with electric violet & sky-cyan audiophile glow.",
    curator: "Harmonic Core Lab",
    colorScheme: "dark",
    bg: "#08080f",
    surface: "rgba(18, 18, 30, 0.76)",
    surfaceStrong: "rgba(26, 26, 44, 0.92)",
    accent: "#8b5cf6",
    accent2: "#38bdf8",
    accentGlow: "rgba(139, 92, 246, 0.38)",
    fontDisplay: '"Space Grotesk Variable", "Inter Variable", sans-serif',
    pattern: "glow",
    visualizer: "bars",
    soundSignatureName: "Harmonic Reference",
    soundSignatureSummary: "Balanced Harman lift + subtle 15% Tube Warmth + Clean Boost",
    dspPatch: {
      bit_perfect: false,
      eq_enabled: true,
      eq_bands: [2.0, 1.5, 0.5, 0.0, 0.0, 0.5, 1.2, 1.8, 1.5, 1.0],
      tube_warmth: 0.15,
      add_air: 0.2,
      spatial_profile: "off",
      stereo_width: 1.08,
    },
  },
  {
    id: "studio-daylight",
    name: "Studio Daylight (Light)",
    tagline: "Crisp gallery-white acoustic canvas with royal violet & cerulean accents.",
    curator: "Harmonic Light Lab",
    colorScheme: "light",
    bg: "#f4f6fb",
    surface: "rgba(255, 255, 255, 0.84)",
    surfaceStrong: "rgba(255, 255, 255, 0.96)",
    accent: "#6d28d9",
    accent2: "#0284c7",
    accentGlow: "rgba(109, 40, 217, 0.24)",
    fontDisplay: '"Space Grotesk Variable", "Inter Variable", sans-serif',
    pattern: "glow",
    visualizer: "bars",
    soundSignatureName: "Transparent Studio",
    soundSignatureSummary: "Clean flat reference response + Clean Boost headroom",
    dspPatch: {
      bit_perfect: false,
      eq_enabled: true,
      eq_bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      tube_warmth: 0,
      add_air: 0.1,
      clean_boost: true,
    },
  },
  {
    id: "cyberpunk-grid",
    name: "Cyberpunk Grid 2099",
    tagline: "Neon cyan & synthwave magenta grid built for punchy electronic energy.",
    curator: "Neon Pulse x Harmonic",
    colorScheme: "dark",
    bg: "#05040d",
    surface: "rgba(14, 10, 28, 0.78)",
    surfaceStrong: "rgba(20, 14, 42, 0.94)",
    accent: "#22d3ee",
    accent2: "#e879f9",
    accentGlow: "rgba(34, 211, 238, 0.36)",
    fontDisplay: '"Space Grotesk Variable", "JetBrains Mono Variable", sans-serif',
    pattern: "cybergrid",
    visualizer: "cybergrid",
    soundSignatureName: "Synthwave V-Punch",
    soundSignatureSummary: "Deep sub-bass + 40% Transient Punch + Wide 135% Stage",
    dspPatch: {
      bit_perfect: false,
      eq_enabled: true,
      eq_bands: [4.5, 3.5, 1.5, -0.5, -1.0, 0.5, 1.5, 3.0, 3.5, 2.5],
      bass_boost_db: 3.0,
      punch: 0.4,
      add_air: 0.35,
      stereo_width: 1.35,
      spatial_profile: "dolby_resonance",
      spatial_depth: 0.55,
    },
  },
  {
    id: "analog-tube",
    name: "Analog Tube Studio",
    tagline: "Warm amber vacuum-tube glow & espresso matte chassis for vinyl lovers.",
    curator: "ValveCraft Acoustics",
    colorScheme: "dark",
    bg: "#0d0907",
    surface: "rgba(28, 20, 15, 0.78)",
    surfaceStrong: "rgba(38, 26, 18, 0.92)",
    accent: "#f59e0b",
    accent2: "#fb7185",
    accentGlow: "rgba(245, 158, 11, 0.34)",
    fontDisplay: 'Georgia, "Times New Roman", serif',
    pattern: "vinyl",
    visualizer: "wave",
    soundSignatureName: "Triode Valve Warmth",
    soundSignatureSummary: "65% Tube Saturation + Dirac Headphone Crossfeed + Silky Roll-off",
    dspPatch: {
      bit_perfect: false,
      eq_enabled: true,
      eq_bands: [1.5, 2.5, 2.0, 1.0, 0.5, 0.0, 0.5, 1.0, 0.0, -0.5],
      tube_warmth: 0.65,
      ring_out: 0.25,
      bass_boost_db: 1.5,
      spatial_profile: "dirac_studio",
      spatial_depth: 0.6,
      stereo_width: 1.0,
    },
  },
  {
    id: "dolby-obsidian",
    name: "Resonance Obsidian 7.1.2",
    tagline: "Deep sapphire cinema aurora engineered for towering 3D spatial depth.",
    curator: "Spatial Labs Collab",
    colorScheme: "dark",
    bg: "#040a14",
    surface: "rgba(10, 22, 40, 0.74)",
    surfaceStrong: "rgba(14, 30, 54, 0.92)",
    accent: "#3b82f6",
    accent2: "#2dd4bf",
    accentGlow: "rgba(59, 130, 246, 0.38)",
    fontDisplay: '"Space Grotesk Variable", "Inter Variable", sans-serif',
    pattern: "aurora",
    visualizer: "orb",
    soundSignatureName: "Virtual 7.1.2 Resonance",
    soundSignatureSummary: "7.1.2 Multi-Tap Room + High-End Air Lift + Clean Boost",
    dspPatch: {
      bit_perfect: false,
      eq_enabled: true,
      eq_bands: [2.5, 2.0, 0.5, 0.0, 0.5, 1.0, 1.5, 2.0, 2.5, 2.0],
      spatial_profile: "virtual712",
      spatial_room_size: 0.62,
      spatial_depth: 0.65,
      stereo_width: 1.25,
      add_air: 0.4,
    },
  },
  {
    id: "nordic-reference",
    name: "Nordic Reference Master",
    tagline: "Ultra-clean studio slate designed for uncolored Bit-Perfect monitoring.",
    curator: "Stockholm Mastering",
    colorScheme: "dark",
    bg: "#090c10",
    surface: "rgba(19, 24, 32, 0.78)",
    surfaceStrong: "rgba(26, 33, 44, 0.94)",
    accent: "#38bdf8",
    accent2: "#94a3b8",
    accentGlow: "rgba(56, 189, 248, 0.28)",
    fontDisplay: '"Inter Variable", system-ui, sans-serif',
    pattern: "glow",
    visualizer: "bars",
    soundSignatureName: "Bit-Perfect Direct Bypass",
    soundSignatureSummary: "Zero DSP coloration — Direct PCM passthrough to DAC",
    dspPatch: {
      bit_perfect: true,
    },
  },
  {
    id: "sakura-lofi",
    name: "Sakura Midnight Lo-Fi",
    tagline: "Rose-quartz glow & nocturnal indigo mist for late-night focus sessions.",
    curator: "Kyoto Tape Club",
    colorScheme: "dark",
    bg: "#0e0810",
    surface: "rgba(30, 17, 34, 0.75)",
    surfaceStrong: "rgba(42, 22, 48, 0.92)",
    accent: "#f472b6",
    accent2: "#c084fc",
    accentGlow: "rgba(244, 114, 182, 0.34)",
    fontDisplay: 'Georgia, "Times New Roman", serif',
    pattern: "aurora",
    visualizer: "orb",
    soundSignatureName: "Cozy Tape Warmth",
    soundSignatureSummary: "45% Tube Warmth + Soft Highs + Gentle Room Depth",
    dspPatch: {
      bit_perfect: false,
      eq_enabled: true,
      eq_bands: [2.0, 2.5, 1.5, 0.5, 0.0, -0.5, -1.0, -1.5, -2.0, -2.5],
      tube_warmth: 0.45,
      punch: -0.15,
      ring_out: 0.2,
      spatial_profile: "dolby_resonance",
      spatial_depth: 0.35,
    },
  },
];

export function resolveEffectiveScheme(mode: ColorSchemeMode): "dark" | "light" {
  if (mode === "light" || mode === "dark") return mode;
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return "dark";
}

export const DISPLAY_FONT_OPTIONS: { id: string; label: string; stack: string }[] = [
  { id: "space", label: "Space Grotesk (Modern Tech)", stack: '"Space Grotesk Variable", "Inter Variable", sans-serif' },
  { id: "inter", label: "Inter (Clean Studio)", stack: '"Inter Variable", system-ui, sans-serif' },
  { id: "mono", label: "JetBrains Mono (Audiophile Lab)", stack: '"JetBrains Mono Variable", ui-monospace, monospace' },
  { id: "serif", label: "Editorial Serif (Vinyl Warm)", stack: 'Georgia, "Times New Roman", serif' },
  { id: "system", label: "Windows Segoe UI (Native)", stack: '"Segoe UI Variable", "Segoe UI", system-ui, sans-serif' },
];

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
}

export function applyCollabThemeToDocument(
  theme: CollabTheme,
  mode?: ColorSchemeMode,
  adaptiveOverride?: { accent: string; accent2: string } | null
) {
  const root = document.documentElement;
  const effectiveScheme = mode ? resolveEffectiveScheme(mode) : theme.colorScheme;
  root.setAttribute("data-color-scheme", mode === "auto" ? "auto" : effectiveScheme);

  const rawAccent = adaptiveOverride?.accent ?? theme.accent;
  const rawAccent2 = adaptiveOverride?.accent2 ?? theme.accent2;

  const useLightSurfaces = effectiveScheme === "light";
  if (useLightSurfaces && theme.colorScheme === "dark") {
    root.style.setProperty("--vx-bg", "#f4f6fb");
    root.style.setProperty("--vx-surface-1", "rgba(255, 255, 255, 0.86)");
    root.style.setProperty("--vx-surface-2", "rgba(255, 255, 255, 0.96)");
    root.style.setProperty("--vx-chrome", "rgba(248, 250, 252, 0.9)");
    root.style.setProperty("--vx-input-bg", "rgba(255, 255, 255, 0.95)");
    root.style.setProperty("--vx-accent", `color-mix(in srgb, ${rawAccent} 76%, #0f172a)`);
    root.style.setProperty("--vx-accent-2", `color-mix(in srgb, ${rawAccent2} 72%, #0f172a)`);
    root.style.setProperty("--vx-accent-glow", `color-mix(in srgb, ${rawAccent} 22%, transparent)`);
  } else if (!useLightSurfaces && theme.colorScheme === "light") {
    root.style.setProperty("--vx-bg", "#08080f");
    root.style.setProperty("--vx-surface-1", "rgba(18, 18, 30, 0.76)");
    root.style.setProperty("--vx-surface-2", "rgba(26, 26, 44, 0.92)");
    root.style.setProperty("--vx-chrome", "rgba(8, 8, 16, 0.72)");
    root.style.setProperty("--vx-input-bg", "rgba(0, 0, 0, 0.42)");
    root.style.setProperty("--vx-accent", rawAccent);
    root.style.setProperty("--vx-accent-2", rawAccent2);
    root.style.setProperty("--vx-accent-glow", `color-mix(in srgb, ${rawAccent} 36%, transparent)`);
  } else {
    root.style.setProperty("--vx-bg", theme.bg);
    root.style.setProperty("--vx-surface-1", theme.surface);
    root.style.setProperty("--vx-surface-2", theme.surfaceStrong);
    root.style.removeProperty("--vx-chrome");
    root.style.removeProperty("--vx-input-bg");
    root.style.setProperty("--vx-accent", rawAccent);
    root.style.setProperty("--vx-accent-2", rawAccent2);
    root.style.setProperty(
      "--vx-accent-glow",
      adaptiveOverride
        ? `color-mix(in srgb, ${rawAccent} 36%, transparent)`
        : theme.accentGlow
    );
  }

  root.style.setProperty("--vx-font-display", theme.fontDisplay);
  root.style.setProperty("--vx-radius", `${theme.radiusPx ?? 16}px`);
  root.style.setProperty("--vx-blur", `${theme.blurPx ?? 22}px`);
  root.style.setProperty("--vx-font-scale", String(theme.fontScale ?? 1));
  const densityVal =
    theme.density === "compact" ? 0.88 : theme.density === "spacious" ? 1.12 : 1;
  root.style.setProperty("--vx-density", String(densityVal));
}
