export type FilterKind = "peaking" | "low_shelf" | "high_shelf" | "low_pass" | "high_pass";

export interface PeqBand {
  enabled: boolean;
  freq_hz: number;
  gain_db: number;
  q: number;
  kind: FilterKind;
}

export type SpatialProfile =
  | "off"
  | "dolby_resonance"
  | "virtual712"
  | "dirac_studio"
  | "concert_hall"
  | "cinema";

export type ReplayGainMode = "off" | "track" | "album";
export type OutputMode = "wasapi_shared" | "wasapi_exclusive";

export interface DspConfig {
  bit_perfect: boolean;
  output_mode: OutputMode;
  device_name: string | null;
  pre_amp_db: number;
  clean_boost: boolean;
  limiter_enabled: boolean;
  eq_enabled: boolean;
  eq_bands: number[];
  peq_enabled: boolean;
  peq_bands: PeqBand[];
  bass_boost_db: number;
  tube_warmth: number;
  punch: number;
  ring_out: number;
  add_air: number;
  stereo_width: number;
  spatial_profile: SpatialProfile;
  spatial_room_size: number;
  spatial_depth: number;
  orbit_enabled: boolean;
  orbit_speed_hz: number;
  spatial_pad_enabled: boolean;
  listener_x: number;
  listener_y: number;
  head_tracking_enabled: boolean;
  head_yaw_deg: number;
  head_pitch_deg: number;
  crossfade_secs: number;
  automix_enabled: boolean;
  bass_swap_enabled: boolean;
  replay_gain_mode: ReplayGainMode;
}

export interface AudioDeviceInfo {
  name: string;
  is_default: boolean;
  max_sample_rate: number;
  channels: number;
}

export interface AudioSpec {
  codec: string;
  sample_rate: number;
  bit_depth: number;
  bitrate_kbps: number;
  channels: number;
  is_lossless: boolean;
  is_hires: boolean;
  output_mode_active: string;
  output_sample_rate: number;
  dsp_active: boolean;
  source_tier?: string;
  source_detail?: string;
  is_upscaled?: boolean;
}

export interface PlaybackStateEvent {
  is_playing: boolean;
  position_secs: number;
  duration_secs: number;
  volume: number;
  muted: boolean;
  track_id: string | null;
  track_path: string | null;
  spec: AudioSpec;
  automix_active: boolean;
  headroom_reduction_db: number;
  limiter_gr_db: number;
  notice: string | null;
}

export interface TelemetryEvent {
  spectrum: number[];
  peak_l: number;
  peak_r: number;
  rms_l: number;
  rms_r: number;
  clipping: boolean;
  headroom_db: number;
  limiter_gr_db: number;
}

export interface FrequencyPoint {
  freq_hz: number;
  gain_db: number;
}

