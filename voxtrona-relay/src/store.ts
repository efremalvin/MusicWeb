import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  CloudLibrarySnapshot,
  PairCodeRecord,
  PairedDeviceRecord,
  PersistedRelayData,
  RoomRecord,
  SyncPlaylistItem,
  SyncTrackItem,
} from "./types.js";

const PAIR_CODE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const PAIR_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}

function randomRoomId(): string {
  return "vx_" + crypto.randomBytes(6).toString("hex");
}

function randomPairCode(length = 6): string {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += PAIR_ALPHABET[bytes[i] % PAIR_ALPHABET.length];
  }
  return out;
}

function emptySnapshot(): CloudLibrarySnapshot {
  return {
    updated_at: 0,
    favorites: [],
    playlists: [],
    history: [],
    dsp_presets: [],
    custom_radio: [],
  };
}

export class RelayStore {
  private data: PersistedRelayData = { rooms: {} };
  private pairCodes = new Map<string, PairCodeRecord>();
  private persistPath: string | null;
  private saveTimer: NodeJS.Timeout | null = null;

  constructor(persistPath?: string | null) {
    this.persistPath = persistPath === undefined ? path.resolve("data/relay-store.json") : persistPath;
    this.load();
  }

  private load() {
    if (!this.persistPath) return;
    try {
      if (fs.existsSync(this.persistPath)) {
        const raw = fs.readFileSync(this.persistPath, "utf-8");
        const parsed = JSON.parse(raw) as PersistedRelayData;
        if (parsed && typeof parsed.rooms === "object") {
          this.data = parsed;
        }
      }
    } catch (err) {
      console.warn("[RelayStore] Failed to load existing store, starting fresh:", err);
    }
  }

