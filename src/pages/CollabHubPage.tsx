import React from "react";
import { Palette, Check, Sliders, Sparkles, Paintbrush, Trash2 } from "lucide-react";
import { COLLAB_THEMES } from "../styles/themes";
import { useVoxtronaStore } from "../store/useVoxtronaStore";

export const CollabHubPage: React.FC = () => {
  const {
    activeTheme,
    customThemes,
    applyCollabTheme,
    duplicateThemeToStudio,
    deleteCustomTheme,
    setActiveTab,
  } = useVoxtronaStore();

  const allThemes = [...customThemes, ...COLLAB_THEMES];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl text-primary flex items-center gap-2.5">
            <Palette className="w-6 h-6 text-accent-2" />
            Voxtrona Collab Hub
          </h1>
          <p className="text-xs text-muted mt-1">
            One-tap visual + signature DSP overhauls, or customize any palette in Theme Studio.
          </p>
        </div>
        <button
          onClick={() => setActiveTab("themestudio")}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-lg cursor-pointer"
          style={{ background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))" }}
        >
          <Paintbrush className="w-3.5 h-3.5" /> Create Custom Theme
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {allThemes.map((theme) => {
          const isCurrent = activeTheme.id === theme.id;
          const isLightCard = theme.colorScheme === "light";
          const cardText = isLightCard ? "text-slate-900" : "text-white";
          const cardMuted = isLightCard ? "text-slate-600" : "text-zinc-300";
          const cardSubtle = isLightCard ? "text-slate-500" : "text-zinc-400";
          const cardPanelBg = isLightCard
            ? "bg-white/85 border-slate-900/10"
            : "bg-black/45 border-white/10";
          const cardInnerBg = isLightCard
            ? "bg-slate-900/[0.04] border-slate-900/10"
            : "bg-white/[0.05] border-white/10";
          const cardSecondaryBtn = isLightCard
            ? "bg-slate-900/[0.07] hover:bg-slate-900/[0.14] text-slate-800"
            : "bg-white/[0.1] hover:bg-white/[0.18] text-zinc-100";

          return (
            <div
              key={theme.id}
              className={`rounded-3xl overflow-hidden flex flex-col justify-between border transition-all ${
                isCurrent
                  ? "ring-2 ring-[var(--vx-accent)] shadow-2xl scale-[1.01]"
                  : "border-border-strong hover:border-[var(--vx-accent)]/60"
              }`}
              style={{ background: theme.bg }}
            >
              {/* Visual Swatch Preview Header */}
              <div
                className={`min-h-[124px] p-4 relative overflow-hidden flex flex-col justify-between gap-2 ${
                  theme.pattern === "cybergrid" ? "vx-cyber-grid" : ""
                }`}
              >
                <div
                  className="absolute -right-10 -top-10 w-44 h-44 rounded-full blur-2xl opacity-45 pointer-events-none"
                  style={{
                    background: `radial-gradient(circle, ${theme.accent}, ${theme.accent2}, transparent)`,
                  }}
                />
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span
                    className={`text-[10px] font-mono-tech uppercase tracking-wider px-2.5 py-0.5 rounded-full truncate ${
                      isLightCard
                        ? "bg-white/80 text-slate-800 border border-slate-900/10"
                        : "bg-black/50 text-white/90 border border-white/15"
                    }`}
                  >
                    {theme.curator}
                  </span>
                  {isCurrent && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500 text-black shrink-0">
                      <Check className="w-3 h-3" /> ACTIVE
                    </span>
                  )}
                </div>
                <div
                  className={`relative z-10 font-bold text-lg leading-snug ${cardText}`}
                  style={{ fontFamily: theme.fontDisplay }}
                >
                  {theme.name}
                </div>
              </div>

              {/* Details & One-Tap Apply Buttons */}
              <div
                className={`p-4 space-y-3.5 backdrop-blur-xl flex-1 flex flex-col justify-between border-t ${cardPanelBg}`}
              >
                <div className="space-y-3">
                  <p className={`text-xs leading-relaxed ${cardMuted}`}>{theme.tagline}</p>

                  {/* Color Palette Chips */}
                  <div className="flex items-center gap-2">
                    <span
                      className="w-5 h-5 rounded-full border border-black/20"
                      style={{ background: theme.accent }}
                    />
                    <span
                      className="w-5 h-5 rounded-full border border-black/20"
                      style={{ background: theme.accent2 }}
                    />
                    <span className={`text-[10px] font-mono-tech uppercase ${cardSubtle}`}>
                      {theme.colorScheme} • {theme.visualizer}
                    </span>
                  </div>

                  {/* Bundled Signature Sound */}
                  <div className={`rounded-2xl p-3 border ${cardInnerBg}`}>
                    <div
                      className={`text-[10px] font-mono-tech uppercase flex items-center gap-1 ${cardSubtle}`}
                    >
                      <Sliders className="w-3 h-3" style={{ color: theme.accent2 }} />
                      Signature Sound Preset
                    </div>
                    <div className={`text-xs font-semibold mt-0.5 ${cardText}`}>
                      {theme.soundSignatureName}
                    </div>
                    <div className={`text-[11px] mt-0.5 ${cardSubtle}`}>
                      {theme.soundSignatureSummary}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={() => applyCollabTheme(theme, true)}
                    className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition hover:brightness-110 cursor-pointer"
                    style={{
                      background: `linear-gradient(135deg, ${theme.accent}, ${theme.accent2})`,
                    }}
                  >
                    <Sparkles className="w-3.5 h-3.5" /> {theme.isCustom ? "Apply" : "Theme + Sound"}
                  </button>
                  <button
                    onClick={() => duplicateThemeToStudio(theme)}
                    title="Customize colors & style in Theme Studio"
                    className={`py-2 px-3 rounded-xl text-xs font-medium flex items-center gap-1 transition cursor-pointer ${cardSecondaryBtn}`}
                  >
                    <Paintbrush className="w-3.5 h-3.5" /> Edit
                  </button>
                  {theme.isCustom && (
                    <button
                      onClick={() => deleteCustomTheme(theme.id)}
                      aria-label={`Delete ${theme.name}`}
                      className={`p-2 rounded-xl transition cursor-pointer ${cardSecondaryBtn}`}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
