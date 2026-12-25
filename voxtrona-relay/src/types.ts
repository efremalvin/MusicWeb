export interface PairedDeviceRecord {
  device_id: string;
  name: string;
  platform: string;
  token: string;
  paired_at: number;
  last_seen: number;
}

export interface PairCodeRecord {
  code: string;
  room_id: string;
  expires_at: number;
}

export interface SyncTrackItem {
  id: string;
  video_id?: string;
  title: string;
  artist: string;
  album: string;
  duration_secs: number;
  artwork_url?: string | null;
  codec?: string;
  is_lossless?: boolean;
  is_hires?: boolean;
  added_at?: number;
  played_at?: number;
}

export interface SyncPlaylistItem {
  id: string;
  name: string;
  description: string;
  created_at: number;
  updated_at?: number;
  tracks: SyncTrackItem[];
}

export interface SyncDspPresetItem {
  id: string;
  name: string;
  category: string;
  config: Record<string, unknown>;
}

export interface SyncRadioStationItem {
  id: string;
  name: string;
  genre: string;
  stream_url: string;
  codec: string;
  quality_badge: string;
  description: string;
}

export interface CloudLibrarySnapshot {
  updated_at: number;
  favorites: SyncTrackItem[];
  playlists: SyncPlaylistItem[];
  history: SyncTrackItem[];
  dsp_presets: SyncDspPresetItem[];
  custom_radio: SyncRadioStationItem[];
}

export interface RoomRecord {
  room_id: string;
  desktop_name: string;
  desktop_token: string;
  created_at: number;
  last_desktop_seen: number;
  devices: PairedDeviceRecord[];
  snapshot: CloudLibrarySnapshot;
}

export interface PersistedRelayData {
  rooms: Record<string, RoomRecord>;
}

export interface YtSearchTrack {
  video_id: string;
  title: string;
  artist: string;
  album: string;
  duration_secs: number;
  duration_text: string;
  thumbnail_url: string;
  is_explicit: boolean;
}
