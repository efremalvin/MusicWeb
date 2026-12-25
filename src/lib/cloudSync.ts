import { api, artworkToUrl, isTauriEnv } from "./api";
import { useVoxtronaStore } from "../store/useVoxtronaStore";
import { DspConfig, RadioStation, YtTrack } from "../types";

const STORAGE_KEY = "vx_cloud_sync_v1";

export interface CloudSyncConfig {
  relayUrl: string;
  desktopName: string;
  roomId: string;
  desktopToken: string;
  enabled: boolean;
  allowRemoteControl: boolean;
  syncLyrics: boolean;
  autoSyncLibrary: boolean;
}

export interface PairedDevice {
  device_id: string;
  name: string;
  platform: string;
  paired_at: number;
  last_seen: number;
  online: boolean;
}

export interface PairingSession {
  room_id: string;
  pair_code: string;
  expires_at: number;
  qr_payload: string;
}

export interface CloudSyncState {
  config: CloudSyncConfig;
  wsStatus: "disconnected" | "connecting" | "connected" | "error";
  lastError: string | null;
  devices: PairedDevice[];
  pairing: PairingSession | null;
  lastSyncedAt: number | null;
  syncing: boolean;
}

const DEFAULT_CONFIG: CloudSyncConfig = {
  relayUrl: "http://localhost:8787",
  desktopName: "Voxtrona Studio PC",
  roomId: "",
  desktopToken: "",
  enabled: false,
  allowRemoteControl: true,
  syncLyrics: true,
  autoSyncLibrary: true,
};

function loadConfig(): CloudSyncConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    return { ...DEFAULT_CONFIG, ...(JSON.parse(raw) as Partial<CloudSyncConfig>) };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function saveConfig(cfg: CloudSyncConfig) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage errors
  }
}

export function normalizeRelayUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function toWsUrl(httpUrl: string): string {
  return httpUrl.replace(/^http:/i, "ws:").replace(/^https:/i, "wss:");
}

type Listener = (state: CloudSyncState) => void;

class VoxtronaCloudSyncService {
  private state: CloudSyncState = {
    config: loadConfig(),
    wsStatus: "disconnected",
    lastError: null,
    devices: [],
    pairing: null,
    lastSyncedAt: null,
    syncing: false,
  };

  private listeners = new Set<Listener>();
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private stateBroadcastTimer: number | null = null;
  private lastBroadcastKey = "";
  private storeUnsub: (() => void) | null = null;
  private started = false;

  public getState(): CloudSyncState {
    return this.state;
  }