  private scheduleSave() {
    if (!this.persistPath) return;
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flushNow();
    }, 300);
  }

  public flushNow() {
    if (!this.persistPath) return;
    try {
      const dir = path.dirname(this.persistPath);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.persistPath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), "utf-8");
      fs.renameSync(tmp, this.persistPath);
    } catch (err) {
      console.error("[RelayStore] Failed to persist store:", err);
    }
  }

  public createPairingSession(opts: {
    room_id?: string;
    desktop_token?: string;
    desktop_name?: string;
  }): {
    room_id: string;
    desktop_token: string;
    desktop_name: string;
    pair_code: string;
    expires_at: number;
  } {
    const now = Date.now();
    this.pruneExpiredPairCodes();

    let room: RoomRecord | undefined;
    if (opts.room_id && opts.desktop_token) {
      const existing = this.data.rooms[opts.room_id];
      if (existing && existing.desktop_token === opts.desktop_token) {
        room = existing;
        if (opts.desktop_name?.trim()) {
          room.desktop_name = opts.desktop_name.trim().slice(0, 64);
        }
        room.last_desktop_seen = now;
      }
    }

    if (!room) {
      const room_id = randomRoomId();
      room = {
        room_id,
        desktop_name: (opts.desktop_name?.trim() || "Voxtrona Desktop").slice(0, 64),
        desktop_token: randomToken(32),
        created_at: now,
        last_desktop_seen: now,
        devices: [],
        snapshot: emptySnapshot(),
      };
      this.data.rooms[room_id] = room;
    }

    // Remove any previous active pair codes for this room
    for (const [k, v] of this.pairCodes.entries()) {
      if (v.room_id === room.room_id) {
        this.pairCodes.delete(k);
      }
    }

    let code = randomPairCode(6);
    while (this.pairCodes.has(code)) {
      code = randomPairCode(6);
    }
    const expires_at = now + PAIR_CODE_TTL_MS;
    this.pairCodes.set(code, { code, room_id: room.room_id, expires_at });

    this.scheduleSave();

    return {
      room_id: room.room_id,
      desktop_token: room.desktop_token,
      desktop_name: room.desktop_name,
      pair_code: code,
      expires_at,
    };
  }

  public claimPairingCode(opts: {
    room_id?: string;
    pair_code: string;
    device_name?: string;
    platform?: string;
  }):
    | {
        ok: true;
        room_id: string;
        desktop_name: string;
        device: PairedDeviceRecord;
      }
    | { ok: false; error: string } {
    this.pruneExpiredPairCodes();
    const normalizedCode = opts.pair_code.trim().toUpperCase();
    const record = this.pairCodes.get(normalizedCode);
    if (!record) {
      return { ok: false, error: "Invalid or expired pairing code" };
    }
    if (opts.room_id && record.room_id !== opts.room_id) {
      return { ok: false, error: "Pairing code does not match room" };
    }
    const room = this.data.rooms[record.room_id];
    if (!room) {
      this.pairCodes.delete(normalizedCode);
      return { ok: false, error: "Room not found" };
    }

    // One-time use
    this.pairCodes.delete(normalizedCode);

    const now = Date.now();
    const device: PairedDeviceRecord = {
      device_id: "mob_" + crypto.randomBytes(6).toString("hex"),
      name: (opts.device_name?.trim() || "Voxtrona Mobile").slice(0, 64),
      platform: (opts.platform?.trim() || "android").slice(0, 32),
      token: randomToken(32),
      paired_at: now,
      last_seen: now,
    };

    room.devices.push(device);
    this.scheduleSave();

    return {
      ok: true,
      room_id: room.room_id,
      desktop_name: room.desktop_name,
      device,
    };
  }

  public authenticate(
    roomId: string,
    token: string,
    role?: "desktop" | "mobile"
  ): {
    valid: boolean;
    role?: "desktop" | "mobile";
    room?: RoomRecord;
    device?: PairedDeviceRecord;
  } {
    const room = this.data.rooms[roomId];
    if (!room || !token) return { valid: false };

    if ((!role || role === "desktop") && room.desktop_token === token) {
      room.last_desktop_seen = Date.now();
      return { valid: true, role: "desktop", room };
    }

    if (!role || role === "mobile") {
      const device = room.devices.find((d) => d.token === token);
      if (device) {
        device.last_seen = Date.now();
        return { valid: true, role: "mobile", room, device };
      }
    }

    return { valid: false };
  }

  public revokeDevice(roomId: string, deviceId: string): boolean {
    const room = this.data.rooms[roomId];
    if (!room) return false;
    const before = room.devices.length;
    room.devices = room.devices.filter((d) => d.device_id !== deviceId);
    if (room.devices.length !== before) {
      this.scheduleSave();
      return true;
    }
    return false;
  }

  public getRoom(roomId: string): RoomRecord | undefined {
    return this.data.rooms[roomId];
  }

  public getSnapshot(roomId: string): CloudLibrarySnapshot | null {
    return this.data.rooms[roomId]?.snapshot ?? null;
  }

  public mergeSnapshot(
    roomId: string,
    incoming: Partial<CloudLibrarySnapshot>,
    mode: "replace" | "merge" = "merge"
  ): CloudLibrarySnapshot | null {
    const room = this.data.rooms[roomId];
    if (!room) return null;

    const current = room.snapshot;
    const now = Date.now();

    if (mode === "replace") {
      room.snapshot = {
        updated_at: now,
        favorites: Array.isArray(incoming.favorites) ? incoming.favorites.slice(0, 1000) : current.favorites,
        playlists: Array.isArray(incoming.playlists) ? incoming.playlists.slice(0, 200) : current.playlists,
        history: Array.isArray(incoming.history) ? incoming.history.slice(0, 150) : current.history,
        dsp_presets: Array.isArray(incoming.dsp_presets) ? incoming.dsp_presets.slice(0, 100) : current.dsp_presets,
        custom_radio: Array.isArray(incoming.custom_radio) ? incoming.custom_radio.slice(0, 100) : current.custom_radio,
      };
      this.scheduleSave();
      return room.snapshot;
    }

    // Merge mode: combine by ID/key keeping newest entries
    const mergeTrackList = (base: SyncTrackItem[], next?: SyncTrackItem[], limit = 1000): SyncTrackItem[] => {
      if (!Array.isArray(next)) return base;
      const map = new Map<string, SyncTrackItem>();
      for (const t of base) {
        map.set(t.video_id || t.id, t);
      }
      for (const t of next) {
        map.set(t.video_id || t.id, t);
      }
      return Array.from(map.values())
        .sort((a, b) => (b.played_at || b.added_at || 0) - (a.played_at || a.added_at || 0))
        .slice(0, limit);
    };

    const mergePlaylists = (base: SyncPlaylistItem[], next?: SyncPlaylistItem[]): SyncPlaylistItem[] => {
      if (!Array.isArray(next)) return base;
      const map = new Map<string, SyncPlaylistItem>();
      for (const p of base) map.set(p.id, p);
      for (const p of next) {
        const existing = map.get(p.id);
        if (!existing || (p.updated_at || p.created_at) >= (existing.updated_at || existing.created_at)) {
          map.set(p.id, p);
        }
      }
      return Array.from(map.values()).slice(0, 200);
    };

    room.snapshot = {
      updated_at: now,
      favorites: incoming.favorites !== undefined ? incoming.favorites.slice(0, 1000) : current.favorites,
      playlists: mergePlaylists(current.playlists, incoming.playlists),
      history: mergeTrackList(current.history, incoming.history, 150),
      dsp_presets: Array.isArray(incoming.dsp_presets) ? incoming.dsp_presets.slice(0, 100) : current.dsp_presets,
      custom_radio: Array.isArray(incoming.custom_radio) ? incoming.custom_radio.slice(0, 100) : current.custom_radio,
    };

    this.scheduleSave();
    return room.snapshot;
  }

  private pruneExpiredPairCodes() {
    const now = Date.now();
    for (const [code, rec] of this.pairCodes.entries()) {
      if (rec.expires_at <= now) {
        this.pairCodes.delete(code);
      }
    }
  }
}
