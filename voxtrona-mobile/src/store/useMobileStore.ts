import { create } from "zustand";
import {
  CloudLibrarySnapshot,
  DesktopNowPlaying,
  PairingCredentials,
  RadioStation,
  SyncTrackItem,
  YtSearchTrack,
} from "../types";
import { mobilePlayer } from "../lib/mobilePlayer";

const CREDS_KEY = "vx_mobile_creds_v1";
const SNAPSHOT_KEY = "vx_mobile_snapshot_v1";

export const DEFAULT_RADIO_STATIONS: RadioStation[] = [
  {
    id: "radio-rp-main-flac",
    name: "Radio Paradise — Main Mix",
    genre: "Eclectic Rock / Indie / Audiophile",
    stream_url: "https://stream.radioparadise.com/flac",
    codec: "FLAC",
    quality_badge: "LOSSLESS FLAC 16/44.1",
    description: "Commercial-free lossless FLAC audiophile broadcast.",
  },
  {
    id: "radio-rp-mellow-flac",
    name: "Radio Paradise — Mellow Mix",
    genre: "Acoustic / Chill / Folk",
    stream_url: "https://stream.radioparadise.com/mellow-flac",
    codec: "FLAC",
    quality_badge: "LOSSLESS FLAC 16/44.1",
    description: "Warm acoustic and soulful sessions in pure lossless FLAC.",
  },
  {
    id: "radio-rp-rock-flac",
    name: "Radio Paradise — Rock Mix",
    genre: "Classic & Modern Rock",
    stream_url: "https://stream.radioparadise.com/rock-flac",
    codec: "FLAC",
    quality_badge: "LOSSLESS FLAC 16/44.1",
    description: "High-dynamic-range rock masters in FLAC.",
  },
  {
    id: "radio-motherearth-hires",
    name: "Mother Earth Radio — Studio Hi-Res",
    genre: "Audiophile / Vinyl / Jazz",
    stream_url: "https://motherearth.streamserver24.com/listen/motherearth/motherearth.flac",
    codec: "FLAC",
    quality_badge: "HI-RES FLAC 24/192",
    description: "German audiophile vinyl & master-tape FLAC stream.",
  },
];

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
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

export type MobileTab = "player" | "search" | "library" | "settings";
export type OutputTarget = "desktop" | "phone";

interface MobileStore {
  creds: PairingCredentials | null;
  activeTab: MobileTab;
  outputTarget: OutputTarget;
  wsStatus: "disconnected" | "connecting" | "connected" | "error";
  wsError: string | null;
  desktopOnline: boolean;
  desktopState: DesktopNowPlaying | null;
  snapshot: CloudLibrarySnapshot;
  searchResults: YtSearchTrack[];
  searchLoading: boolean;
  toast: string | null;

  setActiveTab: (tab: MobileTab) => void;
  setOutputTarget: (target: OutputTarget) => void;
  showToast: (msg: string) => void;

  pairWithPayload: (opts: {
    relayUrl: string;
    roomId?: string;
    pairCode: string;
    deviceName?: string;
  }) => Promise<void>;
  connectWs: () => void;
  disconnectWs: () => void;
  unpair: () => Promise<void>;

  sendRemoteCmd: (cmd: Record<string, unknown>) => void;
  pullLibrarySnapshot: () => Promise<void>;
  toggleMobileFavorite: (track: SyncTrackItem) => Promise<void>;
  searchYt: (query: string) => Promise<void>;
  playYtOnPhone: (track: YtSearchTrack) => Promise<void>;
  playRadioOnPhone: (station: RadioStation) => Promise<void>;
}

let activeWs: WebSocket | null = null;
let reconnectTimer: number | null = null;
let reconnectAttempts = 0;
let toastTimer: number | null = null;

const emptySnapshot: CloudLibrarySnapshot = {
  updated_at: 0,
  favorites: [],
  playlists: [],
  history: [],
  dsp_presets: [],
  custom_radio: [],
};