  public subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(patch: Partial<CloudSyncState>) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn(this.state);
  }

  public startIfConfigured() {
    if (this.started) return;
    this.started = true;
    const { enabled, relayUrl, roomId, desktopToken } = this.state.config;
    if (enabled && relayUrl && roomId && desktopToken) {
      this.connect();
    }
  }

  public updateConfig(patch: Partial<CloudSyncConfig>) {
    const next: CloudSyncConfig = {
      ...this.state.config,
      ...patch,
    };
    if (patch.relayUrl !== undefined) {
      next.relayUrl = normalizeRelayUrl(patch.relayUrl);
    }
    saveConfig(next);
    this.emit({ config: next });
  }

  public async testRelayHealth(rawUrl?: string): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
    const base = normalizeRelayUrl(rawUrl ?? this.state.config.relayUrl);
    if (!base) return { ok: false, latencyMs: 0, error: "Relay URL is empty" };
    const t0 = performance.now();
    try {
      const resp = await fetch(`${base}/health`, { signal: AbortSignal.timeout(6000) });
      const latencyMs = Math.round(performance.now() - t0);
      if (!resp.ok) return { ok: false, latencyMs, error: `HTTP ${resp.status}` };
      const json = (await resp.json()) as { ok?: boolean };
      return { ok: Boolean(json.ok), latencyMs };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Math.round(performance.now() - t0),
        error: err instanceof Error ? err.message : "Network error",
      };
    }
  }

  public async createPairingSession(): Promise<PairingSession> {
    const base = normalizeRelayUrl(this.state.config.relayUrl);
    if (!base) throw new Error("Please enter a Cloud Relay URL first");

    const resp = await fetch(`${base}/api/pair/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        room_id: this.state.config.roomId || undefined,
        desktop_token: this.state.config.desktopToken || undefined,
        desktop_name: this.state.config.desktopName || "Voxtrona Studio PC",
      }),
    });

    if (!resp.ok) {
      const txt = await resp.text().catch(() => "");
      throw new Error(`Relay error (${resp.status}): ${txt || "Failed to create QR session"}`);
    }

    const data = (await resp.json()) as {
      room_id: string;
      desktop_token: string;
      desktop_name: string;
      pair_code: string;
      expires_at: number;
    };

    this.updateConfig({
      relayUrl: base,
      roomId: data.room_id,
      desktopToken: data.desktop_token,
      desktopName: data.desktop_name,
      enabled: true,
    });

    const params = new URLSearchParams({
      url: base,
      room: data.room_id,
      code: data.pair_code,
      name: data.desktop_name,
    });

    const session: PairingSession = {
      room_id: data.room_id,
      pair_code: data.pair_code,
      expires_at: data.expires_at,
      qr_payload: `voxtrona://pair?${params.toString()}`,
    };

    this.emit({ pairing: session, lastError: null });
    this.connect();
    return session;
  }

  public connect() {
    const { relayUrl, roomId, desktopToken } = this.state.config;
    if (!relayUrl || !roomId || !desktopToken) return;

    this.disconnect(false);
    this.emit({ wsStatus: "connecting", lastError: null });

    const wsUrl = `${toWsUrl(relayUrl)}/ws?room=${encodeURIComponent(roomId)}&token=${encodeURIComponent(desktopToken)}&role=desktop`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectAttempt = 0;
      this.emit({ wsStatus: "connected", lastError: null });
      this.startStoreWatchers();
      this.refreshDevices().catch(() => {});
      this.broadcastDesktopState(true);
      if (this.state.config.autoSyncLibrary) {
        this.syncLibraryNow().catch(() => {});
      }
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as {
          type?: string;
          cmd?: Record<string, unknown>;
          from_device_name?: string;
          online_mobile_ids?: string[];
          source_role?: string;
        };

        if (msg.type === "device_paired") {
          useVoxtronaStore.getState().showToast("Mobile device paired via QR!");
          this.emit({ pairing: null });
          this.refreshDevices().catch(() => {});
          this.broadcastDesktopState(true);
          if (this.state.config.autoSyncLibrary) {
            this.syncLibraryNow().catch(() => {});
          }
          return;
        }

        if (msg.type === "presence") {
          const onlineSet = new Set(msg.online_mobile_ids || []);
          this.emit({
            devices: this.state.devices.map((d) => ({
              ...d,
              online: onlineSet.has(d.device_id),
            })),
          });
          if (onlineSet.size > 0) {
            this.broadcastDesktopState(true);
          }
          return;
        }

        if (msg.type === "sync_updated" && msg.source_role === "mobile") {
          this.pullMobileLibraryChanges().catch(() => {});
          return;
        }

        if (msg.type === "remote_cmd" && msg.cmd) {
          this.handleRemoteCommand(msg.cmd, msg.from_device_name || "Mobile").catch(() => {});
        }
      } catch {
        // ignore malformed packets
      }
    };

    ws.onerror = () => {
      this.emit({ wsStatus: "error", lastError: "WebSocket connection failed" });
    };

    ws.onclose = () => {
      this.ws = null;
      this.stopStoreWatchers();
      if (this.state.config.enabled) {
        this.emit({ wsStatus: "disconnected" });
        const delay = Math.min(15000, 1500 * Math.pow(1.6, this.reconnectAttempt++));
        this.reconnectTimer = window.setTimeout(() => this.connect(), delay);
      } else {
        this.emit({ wsStatus: "disconnected" });
      }
    };
  }

  public disconnect(disableAuto = true) {
    if (disableAuto) {
      this.updateConfig({ enabled: false });
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopStoreWatchers();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.emit({ wsStatus: "disconnected" });
  }

  public async refreshDevices() {
    const { relayUrl, roomId, desktopToken } = this.state.config;
    if (!relayUrl || !roomId || !desktopToken) return;
    const resp = await fetch(`${relayUrl}/api/devices`, {
      headers: {
        "x-voxtrona-room": roomId,
        Authorization: `Bearer ${desktopToken}`,
      },
    });
    if (!resp.ok) return;
    const data = (await resp.json()) as { devices?: PairedDevice[] };
    this.emit({ devices: data.devices || [] });
  }

  public async revokeDevice(deviceId: string) {
    const { relayUrl, roomId, desktopToken } = this.state.config;
    if (!relayUrl || !roomId || !desktopToken) return;
    const resp = await fetch(`${relayUrl}/api/devices/${encodeURIComponent(deviceId)}`, {
      method: "DELETE",
      headers: {
        "x-voxtrona-room": roomId,
        Authorization: `Bearer ${desktopToken}`,
      },
    });
    if (resp.ok) {
      this.emit({
        devices: this.state.devices.filter((d) => d.device_id !== deviceId),
      });
      useVoxtronaStore.getState().showToast("Mobile device unpaired");
    }
  }

  private startStoreWatchers() {
    this.stopStoreWatchers();
    this.storeUnsub = useVoxtronaStore.subscribe(() => {
      this.broadcastDesktopState(false);
    });
    // Periodic position sync while playing (every 1.2s)
    this.stateBroadcastTimer = window.setInterval(() => {
      const st = useVoxtronaStore.getState();
      if (st.playback.is_playing) {
        this.broadcastDesktopState(true);
      }
    }, 1200);
  }

  private stopStoreWatchers() {
    if (this.storeUnsub) {
      this.storeUnsub();
      this.storeUnsub = null;
    }
    if (this.stateBroadcastTimer !== null) {
      window.clearInterval(this.stateBroadcastTimer);
      this.stateBroadcastTimer = null;
    }
  }

  public broadcastDesktopState(force = false) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const st = useVoxtronaStore.getState();
    const title =
      st.currentYtTrack?.title ||
      st.currentTrack?.title ||
      st.currentRadio?.name ||
      "Nothing Playing";
    const artist =
      st.currentYtTrack?.artist ||
      st.currentTrack?.artist ||
      st.currentRadio?.genre ||
      "Voxtrona Desktop";
    const album =
      st.currentYtTrack?.album ||
      st.currentTrack?.album ||
      st.currentRadio?.quality_badge ||
      "";
    const artwork =
      st.currentYtTrack?.thumbnail_url ||
      (st.currentTrack?.artwork_path?.startsWith("http") ? st.currentTrack.artwork_path : null) ||
      null;

    const isFavorite = st.currentYtTrack
      ? Boolean(st.ytFavoriteIds[st.currentYtTrack.video_id])
      : Boolean(st.currentTrack?.is_favorite);

    const key = [
      title,
      artist,
      st.playback.is_playing,
      Math.round(st.playback.volume * 100),
      st.playback.muted,
      st.queueIndex,
      st.queue.length,
      st.shuffle,
      st.repeatMode,
      isFavorite,
      st.lyrics?.id || "",
    ].join("|");

    if (!force && key === this.lastBroadcastKey) return;
    this.lastBroadcastKey = key;

    const payload = {
      updated_at: Date.now(),
      is_playing: st.playback.is_playing,
      position_secs: st.playback.position_secs,
      duration_secs: st.playback.duration_secs || st.currentYtTrack?.duration_secs || st.currentTrack?.duration_secs || 0,
      volume: st.playback.volume,
      muted: st.playback.muted,
      shuffle: st.shuffle,
      repeat_mode: st.repeatMode,
      is_favorite: isFavorite,
      track: {
        kind: st.currentYtTrack ? "yt" : st.currentRadio ? "radio" : st.currentTrack ? "local" : "idle",
        id: st.currentYtTrack?.video_id || st.currentTrack?.id || st.currentRadio?.id || null,
        title,
        artist,
        album,
        artwork_url: artwork,
      },
      spec: st.playback.spec,
      queue_index: st.queueIndex,
      queue: st.queue.slice(0, 60).map((q) => ({
        kind: q.kind,
        id: q.id,
        title: q.title,
        artist: q.artist,
        album: q.album,
        duration_secs: q.duration_secs,
        artwork_url: q.artwork_url?.startsWith("http") ? q.artwork_url : null,
      })),
      lyrics: this.state.config.syncLyrics && st.lyrics
        ? {
            synced: st.lyrics.synced,
            source: st.lyrics.source,
            offset_ms: st.lyricOffsetMs,
            lines: st.lyrics.lines.slice(0, 250).map((l) => ({
              time_secs: l.time_secs,
              end_secs: l.end_secs,
              text: l.text,
            })),
            plain_text: st.lyrics.plain_text,
          }
        : null,
    };

    try {
      this.ws.send(JSON.stringify({ type: "desktop_state", payload }));
    } catch {
      // ignore send errors
    }
  }

  private async handleRemoteCommand(cmd: Record<string, unknown>, fromName: string) {
    if (!this.state.config.allowRemoteControl) return;
    const st = useVoxtronaStore.getState();
    const action = String(cmd.action || "");

    switch (action) {
      case "toggle":
        await st.togglePlayPause();
        break;
      case "play":
        if (!st.playback.is_playing) await st.togglePlayPause();
        break;
      case "pause":
        if (st.playback.is_playing) await st.togglePlayPause();
        break;
      case "next":
        await st.nextTrack();
        break;
      case "prev":
        await st.prevTrack();
        break;
      case "seek":
        if (typeof cmd.secs === "number") await st.seek(cmd.secs);
        break;
      case "volume":
        if (typeof cmd.volume === "number") await st.setVolume(Math.max(0, Math.min(1, cmd.volume)));
        break;
      case "mute":
        await st.toggleMute();
        break;
      case "shuffle":
        st.toggleShuffle();
        break;
      case "repeat":
        st.cycleRepeat();
        break;
      case "play_queue_index":
        if (typeof cmd.index === "number") await st.playQueueIndex(cmd.index);
        break;
      case "play_yt_now": {
        const track = cmd.track as YtTrack | undefined;
        if (track?.video_id) {
          st.showToast(`Playing "${track.title}" from ${fromName}`);
          await st.playYtTrack(track, [track], true);
        }
        break;
      }
      case "enqueue_yt": {
        const track = cmd.track as YtTrack | undefined;
        if (track?.video_id) {
          st.addYtToQueue(track);
          st.showToast(`Queued "${track.title}" from ${fromName}`);
        }
        break;
      }
      case "play_next_yt": {
        const track = cmd.track as YtTrack | undefined;
        if (track?.video_id) {
          st.playNextYt(track);
          st.showToast(`Playing next: "${track.title}" (${fromName})`);
        }
        break;
      }
      case "play_radio": {
        const station = cmd.station as RadioStation | undefined;
        if (station?.stream_url) {
          st.showToast(`Radio "${station.name}" from ${fromName}`);
          await st.playRadioStation(station);
        }
        break;
      }
      case "apply_dsp_preset": {
        const config = cmd.config as Partial<DspConfig> | undefined;
        const name = String(cmd.name || "DSP Preset");
        if (config) {
          await st.updateDsp(config);
          st.showToast(`Applied DSP "${name}" from ${fromName}`);
        }
        break;
      }
      case "toggle_favorite_current": {
        if (st.currentYtTrack) {
          await st.toggleYtFavorite(st.currentYtTrack);
        } else if (st.currentTrack) {
          await st.toggleFavorite(st.currentTrack.id);
        }
        break;
      }
      case "request_sync": {
        await this.syncLibraryNow();
        break;
      }
    }

    setTimeout(() => this.broadcastDesktopState(true), 250);
  }

  public async syncLibraryNow() {
    const { relayUrl, roomId, desktopToken } = this.state.config;
    if (!relayUrl || !roomId || !desktopToken) return;

    this.emit({ syncing: true });
    try {
      const st = useVoxtronaStore.getState();

      const mapTrack = (t: typeof st.favoriteTracks[number]) => {
        const isYt = t.path.startsWith("ytmusic://");
        const videoId = isYt ? t.path.replace("ytmusic://", "") : undefined;
        const art = t.artwork_path?.startsWith("http")
          ? t.artwork_path
          : videoId
            ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
            : artworkToUrl(t.artwork_path);
        return {
          id: t.id,
          video_id: videoId,
          title: t.title,
          artist: t.artist,
          album: t.album,
          duration_secs: t.duration_secs,
          artwork_url: art?.startsWith("http") ? art : null,
          codec: t.codec,
          is_lossless: t.is_lossless,
          is_hires: t.is_hires,
          added_at: t.added_at,
          played_at: t.last_played_at ?? undefined,
        };
      };

      const playlistsWithTracks = await Promise.all(
        st.playlists.slice(0, 50).map(async (pl) => {
          let tracks: ReturnType<typeof mapTrack>[] = [];
          if (isTauriEnv()) {
            try {
              const rows = await api.getPlaylistTracks(pl.id);
              tracks = rows.slice(0, 150).map(mapTrack);
            } catch {
              // ignore
            }
          }
          return {
            id: pl.id,
            name: pl.name,
            description: pl.description,
            created_at: pl.created_at,
            updated_at: Date.now(),
            tracks,
          };
        })
      );

      const snapshot = {
        updated_at: Date.now(),
        favorites: st.favoriteTracks.slice(0, 500).map(mapTrack),
        playlists: playlistsWithTracks,
        history: st.recentlyPlayed.slice(0, 100).map(mapTrack),
        dsp_presets: st.customPresets.map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          config: p.config as unknown as Record<string, unknown>,
        })),
        custom_radio: st.customRadioStations,
      };

      const resp = await fetch(`${relayUrl}/api/sync`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-voxtrona-room": roomId,
          Authorization: `Bearer ${desktopToken}`,
        },
        body: JSON.stringify({ mode: "merge", snapshot }),
      });

      if (resp.ok) {
        this.emit({ lastSyncedAt: Date.now(), syncing: false });
      } else {
        this.emit({ syncing: false, lastError: `Sync failed (${resp.status})` });
      }
    } catch (err) {
      this.emit({
        syncing: false,
        lastError: err instanceof Error ? err.message : "Sync failed",
      });
    }
  }

  private async pullMobileLibraryChanges() {
    const { relayUrl, roomId, desktopToken } = this.state.config;
    if (!relayUrl || !roomId || !desktopToken) return;
    const resp = await fetch(`${relayUrl}/api/sync`, {
      headers: {
        "x-voxtrona-room": roomId,
        Authorization: `Bearer ${desktopToken}`,
      },
    });
    if (!resp.ok) return;
    const data = (await resp.json()) as {
      snapshot?: {
        favorites?: Array<{
          video_id?: string;
          title: string;
          artist: string;
          album: string;
          duration_secs: number;
          artwork_url?: string | null;
        }>;
      };
    };

    // Merge any new YT favorites added on Mobile into Desktop SQLite
    const st = useVoxtronaStore.getState();
    const favs = data.snapshot?.favorites || [];
    for (const f of favs) {
      if (f.video_id && !st.ytFavoriteIds[f.video_id]) {
        await st.toggleYtFavorite({
          video_id: f.video_id,
          title: f.title,
          artist: f.artist,
          album: f.album || "YouTube Music",
          duration_secs: f.duration_secs || 0,
          duration_text: "",
          thumbnail_url: f.artwork_url || `https://i.ytimg.com/vi/${f.video_id}/hqdefault.jpg`,
          is_explicit: false,
        });
      }
    }
    this.emit({ lastSyncedAt: Date.now() });
  }
}

export const cloudSync = new VoxtronaCloudSyncService();
