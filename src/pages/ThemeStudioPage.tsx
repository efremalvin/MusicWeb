import React, { useEffect, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  Paintbrush,
  Save,
  Download,
  Upload,
  RotateCcw,
  Image as ImageIcon,
  Trash2,
  Sun,
  Moon,
  Sparkles,
  Check,
  Copy,
} from "lucide-react";
import { useVoxtronaStore } from "../store/useVoxtronaStore";
import { COLLAB_THEMES, DISPLAY_FONT_OPTIONS, hexToRgba } from "../styles/themes";
import { CollabTheme, VisualizerStyle } from "../types";
import { isTauriEnv } from "../lib/api";

const QUICK_PALETTES = [
  { name: "Electric Violet", bg: "#08080f", surface: "#12121e", accent: "#8b5cf6", accent2: "#38bdf8", scheme: "dark" as const },
  { name: "Emerald Audiophile", bg: "#050d0a", surface: "#0e1e18", accent: "#10b981", accent2: "#34d399", scheme: "dark" as const },
  { name: "Crimson Velvet", bg: "#10060a", surface: "#200d15", accent: "#f43f5e", accent2: "#fb923c", scheme: "dark" as const },
  { name: "Amber Vinyl", bg: "#0e0a06", surface: "#1e160e", accent: "#f59e0b", accent2: "#f97316", scheme: "dark" as const },
  { name: "Daylight Indigo", bg: "#f4f6fb", surface: "#ffffff", accent: "#4f46e5", accent2: "#0284c7", scheme: "light" as const },
  { name: "Warm Ivory", bg: "#faf7f2", surface: "#ffffff", accent: "#c2410c", accent2: "#d97706", scheme: "light" as const },
  { name: "Mint Gallery", bg: "#f2faf7", surface: "#ffffff", accent: "#059669", accent2: "#0d9488", scheme: "light" as const },
  { name: "Rose Quartz", bg: "#fdf4f8", surface: "#ffffff", accent: "#db2777", accent2: "#9333ea", scheme: "light" as const },
];