export interface Track {
  id: string;
  path: string;
  title: string;
  artist: string;
  album: string;
  album_artist: string;
  genre: string;
  year: number | null;
  track_number: number | null;
  disc_number: number | null;
  duration_secs: number;
  codec: string;
  sample_rate: number;
  bit_depth: number;
  bitrate_kbps: number;
  channels: number;
  is_lossless: boolean;
  is_hires: boolean;
  artwork_path: string | null;
  replay_gain_track: number | null;
  replay_gain_album: number | null;
  is_favorite: boolean;
  play_count: number;
  added_at: number;
  last_played_at: number | null;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  track_count: number;
  created_at: number;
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

export interface DspPresetRecord {
  id: string;
  name: string;
  category: string;
  config: DspConfig;
}

export interface TopItem {
  name: string;
  subtitle: string;
  play_count: number;
  total_secs: number;
  artwork_path: string | null;
}

export interface FormatStat {
  codec: string;
  count: number;
  is_lossless: boolean;
}

export interface WrappedStats {
  period: string;
  total_seconds: number;
  total_plays: number;
  unique_tracks: number;
  unique_artists: number;
  lossless_pct: number;
  hires_pct: number;
  archetype_title: string;
  archetype_subtitle: string;
  archetype_badge: string;
  peak_hour: number;
  hourly_distribution: number[];
  top_tracks: TopItem[];
  top_artists: TopItem[];
  top_albums: TopItem[];
  format_breakdown: FormatStat[];
}

export interface LyricWord {
  time_secs: number;
  end_secs: number;
  text: string;
  estimated?: boolean;
}

export interface LyricLine {
  time_secs: number;
  end_secs: number;
  text: string;
  words: LyricWord[];
  voice?: string | null;
  is_bg?: boolean;
  translation?: string | null;
}

export interface LyricsResult {
  id: string;
  source: string;
  synced: boolean;
  has_word_timing?: boolean;
  sync_type?: "syllable" | "word" | "line" | "unsynced";
  lines: LyricLine[];
  plain_text: string;
  offset_ms?: number;
}

export interface LyricsBundle {
  track_key: string;
  selected_id: string;
  offset_ms: number;
  candidates: LyricsResult[];
}

export type NavTab =
  | "discover"
  | "explore"
  | "ytsearch"
  | "favorites"
  | "library"
  | "playlists"
  | "history"
  | "radio"
  | "tuning"
  | "themes"
  | "collab"
  | "themestudio"
  | "wrapped"
  | "sources"
  | "sync"
  | "lyrics"
  | "settings";

export interface YtTrack {
  video_id: string;
  title: string;
  artist: string;
  album: string;
  duration_secs: number;
  duration_text: string;
  thumbnail_url: string;
  is_explicit: boolean;
}

export interface YtSection {
  title: string;
  items: YtTrack[];
}

export interface YtPlaylistCard {
  browse_id: string;
  title: string;
  subtitle: string;
  thumbnail_url: string;
}

export type LosslessStreamQuality =
  | "data_saver"
  | "medium"
  | "direct_native"
  | "flac24_48"
  | "flac24_96";

export interface LosslessBridgeConfig {
  enabled: boolean;
  provider_type: "subsonic" | "custom_json";
  base_url: string;
  username: string;
  password: string;
  has_password?: boolean;
  custom_endpoint_template: string;
  stream_quality: LosslessStreamQuality;
  download_dir: string;
  cookies_browser: string;
}

export interface YtResolvedStream {
  video_id: string;
  stream_url: string;
  is_local_file: boolean;
  source_tier: string;
  source_codec: string;
  source_bitrate_kbps: number;
  source_sample_rate: number;
  target_sample_rate: number;
  target_bit_depth: number;
  duration_secs: number;
  is_true_lossless: boolean;
  is_upscaled?: boolean;
  quality_label: string;
}

export interface YtQualityPreview {
  video_id: string;
  source_tier: string;
  is_true_lossless: boolean;
  is_upscaled: boolean;
  badge_label: string;
  detail_label: string;
}

export interface ToolStatus {
  ytdlp_ready: boolean;
  ytdlp_path: string;
  ffmpeg_ready: boolean;
  ffmpeg_soxr: boolean;
}

export type VisualizerStyle = "bars" | "orb" | "cybergrid" | "wave";

export type ColorSchemeMode = "dark" | "light" | "auto";

export interface CollabTheme {
  id: string;
  name: string;
  tagline: string;
  curator: string;
  colorScheme: "dark" | "light";
  isCustom?: boolean;
  bg: string;
  surface: string;
  surfaceStrong: string;
  accent: string;
  accent2: string;
  accentGlow: string;
  fontDisplay: string;
  pattern: "glow" | "cybergrid" | "vinyl" | "aurora";
  visualizer: VisualizerStyle;
  soundSignatureName: string;
  soundSignatureSummary: string;
  dspPatch: Partial<DspConfig>;
  // Fase 2 Custom Theme Studio properties
  radiusPx?: number;
  blurPx?: number;
  fontScale?: number;
  density?: "compact" | "comfortable" | "spacious";
  wallpaperUrl?: string;
  wallpaperOpacity?: number;
  wallpaperBlur?: number;
}

export interface AppSettings {
  adaptiveArtworkColors: boolean;
  reduceMotion: boolean;
  closeToTray: boolean;
  language: "en" | "id";
  extraLyricsProviders?: boolean;
  immersiveShowCover?: boolean;
  immersiveCoverSide?: "left" | "right";
  immersiveVisualMode?: "spectrum" | "cover";
  immersiveLayoutMode?: "split" | "compact";
  lyricsFontSize?: "sm" | "md" | "lg" | "xl";
  lyricsSizePct?: number;
  lyricsVisualStyle?: "spring" | "bloom" | "minimal";
  lyricsFadePast?: boolean;
  lyricsIncreasedSpacing?: boolean;
  lyricsBgPopOut?: boolean;
  lyricsBackgroundMode?: "dynamic" | "cover" | "none";
  lyricsBackgroundEngine?: "spicy" | "amll";
  lyricsBackgroundBlur?: number;
  railAnimatedBackground?: boolean;
  lyricsGlobalOffsetMs?: number;
  lyricsSeekCompensation?: boolean;
  lyricsSmoothScroll?: boolean;
  lyricsEarlyScroll?: boolean;
  lyricsEarlyScrollMs?: number;
  lyricsUseSystemFont?: boolean;
  lyricsLimitFps?: boolean;
  lyricsMaxFps?: number;
}
