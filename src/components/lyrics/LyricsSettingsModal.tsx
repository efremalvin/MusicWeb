import React, { useEffect, useId, useMemo, useState } from "react";
import {
  X,
  Eye,
  EyeOff,
  Search,
  Mic2,
  Image as ImageIcon,
  PlayCircle,
  Type,
  FlaskConical,
  Info,
  RotateCcw,
} from "lucide-react";
import { useHarmonicStore } from "../../store/useHarmonicStore";
import { Modal } from "../Modal";

type SettingsSection =
  | "lyrics"
  | "background"
  | "playback"
  | "appearance"
  | "experiments"
  | "about";

interface LyricsSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

const SECTIONS: {
  id: SettingsSection;
  label: string;
  icon: React.FC<{ className?: string }>;
  keywords: string;
}[] = [
  { id: "lyrics", label: "Lyrics", icon: Mic2, keywords: "size style fade spacing font" },
  { id: "background", label: "Background", icon: ImageIcon, keywords: "dynamic swirl blur cover sidebar" },
  { id: "playback", label: "Playback", icon: PlayCircle, keywords: "offset sync seek scroll early" },
  { id: "appearance", label: "Appearance", icon: Type, keywords: "font system fps frame rate performance" },
  { id: "experiments", label: "Experiments", icon: FlaskConical, keywords: "background vocal popout spacing layout" },
  { id: "about", label: "About", icon: Info, keywords: "version harmonic engine" },
];

const ToggleRow: React.FC<{
  title: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}> = ({ title, description, checked, onChange }) => (
  <div className="flex items-center justify-between gap-4 py-3 border-b border-white/[0.07] last:border-b-0">
    <div className="min-w-0">
      <div className="text-[13px] font-semibold text-white">{title}</div>
      {description && <div className="text-xs text-white/55 mt-0.5 leading-snug">{description}</div>}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`w-10 h-5.5 rounded-full p-0.5 transition-colors duration-200 shrink-0 cursor-pointer ${
        checked ? "bg-white" : "bg-white/20"
      }`}
    >
      <span
        className={`block w-4.5 h-4.5 rounded-full transition-transform duration-200 ${
          checked ? "translate-x-4.5 bg-black" : "translate-x-0 bg-white/80"
        }`}
      />
    </button>
  </div>
);

