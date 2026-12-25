import React, { useEffect, useState } from "react";
import {
  Settings,
  Palette,
  Sliders,
  Radio,
  Keyboard,
  Trash2,
  RefreshCw,
  Sun,
  Moon,
  Monitor,
  Info,
  Paintbrush,
  Cloud,
  LogOut,
  CheckCircle2,
} from "lucide-react";
import { useVoxtronaStore } from "../store/useVoxtronaStore";
import { ColorSchemeMode, ReplayGainMode } from "../types";
import { api, isTauriEnv } from "../lib/api";
import { AUDIO_QUALITY_TIERS } from "../lib/audioQuality";

type SettingsTab = "appearance" | "audio" | "streaming" | "system";

const SHORTCUTS = [
  ["Space", "Play / Pause current track"],
  ["Ctrl + →", "Next track in queue / YT Radio"],
  ["Ctrl + ←", "Previous track / restart track"],
  ["M", "Mute / Unmute audio"],
  ["L", "Toggle Fullscreen Immersive Lyrics & Visualizer"],
  ["Esc", "Close Immersive Mode or Dialogs"],
  ["Enter (Search Bar)", "Search YouTube Music immediately"],
  ["Double-Click EQ Slider", "Reset frequency band to 0.0 dB"],
];

export const SettingsPage: React.FC = () => {
  const {
    colorSchemeMode,
    setColorSchemeMode,
    appSettings,
    updateAppSettings,
    dsp,
    updateDsp,
    bridgeConfig,
    updateBridgeConfig,
    toolStatus,
    refreshToolStatus,
    clearAppCache,
    refreshLibrary,
    loadYtHome,
    setActiveTab,
    showToast,
  } = useVoxtronaStore();

  const [tab, setTab] = useState<SettingsTab>("appearance");
  const [updatingYtdlp, setUpdatingYtdlp] = useState(false);

  // 1-Click YouTube Music Login Window state (zero Google Cloud setup!)
  const [ytmLoginOpen, setYtmLoginOpen] = useState(false);
  const [ytmBusy, setYtmBusy] = useState(false);
  const [ytmStatus, setYtmStatus] = useState<{
    connected: boolean;
    account_name: string;
    connected_at: number;
    last_sync_at: number;
    synced_history: number;
    synced_likes: number;
    synced_playlists: number;
  } | null>(null);

  // Google OAuth 2.0 (YouTube Data API v3) state
  const [gClientId, setGClientId] = useState("");
  const [gClientSecret, setGClientSecret] = useState("");
  const [gBusy, setGBusy] = useState(false);
  const [gStatus, setGStatus] = useState<{
    connected: boolean;
    client_id: string;
    email: string;
    name: string;
    picture: string;
    last_sync_at: number;
    synced_playlists: number;
    synced_likes: number;
  } | null>(null);

  useEffect(() => {
    if (!isTauriEnv()) return;
    api
      .ytmAuthGetStatus()
      .then(setYtmStatus)
      .catch(() => {});
    api
      .googleOauthGetStatus()
      .then((st) => {
        setGStatus(st);
        if (st.client_id) setGClientId(st.client_id);
      })
      .catch(() => {});
  }, []);

  const handleOpenYtmLogin = async () => {
    if (!isTauriEnv()) {
      showToast("YouTube Music login window runs in the native desktop app.");
      return;
    }
    try {
      await api.ytmAuthOpenLogin();
      setYtmLoginOpen(true);
      showToast("Sign in with your Gmail & Password in the popup window, then click 'Confirm & Sync'.");
    } catch (e) {
      showToast(String(e));
    }
  };

  const handleCompleteYtmLogin = async () => {
    if (!isTauriEnv()) return;
    setYtmBusy(true);
    try {
      const st = await api.ytmAuthCompleteLogin();
      setYtmStatus(st);
      setYtmLoginOpen(false);
      showToast("YouTube Music connected! Syncing History, Likes & Playlists...");
      const sum = await api.ytmAuthSync();
      const updated = await api.ytmAuthGetStatus();
      setYtmStatus(updated);
      await Promise.all([refreshLibrary(), loadYtHome(true)]);
      showToast(
        `Synced ${sum.history_synced} history, ${sum.likes_synced} liked songs & ${sum.playlists_synced} playlists!`
      );
    } catch (e) {
      showToast(String(e));
    } finally {
      setYtmBusy(false);
    }
  };

  const handleSyncYtmNow = async () => {
    if (!isTauriEnv()) return;
    setYtmBusy(true);
    try {
      const sum = await api.ytmAuthSync();
      const updated = await api.ytmAuthGetStatus();
      setYtmStatus(updated);
      await Promise.all([refreshLibrary(), loadYtHome(true)]);
      showToast(
        `Synced ${sum.history_synced} history, ${sum.likes_synced} liked songs & ${sum.playlists_synced} playlists!`
      );
    } catch (e) {
      showToast(String(e));
    } finally {
      setYtmBusy(false);
    }
  };

  const handleDisconnectYtm = async () => {
    if (!isTauriEnv()) return;
    await api.ytmAuthDisconnect();
    const st = await api.ytmAuthGetStatus();
    setYtmStatus(st);
    setYtmLoginOpen(false);
    showToast("Disconnected YouTube Music session");
  };

  const handleImportYtmFromBrowser = async (browser: string) => {
    if (!isTauriEnv()) return;
    setYtmBusy(true);
    try {
      const st = await api.ytmAuthImportFromBrowser(browser);
      setYtmStatus(st);
      showToast(`Imported YouTube Music session from ${browser.toUpperCase()}! Syncing...`);
      const sum = await api.ytmAuthSync();
      const updated = await api.ytmAuthGetStatus();
      setYtmStatus(updated);
      await Promise.all([refreshLibrary(), loadYtHome(true)]);
      showToast(
        `Synced ${sum.history_synced} history, ${sum.likes_synced} liked songs & ${sum.playlists_synced} playlists!`
      );
    } catch (e) {
      showToast(String(e));
    } finally {
      setYtmBusy(false);
    }
  };

  const handleGoogleConnect = async () => {
    if (!isTauriEnv()) {
      showToast("Google OAuth runs in the native Voxtrona desktop app.");
      return;
    }
    if (!gClientId.trim()) {
      showToast("Enter your Google Cloud OAuth Desktop Client ID first.");
      return;
    }
    setGBusy(true);
    try {
      const st = await api.googleOauthConnect(gClientId.trim(), gClientSecret.trim());
      setGStatus(st);
      showToast(`Connected Google Account: ${st.email || st.name}`);
    } catch (e) {
      showToast(String(e));
    } finally {
      setGBusy(false);
    }
  };

  const handleGoogleSync = async () => {
    if (!isTauriEnv()) return;
    setGBusy(true);
    try {
      const sum = await api.googleOauthSync();
      const st = await api.googleOauthGetStatus();
      setGStatus(st);
      await refreshLibrary();
      showToast(
        `Synced ${sum.playlists_synced} playlists (${sum.tracks_synced} tracks) & ${sum.likes_synced} liked songs!`
      );
    } catch (e) {
      showToast(String(e));
    } finally {
      setGBusy(false);
    }
  };

  const handleGoogleDisconnect = async () => {
    if (!isTauriEnv()) return;
    await api.googleOauthDisconnect();
    const st = await api.googleOauthGetStatus();
    setGStatus(st);
    showToast("Disconnected Google Account");
  };

  const handleVerifyYtdlp = async () => {
    if (!isTauriEnv()) {
      showToast("yt-dlp verification runs in the native desktop app.");
      return;
    }
    setUpdatingYtdlp(true);
    try {
      await api.bootstrapYtdlp();
      await refreshToolStatus();
      showToast("yt-dlp streaming extractor verified!");
    } catch (e) {
      showToast(`Error: ${String(e)}`);
    } finally {
      setUpdatingYtdlp(false);
    }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl text-primary flex items-center gap-2.5">
          <Settings className="w-6 h-6 text-accent" />
          Settings
        </h1>
        <p className="text-xs text-muted mt-0.5">
          Configure appearance, audio engine defaults, YouTube Music streaming, cache, and desktop shortcuts
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-border-subtle pb-3">
        {(
          [
            ["appearance", "Appearance & Theme", Palette],
            ["audio", "Audio & Playback", Sliders],
            ["streaming", "Streaming & Cache", Radio],
            ["system", "System & Shortcuts", Keyboard],
          ] as [SettingsTab, string, React.FC<{ className?: string }>][]
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              tab === id
                ? "text-white shadow-lg"
                : "bg-surface-3 text-muted hover:text-primary vx-hover"
            }`}
            style={
              tab === id
                ? { background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))" }
                : undefined
            }
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: APPEARANCE */}
      {tab === "appearance" && (
        <div className="space-y-4">
          <div className="rounded-3xl p-5 vx-glass space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-primary">Color Scheme Mode</h2>
                <p className="text-xs text-muted">
                  Switch between Dark, Light, or automatically follow Windows system appearance
                </p>
              </div>
              <div className="inline-flex p-1 rounded-xl bg-surface-3 border border-border-subtle">
                {(
                  [
                    ["dark", "Dark", Moon],
                    ["light", "Light", Sun],
                    ["auto", "Auto", Monitor],
                  ] as [ColorSchemeMode, string, React.FC<{ className?: string }>][]
                ).map(([m, label, Icon]) => (
                  <button
                    key={m}
                    onClick={() => setColorSchemeMode(m)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                      colorSchemeMode === m
                        ? "bg-surface-2 text-primary shadow"
                        : "text-muted hover:text-primary"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" /> {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border-subtle">
              <div>
                <div className="text-xs font-bold text-primary">Custom Colors, Wallpaper & Fonts</div>
                <div className="text-[11px] text-muted">
                  Build and export your own custom Voxtrona themes with live preview
                </div>
              </div>
              <button
                onClick={() => setActiveTab("themestudio")}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                style={{ background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))" }}
              >
                <Paintbrush className="w-3.5 h-3.5" /> Open Theme Studio
              </button>
            </div>
          </div>

          <div className="rounded-3xl p-5 vx-glass space-y-3">
            <label className="flex items-center justify-between p-3 rounded-2xl bg-surface-3 border border-border-subtle cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-primary">Adaptive Artwork Accent Colors</div>
                <div className="text-[11px] text-muted">
                  Extract vibrant colors from the currently playing album cover for dynamic UI accents
                </div>
              </div>
              <input
                type="checkbox"
                checked={appSettings.adaptiveArtworkColors}
                onChange={(e) => updateAppSettings({ adaptiveArtworkColors: e.target.checked })}
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-2xl bg-surface-3 border border-border-subtle cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-primary">Reduce Motion & Ambient Animations</div>
                <div className="text-[11px] text-muted">
                  Disables background glow pulses and heavy transitions (also respects Windows OS Reduce Motion)
                </div>
              </div>
              <input
                type="checkbox"
                checked={appSettings.reduceMotion}
                onChange={(e) => updateAppSettings({ reduceMotion: e.target.checked })}
              />
            </label>
          </div>
        </div>
      )}

      {/* TAB 2: AUDIO & PLAYBACK */}
      {tab === "audio" && (
        <div className="rounded-3xl p-5 vx-glass space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="flex items-center justify-between p-3.5 rounded-2xl bg-surface-3 border border-border-subtle cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-primary">Bit-Perfect Direct Bypass</div>
                <div className="text-[11px] text-muted">Skip all DSP stages for unmodified PCM</div>
              </div>
              <input
                type="checkbox"
                checked={dsp.bit_perfect}
                onChange={(e) => updateDsp({ bit_perfect: e.target.checked })}
              />
            </label>

            <label className="flex items-center justify-between p-3.5 rounded-2xl bg-surface-3 border border-border-subtle cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-primary">WASAPI Exclusive Mode</div>
                <div className="text-[11px] text-muted">Bypass Windows Audio Engine mixer to DAC</div>
              </div>
              <input
                type="checkbox"
                checked={dsp.output_mode === "wasapi_exclusive"}
                onChange={(e) =>
                  updateDsp({
                    output_mode: e.target.checked ? "wasapi_exclusive" : "wasapi_shared",
                  })
                }
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-muted">Default Crossfade Duration (0s = Pure Gapless)</span>
              <span className="font-mono-tech text-primary">{dsp.crossfade_secs.toFixed(1)}s</span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              step={0.5}
              value={dsp.crossfade_secs}
              onChange={(e) => updateDsp({ crossfade_secs: parseFloat(e.target.value) })}
              className="w-full vx-slider"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted">ReplayGain Normalization</label>
            <select
              value={dsp.replay_gain_mode}
              onChange={(e) => updateDsp({ replay_gain_mode: e.target.value as ReplayGainMode })}
              className="w-full max-w-xs px-3 py-2 rounded-xl text-xs vx-input"
            >
              <option value="off">Off (Native Master Level)</option>
              <option value="track">Track Gain</option>
              <option value="album">Album Gain (Audiophile)</option>
            </select>
          </div>
        </div>
      )}

      {/* TAB 3: STREAMING & CACHE */}
      {tab === "streaming" && (
        <div className="space-y-4">
          <div className="rounded-3xl p-5 vx-glass space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-primary">
                Streaming Audio Quality & Data Usage
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {AUDIO_QUALITY_TIERS.map((tier) => {
                  const active = bridgeConfig.stream_quality === tier.id;
                  return (
                    <button
                      key={tier.id}
                      onClick={() => updateBridgeConfig({ stream_quality: tier.id })}
                      className={`p-3 rounded-2xl text-left border transition cursor-pointer space-y-1 ${
                        active
                          ? "bg-[var(--vx-accent)]/18 border-[var(--vx-accent-2)] text-primary"
                          : "bg-surface-3 border-border-subtle text-muted hover:text-primary"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-primary">{tier.label}</span>
                        <span className="text-[10px] font-mono-tech text-info">
                          {tier.dataUsage}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono-tech text-accent-2">
                        {tier.bitrateLabel}
                      </div>
                      <div className="text-[10px] text-muted leading-snug">
                        {tier.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted">
                  Browser Cookies for yt-dlp (Anti-429 / Verification)
                </label>
                <select
                  value={bridgeConfig.cookies_browser ?? ""}
                  onChange={(e) => updateBridgeConfig({ cookies_browser: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl text-xs vx-input"
                >
                  <option value="">Disabled (Default)</option>
                  <option value="edge">Microsoft Edge</option>
                  <option value="chrome">Google Chrome</option>
                  <option value="firefox">Mozilla Firefox</option>
                  <option value="brave">Brave Browser</option>
                </select>
              </div>
            </div>

            <label className="flex items-center justify-between p-3 rounded-2xl bg-surface-3 border border-border-subtle cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-primary">
                  Optional Extra Lyrics Providers (NetEase Cloud Music)
                </div>
                <div className="text-[11px] text-muted">
                  OFF by default — enable to also search NetEase synced & translated lyrics alongside Local, Embedded, LRCLIB & YT Music
                </div>
              </div>
              <input
                type="checkbox"
                checked={!!appSettings.extraLyricsProviders}
                onChange={(e) => updateAppSettings({ extraLyricsProviders: e.target.checked })}
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border-subtle">
              <div className="text-xs text-muted">
                yt-dlp: <span className="text-primary font-semibold">{toolStatus?.ytdlp_ready ? "Ready" : "Missing"}</span> • FFmpeg:{" "}
                <span className="text-primary font-semibold">{toolStatus?.ffmpeg_ready ? "Ready" : "Missing"}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleVerifyYtdlp}
                  disabled={updatingYtdlp}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-surface-3 vx-hover text-primary border border-border-subtle cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${updatingYtdlp ? "animate-spin" : ""}`} />
                  Verify / Update yt-dlp
                </button>
                <button
                  onClick={() => clearAppCache()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold vx-badge-danger cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Clear Lyrics Cache
                </button>
              </div>
            </div>
          </div>

          {/* 1-Click Official YouTube Music Login (Gmail & Password — No Google Cloud Setup) */}
          <div className="rounded-3xl p-5 vx-glass space-y-4 border border-[var(--vx-accent)]/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-primary flex items-center gap-2">
                  <Radio className="w-4 h-4 text-accent-2" />
                  1-Click YouTube Music Login (Gmail & Password)
                </h3>
                <p className="text-xs text-muted mt-0.5">
                  Login langsung lewat jendela resmi Google tanpa perlu Google Cloud Client ID. Otomatis menyinkronkan{" "}
                  <strong className="text-primary">Home Personal, Histori Dengar, Liked Songs & Playlist YT Music</strong> (sesi disimpan 100% lokal di PC Anda).
                </p>
              </div>
              {ytmStatus?.connected && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold vx-badge-success">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Connected
                </span>
              )}
            </div>

            {ytmStatus?.connected ? (
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-surface-3 border border-border-subtle">
                <div className="text-xs text-muted space-y-0.5">
                  <div className="text-primary font-semibold">{ytmStatus.account_name}</div>
                  <div>
                    {ytmStatus.last_sync_at > 0
                      ? `Synced: ${ytmStatus.synced_history} history • ${ytmStatus.synced_likes} liked songs • ${ytmStatus.synced_playlists} playlists`
                      : "Connected — click Sync Now to import your library"}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleSyncYtmNow}
                    disabled={ytmBusy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                    style={{
                      background:
                        "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
                    }}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${ytmBusy ? "animate-spin" : ""}`} />
                    {ytmBusy ? "Syncing..." : "Sync History, Likes & Playlists"}
                  </button>
                  <button
                    onClick={handleDisconnectYtm}
                    disabled={ytmBusy}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold vx-badge-danger cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Logout
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={handleOpenYtmLogin}
                    disabled={ytmBusy}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                    style={{
                      background:
                        "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
                    }}
                  >
                    <Cloud className="w-4 h-4" />
                    1. Open YouTube Music Sign-In
                  </button>

                  {ytmLoginOpen && (
                    <button
                      onClick={handleCompleteYtmLogin}
                      disabled={ytmBusy}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold vx-badge-success cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {ytmBusy ? "Connecting & Syncing..." : "2. Confirm Sign-In & Sync Now"}
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border-subtle">
                  <span className="text-[11px] text-muted">
                    Atau impor instan dari browser (sudah login di browser):
                  </span>
                  {(["edge", "chrome", "firefox", "brave"] as const).map((b) => (
                    <button
                      key={b}
                      onClick={() => handleImportYtmFromBrowser(b)}
                      disabled={ytmBusy}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-semibold uppercase bg-surface-3 vx-hover text-primary border border-border-subtle cursor-pointer disabled:opacity-50"
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Advanced: Official Google OAuth 2.0 (YouTube Data API v3) Sync Card */}
          <details className="rounded-3xl p-5 vx-glass space-y-4">
            <summary className="cursor-pointer text-xs font-semibold text-muted hover:text-primary select-none">
              Advanced: Official Google Cloud OAuth 2.0 (YouTube Data API v3)
            </summary>
            <div className="pt-3 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-primary flex items-center gap-2">
                  <Cloud className="w-4 h-4 text-info" />
                  Google Account Sync (Official YouTube Data API v3 OAuth)
                </h3>
                <p className="text-xs text-muted mt-0.5">
                  Sync your official YouTube / YT Music Playlists & Liked Songs locally into Voxtrona. Tokens stay 100% on your PC.
                </p>
              </div>
              {gStatus?.connected && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold vx-badge-success">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Connected ({gStatus.email || gStatus.name})
                </span>
              )}
            </div>

            {gStatus?.connected ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-surface-3 border border-border-subtle">
                  <div className="text-xs text-muted space-y-0.5">
                    <div className="text-primary font-semibold">
                      {gStatus.name} {gStatus.email ? `(${gStatus.email})` : ""}
                    </div>
                    <div>
                      Last sync:{" "}
                      {gStatus.last_sync_at > 0
                        ? `${gStatus.synced_playlists} playlists • ${gStatus.synced_likes} liked songs`
                        : "Not synced yet"}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleGoogleSync}
                      disabled={gBusy}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                      style={{
                        background:
                          "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
                      }}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${gBusy ? "animate-spin" : ""}`} />
                      {gBusy ? "Syncing..." : "Sync Playlists & Liked Songs"}
                    </button>
                    <button
                      onClick={handleGoogleDisconnect}
                      disabled={gBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold vx-badge-danger cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Disconnect
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-muted">
                      Google Cloud OAuth Client ID (Desktop App)
                    </label>
                    <input
                      type="text"
                      value={gClientId}
                      onChange={(e) => setGClientId(e.target.value)}
                      placeholder="1234567890-xxxxx.apps.googleusercontent.com"
                      className="w-full px-3 py-2 rounded-xl text-xs vx-input"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-muted">
                      Client Secret (Required by Google Desktop OAuth)
                    </label>
                    <input
                      type="password"
                      value={gClientSecret}
                      onChange={(e) => setGClientSecret(e.target.value)}
                      placeholder="GOCSPX-..."
                      className="w-full px-3 py-2 rounded-xl text-xs vx-input"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-subtle max-w-xl">
                    Setup: Google Cloud Console → Enable <strong>YouTube Data API v3</strong> → Credentials → Create <strong>OAuth Client ID (Desktop app)</strong>. Click Connect to sign in via your browser.
                  </p>
                  <button
                    onClick={handleGoogleConnect}
                    disabled={gBusy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50 shrink-0"
                    style={{
                      background:
                        "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
                    }}
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    {gBusy ? "Waiting for Browser Sign-In..." : "Connect Google Account"}
                  </button>
                </div>
              </div>
            )}
            </div>
          </details>
        </div>
      )}

      {/* TAB 4: SYSTEM, SHORTCUTS & ABOUT */}
      {tab === "system" && (
        <div className="space-y-4">
          <div className="rounded-3xl p-5 vx-glass space-y-3">
            <div className="flex items-center justify-between p-3 rounded-2xl bg-surface-3 border border-border-subtle">
              <div>
                <div className="text-xs font-semibold text-primary">Interface Language</div>
                <div className="text-[11px] text-muted">Preferred language for menus & hints</div>
              </div>
              <select
                value={appSettings.language}
                onChange={(e) =>
                  updateAppSettings({ language: e.target.value as "en" | "id" })
                }
                className="px-3 py-1.5 rounded-xl text-xs vx-input"
              >
                <option value="en">English</option>
                <option value="id">Bahasa Indonesia</option>
              </select>
            </div>

            <label className="flex items-center justify-between p-3 rounded-2xl bg-surface-3 border border-border-subtle cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-primary">Minimize to System Tray on Close</div>
                <div className="text-[11px] text-muted">
                  Keep music playing in background when clicking window close (use Tray → Quit to exit)
                </div>
              </div>
              <input
                type="checkbox"
                checked={appSettings.closeToTray}
                onChange={(e) => updateAppSettings({ closeToTray: e.target.checked })}
              />
            </label>
          </div>

          {/* Keyboard Shortcuts Table */}
          <div className="rounded-3xl p-5 vx-glass space-y-3">
            <h2 className="text-sm font-bold text-primary flex items-center gap-2">
              <Keyboard className="w-4 h-4 text-info" /> Keyboard Shortcuts
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SHORTCUTS.map(([keys, desc]) => (
                <div
                  key={keys}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-surface-3 border border-border-subtle text-xs"
                >
                  <span className="text-muted">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded-md font-mono-tech text-[10px] font-bold bg-surface-2 text-primary border border-border-strong shrink-0 ml-2">
                    {keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>

          {/* About */}
          <div className="rounded-3xl p-5 vx-glass flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl vx-badge-accent flex items-center justify-center">
                <Info className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-primary">Voxtrona Music Desktop v2.2</div>
                <div className="text-xs text-muted">
                  Tauri v2 • 64-Bit Rust Native DSP • Symphonia Lossless • FFmpeg libsoxr • WASAPI Exclusive
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
