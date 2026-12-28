import React, { useEffect, useState } from "react";
import { Settings, Palette, Sliders, Radio, Keyboard } from "lucide-react";
import { useHarmonicStore } from "../store/useHarmonicStore";
import { api, isTauriEnv } from "../lib/api";
import { AppearanceSection } from "../components/settings/AppearanceSection";
import { AudioSection } from "../components/settings/AudioSection";
import {
  StreamingSection,
  YtmStatus,
  GoogleOAuthStatus,
} from "../components/settings/StreamingSection";
import { SystemSection } from "../components/settings/SystemSection";

type SettingsTab = "appearance" | "audio" | "streaming" | "system";

export const SettingsPage: React.FC = () => {
  const { refreshToolStatus, refreshLibrary, loadYtHome, showToast } = useHarmonicStore();

  const [tab, setTab] = useState<SettingsTab>("appearance");
  const [updatingYtdlp, setUpdatingYtdlp] = useState(false);

  const [ytmLoginOpen, setYtmLoginOpen] = useState(false);
  const [ytmBusy, setYtmBusy] = useState(false);
  const [ytmStatus, setYtmStatus] = useState<YtmStatus | null>(null);

  const [gClientId, setGClientId] = useState("");
  const [gClientSecret, setGClientSecret] = useState("");
  const [gBusy, setGBusy] = useState(false);
  const [gStatus, setGStatus] = useState<GoogleOAuthStatus | null>(null);

  useEffect(() => {
    if (!isTauriEnv()) return;
    api.ytmAuthGetStatus().then(setYtmStatus).catch(() => {});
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
      setYtmStatus(await api.ytmAuthGetStatus());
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
      setYtmStatus(await api.ytmAuthGetStatus());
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
    setYtmStatus(await api.ytmAuthGetStatus());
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
      setYtmStatus(await api.ytmAuthGetStatus());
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
      showToast("Google OAuth runs in the native Harmonic desktop app.");
      return;
    }
    if (!gClientId.trim()) {
      showToast("Enter your Google Cloud OAuth Desktop Client ID first.");
      return;
    }
    setGBusy(true);
    try {
      const st = await api.googleOauthConnect(gClientId.trim(), gClientSecret.trim());
      setGClientSecret("");
      setGStatus(st);
      showToast(`Connected Google Account: ${st.email || st.name}`);
    } catch (e) {
      showToast(String(e));
    } finally {
      setGBusy(false);
    }
  };

  const handleGoogleClearSecret = async () => {
    if (!isTauriEnv()) return;
    try {
      const st = await api.googleOauthClearSecret();
      setGClientSecret("");
      setGStatus(st);
      showToast("Cleared saved Google Client Secret from OS keyring");
    } catch (e) {
      showToast(String(e));
    }
  };

  const handleGoogleSync = async () => {
    if (!isTauriEnv()) return;
    setGBusy(true);
    try {
      const sum = await api.googleOauthSync();
      setGStatus(await api.googleOauthGetStatus());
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
    setGStatus(await api.googleOauthGetStatus());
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

      {tab === "appearance" && <AppearanceSection />}
      {tab === "audio" && <AudioSection />}
      {tab === "streaming" && (
        <StreamingSection
          updatingYtdlp={updatingYtdlp}
          onVerifyYtdlp={handleVerifyYtdlp}
          ytmLoginOpen={ytmLoginOpen}
          ytmBusy={ytmBusy}
          ytmStatus={ytmStatus}
          onOpenYtmLogin={handleOpenYtmLogin}
          onCompleteYtmLogin={handleCompleteYtmLogin}
          onSyncYtmNow={handleSyncYtmNow}
          onDisconnectYtm={handleDisconnectYtm}
          onImportYtmFromBrowser={handleImportYtmFromBrowser}
          gClientId={gClientId}
          gClientSecret={gClientSecret}
          gBusy={gBusy}
          gStatus={gStatus}
          onChangeGClientId={setGClientId}
          onChangeGClientSecret={setGClientSecret}
          onGoogleConnect={handleGoogleConnect}
          onGoogleClearSecret={handleGoogleClearSecret}
          onGoogleSync={handleGoogleSync}
          onGoogleDisconnect={handleGoogleDisconnect}
        />
      )}
      {tab === "system" && <SystemSection />}
    </div>
  );
};
