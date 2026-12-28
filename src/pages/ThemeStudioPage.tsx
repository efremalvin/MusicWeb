import React, { useEffect, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  Paintbrush,
  Save,
  Download,
  Upload,
  RotateCcw,
  Sun,
  Moon,
  Copy,
} from "lucide-react";
import { useHarmonicStore } from "../store/useHarmonicStore";
import { COLLAB_THEMES, hexToRgba } from "../styles/themes";
import { CollabTheme, VisualizerStyle } from "../types";
import { isTauriEnv } from "../lib/api";
import { ColorsSection, QUICK_PALETTES } from "../components/themestudio/ColorsSection";
import { AtmosphereSection } from "../components/themestudio/AtmosphereSection";
import { SavedThemesGallery } from "../components/themestudio/SavedThemesGallery";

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
  } = useHarmonicStore();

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
    tagline: "Custom crafted in Harmonic Theme Studio",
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
    await saveCustomTheme(buildTheme(id));
  };

  const handleExportJson = () => {
    const built = buildTheme();
    const blob = new Blob([JSON.stringify(built, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${built.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.harmonic-theme.json`;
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl text-primary flex items-center gap-2.5">
            <Paintbrush className="w-6 h-6 text-accent" />
            Theme &amp; Color Studio
          </h1>
          <p className="text-xs text-muted mt-0.5">
            Design your own custom colors, light/dark canvas, glass blur, typography, and wallpaper with instant live preview
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input ref={importFileRef} type="file" accept=".json" onChange={handleImportFile} className="hidden" />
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

      <div className="rounded-3xl p-4 vx-glass flex flex-wrap items-center gap-3">
        <input
          type="text"
          aria-label="Theme name"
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

      <div className="space-y-2">
        <div className="text-xs font-semibold uppercase tracking-wider text-subtle">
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
              <div className="text-xs font-semibold text-primary truncate">{p.name}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <ColorsSection
          accent={accent}
          accent2={accent2}
          bg={bg}
          surfaceHex={surfaceHex}
          surfaceOpacity={surfaceOpacity}
          blurPx={blurPx}
          adaptiveArtworkColors={appSettings.adaptiveArtworkColors}
          onChangeAccent={setAccent}
          onChangeAccent2={setAccent2}
          onChangeBg={setBg}
          onChangeSurfaceHex={setSurfaceHex}
          onChangeSurfaceOpacity={setSurfaceOpacity}
          onChangeBlurPx={setBlurPx}
          onToggleAdaptiveArtwork={(checked) => updateAppSettings({ adaptiveArtworkColors: checked })}
        />
        <AtmosphereSection
          fontDisplay={fontDisplay}
          fontScale={fontScale}
          radiusPx={radiusPx}
          density={density}
          pattern={pattern}
          visualizer={visualizer}
          wallpaperUrl={wallpaperUrl}
          wallpaperOpacity={wallpaperOpacity}
          wallpaperBlur={wallpaperBlur}
          onChangeFontDisplay={setFontDisplay}
          onChangeFontScale={setFontScale}
          onChangeRadiusPx={setRadiusPx}
          onChangeDensity={setDensity}
          onChangePattern={setPattern}
          onChangeVisualizer={setVisualizer}
          onChangeWallpaperUrl={setWallpaperUrl}
          onChangeWallpaperOpacity={setWallpaperOpacity}
          onChangeWallpaperBlur={setWallpaperBlur}
          onPickWallpaper={handlePickWallpaper}
        />
      </div>

      <SavedThemesGallery
        themes={customThemes}
        activeThemeId={activeTheme.id}
        onApply={(t) => applyCollabTheme(t, false)}
        onDelete={deleteCustomTheme}
      />
    </div>
  );
};
