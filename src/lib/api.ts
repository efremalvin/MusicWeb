import { invoke, convertFileSrc } from "@tauri-apps/api/core";
import {
  AudioDeviceInfo,
  DspConfig,
  DspPresetRecord,
  FrequencyPoint,
  LosslessBridgeConfig,
  LyricsBundle,
  LyricsResult,
  PlaybackStateEvent,
  Playlist,
  RadioStation,
  ToolStatus,
  Track,
  WrappedStats,
  YtPlaylistCard,
  YtQualityPreview,
  YtResolvedStream,
  YtSection,
  YtTrack,
} from "../types";

export const isTauriEnv = () =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export function artworkToUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("data:")) {
    return path;
  }
  if (!isTauriEnv()) return null;
  try {
    return convertFileSrc(path);
  } catch {
    return null;
  }
}

export const api = {
  playTrack: (trackId: string) => invoke<void>("play_track", { trackId }),
  playStream: (id: string, url: string, title: string, artist: string) =>
    invoke<void>("play_stream", { id, url, title, artist }),

  // YouTube Music + 3-Tier Lossless FLAC Resolver
  ytSearch: (query: string, filter: "songs" | "videos" | "all" = "songs") =>
    invoke<YtTrack[]>("yt_search", { query, filter }),
  ytHome: () => invoke<YtSection[]>("yt_home"),
  ytWatchNext: (videoId: string) => invoke<YtTrack[]>("yt_watch_next", { videoId }),
  ytRelated: (videoId: string | null, artist: string, title: string) =>
    invoke<YtTrack[]>("yt_related", { videoId, artist, title }),
  ytExploreCharts: () => invoke<YtSection[]>("yt_explore_charts"),
  ytRecommendedPlaylists: (query?: string) =>
    invoke<YtPlaylistCard[]>("yt_recommended_playlists", { query: query ?? null }),
  ytPlaylistTracks: (browseId: string) =>
    invoke<YtTrack[]>("yt_playlist_tracks", { browseId }),
  checkYtQuality: (videoId: string, title: string, artist: string) =>
    invoke<YtQualityPreview>("check_yt_quality", { videoId, title, artist }),
  invalidateYtCache: (videoId: string) =>
    invoke<void>("invalidate_yt_cache", { videoId }),
  ytColdStartProbe: (videoId: string, title: string, artist: string) =>
    invoke<boolean>("yt_cold_start_probe", { videoId, title, artist }),
  playYtTrack: (
    videoId: string,
    title: string,
    artist: string,
    album: string,
    durationSecs: number
  ) =>
    invoke<YtResolvedStream>("play_yt_track", {
      videoId,
      title,
      artist,
      album,
      durationSecs,
    }),
  downloadYtFlac: (
    videoId: string,
    title: string,
    artist: string,
    album: string,
    thumbnailUrl: string
  ) =>
    invoke<Track>("download_yt_flac", {
      videoId,
      title,
      artist,
      album,
      thumbnailUrl,
    }),
  getLosslessBridgeConfig: () => invoke<LosslessBridgeConfig>("get_lossless_bridge_config"),
  setLosslessBridgeConfig: (config: LosslessBridgeConfig) =>
    invoke<LosslessBridgeConfig>("set_lossless_bridge_config", { config }),
  clearLosslessBridgePassword: () =>
    invoke<LosslessBridgeConfig>("clear_lossless_bridge_password"),
  getStreamingToolsStatus: () => invoke<ToolStatus>("get_streaming_tools_status"),
  bootstrapYtdlp: () => invoke<string>("bootstrap_ytdlp"),
  preloadNextTrack: (trackId: string | null) =>
    invoke<void>("preload_next_track", { trackId }),
  pause: () => invoke<void>("pause_playback"),
  resume: () => invoke<void>("resume_playback"),
  stop: () => invoke<void>("stop_playback"),
  seek: (secs: number) => invoke<void>("seek_playback", { secs }),
  setVolume: (volume: number) => invoke<void>("set_volume", { volume }),
  setMuted: (muted: boolean) => invoke<void>("set_muted", { muted }),
  getPlaybackState: () => invoke<PlaybackStateEvent>("get_playback_state"),

  getDspConfig: () => invoke<DspConfig>("get_dsp_config"),
  setDspConfig: (config: DspConfig) => invoke<void>("set_dsp_config", { config }),
  getEqCurve: (config: DspConfig) => invoke<FrequencyPoint[]>("get_eq_curve", { config }),
  listAudioDevices: () => invoke<AudioDeviceInfo[]>("list_audio_devices"),
  listDspPresets: () => invoke<DspPresetRecord[]>("list_dsp_presets"),
  saveDspPreset: (name: string, category: string, config: DspConfig) =>
    invoke<DspPresetRecord>("save_dsp_preset", { name, category, config }),
  deleteDspPreset: (name: string) => invoke<void>("delete_dsp_preset", { name }),

  scanFolder: (folderPath: string) => invoke<number>("scan_folder", { folderPath }),
  importFiles: (paths: string[]) => invoke<number>("import_files", { paths }),
  rescanAllFolders: () => invoke<number>("rescan_all_folders"),
  listWatchedFolders: () => invoke<string[]>("list_watched_folders"),
  removeWatchedFolder: (folderPath: string) =>
    invoke<void>("remove_watched_folder", { folderPath }),
  listTracks: () => invoke<Track[]>("list_tracks"),
  listFavoriteTracks: () => invoke<Track[]>("list_favorite_tracks"),
  listMostPlayed: (limit = 24) => invoke<Track[]>("list_most_played", { limit }),
  listRecentlyPlayed: (limit = 50) => invoke<Track[]>("list_recently_played", { limit }),
  clearPlayHistory: () => invoke<void>("clear_play_history"),
  toggleFavorite: (trackId: string) => invoke<boolean>("toggle_favorite", { trackId }),
  deleteTrack: (trackId: string) => invoke<void>("delete_track", { trackId }),
  upsertYtTrackMetadata: (
    videoId: string,
    title: string,
    artist: string,
    album: string,
    durationSecs: number,
    thumbnailUrl: string
  ) =>
    invoke<string>("upsert_yt_track_metadata", {
      videoId,
      title,
      artist,
      album,
      durationSecs,
      thumbnailUrl,
    }),
  revealInExplorer: (path: string) => invoke<void>("reveal_in_explorer", { path }),

  listPlaylists: () => invoke<Playlist[]>("list_playlists"),
  createPlaylist: (name: string, description: string) =>
    invoke<Playlist>("create_playlist", { name, description }),
  deletePlaylist: (playlistId: string) => invoke<void>("delete_playlist", { playlistId }),
  renamePlaylist: (playlistId: string, name: string, description: string) =>
    invoke<void>("rename_playlist", { playlistId, name, description }),
  reorderPlaylistTracks: (playlistId: string, orderedTrackIds: string[]) =>
    invoke<void>("reorder_playlist_tracks", { playlistId, orderedTrackIds }),
  addTrackToPlaylist: (playlistId: string, trackId: string) =>
    invoke<void>("add_track_to_playlist", { playlistId, trackId }),
  removeTrackFromPlaylist: (playlistId: string, trackId: string) =>
    invoke<void>("remove_track_from_playlist", { playlistId, trackId }),
  getPlaylistTracks: (playlistId: string) =>
    invoke<Track[]>("get_playlist_tracks", { playlistId }),
  exportPlaylistM3u: (playlistId: string, outputPath: string) =>
    invoke<number>("export_playlist_m3u", { playlistId, outputPath }),

  listRadioStations: () => invoke<RadioStation[]>("list_radio_stations"),
  getLyrics: (
    trackPath: string,
    title: string,
    artist: string,
    album: string,
    durationSecs: number
  ) =>
    invoke<LyricsResult>("get_lyrics", {
      trackPath,
      title,
      artist,
      album,
      durationSecs,
    }),
  getLyricsCandidates: (
    trackPath: string,
    videoId: string | null,
    title: string,
    artist: string,
    album: string,
    durationSecs: number,
    forceRefresh: boolean,
    includeOptionalProviders: boolean
  ) =>
    invoke<LyricsBundle>("get_lyrics_candidates", {
      trackPath,
      videoId,
      title,
      artist,
      album,
      durationSecs,
      forceRefresh,
      includeOptionalProviders,
    }),
  selectLyricsSource: (trackKey: string, sourceId: string) =>
    invoke<void>("select_lyrics_source", { trackKey, sourceId }),
  setLyricsOffset: (trackKey: string, offsetMs: number) =>
    invoke<void>("set_lyrics_offset", { trackKey, offsetMs }),
  importManualLyrics: (trackKey: string, rawContent: string, durationSecs: number) =>
    invoke<LyricsResult>("import_manual_lyrics", { trackKey, rawContent, durationSecs }),
  recordTrackPlay: (trackId: string, playedSecs: number) =>
    invoke<void>("record_track_play", { trackId, playedSecs }),
  getWrappedStats: (period: string) => invoke<WrappedStats>("get_wrapped_stats", { period }),
  getSetting: (key: string) => invoke<string | null>("get_setting", { key }),
  setSetting: (key: string, value: string) => invoke<void>("set_setting", { key, value }),
  clearAppCache: () => invoke<string>("clear_app_cache"),
  startWindowDrag: () => invoke<void>("start_window_drag"),
  googleOauthGetStatus: () =>
    invoke<{
      connected: boolean;
      client_id: string;
      has_client_secret: boolean;
      email: string;
      name: string;
      picture: string;
      last_sync_at: number;
      synced_playlists: number;
      synced_likes: number;
    }>("google_oauth_get_status"),
  googleOauthConnect: (clientId: string, clientSecret: string) =>
    invoke<{
      connected: boolean;
      client_id: string;
      has_client_secret: boolean;
      email: string;
      name: string;
      picture: string;
      last_sync_at: number;
      synced_playlists: number;
      synced_likes: number;
    }>("google_oauth_connect", { clientId, clientSecret }),
  googleOauthSync: () =>
    invoke<{
      playlists_synced: number;
      tracks_synced: number;
      likes_synced: number;
    }>("google_oauth_sync"),
  googleOauthDisconnect: () => invoke<void>("google_oauth_disconnect"),
  googleOauthClearSecret: () =>
    invoke<{
      connected: boolean;
      client_id: string;
      has_client_secret: boolean;
      email: string;
      name: string;
      picture: string;
      last_sync_at: number;
      synced_playlists: number;
      synced_likes: number;
    }>("google_oauth_clear_secret"),
  ytmAuthGetStatus: () =>
    invoke<{
      connected: boolean;
      account_name: string;
      connected_at: number;
      last_sync_at: number;
      synced_history: number;
      synced_likes: number;
      synced_playlists: number;
    }>("ytm_auth_get_status"),
  ytmAuthOpenLogin: () => invoke<void>("ytm_auth_open_login"),
  ytmAuthCompleteLogin: () =>
    invoke<{
      connected: boolean;
      account_name: string;
      connected_at: number;
      last_sync_at: number;
      synced_history: number;
      synced_likes: number;
      synced_playlists: number;
    }>("ytm_auth_complete_login"),
  ytmAuthSync: () =>
    invoke<{
      history_synced: number;
      likes_synced: number;
      playlists_synced: number;
      playlist_tracks_synced: number;
    }>("ytm_auth_sync"),
  ytmAuthDisconnect: () => invoke<void>("ytm_auth_disconnect"),
  ytmAuthImportFromBrowser: (browser: string) =>
    invoke<{
      connected: boolean;
      account_name: string;
      connected_at: number;
      last_sync_at: number;
      synced_history: number;
      synced_likes: number;
      synced_playlists: number;
    }>("ytm_auth_import_from_browser", { browser }),
};

export function formatTime(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return "0:00";
  const total = Math.floor(secs);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function formatSampleRate(sr: number): string {
  if (!sr) return "48 kHz";
  const khz = sr / 1000;
  return Number.isInteger(khz) ? `${khz} kHz` : `${khz.toFixed(1)} kHz`;
}
