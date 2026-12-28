import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  Smartphone,
  QrCode,
  Cloud,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Wifi,
  WifiOff,
  Trash2,
  Copy,
  ShieldCheck,
  Sliders,
  Radio,
} from "lucide-react";
import { cloudSync, CloudSyncState } from "../lib/cloudSync";
import { useHarmonicStore } from "../store/useHarmonicStore";

export const MobileSyncPage: React.FC = () => {
  const { showToast } = useHarmonicStore();
  const [syncState, setSyncState] = useState<CloudSyncState>(() => cloudSync.getState());
  const [relayInput, setRelayInput] = useState(syncState.config.relayUrl);
  const [desktopNameInput, setDesktopNameInput] = useState(syncState.config.desktopName);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [healthResult, setHealthResult] = useState<{ ok: boolean; latencyMs: number; error?: string } | null>(null);
  const [creatingQr, setCreatingQr] = useState(false);
  const [countdownSecs, setCountdownSecs] = useState(0);

  useEffect(() => {
    return cloudSync.subscribe((next) => {
      setSyncState(next);
    });
  }, []);

  // Render QR code SVG/PNG when pairing session changes
  useEffect(() => {
    const payload = syncState.pairing?.qr_payload;
    if (!payload) {
      setQrDataUrl(null);
      setCountdownSecs(0);
      return;
    }

    QRCode.toDataURL(payload, {
      width: 260,
      margin: 2,
      color: { dark: "#090b10", light: "#ffffff" },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(null));

    const updateTimer = () => {
      const rem = Math.max(0, Math.floor(((syncState.pairing?.expires_at || 0) - Date.now()) / 1000));
      setCountdownSecs(rem);
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(id);
  }, [syncState.pairing]);

  const handleSaveServer = () => {
    cloudSync.updateConfig({
      relayUrl: relayInput,
      desktopName: desktopNameInput.trim() || "Harmonic Studio PC",
    });
    showToast("Cloud Relay settings saved");
  };

  const handleTestHealth = async () => {
    setTesting(true);
    const res = await cloudSync.testRelayHealth(relayInput);
    setHealthResult(res);
    setTesting(false);
    if (res.ok) {
      showToast(`Cloud Relay reachable (${res.latencyMs} ms)`);
    } else {
      showToast(`Relay unreachable: ${res.error || "Check URL"}`);
    }
  };

  const handleGenerateQr = async () => {
    setCreatingQr(true);
    try {
      cloudSync.updateConfig({
        relayUrl: relayInput,
        desktopName: desktopNameInput.trim() || "Harmonic Studio PC",
      });
      await cloudSync.createPairingSession();
      showToast("QR Code ready — scan with Harmonic Mobile!");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to generate QR");
    } finally {
      setCreatingQr(false);
    }
  };

  const handleCopyCode = () => {
    if (!syncState.pairing?.pair_code) return;
    navigator.clipboard?.writeText(syncState.pairing.pair_code);
    showToast("Pairing code copied");
  };

  const statusBadge = () => {
    switch (syncState.wsStatus) {
      case "connected":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            <Wifi className="w-3.5 h-3.5" /> Connected to Internet Cloud
          </span>
        );
      case "connecting":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Connecting...
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-surface-3 text-muted border border-border-subtle">
            <WifiOff className="w-3.5 h-3.5" /> Disconnected
          </span>
        );
    }
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6 pb-24">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center shadow-lg"
            style={{
              background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
            }}
          >
            <Smartphone className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-display font-bold text-2xl text-primary tracking-tight">
              Mobile Sync & Internet Cloud
            </h1>
            <p className="text-xs text-muted">
              Pair Harmonic Mobile via QR Code over separate internet networks (4G/5G ↔ Wi-Fi)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {statusBadge()}
          {syncState.wsStatus === "connected" ? (
            <button
              onClick={() => cloudSync.disconnect(true)}
              className="px-3 py-1.5 rounded-xl text-xs font-medium bg-surface-3 hover:bg-surface-hover text-muted hover:text-primary transition cursor-pointer"
            >
              Disconnect
            </button>
          ) : syncState.config.roomId ? (
            <button
              onClick={() => {
                cloudSync.updateConfig({ enabled: true });
                cloudSync.connect();
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--vx-accent)] text-white hover:opacity-90 transition cursor-pointer"
            >
              Reconnect
            </button>
          ) : null}
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Cloud Relay Config + QR Pairing */}
        <div className="lg:col-span-7 space-y-5">
          {/* Cloud Relay Configuration */}
          <div className="rounded-2xl p-5 vx-glass border border-border-subtle space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-[var(--vx-accent)]" />
                <h2 className="font-semibold text-sm text-primary">Lightweight Cloud Relay Server</h2>
              </div>
              {healthResult && (
                <span
                  className={`inline-flex items-center gap-1 text-xs font-medium ${
                    healthResult.ok ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  {healthResult.ok ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" /> Online ({healthResult.latencyMs}ms)
                    </>
                  ) : (
                    <>
                      <XCircle className="w-3.5 h-3.5" /> {healthResult.error || "Offline"}
                    </>
                  )}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted">Relay Server URL (HTTPS)</label>
                <input
                  type="url"
                  value={relayInput}
                  onChange={(e) => setRelayInput(e.target.value)}
                  placeholder="https://harmonic-relay.onrender.com"
                  className="w-full px-3 py-2 rounded-xl bg-surface-2 border border-border-subtle text-xs text-primary focus:outline-none focus:border-[var(--vx-accent)]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted">Desktop Name</label>
                <input
                  type="text"
                  value={desktopNameInput}
                  onChange={(e) => setDesktopNameInput(e.target.value)}
                  placeholder="Harmonic Studio PC"
                  className="w-full px-3 py-2 rounded-xl bg-surface-2 border border-border-subtle text-xs text-primary focus:outline-none focus:border-[var(--vx-accent)]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleTestHealth}
                disabled={testing}
                className="px-3.5 py-2 rounded-xl text-xs font-medium bg-surface-3 hover:bg-surface-hover text-primary transition cursor-pointer disabled:opacity-50"
              >
                {testing ? "Testing..." : "Test Connection"}
              </button>
              <button
                onClick={handleSaveServer}
                className="px-3.5 py-2 rounded-xl text-xs font-medium bg-surface-3 hover:bg-surface-hover text-primary transition cursor-pointer"
              >
                Save Settings
              </button>
              <button
                onClick={handleGenerateQr}
                disabled={creatingQr}
                className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white shadow-lg transition cursor-pointer disabled:opacity-50"
                style={{
                  background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
                }}
              >
                <QrCode className="w-4 h-4" />
                {creatingQr ? "Generating..." : "Generate Pairing QR"}
              </button>
            </div>
          </div>

          {/* QR Code Pairing Card */}
          <div className="rounded-2xl p-6 vx-glass border border-border-subtle flex flex-col sm:flex-row items-center gap-6">
            <div className="w-[220px] h-[220px] shrink-0 rounded-2xl bg-white p-3 flex items-center justify-center shadow-xl">
              {qrDataUrl && countdownSecs > 0 ? (
                <img src={qrDataUrl} alt="Harmonic Mobile Pairing QR Code" className="w-full h-full object-contain" />
              ) : (
                <div className="text-center space-y-2 text-slate-500 px-3">
                  <QrCode className="w-12 h-12 mx-auto opacity-30" />
                  <p className="text-xs font-medium">
                    Click &ldquo;Generate Pairing QR&rdquo; to link your phone
                  </p>
                </div>
              )}
            </div>

            <div className="flex-1 space-y-3 text-center sm:text-left">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--vx-accent-2)]">
                <ShieldCheck className="w-4 h-4" /> Encrypted Token Pairing
              </div>
              <h3 className="font-display font-bold text-lg text-primary">
                Scan with Harmonic Mobile
              </h3>
              <p className="text-xs text-muted leading-relaxed">
                Open <strong>Harmonic Mobile</strong> on your Android phone, tap{" "}
                <strong>Scan QR Code</strong>, and point your camera here. Works over separate
                internet connections (mobile data ↔ desktop Wi-Fi).
              </p>

              {syncState.pairing && countdownSecs > 0 && (
                <div className="pt-2 space-y-2">
                  <div className="flex items-center justify-center sm:justify-start gap-2">
                    <span className="text-xs text-muted">Manual Code:</span>
                    <code className="px-2.5 py-1 rounded-lg bg-surface-3 font-mono text-sm font-bold tracking-widest text-primary">
                      {syncState.pairing.pair_code}
                    </code>
                    <button
                      onClick={handleCopyCode}
                      aria-label="Copy pairing code"
                      title="Copy code"
                      className="p-1.5 rounded-lg bg-surface-3 hover:bg-surface-hover text-muted hover:text-primary cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-amber-400 font-medium">
                    Expires in {formatTimer(countdownSecs)} • Room: {syncState.pairing.room_id}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Paired Devices & Sync Controls */}
        <div className="lg:col-span-5 space-y-5">
          {/* Connected Mobile Devices */}
          <div className="rounded-2xl p-5 vx-glass border border-border-subtle space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-sm text-primary flex items-center gap-2">
                <Radio className="w-4 h-4 text-[var(--vx-accent-2)]" />
                Paired Mobile Devices ({syncState.devices.length})
              </h2>
              <button
                onClick={() => cloudSync.refreshDevices()}
                aria-label="Refresh paired devices"
                className="p-1.5 rounded-lg hover:bg-surface-3 text-muted hover:text-primary transition cursor-pointer"
                title="Refresh devices"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            {syncState.devices.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted border border-dashed border-border-subtle rounded-xl">
                No mobile devices paired yet. Generate a QR code and scan it from Harmonic Mobile.
              </div>
            ) : (
              <div className="space-y-2">
                {syncState.devices.map((dev) => (
                  <div
                    key={dev.device_id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-surface-2 border border-border-subtle"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            dev.online ? "bg-emerald-400 shadow-[0_0_8px_#34d399]" : "bg-zinc-500"
                          }`}
                        />
                        <span className="text-xs font-semibold text-primary truncate">{dev.name}</span>
                      </div>
                      <p className="text-xs text-muted mt-0.5">
                        {dev.platform} • {dev.online ? "Online now" : `Last seen ${new Date(dev.last_seen).toLocaleTimeString()}`}
                      </p>
                    </div>
                    <button
                      onClick={() => cloudSync.revokeDevice(dev.device_id)}
                      aria-label={`Unpair ${dev.name}`}
                      title="Unpair device"
                      className="p-1.5 rounded-lg text-muted hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sync Preferences & Manual Sync */}
          <div className="rounded-2xl p-5 vx-glass border border-border-subtle space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-sm text-primary flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[var(--vx-accent)]" />
                Sync Features
              </h2>
              <button
                onClick={() => cloudSync.syncLibraryNow()}
                disabled={syncState.syncing || !syncState.config.roomId}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-surface-3 hover:bg-surface-hover text-primary transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncState.syncing ? "animate-spin" : ""}`} />
                {syncState.syncing ? "Syncing..." : "Sync Library Now"}
              </button>
            </div>

            <div className="space-y-2.5">
              {[
                {
                  key: "allowRemoteControl" as const,
                  label: "Remote Playback & Queue Control",
                  desc: "Allow phone to play/pause, seek, change DSP presets & queue tracks",
                },
                {
                  key: "syncLyrics" as const,
                  label: "Live Synced Lyrics",
                  desc: "Stream real-time synced lyrics to mobile while playing",
                },
                {
                  key: "autoSyncLibrary" as const,
                  label: "Cloud Library Sync",
                  desc: "Sync Favorites, Playlists, Play History & DSP Presets",
                },
              ].map((item) => {
                const checked = syncState.config[item.key];
                return (
                  <label
                    key={item.key}
                    className="flex items-start justify-between gap-3 p-2.5 rounded-xl bg-surface-2/60 cursor-pointer"
                  >
                    <div>
                      <div className="text-xs font-medium text-primary">{item.label}</div>
                      <div className="text-xs text-muted">{item.desc}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => cloudSync.updateConfig({ [item.key]: e.target.checked })}
                      className="mt-1 accent-[var(--vx-accent)] w-4 h-4 cursor-pointer"
                    />
                  </label>
                );
              })}
            </div>

            {syncState.lastSyncedAt && (
              <p className="text-xs text-muted">
                Last cloud sync: {new Date(syncState.lastSyncedAt).toLocaleString()}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
