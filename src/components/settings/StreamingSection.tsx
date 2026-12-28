import React from "react";
import { Radio, RefreshCw, Trash2, CheckCircle2, LogOut, Cloud } from "lucide-react";
import { useHarmonicStore } from "../../store/useHarmonicStore";
import { AUDIO_QUALITY_TIERS } from "../../lib/audioQuality";

export interface YtmStatus {
  connected: boolean;
  account_name: string;
  connected_at: number;
  last_sync_at: number;
  synced_history: number;
  synced_likes: number;
  synced_playlists: number;
}

export interface GoogleOAuthStatus {
  connected: boolean;
  client_id: string;
  has_client_secret: boolean;
  email: string;
  name: string;
  picture: string;
  last_sync_at: number;
  synced_playlists: number;
  synced_likes: number;
}

interface StreamingSectionProps {
  updatingYtdlp: boolean;
  onVerifyYtdlp: () => void;
  ytmLoginOpen: boolean;
  ytmBusy: boolean;
  ytmStatus: YtmStatus | null;
  onOpenYtmLogin: () => void;
  onCompleteYtmLogin: () => void;
  onSyncYtmNow: () => void;
  onDisconnectYtm: () => void;
  onImportYtmFromBrowser: (browser: string) => void;
  gClientId: string;
  gClientSecret: string;
  gBusy: boolean;
  gStatus: GoogleOAuthStatus | null;
  onChangeGClientId: (val: string) => void;
  onChangeGClientSecret: (val: string) => void;
  onGoogleConnect: () => void;
  onGoogleClearSecret: () => void;
  onGoogleSync: () => void;
  onGoogleDisconnect: () => void;
}

export const StreamingSection: React.FC<StreamingSectionProps> = ({
  updatingYtdlp,
  onVerifyYtdlp,
  ytmLoginOpen,
  ytmBusy,
  ytmStatus,
  onOpenYtmLogin,
  onCompleteYtmLogin,
  onSyncYtmNow,
  onDisconnectYtm,
  onImportYtmFromBrowser,
  gClientId,
  gClientSecret,
  gBusy,
  gStatus,
  onChangeGClientId,
  onChangeGClientSecret,
  onGoogleConnect,
  onGoogleClearSecret,
  onGoogleSync,
  onGoogleDisconnect,
}) => {
  const {
    appSettings,
    updateAppSettings,
    bridgeConfig,
    updateBridgeConfig,
    toolStatus,
    clearAppCache,
  } = useHarmonicStore();

  return (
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
                    <span className="text-xs font-mono-tech text-info">
                      {tier.dataUsage}
                    </span>
                  </div>
                  <div className="text-xs font-mono-tech text-accent-2">
                    {tier.bitrateLabel}
                  </div>
                  <div className="text-xs text-muted leading-snug">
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
            <div className="text-xs text-muted">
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
              onClick={onVerifyYtdlp}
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
              Sign in directly through Google&apos;s window without a Google Cloud Client ID. Automatically syncs{" "}
              <strong className="text-primary">Personalized Home, Listening History, Liked Songs & YT Music Playlists</strong>.
            </p>
            <p className="text-xs text-subtle mt-1">
              Privacy: Session cookies are stored locally in your OS Keyring only — never sent to any Harmonic server.
            </p>
          </div>
          {ytmStatus?.connected && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold vx-badge-success">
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
                onClick={onSyncYtmNow}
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
                onClick={onDisconnectYtm}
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
                onClick={onOpenYtmLogin}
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
                  onClick={onCompleteYtmLogin}
                  disabled={ytmBusy}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold vx-badge-success cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {ytmBusy ? "Connecting & Syncing..." : "2. Confirm Sign-In & Sync Now"}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border-subtle">
              <span className="text-xs text-muted">
                Or import an existing session from your browser:
              </span>
              {(["edge", "chrome", "firefox", "brave"] as const).map((b) => (
                <button
                  key={b}
                  onClick={() => onImportYtmFromBrowser(b)}
                  disabled={ytmBusy}
                  className="px-2.5 py-1 rounded-lg text-xs font-semibold uppercase bg-surface-3 vx-hover text-primary border border-border-subtle cursor-pointer disabled:opacity-50"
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
                Sync your official YouTube / YT Music Playlists & Liked Songs locally into Harmonic. Tokens stay 100% on your PC.
              </p>
            </div>
            {gStatus?.connected && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold vx-badge-success">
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
                    onClick={onGoogleSync}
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
                    onClick={onGoogleDisconnect}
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
                  <label className="text-xs font-semibold text-muted">
                    Google Cloud OAuth Client ID (Desktop App)
                  </label>
                  <input
                    type="text"
                    value={gClientId}
                    onChange={(e) => onChangeGClientId(e.target.value)}
                    placeholder="1234567890-xxxxx.apps.googleusercontent.com"
                    className="w-full px-3 py-2 rounded-xl text-xs vx-input"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-muted">
                      Client Secret (Stored in OS Keyring • Optional with PKCE)
                    </label>
                    {gStatus?.has_client_secret && (
                      <span className="text-xs font-semibold text-success">
                        Saved in Keyring
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={gClientSecret}
                      onChange={(e) => onChangeGClientSecret(e.target.value)}
                      placeholder={
                        gStatus?.has_client_secret
                          ? "Saved in OS Keyring (leave blank to reuse)"
                          : "GOCSPX-... (optional if PKCE enabled)"
                      }
                      autoComplete="new-password"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl text-xs vx-input"
                    />
                    {gStatus?.has_client_secret && (
                      <button
                        type="button"
                        onClick={onGoogleClearSecret}
                        disabled={gBusy}
                        className="px-3 py-2 rounded-xl text-xs font-semibold vx-badge-danger shrink-0 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-subtle max-w-xl">
                  Setup: Google Cloud Console → Enable <strong>YouTube Data API v3</strong> → Credentials → Create <strong>OAuth Client ID (Desktop app)</strong>. Click Connect to sign in via your browser.
                </p>
                <button
                  onClick={onGoogleConnect}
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
  );
};