export const useMobileStore = create<MobileStore>((set, get) => ({
  creds: loadJson<PairingCredentials | null>(CREDS_KEY, null),
  activeTab: "player",
  outputTarget: "desktop",
  wsStatus: "disconnected",
  wsError: null,
  desktopOnline: false,
  desktopState: null,
  snapshot: { ...emptySnapshot, ...loadJson<Partial<CloudLibrarySnapshot>>(SNAPSHOT_KEY, emptySnapshot) },
  searchResults: [],
  searchLoading: false,
  toast: null,

  setActiveTab: (tab) => set({ activeTab: tab }),
  setOutputTarget: (target) => set({ outputTarget: target }),
  showToast: (msg) => {
    set({ toast: msg });
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => set({ toast: null }), 2600);
  },

  pairWithPayload: async ({ relayUrl, roomId, pairCode, deviceName }) => {
    const base = normalizeRelayUrl(relayUrl);
    if (!base) throw new Error("Cloud Relay URL is required");
    const resp = await fetch(`${base}/api/pair/claim`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        room_id: roomId || undefined,
        pair_code: pairCode.trim().toUpperCase(),
        device_name: deviceName?.trim() || "Android Phone",
        platform: "android",
      }),
    });

    const data = (await resp.json().catch(() => ({}))) as {
      error?: string;
      room_id?: string;
      desktop_name?: string;
      device_id?: string;
      device_token?: string;
    };

    if (!resp.ok || !data.room_id || !data.device_id || !data.device_token) {
      throw new Error(data.error || `Pairing failed (${resp.status})`);
    }

    const creds: PairingCredentials = {
      relayUrl: base,
      roomId: data.room_id,
      deviceId: data.device_id,
      deviceToken: data.device_token,
      desktopName: data.desktop_name || "Voxtrona Desktop",
      deviceName: deviceName?.trim() || "Android Phone",
    };

    saveJson(CREDS_KEY, creds);
    set({ creds, activeTab: "player", wsError: null });
    get().showToast(`Paired with ${creds.desktopName}!`);
    get().pullLibrarySnapshot().catch(() => {});
  },

  connectWs: () => {
    const { creds } = get();
    if (!creds) return;

    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (activeWs) {
      try {
        activeWs.close();
      } catch {
        // ignore
      }
      activeWs = null;
    }

    const wsBase = toWsUrl(creds.relayUrl);
    if (
      typeof window !== "undefined" &&
      window.location.protocol === "https:" &&
      wsBase.startsWith("ws://")
    ) {
      const msg = "Relay URL uses HTTP (ws://), which is blocked on HTTPS Vercel. Use an HTTPS Relay URL (e.g. Render or cloudflared tunnel).";
      set({ wsStatus: "error", wsError: msg, desktopOnline: false });
      get().showToast("Relay URL must be HTTPS on Vercel");
      return;
    }

    set({ wsStatus: "connecting", wsError: null });
    const url = `${wsBase}/ws?room=${encodeURIComponent(creds.roomId)}&token=${encodeURIComponent(creds.deviceToken)}&role=mobile`;

    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to open WebSocket connection";
      set({ wsStatus: "error", wsError: msg, desktopOnline: false });
      get().showToast(msg);
      return;
    }
    activeWs = ws;

    ws.onopen = () => {
      reconnectAttempts = 0;
      set({ wsStatus: "connected" });
      get().pullLibrarySnapshot().catch(() => {});
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as {
          type?: string;
          desktop_online?: boolean;
          payload?: DesktopNowPlaying;
        };

        if (msg.type === "hello" || msg.type === "presence") {
          set({ desktopOnline: Boolean(msg.desktop_online) });
          return;
        }
        if (msg.type === "desktop_state" && msg.payload) {
          set({ desktopState: msg.payload, desktopOnline: true });
          return;
        }
        if (msg.type === "sync_updated") {
          get().pullLibrarySnapshot().catch(() => {});
          return;
        }
      } catch {
        // ignore
      }
    };

    ws.onerror = () => {
      set({ wsStatus: "error" });
    };

    ws.onclose = (ev) => {
      activeWs = null;
      if (ev.code === 4001 || ev.code === 4003) {
        // Revoked by desktop
        window.localStorage.removeItem(CREDS_KEY);
        set({ creds: null, wsStatus: "disconnected", desktopOnline: false });
        get().showToast("Device was unpaired from Desktop");
        return;
      }
      set({ wsStatus: "disconnected", desktopOnline: false });
      if (get().creds) {
        const delay = Math.min(12000, 1200 * Math.pow(1.6, reconnectAttempts++));
        reconnectTimer = window.setTimeout(() => get().connectWs(), delay);
      }
    };
  },

  disconnectWs: () => {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (activeWs) {
      try {
        activeWs.close();
      } catch {
        // ignore
      }
      activeWs = null;
    }
    set({ wsStatus: "disconnected", desktopOnline: false });
  },

  unpair: async () => {
    const { creds } = get();
    if (creds) {
      fetch(`${creds.relayUrl}/api/devices/${encodeURIComponent(creds.deviceId)}`, {
        method: "DELETE",
        headers: {
          "x-voxtrona-room": creds.roomId,
          Authorization: `Bearer ${creds.deviceToken}`,
        },
      }).catch(() => {});
    }
    get().disconnectWs();
    window.localStorage.removeItem(CREDS_KEY);
    set({ creds: null, desktopState: null });
    get().showToast("Unpaired successfully");
  },

  sendRemoteCmd: (cmd) => {
    if (!activeWs || activeWs.readyState !== WebSocket.OPEN) {
      get().showToast("Not connected to Cloud Relay");
      return;
    }
    activeWs.send(JSON.stringify({ type: "remote_cmd", cmd }));
  },

  pullLibrarySnapshot: async () => {
    const { creds } = get();
    if (!creds) return;
    const resp = await fetch(`${creds.relayUrl}/api/sync`, {
      headers: {
        "x-voxtrona-room": creds.roomId,
        Authorization: `Bearer ${creds.deviceToken}`,
      },
    });
    if (!resp.ok) return;
    const data = (await resp.json()) as { snapshot?: CloudLibrarySnapshot };
    if (data.snapshot) {
      saveJson(SNAPSHOT_KEY, data.snapshot);
      set({ snapshot: data.snapshot });
    }
  },

  toggleMobileFavorite: async (track) => {
    const { creds, snapshot } = get();
    const key = track.video_id || track.id;
    const exists = snapshot.favorites.some((f) => (f.video_id || f.id) === key);
    const nextFavs = exists
      ? snapshot.favorites.filter((f) => (f.video_id || f.id) !== key)
      : [{ ...track, added_at: Date.now() }, ...snapshot.favorites];

    const nextSnapshot: CloudLibrarySnapshot = {
      ...snapshot,
      updated_at: Date.now(),
      favorites: nextFavs,
    };
    saveJson(SNAPSHOT_KEY, nextSnapshot);
    set({ snapshot: nextSnapshot });
    get().showToast(exists ? "Removed from Favorites" : "Added to Favorites & synced");

    if (creds) {
      await fetch(`${creds.relayUrl}/api/sync`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-voxtrona-room": creds.roomId,
          Authorization: `Bearer ${creds.deviceToken}`,
        },
        body: JSON.stringify({ mode: "merge", snapshot: { favorites: nextFavs } }),
      }).catch(() => {});
    }
  },

  searchYt: async (query) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    const { creds } = get();
    if (!creds) {
      get().showToast("Pair with Cloud Relay first to search YouTube Music");
      return;
    }
    set({ searchLoading: true });
    try {
      const resp = await fetch(`${creds.relayUrl}/api/yt/search?q=${encodeURIComponent(trimmed)}`);
      if (!resp.ok) throw new Error(`Search failed (${resp.status})`);
      const data = (await resp.json()) as { items?: YtSearchTrack[] };
      set({ searchResults: data.items || [], searchLoading: false });
    } catch (err) {
      set({ searchLoading: false });
      get().showToast(err instanceof Error ? err.message : "Search failed");
    }
  },

  playYtOnPhone: async (track) => {
    const { creds } = get();
    if (!creds) return;
    set({ outputTarget: "phone", activeTab: "player" });
    await mobilePlayer.playTrack({
      kind: "yt",
      id: track.video_id,
      title: track.title,
      artist: track.artist,
      album: track.album,
      artwork_url: track.thumbnail_url,
      stream_url: `${creds.relayUrl}/api/yt/stream?videoId=${encodeURIComponent(track.video_id)}`,
      badge: "YT MUSIC • PHONE",
    });
  },

  playRadioOnPhone: async (station) => {
    set({ outputTarget: "phone", activeTab: "player" });
    await mobilePlayer.playTrack({
      kind: "radio",
      id: station.id,
      title: station.name,
      artist: station.genre,
      album: station.quality_badge,
      artwork_url: null,
      stream_url: station.stream_url,
      badge: station.quality_badge,
    });
  },
}));