export const ThemeStudioPage: React.FC = () => {
  const {
    activeTheme,
    customThemes,
    draftTheme,
    appSettings,
    previewThemeLive,
    saveCustomTheme,
    deleteCustomTheme,
    importCustomThemeJson,
    updateAppSettings,
    applyCollabTheme,
    showToast,
  } = useVoxtronaStore();

  const initialBase = draftTheme ?? activeTheme;

  const [themeId, setThemeId] = useState<string>(
    initialBase.isCustom ? initialBase.id : `custom-${Date.now()}`
  );
  const [name, setName] = useState<string>(
    initialBase.isCustom ? initialBase.name : `${initialBase.name} Custom`
  );
  const [colorScheme, setColorScheme] = useState<"dark" | "light">(initialBase.colorScheme);
  const [bg, setBg] = useState<string>(initialBase.bg);
  const [surfaceHex, setSurfaceHex] = useState<string>(
    initialBase.colorScheme === "light" ? "#ffffff" : "#141422"
  );
  const [surfaceOpacity, setSurfaceOpacity] = useState<number>(
    initialBase.colorScheme === "light" ? 0.86 : 0.78
  );
  const [accent, setAccent] = useState<string>(initialBase.accent);
  const [accent2, setAccent2] = useState<string>(initialBase.accent2);
  const [fontDisplay, setFontDisplay] = useState<string>(initialBase.fontDisplay);
  const [fontScale, setFontScale] = useState<number>(initialBase.fontScale ?? 1);
  const [radiusPx, setRadiusPx] = useState<number>(initialBase.radiusPx ?? 16);
  const [blurPx, setBlurPx] = useState<number>(initialBase.blurPx ?? 22);
  const [density, setDensity] = useState<"compact" | "comfortable" | "spacious">(
    initialBase.density ?? "comfortable"
  );
  const [pattern, setPattern] = useState<CollabTheme["pattern"]>(initialBase.pattern);
  const [visualizer, setVisualizer] = useState<VisualizerStyle>(initialBase.visualizer);
  const [wallpaperUrl, setWallpaperUrl] = useState<string>(initialBase.wallpaperUrl ?? "");
  const [wallpaperOpacity, setWallpaperOpacity] = useState<number>(
    initialBase.wallpaperOpacity ?? 0.28
  );
  const [wallpaperBlur, setWallpaperBlur] = useState<number>(initialBase.wallpaperBlur ?? 6);

  const importFileRef = useRef<HTMLInputElement | null>(null);

  // Sync if user clicked "Customize" on a different theme in Collab Hub
  useEffect(() => {
    if (!draftTheme) return;
    setThemeId(draftTheme.isCustom ? draftTheme.id : `custom-${Date.now()}`);
    setName(draftTheme.isCustom ? draftTheme.name : `${draftTheme.name} Custom`);
    setColorScheme(draftTheme.colorScheme);
    setBg(draftTheme.bg);
    setSurfaceHex(draftTheme.colorScheme === "light" ? "#ffffff" : "#141422");
    setSurfaceOpacity(draftTheme.colorScheme === "light" ? 0.86 : 0.78);
    setAccent(draftTheme.accent);
    setAccent2(draftTheme.accent2);
    setFontDisplay(draftTheme.fontDisplay);
    setFontScale(draftTheme.fontScale ?? 1);
    setRadiusPx(draftTheme.radiusPx ?? 16);
    setBlurPx(draftTheme.blurPx ?? 22);
    setDensity(draftTheme.density ?? "comfortable");
    setPattern(draftTheme.pattern);
    setVisualizer(draftTheme.visualizer);
    setWallpaperUrl(draftTheme.wallpaperUrl ?? "");
    setWallpaperOpacity(draftTheme.wallpaperOpacity ?? 0.28);
    setWallpaperBlur(draftTheme.wallpaperBlur ?? 6);
  }, [draftTheme]);

  const buildTheme = (overrideId?: string): CollabTheme => ({
    id: overrideId ?? themeId,
    name: name.trim() || "My Custom Theme",
    tagline: "Custom crafted in Voxtrona Theme Studio",
    curator: "My Custom Theme",
    colorScheme,
    isCustom: true,
    bg,
    surface: hexToRgba(surfaceHex, surfaceOpacity),
    surfaceStrong: hexToRgba(surfaceHex, Math.min(0.98, surfaceOpacity + 0.14)),
    accent,
    accent2,
    accentGlow: hexToRgba(accent, colorScheme === "light" ? 0.24 : 0.38),
    fontDisplay,
    pattern,
    visualizer,
    soundSignatureName: "Keep Current DSP",
    soundSignatureSummary: "Custom visual theme (preserves your Audio Tuning Studio EQ)",
    dspPatch: {},
    radiusPx,
    blurPx,
    fontScale,
    density,
    wallpaperUrl: wallpaperUrl.trim() || undefined,
    wallpaperOpacity,
    wallpaperBlur,
  });

  // Live preview every change immediately on the entire desktop app!
  useEffect(() => {
    previewThemeLive(buildTheme());
  }, [
    colorScheme,
    bg,
    surfaceHex,
    surfaceOpacity,
    accent,
    accent2,
    fontDisplay,
    fontScale,
    radiusPx,
    blurPx,
    density,
    pattern,
    visualizer,
    wallpaperUrl,
    wallpaperOpacity,
    wallpaperBlur,
  ]);

  const handleSave = async (asNew = false) => {
    const id = asNew ? `custom-${Date.now()}` : themeId;
    if (asNew) setThemeId(id);
    const built = buildTheme(id);
    await saveCustomTheme(built);
  };

  const handleExportJson = () => {
    const built = buildTheme();
    const json = JSON.stringify(built, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${built.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.voxtrona-theme.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported "${built.name}" JSON theme`);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === "string") {
        const imported = await importCustomThemeJson(reader.result);
        if (imported) {
          setThemeId(imported.id);
          setName(imported.name);
          setColorScheme(imported.colorScheme);
          setBg(imported.bg);
          setAccent(imported.accent);
          setAccent2(imported.accent2);
          setFontDisplay(imported.fontDisplay);
          setFontScale(imported.fontScale ?? 1);
          setRadiusPx(imported.radiusPx ?? 16);
          setBlurPx(imported.blurPx ?? 22);
          setDensity(imported.density ?? "comfortable");
          setPattern(imported.pattern);
          setVisualizer(imported.visualizer);
          setWallpaperUrl(imported.wallpaperUrl ?? "");
        }
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handlePickWallpaper = async () => {
    if (!isTauriEnv()) {
      showToast("Paste any image URL in the field below, or use the desktop app to browse local images.");
      return;
    }
    const picked = await open({
      multiple: false,
      title: "Select Custom Wallpaper Image",
      filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp"] }],
    });
    if (typeof picked === "string" && picked) {
      setWallpaperUrl(picked);
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl text-primary flex items-center gap-2.5">
            <Paintbrush className="w-6 h-6 text-accent" />
            Theme & Color Studio
          </h1>
          <p className="text-xs text-muted mt-0.5">
            Design your own custom colors, light/dark canvas, glass blur, typography, and wallpaper with instant live preview
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={importFileRef}
            type="file"
            accept=".json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            onClick={() => importFileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-surface-3 vx-hover text-primary border border-border-subtle cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" /> Import JSON
          </button>
          <button
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-surface-3 vx-hover text-primary border border-border-subtle cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON
          </button>
          <button
            onClick={() => {
              const def = COLLAB_THEMES[0];
              setColorScheme(def.colorScheme);
              setBg(def.bg);
              setSurfaceHex("#141422");
              setSurfaceOpacity(0.78);
              setAccent(def.accent);
              setAccent2(def.accent2);
              setFontDisplay(def.fontDisplay);
              setFontScale(1);
              setRadiusPx(16);
              setBlurPx(22);
              setDensity("comfortable");
              setPattern("glow");
              setWallpaperUrl("");
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-surface-3 vx-hover text-muted hover:text-primary border border-border-subtle cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>
      </div>

      {/* Theme Name + Save Strip */}
      <div className="rounded-3xl p-4 vx-glass flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Name your custom theme..."
          className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl text-sm font-semibold vx-input"
        />
        <div className="inline-flex p-1 rounded-xl bg-surface-3 border border-border-subtle">
          <button
            type="button"
            onClick={() => {
              setColorScheme("dark");
              if (bg === "#f4f6fb" || bg === "#faf7f2" || bg === "#f2faf7" || bg === "#fdf4f8") {
                setBg("#08080f");
                setSurfaceHex("#141422");
                setSurfaceOpacity(0.78);
              }
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              colorScheme === "dark" ? "bg-surface-2 text-primary shadow" : "text-muted"
            }`}
          >
            <Moon className="w-3.5 h-3.5" /> Dark Base
          </button>
          <button
            type="button"
            onClick={() => {
              setColorScheme("light");
              if (bg.startsWith("#0") || bg.startsWith("#1")) {
                setBg("#f4f6fb");
                setSurfaceHex("#ffffff");
                setSurfaceOpacity(0.86);
              }
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              colorScheme === "light" ? "bg-surface-2 text-primary shadow" : "text-muted"
            }`}
          >
            <Sun className="w-3.5 h-3.5" /> Light Base
          </button>
        </div>
        <button
          onClick={() => handleSave(false)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-lg cursor-pointer"
          style={{ background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))" }}
        >
          <Save className="w-3.5 h-3.5" /> Save Theme
        </button>
        <button
          onClick={() => handleSave(true)}
          title="Save as a separate new theme copy"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-surface-3 vx-hover text-primary border border-border-subtle cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5" /> Save Copy
        </button>
      </div>

      {/* Quick Starter Palettes */}
      <div className="space-y-2">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-subtle">
          Quick Starter Color Palettes
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {QUICK_PALETTES.map((p) => (
            <button
              key={p.name}
              onClick={() => {
                setColorScheme(p.scheme);
                setBg(p.bg);
                setSurfaceHex(p.surface);
                setSurfaceOpacity(p.scheme === "light" ? 0.86 : 0.78);
                setAccent(p.accent);
                setAccent2(p.accent2);
              }}
              className="p-2 rounded-2xl vx-glass vx-hover text-left space-y-1.5 transition cursor-pointer"
            >
              <div className="flex items-center gap-1">
                <span className="w-4 h-4 rounded-full border border-border-strong" style={{ background: p.bg }} />
                <span className="w-4 h-4 rounded-full border border-border-strong" style={{ background: p.accent }} />
                <span className="w-4 h-4 rounded-full border border-border-strong" style={{ background: p.accent2 }} />
              </div>
              <div className="text-[10px] font-semibold text-primary truncate">{p.name}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Main Editor Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Color Pickers & Surface Tuning */}
        <div className="lg:col-span-6 rounded-3xl p-5 vx-glass space-y-4">
          <h2 className="font-display font-bold text-base text-primary">Colors & Surfaces</h2>

          <div className="grid grid-cols-2 gap-3.5">
            {(
              [
                ["Primary Accent", accent, setAccent],
                ["Secondary Accent", accent2, setAccent2],
                ["Canvas Background", bg, setBg],
                ["Card Surface Tint", surfaceHex, setSurfaceHex],
              ] as [string, string, (v: string) => void][]
            ).map(([label, value, setter]) => (
              <div key={label} className="p-3 rounded-2xl bg-surface-3 border border-border-subtle space-y-2">
                <div className="text-[11px] font-semibold text-muted">{label}</div>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={value.startsWith("#") ? value : "#8b5cf6"}
                    onChange={(e) => setter(e.target.value)}
                    aria-label={label}
                    className="w-9 h-9 rounded-lg border border-border-strong bg-transparent cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    value={value}
                    onChange={(e) => setter(e.target.value)}
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs font-mono-tech vx-input"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-3 pt-1">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted">Card Surface Opacity</span>
                <span className="font-mono-tech text-primary">{Math.round(surfaceOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.35}
                max={0.98}
                step={0.02}
                value={surfaceOpacity}
                onChange={(e) => setSurfaceOpacity(parseFloat(e.target.value))}
                className="w-full vx-slider"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted">Glass Backdrop Blur</span>
                <span className="font-mono-tech text-primary">{blurPx}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={36}
                step={2}
                value={blurPx}
                onChange={(e) => setBlurPx(parseInt(e.target.value, 10))}
                className="w-full vx-slider"
              />
            </div>

            <label className="flex items-center justify-between p-3 rounded-2xl bg-surface-3 border border-border-subtle cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-primary flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-accent" /> Adaptive Album Artwork Accent
                </div>
                <div className="text-[11px] text-muted">
                  Automatically tint accents from currently playing song's cover art
                </div>
              </div>
              <input
                type="checkbox"
                checked={appSettings.adaptiveArtworkColors}
                onChange={(e) => updateAppSettings({ adaptiveArtworkColors: e.target.checked })}
              />
            </label>
          </div>
        </div>

        {/* Right: Typography, Geometry, Pattern & Custom Wallpaper */}
        <div className="lg:col-span-6 space-y-5">
          <div className="rounded-3xl p-5 vx-glass space-y-4">
            <h2 className="font-display font-bold text-base text-primary">
              Typography, Geometry & Atmosphere
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-muted">Display Font</label>
                <select
                  value={fontDisplay}
                  onChange={(e) => setFontDisplay(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs vx-input"
                >
                  {DISPLAY_FONT_OPTIONS.map((f) => (
                    <option key={f.id} value={f.stack}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-muted">Backdrop Pattern</label>
                <select
                  value={pattern}
                  onChange={(e) => setPattern(e.target.value as CollabTheme["pattern"])}
                  className="w-full px-3 py-2 rounded-xl text-xs vx-input"
                >
                  <option value="glow">Ambient Glow Orbs</option>
                  <option value="cybergrid">Cyberpunk Perspective Grid</option>
                  <option value="aurora">Deep Aurora</option>
                  <option value="vinyl">Warm Studio Matte</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-muted">Font Scale</span>
                  <span className="font-mono-tech text-primary">{Math.round(fontScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.85}
                  max={1.15}
                  step={0.02}
                  value={fontScale}
                  onChange={(e) => setFontScale(parseFloat(e.target.value))}
                  className="w-full vx-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-muted">Corner Radius</span>
                  <span className="font-mono-tech text-primary">{radiusPx}px</span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={28}
                  step={2}
                  value={radiusPx}
                  onChange={(e) => setRadiusPx(parseInt(e.target.value, 10))}
                  className="w-full vx-slider"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-muted">UI Density</label>
                <select
                  value={density}
                  onChange={(e) => setDensity(e.target.value as "compact" | "comfortable" | "spacious")}
                  className="w-full px-3 py-2 rounded-xl text-xs vx-input"
                >
                  <option value="compact">Compact</option>
                  <option value="comfortable">Comfortable</option>
                  <option value="spacious">Spacious</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-muted">Default Visualizer</label>
                <select
                  value={visualizer}
                  onChange={(e) => setVisualizer(e.target.value as VisualizerStyle)}
                  className="w-full px-3 py-2 rounded-xl text-xs vx-input"
                >
                  <option value="bars">Spectrum Bars</option>
                  <option value="orb">Radial Pulse Orb</option>
                  <option value="cybergrid">Cyberpunk Horizon</option>
                  <option value="wave">Organic Ribbon Wave</option>
                </select>
              </div>
            </div>
          </div>

          {/* Custom Wallpaper */}
          <div className="rounded-3xl p-5 vx-glass space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-base text-primary flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-info" /> Custom Background Wallpaper
              </h2>
              {wallpaperUrl && (
                <button
                  onClick={() => setWallpaperUrl("")}
                  className="text-xs text-danger hover:underline cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={wallpaperUrl}
                onChange={(e) => setWallpaperUrl(e.target.value)}
                placeholder="Local file path or https://... image URL"
                className="flex-1 px-3 py-2 rounded-xl text-xs font-mono-tech vx-input"
              />
              <button
                type="button"
                onClick={handlePickWallpaper}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-surface-3 vx-hover text-primary border border-border-subtle cursor-pointer"
              >
                Browse
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-muted">Wallpaper Opacity</span>
                  <span className="font-mono-tech text-primary">{Math.round(wallpaperOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={0.65}
                  step={0.02}
                  value={wallpaperOpacity}
                  onChange={(e) => setWallpaperOpacity(parseFloat(e.target.value))}
                  className="w-full vx-slider"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-muted">Wallpaper Blur</span>
                  <span className="font-mono-tech text-primary">{wallpaperBlur}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={24}
                  step={1}
                  value={wallpaperBlur}
                  onChange={(e) => setWallpaperBlur(parseInt(e.target.value, 10))}
                  className="w-full vx-slider"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Saved Custom Themes Gallery */}
      {customThemes.length > 0 && (
        <section className="space-y-3 pt-2 border-t border-border-subtle">
          <h2 className="font-display font-bold text-base text-primary">
            My Saved Custom Themes ({customThemes.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {customThemes.map((t) => {
              const isCurrent = activeTheme.id === t.id;
              return (
                <div
                  key={t.id}
                  className={`rounded-2xl p-4 vx-glass flex items-center justify-between gap-3 ${
                    isCurrent ? "ring-2 ring-[var(--vx-accent)]" : ""
                  }`}
                >
                  <button
                    onClick={() => applyCollabTheme(t, false)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div
                      className="w-10 h-10 rounded-xl shrink-0 border border-border-strong flex items-center justify-center"
                      style={{
                        background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})`,
                      }}
                    >
                      {isCurrent && <Check className="w-4 h-4 text-white" />}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-primary truncate">{t.name}</div>
                      <div className="text-[10px] font-mono-tech text-muted uppercase">
                        {t.colorScheme} • {t.pattern}
                      </div>
                    </div>
                  </button>
                  <button
                    onClick={() => deleteCustomTheme(t.id)}
                    aria-label={`Delete ${t.name}`}
                    className="p-1.5 rounded-lg text-subtle hover:text-danger vx-hover cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
