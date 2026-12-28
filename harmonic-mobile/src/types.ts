export interface PairingCredentials {
  relayUrl: string;
  roomId: string;
  deviceId: string;
  deviceToken: string;
  desktopName: string;
  deviceName: string;
}

export interface DesktopLyricLine {
  time_secs: number;
  end_secs: number;
  text: string;
}

export interface DesktopLyricsPayload {
  synced: boolean;
  source: string;
  offset_ms: number;
  lines: DesktopLyricLine[];
  plain_text: string;
}

export interface DesktopQueueItem {
  kind: "local" | "yt";
  id: string;
  title: string;
  artist: string;
  album: string;
  duration_secs: number;
  artwork_url: string | null;
}

export interface DesktopNowPlaying {
  updated_at: number;
  is_playing: boolean;
  position_secs: number;
  duration_secs: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat_mode: "off" | "all" | "one";
  is_favorite: boolean;
  track: {
    kind: "yt" | "local" | "radio" | "idle";
    id: string | null;
    title: string;
    artist: string;
    album: string;
    artwork_url: string | null;
  };
  spec?: {
    codec: string;
    sample_rate: number;
    bit_depth: number;
    bitrate_kbps: number;
    is_lossless: boolean;
    is_hires: boolean;
    output_mode_active: string;
    source_tier?: string;
  };
  queue_index: number;
  queue: DesktopQueueItem[];
  lyrics: DesktopLyricsPayload | null;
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

export interface RadioStation {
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
  custom_radio: RadioStation[];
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

export interface MobilePlayingTrack {
  kind: "yt" | "radio";
  id: string;
  title: string;
  artist: string;
  album: string;
  artwork_url: string | null;
  stream_url: string;
  badge: string;
}
