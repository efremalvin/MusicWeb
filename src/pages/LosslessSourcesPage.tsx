import React, { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  Server,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  FolderOpen,
  Save,
  Sparkles,
  RefreshCw,
} from "lucide-react";
import { useHarmonicStore } from "../store/useHarmonicStore";
import { api, isTauriEnv } from "../lib/api";
import { LosslessStreamQuality } from "../types";

export const LosslessSourcesPage: React.FC = () => {
  const { bridgeConfig, toolStatus, updateBridgeConfig, refreshToolStatus, showToast } =
    useHarmonicStore();

  const [form, setForm] = useState(bridgeConfig);
  const [bootstrapping, setBootstrapping] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setForm(bridgeConfig);
  }, [bridgeConfig]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (form.enabled) {
      if (form.provider_type === "subsonic" && !form.base_url.trim()) {
        setFormError("Enter a Navidrome / Subsonic server URL before enabling the bridge.");
        return;
      }
      if (form.provider_type === "custom_json" && !form.custom_endpoint_template.trim()) {
        setFormError("Enter a Custom JSON endpoint URL template before enabling the bridge.");
        return;
      }
    }
    try {
      await updateBridgeConfig(form);
      setForm((f) => ({ ...f, password: "" }));
    } catch (err) {
      setFormError(`Could not save configuration: ${String(err)}`);
    }
  };

  const handleClearPassword = async () => {
    if (!isTauriEnv()) {
      setForm((f) => ({ ...f, password: "", has_password: false }));
      return;
    }
    try {
      const sanitized = await api.clearLosslessBridgePassword();
      useHarmonicStore.setState({ bridgeConfig: sanitized });
      setForm(sanitized);
      showToast("Cleared saved bridge password from OS keyring");
    } catch (err) {
      showToast(`Failed clearing password: ${String(err)}`);
    }
  };

  const handlePickDownloadDir = async () => {
    if (!isTauriEnv()) return;
    const dir = await open({ directory: true, multiple: false });
    if (typeof dir === "string" && dir) {
      setForm((f) => ({ ...f, download_dir: dir }));
    }
  };

  const handleBootstrapYtdlp = async () => {
    if (!isTauriEnv()) return;
    setBootstrapping(true);
    try {
      await api.bootstrapYtdlp();
      await refreshToolStatus();
      showToast("yt-dlp streaming engine verified and ready!");
    } catch (e) {
      showToast(`Bootstrap error: ${String(e)}`);
    } finally {
      setBootstrapping(false);
    }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl text-primary flex items-center gap-2.5">
          <Server className="w-6 h-6 text-warn" />
          Lossless FLAC Sources & Streaming Bridge
        </h1>
        <p className="text-xs text-muted mt-1">
          Configure Harmonic's 3-Tier Audiophile Resolver: Local FLAC Vault → Connected Lossless Bridge (Navidrome/Subsonic/Custom API) → YouTube Music SoXR 24-bit/96kHz FLAC Pipeline.
        </p>
      </div>

      {/* 3-Tier Architecture Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <div className="rounded-2xl p-4 vx-glass border border-success/30 space-y-1.5">
          <div className="text-xs font-mono-tech font-bold text-success">TIER 1 • AUTOMATIC</div>
          <div className="text-sm font-bold text-primary">Local Lossless Vault Match</div>
          <p className="text-xs text-muted">
            Matches YT Music tracks against your local FLAC/WAV/ALAC library & Offline FLAC downloads for zero-latency bit-perfect playback.
          </p>
        </div>
        <div className="rounded-2xl p-4 vx-glass border border-warn/30 space-y-1.5">
          <div className="text-xs font-mono-tech font-bold text-warn">TIER 2 • OPTIONAL BYOS</div>
          <div className="text-sm font-bold text-primary">Lossless FLAC Provider Bridge</div>
          <p className="text-xs text-muted">
            Connect Navidrome / Subsonic or any compatible JSON Lossless Bridge to automatically upgrade YT Music tracks to native 16/24-bit FLAC streams.
          </p>
        </div>
        <div className="rounded-2xl p-4 vx-glass border border-info/30 space-y-1.5">
          <div className="text-xs font-mono-tech font-bold text-info">TIER 3 • LOSSY → PCM</div>
          <div className="text-sm font-bold text-primary">YT Music SoXR PCM Upsampler</div>
          <p className="text-xs text-muted">
            Streams YT Music Opus/AAC (~138–160 kbps, lossy) through 33-bit libsoxr PCM upsampling for clean 64-bit DSP headroom (honestly labeled as upsampled).
          </p>
        </div>
      </div>

      {/* Streaming Engine Diagnostics */}
      <div className="rounded-3xl p-5 vx-glass flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2 text-xs">
            {toolStatus?.ytdlp_ready ? (
              <CheckCircle2 className="w-4 h-4 text-success" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-warn" />
            )}
            <span className="text-primary font-medium">
              yt-dlp Extractor: {toolStatus?.ytdlp_ready ? "Ready" : "Not Installed"}
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            {toolStatus?.ffmpeg_ready ? (
              <CheckCircle2 className="w-4 h-4 text-success" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-danger" />
            )}
            <span className="text-primary font-medium">
              FFmpeg Pipeline: {toolStatus?.ffmpeg_ready ? "Ready" : "Missing"}{" "}
              {toolStatus?.ffmpeg_soxr ? "(libsoxr 33-bit Enabled)" : ""}
            </span>
          </div>
        </div>
        <button
          onClick={handleBootstrapYtdlp}
          disabled={bootstrapping}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-surface-3 hover:bg-surface-3 text-primary cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${bootstrapping ? "animate-spin" : ""}`} />
          Verify / Update yt-dlp
        </button>
      </div>

      {/* Main Configuration Form */}
      <form onSubmit={handleSave} className="space-y-5">
        {formError && (
          <div
            role="alert"
            className="rounded-2xl px-4 py-3 border border-danger/40 bg-danger/10 text-xs text-danger flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
        {/* Stream Quality & Offline FLAC Folder */}
        <div className="rounded-3xl p-6 vx-glass space-y-5">
          <h2 className="font-display font-bold text-base text-primary flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--vx-accent-2)]" />
            YouTube Music Stream Upsampling & Offline Export
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(
              [
                [
                  "flac24_96",
                  "PCM 24-Bit / 96 kHz (SoXR Upsampled)",
                  "33-bit linear-phase libsoxr resampling from Opus/AAC for clean 64-bit DSP headroom",
                ],
                [
                  "flac24_48",
                  "PCM 24-Bit / 48 kHz (Studio Clock)",
                  "Matches YT Music native 48 kHz Opus clock in 24-bit precision",
                ],
                [
                  "direct_native",
                  "Native Lossy Direct",
                  "Zero upsampling — raw Opus/AAC decoded straight into 64-bit DSP / WASAPI",
                ],
              ] as [LosslessStreamQuality, string, string][]
            ).map(([q, title, desc]) => (
              <button
                type="button"
                key={q}
                onClick={() => setForm((f) => ({ ...f, stream_quality: q }))}
                className={`p-4 rounded-2xl text-left border transition cursor-pointer ${
                  form.stream_quality === q
                    ? "bg-[var(--vx-accent)]/15 border-[var(--vx-accent-2)] text-primary"
                    : "bg-surface-3 border-border-subtle text-muted vx-hover"
                }`}
              >
                <div className="text-xs font-bold">{title}</div>
                <div className="text-xs text-muted mt-1">{desc}</div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted">
                Offline FLAC Export Folder
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={form.download_dir}
                  onChange={(e) => setForm((f) => ({ ...f, download_dir: e.target.value }))}
                  placeholder="C:\Users\...\Music\Harmonic FLAC"
                  className="flex-1 px-3.5 py-2.5 rounded-xl text-xs font-mono-tech vx-input text-primary focus:outline-none focus:border-[var(--vx-accent)]"
                />
                <button
                  type="button"
                  onClick={handlePickDownloadDir}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium bg-surface-3 hover:bg-surface-3 text-primary cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4" /> Browse
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted">
                Browser Cookies for yt-dlp (Optional Anti Rate-Limit / 429)
              </label>
              <select
                value={form.cookies_browser ?? ""}
                onChange={(e) => setForm((f) => ({ ...f, cookies_browser: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl text-xs vx-input text-primary focus:outline-none focus:border-[var(--vx-accent)]"
              >
                <option value="">Disabled (Default — Anonymous InnerTube)</option>
                <option value="edge">Microsoft Edge</option>
                <option value="chrome">Google Chrome</option>
                <option value="firefox">Mozilla Firefox</option>
                <option value="brave">Brave Browser</option>
              </select>
            </div>
          </div>
        </div>

        {/* Tier 2 Lossless Provider Bridge */}
        <div className="rounded-3xl p-6 vx-glass space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display font-bold text-base text-primary flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-success" />
                Tier 2: Connect True Lossless FLAC Bridge (BYOS)
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Automatically upgrade YT Music playback to native FLAC from your Navidrome/Subsonic library or Custom Lossless API
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-primary whitespace-nowrap shrink-0 cursor-pointer">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))}
              />
              Enable Bridge
            </label>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-surface-3 border border-border-strong">
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, provider_type: "subsonic" }))}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                form.provider_type === "subsonic"
                  ? "bg-surface-3 text-primary"
                  : "text-muted hover:text-primary"
              }`}
            >
              Navidrome / Subsonic Server
            </button>
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, provider_type: "custom_json" }))}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                form.provider_type === "custom_json"
                  ? "bg-surface-3 text-primary"
                  : "text-muted hover:text-primary"
              }`}
            >
              Custom JSON Lossless Bridge
            </button>
          </div>

          {form.provider_type === "subsonic" ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="url"
                value={form.base_url}
                onChange={(e) => setForm((f) => ({ ...f, base_url: e.target.value }))}
                placeholder="https://music.myserver.com"
                className="px-3.5 py-2.5 rounded-xl text-xs vx-input text-primary"
              />
              <input
                type="text"
                value={form.username}
                onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                placeholder="Username"
                className="px-3.5 py-2.5 rounded-xl text-xs vx-input text-primary"
              />
              <div className="space-y-1.5">
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                    placeholder={
                      form.has_password
                        ? "Saved in OS Keyring (type to replace)"
                        : "Password / API Token"
                    }
                    autoComplete="new-password"
                    className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl text-xs vx-input text-primary"
                  />
                  {form.has_password && (
                    <button
                      type="button"
                      onClick={handleClearPassword}
                      className="px-3 py-2 rounded-xl text-xs font-semibold vx-badge-danger shrink-0 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                {form.has_password && !form.password && (
                  <div className="text-xs text-success flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    Saved securely in OS Keyring
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <input
                type="text"
                value={form.custom_endpoint_template}
                onChange={(e) =>
                  setForm((f) => ({ ...f, custom_endpoint_template: e.target.value }))
                }
                placeholder="https://your-lossless-bridge.local/resolve?title={title}&artist={artist}"
                className="w-full px-3.5 py-2.5 rounded-xl text-xs font-mono-tech vx-input text-primary"
              />
              <p className="text-xs text-subtle">
                Expects JSON response containing <code>flac_url</code> or <code>stream_url</code> (and optional <code>sample_rate</code>, <code>bit_depth</code>).
              </p>
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-2xl text-xs font-bold text-white shadow-xl cursor-pointer"
            style={{
              background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
            }}
          >
            <Save className="w-4 h-4" /> Save Lossless Configuration
          </button>
        </div>
      </form>
    </div>
  );
};