export const LyricsSettingsModal: React.FC<LyricsSettingsModalProps> = ({ open, onClose }) => {
  const {
    appSettings,
    updateAppSettings,
    lyricOffsetMs,
    setLyricOffsetMs,
    lyrics,
    lyricsCandidates,
    selectLyricsCandidate,
  } = useHarmonicStore();

  const [section, setSection] = useState<SettingsSection>("lyrics");
  const [query, setQuery] = useState("");
  const [peeking, setPeeking] = useState(false);
  const [offsetScope, setOffsetScope] = useState<"song" | "all">("song");
  const titleId = useId();

  useEffect(() => {
    if (!open) setPeeking(false);
  }, [open]);

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SECTIONS;
    return SECTIONS.filter(
      (s) => s.label.toLowerCase().includes(q) || s.keywords.includes(q)
    );
  }, [query]);

  if (!open) return null;

  const sizePct = appSettings.lyricsSizePct ?? 100;
  const visualStyle = appSettings.lyricsVisualStyle ?? "spring";
  const fadePast = appSettings.lyricsFadePast ?? false;
  const increasedSpacing = appSettings.lyricsIncreasedSpacing ?? false;
  const bgPopOut = appSettings.lyricsBgPopOut ?? true;
  const bgMode = appSettings.lyricsBackgroundMode ?? "dynamic";
  const bgEngine = appSettings.lyricsBackgroundEngine ?? "spicy";
  const bgBlur = appSettings.lyricsBackgroundBlur ?? 48;
  const railAnimatedBg = appSettings.railAnimatedBackground ?? true;
  const globalOffsetMs = appSettings.lyricsGlobalOffsetMs ?? 0;
  const activeOffset = offsetScope === "song" ? lyricOffsetMs : globalOffsetMs;
  const setActiveOffset = (val: number) => {
    const clamped = Math.max(-2000, Math.min(2000, val));
    if (offsetScope === "song") setLyricOffsetMs(clamped);
    else updateAppSettings({ lyricsGlobalOffsetMs: clamped });
  };
  const seekComp = appSettings.lyricsSeekCompensation ?? true;
  const smoothScroll = appSettings.lyricsSmoothScroll ?? true;
  const earlyScroll = appSettings.lyricsEarlyScroll ?? true;
  const earlyScrollMs = appSettings.lyricsEarlyScrollMs ?? 250;
  const useSystemFont = appSettings.lyricsUseSystemFont ?? false;
  const limitFps = appSettings.lyricsLimitFps ?? false;
  const maxFps = appSettings.lyricsMaxFps ?? 140;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Harmonic Lyrics Settings"
      labelledBy={titleId}
      backdropClassName={`transition-opacity duration-200 ${
        peeking ? "bg-transparent pointer-events-none" : "bg-black/45 backdrop-blur-xs"
      }`}
      closeOnBackdrop={!peeking}
      className={`relative w-full max-w-[700px] h-[520px] max-h-[84vh] rounded-2xl border border-white/15 bg-[#12111a]/88 backdrop-blur-2xl shadow-2xl flex overflow-hidden vx-apple-tab-enter transition-opacity duration-200 ${
        peeking ? "opacity-20 hover:opacity-95" : "opacity-100"
      }`}
    >
        {/* Left Sidebar */}
        <div className="w-48 shrink-0 border-r border-white/10 bg-black/25 p-3 flex flex-col gap-2">
          <div className="px-2 pt-1">
            <div className="text-xs uppercase tracking-wider text-white/45 font-semibold">
              Harmonic Lyrics
            </div>
            <div id={titleId} className="text-base font-display font-bold text-white">
              Settings
            </div>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-white/45 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search settings"
              className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-white/[0.07] border border-white/10 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-white/30"
            />
          </div>

          <div className="flex-1 overflow-y-auto vx-scroll space-y-0.5 pt-1">
            {filteredSections.map((s) => {
              const Icon = s.icon;
              const active = section === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => setSection(s.id)}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium vx-interactive cursor-pointer ${
                    active
                      ? "bg-white/15 text-white"
                      : "text-white/65 hover:text-white hover:bg-white/[0.07]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Detail Panel */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Header */}
          <div className="h-12 px-5 border-b border-white/10 flex items-center justify-between shrink-0">
            <h3 className="text-sm font-display font-bold text-white capitalize">{section}</h3>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPeeking((v) => !v)}
                aria-label="Preview behind settings"
                title="Peek behind modal"
                className={`p-1.5 rounded-lg vx-interactive cursor-pointer ${
                  peeking
                    ? "bg-white text-black"
                    : "text-white/65 hover:text-white hover:bg-white/10"
                }`}
              >
                {peeking ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
              <button
                onClick={onClose}
                aria-label="Close settings"
                className="p-1.5 rounded-lg text-white/65 hover:text-white hover:bg-white/10 vx-interactive cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Settings Body */}
          <div className="flex-1 min-h-0 overflow-y-auto vx-scroll p-5 space-y-4">
            {section === "lyrics" && (
              <>
                <div className="rounded-xl bg-white/[0.05] border border-white/10 p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[13px] font-semibold text-white">Lyrics Size</div>
                      <div className="text-xs text-white/55">
                        Scale lyrics across Cinema and Inline views
                      </div>
                    </div>
                    <span className="text-xs font-mono-tech font-bold text-white">
                      {sizePct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={70}
                    max={150}
                    step={5}
                    value={sizePct}
                    onChange={(e) =>
                      updateAppSettings({ lyricsSizePct: parseInt(e.target.value, 10) })
                    }
                    className="w-full h-1.5 vx-slider"
                  />
                </div>

                <div className="rounded-xl bg-white/[0.05] border border-white/10 px-4 py-1">
                  <div className="flex items-center justify-between gap-4 py-3 border-b border-white/[0.07]">
                    <div>
                      <div className="text-[13px] font-semibold text-white">
                        Renderer Visual Style
                      </div>
                      <div className="text-xs text-white/55">
                        Motion & glow profile for active lines
                      </div>
                    </div>
                    <select
                      value={visualStyle}
                      onChange={(e) =>
                        updateAppSettings({
                          lyricsVisualStyle: e.target.value as "spring" | "bloom" | "minimal",
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/15 text-xs text-white focus:outline-none cursor-pointer"
                    >
                      <option value="spring" className="bg-[#12111a]">
                        Spring (Default)
                      </option>
                      <option value="bloom" className="bg-[#12111a]">
                        Bloom
                      </option>
                      <option value="minimal" className="bg-[#12111a]">
                        Minimal
                      </option>
                    </select>
                  </div>

                  <ToggleRow
                    title="Fade Away Previous Lines"
                    description="Hide lines that have already been sung in Cinema & Inline view"
                    checked={fadePast}
                    onChange={(v) => updateAppSettings({ lyricsFadePast: v })}
                  />

                  <ToggleRow
                    title="Increased Line Spacing"
                    description="Extra breathing room between lyric lines"
                    checked={increasedSpacing}
                    onChange={(v) => updateAppSettings({ lyricsIncreasedSpacing: v })}
                  />
                </div>

                {lyricsCandidates.length > 0 && (
                  <div className="rounded-xl bg-white/[0.05] border border-white/10 p-4 space-y-2">
                    <div className="text-[12px] font-semibold text-white/75">
                      Active Source (Priority: Syllable → Word → Line)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {lyricsCandidates.map((c) => (
                        <button
                          key={c.id}
                          onClick={() => selectLyricsCandidate(c.id)}
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold vx-interactive cursor-pointer ${
                            lyrics?.id === c.id
                              ? "bg-white text-black"
                              : "bg-white/10 text-white/75 hover:bg-white/20"
                          }`}
                        >
                          {c.source}
                          {c.sync_type ? ` • ${c.sync_type}` : ""}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {section === "background" && (
              <>
                <div className="rounded-xl bg-white/[0.05] border border-white/10 p-4 space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[13px] font-semibold text-white">Background Mode</div>
                      <div className="text-xs text-white/55">
                        Dynamic swirls cover art smoothly in real time
                      </div>
                    </div>
                    <select
                      value={bgMode}
                      onChange={(e) =>
                        updateAppSettings({
                          lyricsBackgroundMode: e.target.value as "dynamic" | "cover" | "none",
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/15 text-xs text-white focus:outline-none cursor-pointer"
                    >
                      <option value="dynamic" className="bg-[#12111a]">
                        Dynamic (Swirl)
                      </option>
                      <option value="cover" className="bg-[#12111a]">
                        Cover Art
                      </option>
                      <option value="none" className="bg-[#12111a]">
                        None (Clean)
                      </option>
                    </select>
                  </div>

                  {bgMode === "dynamic" && (
                    <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/[0.07]">
                      <div>
                        <div className="text-[13px] font-semibold text-white">Dynamic Engine</div>
                        <div className="text-xs text-white/55">
                          Spicy Lyrics (Kawarp shader) or Apple Music (AMLL mesh)
                        </div>
                      </div>
                      <select
                        value={bgEngine}
                        onChange={(e) =>
                          updateAppSettings({
                            lyricsBackgroundEngine: e.target.value as "spicy" | "amll",
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/15 text-xs text-white focus:outline-none cursor-pointer"
                      >
                        <option value="spicy" className="bg-[#12111a]">
                          Spicy Lyrics (Kawarp)
                        </option>
                        <option value="amll" className="bg-[#12111a]">
                          AMLL (Mesh Gradient)
                        </option>
                      </select>
                    </div>
                  )}

                  <div className="space-y-1.5 pt-2 border-t border-white/[0.07]">
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-semibold text-white">Background Blur</span>
                      <span className="text-xs font-mono-tech text-white/75">{bgBlur} px</span>
                    </div>
                    <input
                      type="range"
                      min={12}
                      max={80}
                      step={2}
                      value={bgBlur}
                      disabled={bgMode === "none"}
                      onChange={(e) =>
                        updateAppSettings({ lyricsBackgroundBlur: parseInt(e.target.value, 10) })
                      }
                      className="w-full h-1.5 vx-slider disabled:opacity-40"
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-white/[0.05] border border-white/10 px-4 py-1">
                  <ToggleRow
                    title="Animated Background in Now Playing Sidebar"
                    description="Show the dynamic cover swirl behind the right Now Playing panel"
                    checked={railAnimatedBg}
                    onChange={(v) => updateAppSettings({ railAnimatedBackground: v })}
                  />
                </div>
              </>
            )}

            {section === "playback" && (
              <>
                <div className="rounded-xl bg-white/[0.05] border border-white/10 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[13px] font-semibold text-white">Playback Offset</div>
                      <div className="text-xs text-white/55">
                        Negative shows lyrics earlier, positive later
                      </div>
                    </div>
                    <div className="inline-flex p-0.5 rounded-lg bg-white/10 border border-white/10">
                      {(["all", "song"] as const).map((sc) => (
                        <button
                          key={sc}
                          onClick={() => setOffsetScope(sc)}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                            offsetScope === sc
                              ? "bg-white text-black"
                              : "text-white/70 hover:text-white"
                          }`}
                        >
                          {sc === "all" ? "All songs" : "This song"}
                        </button>
                      ))}
                    </div>
                  </div>

                  <input
                    type="range"
                    min={-1500}
                    max={1500}
                    step={10}
                    value={activeOffset}
                    onChange={(e) => setActiveOffset(parseInt(e.target.value, 10))}
                    className="w-full h-1.5 vx-slider"
                  />

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      {[-100, -10, 10, 100].map((delta) => (
                        <button
                          key={delta}
                          onClick={() => setActiveOffset(activeOffset + delta)}
                          className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-mono-tech text-white vx-interactive cursor-pointer"
                        >
                          {delta > 0 ? `+${delta}` : delta}
                        </button>
                      ))}
                    </div>
                    <span className="text-xs font-mono-tech font-bold text-white">
                      {activeOffset >= 0 ? `+${activeOffset}` : activeOffset} ms
                    </span>
                    <button
                      onClick={() => setActiveOffset(0)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white vx-interactive cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset
                    </button>
                  </div>
                </div>

                <div className="rounded-xl bg-white/[0.05] border border-white/10 px-4 py-1">
                  <ToggleRow
                    title="Seek Fade-in Compensation"
                    description="Clicking a lyric seeks 300ms earlier so the first word is never clipped"
                    checked={seekComp}
                    onChange={(v) => updateAppSettings({ lyricsSeekCompensation: v })}
                  />
                  <ToggleRow
                    title="Smooth Scrolling"
                    description="Spring-glide smoothly between lines instead of jumping"
                    checked={smoothScroll}
                    onChange={(v) => updateAppSettings({ lyricsSmoothScroll: v })}
                  />
                  <ToggleRow
                    title="Early Scroll"
                    description="Start gliding to the next line slightly before it is sung"
                    checked={earlyScroll}
                    onChange={(v) => updateAppSettings({ lyricsEarlyScroll: v })}
                  />
                  {earlyScroll && (
                    <div className="py-3 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-white/75 font-medium">Early Scroll Time</span>
                        <span className="font-mono-tech text-white">{earlyScrollMs} ms</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={600}
                        step={25}
                        value={earlyScrollMs}
                        onChange={(e) =>
                          updateAppSettings({
                            lyricsEarlyScrollMs: parseInt(e.target.value, 10),
                          })
                        }
                        className="w-full h-1.5 vx-slider"
                      />
                    </div>
                  )}
                </div>
              </>
            )}

            {section === "appearance" && (
              <>
                <div className="rounded-xl bg-white/[0.05] border border-white/10 px-4 py-1">
                  <ToggleRow
                    title="Use System Font"
                    description="Switch lyrics to your OS system font instead of Apple-style display font"
                    checked={useSystemFont}
                    onChange={(v) => updateAppSettings({ lyricsUseSystemFont: v })}
                  />
                  <ToggleRow
                    title="Limit Frame Rate"
                    description="Cap redraw FPS to save CPU on ultra-high refresh rate monitors"
                    checked={limitFps}
                    onChange={(v) => updateAppSettings({ lyricsLimitFps: v })}
                  />
                  {limitFps && (
                    <div className="py-3 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-white/75 font-medium">Frame Rate Cap</span>
                        <span className="font-mono-tech text-white">{maxFps} FPS</span>
                      </div>
                      <input
                        type="range"
                        min={30}
                        max={240}
                        step={10}
                        value={maxFps}
                        onChange={(e) =>
                          updateAppSettings({ lyricsMaxFps: parseInt(e.target.value, 10) })
                        }
                        className="w-full h-1.5 vx-slider"
                      />
                    </div>
                  )}
                </div>
              </>
            )}

            {section === "experiments" && (
              <div className="rounded-xl bg-white/[0.05] border border-white/10 px-4 py-1">
                <ToggleRow
                  title="Background Vocal Pop-Out"
                  description="Tuck background vocals subtly when inactive and pop them out when sung"
                  checked={bgPopOut}
                  onChange={(v) => updateAppSettings({ lyricsBgPopOut: v })}
                />
                <ToggleRow
                  title="Reduce Motion"
                  description="Disable ambient mesh drift and heavy spring animations"
                  checked={appSettings.reduceMotion}
                  onChange={(v) => updateAppSettings({ reduceMotion: v })}
                />
              </div>
            )}

            {section === "about" && (
              <div className="rounded-xl bg-white/[0.05] border border-white/10 p-5 space-y-2">
                <div className="font-display font-bold text-lg text-white">
                  Harmonic Lyrics Engine
                </div>
                <div className="text-xs text-white/60">
                  Native Rust TTML / Enhanced LRC / Syllable-Synced Renderer • 64-Bit WASAPI Audio
                </div>
                <div className="pt-2 text-xs font-mono-tech text-white/50">
                  Priority: Syllable (TTML / LyricsPlus) → Word → Line → Unsynced
                </div>
              </div>
            )}
          </div>
        </div>
    </Modal>
  );
};
