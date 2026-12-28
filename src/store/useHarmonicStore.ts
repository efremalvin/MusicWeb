import { create } from "zustand";
import { listen } from "@tauri-apps/api/event";
import {
  AppSettings,
  AudioDeviceInfo,
  CollabTheme,
  ColorSchemeMode,
  DspConfig,
  DspPresetRecord,
  FrequencyPoint,
  LosslessBridgeConfig,
  LyricsResult,
  NavTab,
  PlaybackStateEvent,
  Playlist,
  RadioStation,
  TelemetryEvent,
  ToolStatus,
  Track,
  VisualizerStyle,
  WrappedStats,
  YtPlaylistCard,
  YtQualityPreview,
  YtResolvedStream,
  YtSection,
  YtTrack,
} from "../types";
import {
  applyCollabThemeToDocument,
  COLLAB_THEMES,
  DEFAULT_DSP_CONFIG,
} from "../styles/themes";
import { api, isTauriEnv } from "../lib/api";

export type RepeatMode = "off" | "all" | "one";

export const liveTelemetry: { current: TelemetryEvent } = {
  current: {
    spectrum: new Array(64).fill(0),
    peak_l: 0,
    peak_r: 0,
    rms_l: 0,
    rms_r: 0,
    clipping: false,
    headroom_db: 0,
    limiter_gr_db: 0,
  },
};

export interface UnifiedQueueItem {
  kind: "local" | "yt";
  id: string;
  title: string;
  artist: string;
  album: string;
  duration_secs: number;
  artwork_url: string | null;
  localTrack?: Track;
  ytTrack?: YtTrack;
}

const DEFAULT_APP_SETTINGS: AppSettings = {
  adaptiveArtworkColors: false,
  reduceMotion: false,
  closeToTray: false,
  language: "en",
  immersiveShowCover: true,
  immersiveCoverSide: "left",
  immersiveLayoutMode: "split",
  lyricsFontSize: "md",
  lyricsSizePct: 100,
  lyricsVisualStyle: "spring",
  lyricsFadePast: false,
  lyricsIncreasedSpacing: false,
  lyricsBgPopOut: true,
  lyricsBackgroundMode: "dynamic",
  lyricsBackgroundEngine: "spicy",
  lyricsBackgroundBlur: 48,
  railAnimatedBackground: false,
  lyricsGlobalOffsetMs: 0,
  lyricsSeekCompensation: true,
  lyricsSmoothScroll: true,
  lyricsEarlyScroll: true,
  lyricsEarlyScrollMs: 250,
  lyricsUseSystemFont: false,
  lyricsLimitFps: false,
  lyricsMaxFps: 140,
};

const loadLocalJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const saveLocalJson = (key: string, value: unknown) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota
  }
};

const DEFAULT_BRIDGE_CONFIG: LosslessBridgeConfig = {
  enabled: false,
  provider_type: "subsonic",
  base_url: "",
  username: "",
  password: "",
  has_password: false,
  custom_endpoint_template: "",
  stream_quality: "flac24_96",
  download_dir: "",
  cookies_browser: "",
};

const DEFAULT_RADIO_STATIONS: RadioStation[] = [
  {
    id: "radio-rp-main-flac",
    name: "Radio Paradise — Main Mix",
    genre: "Eclectic Rock / Indie / Audiophile",
    stream_url: "https://stream.radioparadise.com/flac",
    codec: "FLAC",
    quality_badge: "LOSSLESS FLAC 16/44.1",
    description: "Listener-supported commercial-free lossless FLAC audiophile broadcast.",
  },
  {
    id: "radio-rp-mellow-flac",
    name: "Radio Paradise — Mellow Mix",
    genre: "Acoustic / Chill / Folk",
    stream_url: "https://stream.radioparadise.com/mellow-flac",
    codec: "FLAC",
    quality_badge: "LOSSLESS FLAC 16/44.1",
    description: "Laid-back, warm acoustic and soulful sessions in pure lossless FLAC.",
  },
  {
    id: "radio-motherearth-hires",
    name: "Mother Earth Radio — Studio Hi-Res",
    genre: "Audiophile / Vinyl / Jazz / Electronic",
    stream_url: "https://motherearth.streamserver24.com/listen/motherearth/motherearth.flac",
    codec: "FLAC",
    quality_badge: "HI-RES FLAC 24/192",
    description: "German audiophile vinyl & master-tape stream in high-resolution FLAC.",
  },
];

export type ContextMenuTarget =
  | { kind: "local"; track: Track }
  | { kind: "yt"; track: YtTrack };

export interface ContextMenuState {
  x: number;
  y: number;
  target: ContextMenuTarget;
}

interface HarmonicStore {
  initialized: boolean;
  activeTab: NavTab;
  ytQuery: string;
  libraryFilter: string;
  scanning: boolean;
  toast: string | null;
  contextMenu: ContextMenuState | null;

  // Local Library
  tracks: Track[];
  mostPlayed: Track[];
  recentlyPlayed: Track[];
  favoriteTracks: Track[];
  playlistCovers: Record<string, string>;
  watchedFolders: string[];
  playlists: Playlist[];
  radioStations: RadioStation[];
  customRadioStations: RadioStation[];
  favoriteRadioIds: Record<string, boolean>;

  // YouTube Music Streaming & Lossless Bridge
  ytHomeSections: YtSection[];
  ytHomeLoading: boolean;
  exploreSections: YtSection[];
  exploreLoading: boolean;
  recommendedPlaylists: YtPlaylistCard[];
  ytSearchResults: YtTrack[];
  ytSearchLoading: boolean;
  ytSearchFilter: "songs" | "videos" | "all";
  ytSearchHistory: string[];
  ytFavoriteIds: Record<string, boolean>;
  ytResolvingId: string | null;
  ytCheckingQualityIds: Record<string, boolean>;
  qualityPreviews: Record<string, YtQualityPreview>;
  ytDownloadingIds: Record<string, boolean>;
  lastResolvedStream: YtResolvedStream | null;
  bridgeConfig: LosslessBridgeConfig;
  toolStatus: ToolStatus | null;

  // Unified Playback Queue (Local + YouTube Music seamlessly mixed!)
  queue: UnifiedQueueItem[];
  queueIndex: number;
  currentTrack: Track | null;
  currentYtTrack: YtTrack | null;
  currentRadio: RadioStation | null;
  shuffle: boolean;
  repeatMode: RepeatMode;
  playback: PlaybackStateEvent;

  // Audio DSP Studio
  dsp: DspConfig;
  devices: AudioDeviceInfo[];
  eqCurve: FrequencyPoint[];
  customPresets: DspPresetRecord[];

  // Lyrics & Related Discovery
  lyrics: LyricsResult | null;
  lyricsCandidates: LyricsResult[];
  lyricsTrackKey: string;
  lyricsLoading: boolean;
  lyricOffsetMs: number;
  relatedTracks: YtTrack[];
  relatedLoading: boolean;

  // Theme & Panels
  activeTheme: CollabTheme;
  customThemes: CollabTheme[];
  draftTheme: CollabTheme | null;
  colorSchemeMode: ColorSchemeMode;
  appSettings: AppSettings;
  adaptiveAccent: { accent: string; accent2: string } | null;
  visualizerStyle: VisualizerStyle;
  immersiveOpen: boolean;
  signalPathOpen: boolean;
  rightPanelOpen: boolean;
  rightPanelTab: "queue" | "lyrics" | "related";

  // Wrapped
  wrappedPeriod: "month" | "year" | "all";
  wrappedStats: WrappedStats | null;

  // Actions
  init: () => Promise<void>;
  setActiveTab: (tab: NavTab) => void;
  setYtQuery: (q: string) => void;
  setLibraryFilter: (q: string) => void;
  showToast: (msg: string) => void;
  setImmersiveOpen: (open: boolean) => void;
  setSignalPathOpen: (open: boolean) => void;
  setRightPanelOpen: (open: boolean) => void;
  setRightPanelTab: (tab: "queue" | "lyrics" | "related") => void;
  setVisualizerStyle: (style: VisualizerStyle) => void;
  setLyricOffsetMs: (ms: number) => void;
  openContextMenu: (x: number, y: number, target: ContextMenuTarget) => void;
  closeContextMenu: () => void;

  // YouTube Music Actions
  loadYtHome: (force?: boolean) => Promise<void>;
  loadExplore: (force?: boolean) => Promise<void>;
  loadHistoryAndFavorites: () => Promise<void>;
  clearPlayHistory: () => Promise<void>;
  setPlaylistCover: (playlistId: string, cover: string) => void;
  importYtPlaylistAsCustom: (pl: YtPlaylistCard, tracks: YtTrack[]) => Promise<void>;
  playDbTrackSmart: (track: Track, list?: Track[]) => Promise<void>;
  searchYtMusic: (
    query: string,
    filter?: "songs" | "videos" | "all",
    recordHistory?: boolean
  ) => Promise<void>;
  clearYtSearchHistory: () => void;
  toggleYtFavorite: (track: YtTrack) => Promise<void>;
  addYtTrackToPlaylist: (playlistId: string, track: YtTrack) => Promise<void>;
  checkYtTrackQuality: (track: YtTrack) => Promise<void>;
  playYtTrack: (track: YtTrack, listContext?: YtTrack[], autoRadio?: boolean) => Promise<void>;
  downloadYtTrackFlac: (track: YtTrack) => Promise<void>;
  updateBridgeConfig: (patch: Partial<LosslessBridgeConfig>) => Promise<void>;
  refreshToolStatus: () => Promise<void>;

  // Local Library & Custom Radio Actions
  refreshLibrary: () => Promise<void>;
  scanFolder: (path: string) => Promise<number>;
  importFiles: (paths: string[]) => Promise<number>;
  rescanAll: () => Promise<void>;
  removeFolder: (path: string) => Promise<void>;
  toggleFavorite: (trackId: string) => Promise<void>;
  deleteTrack: (trackId: string) => Promise<void>;
  addCustomRadioStation: (station: RadioStation) => void;
  deleteCustomRadioStation: (id: string) => void;
  toggleFavoriteRadio: (id: string) => void;

  createPlaylist: (name: string, desc: string) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  renamePlaylist: (id: string, name: string, desc: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  reorderPlaylistTracks: (playlistId: string, orderedIds: string[]) => Promise<void>;

  // Playback & Queue Actions
  playTrackInQueue: (track: Track, newQueue?: Track[]) => Promise<void>;
  playQueueIndex: (index: number) => Promise<void>;
  playRadioStation: (station: RadioStation) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  nextTrack: () => Promise<void>;
  prevTrack: () => Promise<void>;
  seek: (secs: number) => Promise<void>;
  setVolume: (vol: number) => Promise<void>;
  toggleMute: () => Promise<void>;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  addToQueue: (track: Track) => void;
  addYtToQueue: (track: YtTrack) => void;
  playNextLocal: (track: Track) => void;
  playNextYt: (track: YtTrack) => void;
  removeFromQueue: (index: number) => void;
  moveQueueItem: (fromIdx: number, toIdx: number) => void;
  clearQueue: () => void;
  saveQueueAsPlaylist: (name: string) => Promise<void>;

  // DSP & Themes
  updateDsp: (patch: Partial<DspConfig>) => Promise<void>;
  refreshDevices: () => Promise<void>;
  savePreset: (name: string) => Promise<void>;
  deletePreset: (name: string) => Promise<void>;
  applyCollabTheme: (theme: CollabTheme, applySound: boolean) => Promise<void>;
  previewThemeLive: (theme: CollabTheme) => void;
  saveCustomTheme: (theme: CollabTheme) => Promise<void>;
  deleteCustomTheme: (id: string) => Promise<void>;
  duplicateThemeToStudio: (theme: CollabTheme) => void;
  importCustomThemeJson: (jsonStr: string) => Promise<CollabTheme | null>;
  setColorSchemeMode: (mode: ColorSchemeMode) => void;
  cycleColorSchemeMode: () => void;
  updateAppSettings: (patch: Partial<AppSettings>) => Promise<void>;
  setAdaptiveAccent: (colors: { accent: string; accent2: string } | null) => void;
  clearAppCache: () => Promise<void>;
  loadWrapped: (period?: "month" | "year" | "all") => Promise<void>;
  fetchLyricsForCurrent: (
    path: string,
    title: string,
    artist: string,
    album: string,
    duration: number,
    id: string,
    forceRefresh?: boolean
  ) => Promise<void>;
  refetchLyrics: () => Promise<void>;
  selectLyricsCandidate: (sourceId: string) => Promise<void>;
  importManualLyrics: (rawContent: string) => Promise<void>;
  fetchRelatedForCurrent: (videoId: string | null, title: string, artist: string) => Promise<void>;
  refreshSmartUpNext: () => Promise<void>;
}

const initialPlayback: PlaybackStateEvent = {
  is_playing: false,
  position_secs: 0,
  duration_secs: 0,
  volume: 0.85,
  muted: false,
  track_id: null,
  track_path: null,
  spec: {
    codec: "IDLE",
    sample_rate: 48000,
    bit_depth: 24,
    bitrate_kbps: 0,
    channels: 2,
    is_lossless: false,
    is_hires: false,
    output_mode_active: "WASAPI Shared",
    output_sample_rate: 48000,
    dsp_active: true,
    source_tier: "idle",
    source_detail: "",
  },
  automix_active: false,
  headroom_reduction_db: 0,
  limiter_gr_db: 0,
  notice: null,
};

let lastRecordedTrackId: string | null = null;
let listenersBound = false;
let consecutiveStreamFailures = 0;
let lastTrackStartAt = 0;
let coldStartProbedKey: string | null = null;
let autoReplenishedForId: string | null = null;
let lastNonLyricsTab: NavTab = "discover";
let retriedPrematureId: string | null = null;
let resolveRetriedId: string | null = null;
let seekDebounceTimer: number | null = null;

const fetchRelevantFallbackTracks = async (
  videoId: string,
  title: string,
  artist: string
): Promise<YtTrack[]> => {
  try {
    const radio = await api.ytWatchNext(videoId);
    if (radio.length >= 3) return radio;
    const cleanArtist = artist.split(/[,&]|feat\.|ft\./i)[0]?.trim() || "";
    const query = cleanArtist ? `${cleanArtist} songs` : `${title} similar songs`;
    const searched = await api.ytSearch(query, "songs");
    const seen = new Set<string>([videoId, ...radio.map((r) => r.video_id)]);
    const merged = [...radio];
    for (const s of searched) {
      if (!seen.has(s.video_id)) {
        seen.add(s.video_id);
        merged.push(s);
      }
    }
    return merged;
  } catch {
    try {
      const cleanArtist = artist.split(/[,&]|feat\.|ft\./i)[0]?.trim() || title;
      const searched = await api.ytSearch(cleanArtist, "songs");
      return searched.filter((s) => s.video_id !== videoId);
    } catch {
      return [];
    }
  }
};

const localToQueueItem = (t: Track): UnifiedQueueItem => ({
  kind: "local",
  id: t.id,
  title: t.title,
  artist: t.artist,
  album: t.album,
  duration_secs: t.duration_secs,
  artwork_url: t.artwork_path,
  localTrack: t,
});

const ytToQueueItem = (t: YtTrack): UnifiedQueueItem => ({
  kind: "yt",
  id: t.video_id,
  title: t.title,
  artist: t.artist,
  album: t.album,
  duration_secs: t.duration_secs,
  artwork_url: t.thumbnail_url,
  ytTrack: t,
});

export const useHarmonicStore = create<HarmonicStore>((set, get) => ({
  initialized: false,
  activeTab: "discover",
  ytQuery: "",
  libraryFilter: "",
  scanning: false,
  toast: null,
  contextMenu: null,

  tracks: [],
  mostPlayed: [],
  recentlyPlayed: [],
  favoriteTracks: [],
  playlistCovers: loadLocalJson<Record<string, string>>("vx_playlist_covers", {}),
  watchedFolders: [],
  playlists: [],
  radioStations: DEFAULT_RADIO_STATIONS,
  customRadioStations: [],
  favoriteRadioIds: {},

  ytHomeSections: [],
  ytHomeLoading: false,
  exploreSections: [],
  exploreLoading: false,
  recommendedPlaylists: [],
  ytSearchResults: [],
  ytSearchLoading: false,
  ytSearchFilter: "songs",
  ytSearchHistory: [],
  ytFavoriteIds: {},
  ytResolvingId: null,
  ytCheckingQualityIds: {},
  qualityPreviews: {},
  ytDownloadingIds: {},
  lastResolvedStream: null,
  bridgeConfig: DEFAULT_BRIDGE_CONFIG,
  toolStatus: null,

  queue: [],
  queueIndex: -1,
  currentTrack: null,
  currentYtTrack: null,
  currentRadio: null,
  shuffle: false,
  repeatMode: "off",
  playback: initialPlayback,

  dsp: DEFAULT_DSP_CONFIG,
  devices: [],
  eqCurve: [],
  customPresets: [],

  lyrics: null,
  lyricsCandidates: [],
  lyricsTrackKey: "",
  lyricsLoading: false,
  lyricOffsetMs: 0,
  relatedTracks: [],
  relatedLoading: false,

  activeTheme: COLLAB_THEMES[0],
  customThemes: [],
  draftTheme: null,
  colorSchemeMode: "dark",
  appSettings: DEFAULT_APP_SETTINGS,
  adaptiveAccent: null,
  visualizerStyle: "bars",
  immersiveOpen: false,
  signalPathOpen: false,
  rightPanelOpen: true,
  rightPanelTab: "queue",

  wrappedPeriod: "all",
  wrappedStats: null,

  showToast: (msg) => {
    set({ toast: msg });
    window.setTimeout(() => {
      if (get().toast === msg) set({ toast: null });
    }, 3800);
  },

  // Mutually-exclusive Single-Lyrics Rule: max 1 lyrics surface visible at a time
  setActiveTab: (tab) => {
    if (tab !== "lyrics") {
      lastNonLyricsTab = tab;
      set({ activeTab: tab });
    } else {
      set((s) => ({
        activeTab: "lyrics",
        rightPanelTab: s.rightPanelTab === "lyrics" ? "queue" : s.rightPanelTab,
      }));
    }
  },
  setYtQuery: (q) => set({ ytQuery: q }),
  setLibraryFilter: (q) => set({ libraryFilter: q }),
  setImmersiveOpen: (open) => set({ immersiveOpen: open }),
  setSignalPathOpen: (open) => set({ signalPathOpen: open }),
  setRightPanelOpen: (open) =>
    set((s) => ({
      rightPanelOpen: open,
      activeTab: open && s.rightPanelTab === "lyrics" && s.activeTab === "lyrics"
        ? lastNonLyricsTab
        : s.activeTab,
    })),
  setRightPanelTab: (tab) =>
    set((s) => ({
      rightPanelTab: tab,
      activeTab: tab === "lyrics" && s.activeTab === "lyrics" ? lastNonLyricsTab : s.activeTab,
    })),
  setVisualizerStyle: (style) => set({ visualizerStyle: style }),
  setLyricOffsetMs: (ms) => {
    set({ lyricOffsetMs: ms });
    const key = get().lyricsTrackKey;
    if (key && isTauriEnv()) {
      api.setLyricsOffset(key, ms).catch(() => {});
    }
  },
  openContextMenu: (x, y, target) => set({ contextMenu: { x, y, target } }),
  closeContextMenu: () => set({ contextMenu: null }),

  init: async () => {
    if (get().initialized) return;
    const localCustom = loadLocalJson<CollabTheme[]>("vx_custom_themes", []);
    const localSearchHistory = loadLocalJson<string[]>("vx_yt_search_history", []);
    const localCustomRadios = loadLocalJson<RadioStation[]>("vx_custom_radios", []);
    const localFavRadios = loadLocalJson<Record<string, boolean>>("vx_fav_radios", {});
    const localYtFavs = loadLocalJson<Record<string, boolean>>("vx_yt_favs", {});
    const localSettings = {
      ...DEFAULT_APP_SETTINGS,
      ...loadLocalJson<Partial<AppSettings>>("vx_app_settings", {}),
    };
    const localThemeId = loadLocalJson<string | null>("vx_active_theme_id", null);
    const localMode = loadLocalJson<ColorSchemeMode | null>("vx_color_scheme_mode", null);
    const allLocal = [...COLLAB_THEMES, ...localCustom];
    const startTheme = allLocal.find((t) => t.id === localThemeId) ?? COLLAB_THEMES[0];
    const startMode = localMode ?? startTheme.colorScheme;
    applyCollabThemeToDocument(startTheme, startMode);
    document.documentElement.setAttribute(
      "data-reduce-motion",
      localSettings.reduceMotion ? "true" : "false"
    );

    if (!isTauriEnv()) {
      set({
        initialized: true,
        activeTheme: startTheme,
        customThemes: localCustom,
        ytSearchHistory: localSearchHistory,
        customRadioStations: localCustomRadios,
        favoriteRadioIds: localFavRadios,
        ytFavoriteIds: localYtFavs,
        colorSchemeMode: startMode,
        appSettings: localSettings,
        visualizerStyle: startTheme.visualizer,
        toolStatus: {
          ytdlp_ready: true,
          ytdlp_path: "%APPDATA%\\HarmonicDesktop\\bin\\yt-dlp.exe",
          ffmpeg_ready: true,
          ffmpeg_soxr: true,
        },
        ytHomeSections: [
          {
            title: "Audiophile YT Music Master Picks",
            items: [
              {
                video_id: "iJVMe_vnlEM",
                title: "Get Lucky (feat. Pharrell Williams & Nile Rodgers)",
                artist: "Daft Punk",
                album: "Random Access Memories",
                duration_secs: 248,
                duration_text: "4:08",
                thumbnail_url: "",
                is_explicit: false,
              },
              {
                video_id: "fHI8X4OXluQ",
                title: "Blinding Lights",
                artist: "The Weeknd",
                album: "After Hours",
                duration_secs: 200,
                duration_text: "3:20",
                thumbnail_url: "",
                is_explicit: false,
              },
              {
                video_id: "5qap5aO4i9A",
                title: "Midnight Acoustic Session",
                artist: "Norah Jones",
                album: "Come Away With Me",
                duration_secs: 198,
                duration_text: "3:18",
                thumbnail_url: "",
                is_explicit: false,
              },
              {
                video_id: "kJQP7kiw5Fk",
                title: "Instant Crush (Studio Master)",
                artist: "Daft Punk",
                album: "Random Access Memories",
                duration_secs: 337,
                duration_text: "5:37",
                thumbnail_url: "",
                is_explicit: false,
              },
            ],
          },
        ],
      });
      return;
    }

    try {
      const [
        tracks,
        folders,
        playlists,
        radios,
        dsp,
        devices,
        presets,
        savedThemeId,
        savedColorMode,
        savedCustomThemesJson,
        savedAppSettingsJson,
        bridgeConfig,
        toolStatus,
      ] = await Promise.all([
        api.listTracks(),
        api.listWatchedFolders(),
        api.listPlaylists(),
        api.listRadioStations(),
        api.getDspConfig(),
        api.listAudioDevices(),
        api.listDspPresets(),
        api.getSetting("collab_theme_id"),
        api.getSetting("color_scheme_mode"),
        api.getSetting("custom_themes_json"),
        api.getSetting("app_settings_json"),
        api.getLosslessBridgeConfig(),
        api.getStreamingToolsStatus(),
      ]);

      const customThemes: CollabTheme[] = savedCustomThemesJson
        ? (() => {
            try {
              return JSON.parse(savedCustomThemesJson) as CollabTheme[];
            } catch {
              return localCustom;
            }
          })()
        : localCustom;

      const appSettings: AppSettings = savedAppSettingsJson
        ? (() => {
            try {
              return { ...DEFAULT_APP_SETTINGS, ...JSON.parse(savedAppSettingsJson) };
            } catch {
              return localSettings;
            }
          })()
        : localSettings;

      const curve = await api.getEqCurve(dsp);
      const allThemes = [...COLLAB_THEMES, ...customThemes];
      const foundTheme = allThemes.find((t) => t.id === savedThemeId) ?? COLLAB_THEMES[0];
      const mode: ColorSchemeMode =
        savedColorMode === "light" || savedColorMode === "auto" || savedColorMode === "dark"
          ? savedColorMode
          : foundTheme.colorScheme;
      applyCollabThemeToDocument(foundTheme, mode);
      document.documentElement.setAttribute(
        "data-reduce-motion",
        appSettings.reduceMotion ? "true" : "false"
      );

      set({
        initialized: true,
        tracks,
        watchedFolders: folders,
        playlists,
        radioStations: radios.length > 0 ? radios : DEFAULT_RADIO_STATIONS,
        dsp,
        devices,
        eqCurve: curve,
        customPresets: presets,
        activeTheme: foundTheme,
        customThemes,
        ytSearchHistory: localSearchHistory,
        customRadioStations: localCustomRadios,
        favoriteRadioIds: localFavRadios,
        ytFavoriteIds: localYtFavs,
        colorSchemeMode: mode,
        appSettings,
        visualizerStyle: foundTheme.visualizer,
        bridgeConfig,
        toolStatus,
      });

      get().loadWrapped("all");
      get().loadYtHome();

      if (!listenersBound) {
        listenersBound = true;

        listen<TelemetryEvent>("harmonic:telemetry", (ev) => {
          liveTelemetry.current = ev.payload;
        });

        listen<PlaybackStateEvent>("harmonic:playback-state", (ev) => {
          const prev = get().playback;
          set({ playback: ev.payload });

          // Self-healing UI sync: if Rust audio engine moved to a different track_id in queue,
          // immediately sync currentTrack / currentYtTrack / queueIndex + lyrics!
          const engineTrackId = ev.payload.track_id;
          const curState = get();
          const displayedId =
            curState.currentTrack?.id ?? curState.currentYtTrack?.video_id ?? null;
          if (
            engineTrackId &&
            !curState.ytResolvingId &&
            engineTrackId !== displayedId
          ) {
            const matchIdx = curState.queue.findIndex((q) => q.id === engineTrackId);
            if (matchIdx >= 0) {
              const item = curState.queue[matchIdx];
              lastRecordedTrackId = null;
              set({
                queueIndex: matchIdx,
                currentTrack: item.localTrack ?? null,
                currentYtTrack: item.ytTrack ?? null,
              });
              curState.fetchLyricsForCurrent(
                item.localTrack?.path ?? (item.kind === "yt" ? `ytmusic://${item.id}` : ""),
                item.title,
                item.artist,
                item.album,
                item.duration_secs,
                item.id
              );
            }
          }

          const curLocal = get().currentTrack;
          if (
            curLocal &&
            ev.payload.is_playing &&
            ev.payload.track_id === curLocal.id &&
            lastRecordedTrackId !== curLocal.id
          ) {
            const threshold = Math.min(30, Math.max(8, ev.payload.duration_secs * 0.45));
            if (ev.payload.position_secs >= threshold) {
              lastRecordedTrackId = curLocal.id;
              api.recordTrackPlay(curLocal.id, ev.payload.duration_secs || 30).catch(() => {});
            }
          }
          if (ev.payload.notice && ev.payload.notice !== prev.notice) {
            get().showToast(ev.payload.notice);
          }

          // Smart Queue Auto-Replenishment & Data-Saver-Safe Cold-Start Pre-Resolve
          if (ev.payload.is_playing && ev.payload.duration_secs > 15) {
            const st = get();
            const remainingSecs = ev.payload.duration_secs - ev.payload.position_secs;
            const curYt = st.currentYtTrack;

            // 1) Auto-replenish relevant queue when <= 2 tracks remain ahead (with artist/title fallback!)
            if (
              curYt &&
              !st.shuffle &&
              st.queue.length - 1 - st.queueIndex <= 2 &&
              autoReplenishedForId !== curYt.video_id
            ) {
              autoReplenishedForId = curYt.video_id;
              fetchRelevantFallbackTracks(curYt.video_id, curYt.title, curYt.artist)
                .then((radioTracks) => {
                  const latest = get();
                  if (latest.currentYtTrack?.video_id !== curYt.video_id) return;
                  const existing = new Set(latest.queue.map((q) => q.id));
                  const additions = radioTracks
                    .filter((r) => !existing.has(r.video_id))
                    .slice(0, 15)
                    .map(ytToQueueItem);
                  if (additions.length > 0) {
                    set((s) => ({ queue: [...s.queue, ...additions] }));
                  }
                })
                .catch(() => {});
            }

            // 2) Metadata-only Cold-Start Probe for the next YT track (0 audio bytes downloaded)
            //    In Data Saver mode, wait until 12s before end so early skips use zero extra metadata.
            const leadSecs = st.bridgeConfig.stream_quality === "data_saver" ? 12 : 25;
            const nextIdx = st.queueIndex + 1;
            const nextItem =
              !st.shuffle && st.repeatMode !== "one" && nextIdx < st.queue.length
                ? st.queue[nextIdx]
                : null;

            if (nextItem && nextItem.kind === "yt" && remainingSecs <= leadSecs && remainingSecs > 1.5) {
              const probeKey = `${curYt?.video_id ?? st.currentTrack?.id ?? ""}->${nextItem.id}`;
              if (coldStartProbedKey !== probeKey) {
                coldStartProbedKey = probeKey;
                api
                  .ytColdStartProbe(nextItem.id, nextItem.title, nextItem.artist)
                  .catch(() => {
                    // Unplayable/blocked next track detected during cold start -> remove cleanly
                    const latest = get();
                    const dropIdx = latest.queue.findIndex(
                      (q, i) => i > latest.queueIndex && q.id === nextItem.id
                    );
                    if (dropIdx > latest.queueIndex) {
                      const filtered = latest.queue.filter((_, i) => i !== dropIdx);
                      set({ queue: filtered });
                      coldStartProbedKey = null; // Allow immediate probe of the next candidate
                    }
                  });
              }
            }
          }
        });

        listen<string>("harmonic:track-promoted", (ev) => {
          const promotedId = ev.payload;
          const st = get();
          const idx = st.queue.findIndex((item) => item.id === promotedId);
          if (idx >= 0) {
            const item = st.queue[idx];
            lastRecordedTrackId = null;
            set({
              queueIndex: idx,
              currentTrack: item.localTrack ?? null,
              currentYtTrack: item.ytTrack ?? null,
            });
            st.fetchLyricsForCurrent(
              item.localTrack?.path ?? "",
              item.title,
              item.artist,
              item.album,
              item.duration_secs,
              item.id
            );
            const after = idx + 1 < st.queue.length ? st.queue[idx + 1] : null;
            api
              .preloadNextTrack(after?.kind === "local" ? after.id : null)
              .catch(() => {});
          }
        });

        listen<string | null>("harmonic:track-ended", (ev) => {
          const st = get();
          // Guard against stale EOF events when switching tracks or resolving a new stream
          if (st.ytResolvingId) return;
          const endedId = ev.payload;
          const activeId = st.currentTrack?.id ?? st.currentYtTrack?.video_id ?? null;
          if (endedId && activeId && endedId !== activeId) return;

          // If a YT stream ended prematurely (< 4s into a > 20s track — e.g. expired CDN URL),
          // invalidate cache & auto-retry ONCE instead of getting stuck silent or skipping!
          const curYt = st.currentYtTrack;
          if (
            curYt &&
            st.playback.position_secs < 4.0 &&
            (st.playback.duration_secs > 20 || curYt.duration_secs > 20) &&
            retriedPrematureId !== curYt.video_id
          ) {
            retriedPrematureId = curYt.video_id;
            api.invalidateYtCache(curYt.video_id).catch(() => {});
            st.playYtTrack(curYt, undefined, false);
            return;
          }

          if (Date.now() - lastTrackStartAt < 2500) return;

          if (st.repeatMode === "one" && st.queueIndex >= 0) {
            st.playQueueIndex(st.queueIndex);
          } else {
            st.nextTrack();
          }
        });

        listen<string>("harmonic:media-key", (ev) => {
          const st = get();
          switch (ev.payload) {
            case "play":
              api.resume();
              break;
            case "pause":
              api.pause();
              break;
            case "toggle":
              st.togglePlayPause();
              break;
            case "next":
              st.nextTrack();
              break;
            case "previous":
              st.prevTrack();
              break;
            case "stop":
              api.stop();
              break;
          }
        });
      }
    } catch (e) {
      console.error("Harmonic init error:", e);
      set({ initialized: true });
    }
  },

  loadYtHome: async (force = false) => {
    if (!isTauriEnv()) return;
    if (!force && get().ytHomeSections.length > 0) return;
    set({ ytHomeLoading: true });
    try {
      const sections = await api.ytHome();
      set({ ytHomeSections: sections });
    } catch (e) {
      get().showToast(`YT Music feed error: ${String(e)}`);
    } finally {
      set({ ytHomeLoading: false });
    }
  },

  searchYtMusic: async (query, filter, recordHistory = true) => {
    const q = query.trim();
    const f = filter ?? get().ytSearchFilter;
    set({ ytQuery: query, ytSearchFilter: f });
    if (!q) {
      set({ ytSearchResults: [] });
      return;
    }
    if (recordHistory) {
      const nextHist = [
        q,
        ...get().ytSearchHistory.filter((h) => h.toLowerCase() !== q.toLowerCase()),
      ].slice(0, 8);
      set({ ytSearchHistory: nextHist });
      saveLocalJson("vx_yt_search_history", nextHist);
    }
    if (!isTauriEnv()) return;
    set({ ytSearchLoading: true });
    try {
      const results = await api.ytSearch(q, f);
      set({ ytSearchResults: results });
    } catch (e) {
      get().showToast(`YT Music search failed: ${String(e)}`);
    } finally {
      set({ ytSearchLoading: false });
    }
  },

  clearYtSearchHistory: () => {
    set({ ytSearchHistory: [] });
    saveLocalJson("vx_yt_search_history", []);
  },

  toggleYtFavorite: async (track) => {
    const prev = !!get().ytFavoriteIds[track.video_id];
    const nextMap = { ...get().ytFavoriteIds, [track.video_id]: !prev };
    set({ ytFavoriteIds: nextMap });
    saveLocalJson("vx_yt_favs", nextMap);
    if (isTauriEnv()) {
      try {
        const dbId = await api.upsertYtTrackMetadata(
          track.video_id,
          track.title,
          track.artist,
          track.album,
          track.duration_secs,
          track.thumbnail_url
        );
        const fav = await api.toggleFavorite(dbId);
        set((s) => ({ ytFavoriteIds: { ...s.ytFavoriteIds, [track.video_id]: fav } }));
        get().showToast(fav ? `Liked "${track.title}"` : `Removed "${track.title}" from Loved Tracks`);
      } catch (e) {
        get().showToast(`Could not update favorite: ${String(e)}`);
      }
    } else {
      get().showToast(!prev ? `Liked "${track.title}"` : `Unliked "${track.title}"`);
    }
  },

  addYtTrackToPlaylist: async (playlistId, track) => {
    if (!isTauriEnv()) {
      get().showToast(`Added "${track.title}" to playlist`);
      return;
    }
    try {
      const dbId = await api.upsertYtTrackMetadata(
        track.video_id,
        track.title,
        track.artist,
        track.album,
        track.duration_secs,
        track.thumbnail_url
      );
      await api.addTrackToPlaylist(playlistId, dbId);
      const playlists = await api.listPlaylists();
      set({ playlists });
      get().showToast(`Added "${track.title}" to playlist`);
    } catch (e) {
      get().showToast(`Playlist error: ${String(e)}`);
    }
  },

  checkYtTrackQuality: async (track) => {
    if (!isTauriEnv()) {
      const q = get().bridgeConfig.stream_quality;
      const preview: YtQualityPreview = {
        video_id: track.video_id,
        source_tier: "yt_music_upsampled",
        is_true_lossless: false,
        is_upscaled: q !== "direct_native",
        badge_label: q === "flac24_96" ? "OPUS → 24/96 PCM" : q === "flac24_48" ? "OPUS → 24/48 PCM" : "YT LOSSY",
        detail_label: "YT Music Lossy Stream (Opus/AAC) → PCM Upsampled (Not True Lossless)",
      };
      set((s) => ({
        qualityPreviews: { ...s.qualityPreviews, [track.video_id]: preview },
      }));
      get().showToast(preview.detail_label);
      return;
    }

    set((s) => ({
      ytCheckingQualityIds: { ...s.ytCheckingQualityIds, [track.video_id]: true },
    }));
    try {
      const preview = await api.checkYtQuality(track.video_id, track.title, track.artist);
      set((s) => ({
        qualityPreviews: { ...s.qualityPreviews, [track.video_id]: preview },
      }));
      get().showToast(preview.detail_label);
    } catch (e) {
      get().showToast(`Quality check failed: ${String(e)}`);
    } finally {
      set((s) => {
        const next = { ...s.ytCheckingQualityIds };
        delete next[track.video_id];
        return { ytCheckingQualityIds: next };
      });
    }
  },

  playYtTrack: async (track, listContext, autoRadio = true) => {
    lastTrackStartAt = Date.now();
    set({
      ytResolvingId: track.video_id,
      currentTrack: null,
      currentYtTrack: track,
      currentRadio: null,
      lyricOffsetMs: 0,
      lyrics: null,
      lyricsLoading: true,
      relatedTracks: [],
    });

    const baseQueue: UnifiedQueueItem[] =
      listContext && listContext.length > 0
        ? listContext.map(ytToQueueItem)
        : [ytToQueueItem(track)];
    const startIdx = Math.max(
      0,
      baseQueue.findIndex((x) => x.id === track.video_id)
    );
    set({ queue: baseQueue, queueIndex: startIdx });

    if (!isTauriEnv()) {
      set({ ytResolvingId: null });
      return;
    }

    try {
      const resolved = await api.playYtTrack(
        track.video_id,
        track.title,
        track.artist,
        track.album,
        track.duration_secs
      );
      consecutiveStreamFailures = 0;resolveRetriedId = null;
      set({ lastResolvedStream: resolved, ytResolvingId: null });
      get().showToast(resolved.quality_label);
      get().loadHistoryAndFavorites();
      get().fetchLyricsForCurrent(
        `ytmusic://${track.video_id}`,
        track.title,
        track.artist,
        track.album,
        resolved.duration_secs || track.duration_secs,
        track.video_id
      );

      if (autoRadio) {
        fetchRelevantFallbackTracks(track.video_id, track.title, track.artist)
          .then((radioTracks) => {
            if (radioTracks.length > 0 && get().currentYtTrack?.video_id === track.video_id) {
              const existingIds = new Set(get().queue.map((q) => q.id));
              const additions = radioTracks
                .filter((r) => !existingIds.has(r.video_id))
                .slice(0, 18)
                .map(ytToQueueItem);
              if (additions.length > 0) {
                set((s) => ({ queue: [...s.queue, ...additions] }));
              }
            }
          })
          .catch(() => {})
          .finally(() => {
            get().fetchRelatedForCurrent(track.video_id, track.title, track.artist);
          });
      } else {
        get().fetchRelatedForCurrent(track.video_id, track.title, track.artist);
      }
    } catch (e) {
      set({ ytResolvingId: null });
      api.invalidateYtCache(track.video_id).catch(() => {});
      if (resolveRetriedId !== track.video_id) {
        resolveRetriedId = track.video_id;
        get().showToast("Gagal memuat, mencoba ulang...");
        await new Promise((r) => window.setTimeout(r, 400));
        if (get().currentYtTrack?.video_id === track.video_id) {
          return get().playYtTrack(track, listContext, autoRadio);
        }
        return;
      }
      resolveRetriedId = null;
      consecutiveStreamFailures += 1;
      const st = get();
      if (consecutiveStreamFailures <= 2 && st.queue.length > 1 && st.queueIndex + 1 < st.queue.length) {
        get().showToast(`${String(e)} — skipping to next track...`);
        window.setTimeout(() => get().nextTrack(), 600);
      } else {
        get().showToast(String(e));
      }
    }
  },

  downloadYtTrackFlac: async (track) => {
    if (!isTauriEnv()) return;
    set((s) => ({
      ytDownloadingIds: { ...s.ytDownloadingIds, [track.video_id]: true },
    }));
    get().showToast(`Mastering "${track.title}" to 24-bit FLAC...`);
    try {
      const saved = await api.downloadYtFlac(
        track.video_id,
        track.title,
        track.artist,
        track.album,
        track.thumbnail_url
      );
      await get().refreshLibrary();
      get().showToast(
        `Saved offline FLAC: ${saved.title} (${saved.bit_depth}-bit / ${Math.round(
          saved.sample_rate / 1000
        )} kHz)`
      );
    } catch (e) {
      get().showToast(`FLAC download failed: ${String(e)}`);
    } finally {
      set((s) => {
        const next = { ...s.ytDownloadingIds };
        delete next[track.video_id];
        return { ytDownloadingIds: next };
      });
    }
  },

  updateBridgeConfig: async (patch) => {
    const next = { ...get().bridgeConfig, ...patch };
    if (isTauriEnv()) {
      const saved = await api.setLosslessBridgeConfig(next);
      set({ bridgeConfig: saved });
      get().showToast("Saved Lossless Streaming & Bridge configuration");
    } else {
      set({ bridgeConfig: { ...next, password: "", has_password: Boolean(next.password || next.has_password) } });
    }
  },

  refreshToolStatus: async () => {
    if (!isTauriEnv()) return;
    const toolStatus = await api.getStreamingToolsStatus();
    set({ toolStatus });
  },

  refreshLibrary: async () => {
    if (!isTauriEnv()) return;
    const [tracks, watchedFolders, playlists, mostPlayed, recentlyPlayed, favoriteTracks] =
      await Promise.all([
        api.listTracks(),
        api.listWatchedFolders(),
        api.listPlaylists(),
        api.listMostPlayed(24).catch(() => []),
        api.listRecentlyPlayed(50).catch(() => []),
        api.listFavoriteTracks().catch(() => []),
      ]);
    set({ tracks, watchedFolders, playlists, mostPlayed, recentlyPlayed, favoriteTracks });
  },

  loadHistoryAndFavorites: async () => {
    if (!isTauriEnv()) return;
    const [mostPlayed, recentlyPlayed, favoriteTracks] = await Promise.all([
      api.listMostPlayed(24).catch(() => []),
      api.listRecentlyPlayed(50).catch(() => []),
      api.listFavoriteTracks().catch(() => []),
    ]);
    set({ mostPlayed, recentlyPlayed, favoriteTracks });
  },

  clearPlayHistory: async () => {
    if (isTauriEnv()) {
      await api.clearPlayHistory();
    }
    set({ mostPlayed: [], recentlyPlayed: [] });
    get().showToast("Cleared listening history");
  },

  setPlaylistCover: (playlistId, cover) => {
    const next = { ...get().playlistCovers, [playlistId]: cover };
    set({ playlistCovers: next });
    saveLocalJson("vx_playlist_covers", next);
  },

  importYtPlaylistAsCustom: async (pl, tracks) => {
    if (!isTauriEnv() || tracks.length === 0) return;
    try {
      const created = await api.createPlaylist(pl.title, pl.subtitle || "YouTube Music");
      if (pl.thumbnail_url) {
        get().setPlaylistCover(created.id, pl.thumbnail_url);
      }
      for (const t of tracks.slice(0, 40)) {
        const tid = await api.upsertYtTrackMetadata(
          t.video_id,
          t.title,
          t.artist,
          t.album,
          t.duration_secs,
          t.thumbnail_url
        );
        await api.addTrackToPlaylist(created.id, tid);
      }
      await get().refreshLibrary();
      get().showToast(`Saved "${pl.title}" (${tracks.length} tracks)`);
    } catch (e) {
      get().showToast(`Import failed: ${String(e)}`);
    }
  },

  playDbTrackSmart: async (track, list) => {
    if (track.path.startsWith("ytmusic://")) {
      const vid = track.path.replace("ytmusic://", "");
      const yt: YtTrack = {
        video_id: vid,
        title: track.title,
        artist: track.artist,
        album: track.album,
        duration_secs: Math.round(track.duration_secs),
        duration_text: "",
        thumbnail_url: track.artwork_path ?? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
        is_explicit: false,
      };
      const ytList = list
        ?.filter((x) => x.path.startsWith("ytmusic://"))
        .map((x) => {
          const id = x.path.replace("ytmusic://", "");
          return {
            video_id: id,
            title: x.title,
            artist: x.artist,
            album: x.album,
            duration_secs: Math.round(x.duration_secs),
            duration_text: "",
            thumbnail_url: x.artwork_path ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
            is_explicit: false,
          };
        });
      await get().playYtTrack(yt, ytList && ytList.length > 0 ? ytList : undefined, true);
    } else {
      const localList = list?.filter((x) => !x.path.startsWith("ytmusic://"));
      await get().playTrackInQueue(track, localList && localList.length > 0 ? localList : undefined);
    }
  },

  loadExplore: async (force = false) => {
    if (!force && get().exploreSections.length > 0) return;
    if (!isTauriEnv()) return;
    set({ exploreLoading: true });
    try {
      const [sections, recPls] = await Promise.all([
        api.ytExploreCharts().catch(() => []),
        api.ytRecommendedPlaylists().catch(() => []),
      ]);
      set({
        exploreSections: sections,
        recommendedPlaylists: recPls,
        exploreLoading: false,
      });
    } catch {
      set({ exploreLoading: false });
    }
  },

  scanFolder: async (path) => {
    set({ scanning: true });
    try {
      const count = await api.scanFolder(path);
      await get().refreshLibrary();
      get().showToast(`Indexed ${count} audio track${count === 1 ? "" : "s"}`);
      return count;
    } catch (e) {
      get().showToast(`Scan error: ${String(e)}`);
      return 0;
    } finally {
      set({ scanning: false });
    }
  },

  importFiles: async (paths) => {
    set({ scanning: true });
    try {
      const count = await api.importFiles(paths);
      await get().refreshLibrary();
      get().showToast(`Imported ${count} track${count === 1 ? "" : "s"}`);
      return count;
    } catch (e) {
      get().showToast(`Import error: ${String(e)}`);
      return 0;
    } finally {
      set({ scanning: false });
    }
  },

  rescanAll: async () => {
    set({ scanning: true });
    try {
      const count = await api.rescanAllFolders();
      await get().refreshLibrary();
      get().showToast(`Library refreshed (${count} tracks scanned)`);
    } finally {
      set({ scanning: false });
    }
  },

  removeFolder: async (path) => {
    await api.removeWatchedFolder(path);
    await get().refreshLibrary();
    get().showToast("Removed library folder");
  },

  toggleFavorite: async (trackId) => {
    const fav = await api.toggleFavorite(trackId);
    set((s) => ({
      tracks: s.tracks.map((t) => (t.id === trackId ? { ...t, is_favorite: fav } : t)),
      currentTrack:
        s.currentTrack?.id === trackId
          ? { ...s.currentTrack, is_favorite: fav }
          : s.currentTrack,
    }));
  },

  deleteTrack: async (trackId) => {
    if (isTauriEnv()) await api.deleteTrack(trackId);
    set((s) => ({ tracks: s.tracks.filter((t) => t.id !== trackId) }));
    get().showToast("Removed track from library");
  },

  addCustomRadioStation: (station) => {
    const next = [station, ...get().customRadioStations];
    set({ customRadioStations: next });
    saveLocalJson("vx_custom_radios", next);
    get().showToast(`Saved radio station "${station.name}"`);
  },

  deleteCustomRadioStation: (id) => {
    const next = get().customRadioStations.filter((r) => r.id !== id);
    set({ customRadioStations: next });
    saveLocalJson("vx_custom_radios", next);
    get().showToast("Deleted custom radio station");
  },

  toggleFavoriteRadio: (id) => {
    const next = { ...get().favoriteRadioIds, [id]: !get().favoriteRadioIds[id] };
    set({ favoriteRadioIds: next });
    saveLocalJson("vx_fav_radios", next);
  },

  createPlaylist: async (name, desc) => {
    await api.createPlaylist(name, desc);
    const playlists = await api.listPlaylists();
    set({ playlists });
    get().showToast(`Created playlist "${name}"`);
  },

  deletePlaylist: async (id) => {
    await api.deletePlaylist(id);
    const playlists = await api.listPlaylists();
    set({ playlists });
    get().showToast("Deleted playlist");
  },

  renamePlaylist: async (id, name, desc) => {
    if (isTauriEnv()) {
      await api.renamePlaylist(id, name, desc);
      const playlists = await api.listPlaylists();
      set({ playlists });
    }
    get().showToast(`Renamed playlist to "${name}"`);
  },

  addTrackToPlaylist: async (playlistId, trackId) => {
    await api.addTrackToPlaylist(playlistId, trackId);
    const playlists = await api.listPlaylists();
    set({ playlists });
    get().showToast("Added to playlist");
  },

  reorderPlaylistTracks: async (playlistId, orderedIds) => {
    if (isTauriEnv()) {
      await api.reorderPlaylistTracks(playlistId, orderedIds);
    }
  },

  playTrackInQueue: async (track, newQueue) => {
    const st = get();
    const list = newQueue ?? st.tracks;
    const unified = list.map(localToQueueItem);
    const idx = Math.max(
      0,
      unified.findIndex((t) => t.id === track.id)
    );
    lastRecordedTrackId = null;

    set({
      queue: unified,
      queueIndex: idx,
      currentTrack: track,
      currentYtTrack: null,
      currentRadio: null,
      lastResolvedStream: null,
      lyricOffsetMs: 0,
    });

    if (isTauriEnv()) {
      await api.playTrack(track.id);
      const nextItem =
        idx + 1 < unified.length
          ? unified[idx + 1]
          : st.repeatMode === "all"
          ? unified[0]
          : null;
      api
        .preloadNextTrack(nextItem?.kind === "local" ? nextItem.id : null)
        .catch(() => {});
      get().fetchLyricsForCurrent(
        track.path,
        track.title,
        track.artist,
        track.album,
        track.duration_secs,
        track.id
      );
      get().fetchRelatedForCurrent(null, track.title, track.artist);
    }
  },

  playQueueIndex: async (index) => {
    const st = get();
    if (index < 0 || index >= st.queue.length) return;
    lastTrackStartAt = Date.now();
    const item = st.queue[index];
    set({ queueIndex: index });

    if (item.kind === "local" && item.localTrack) {
      lastRecordedTrackId = null;
      set({
        currentTrack: item.localTrack,
        currentYtTrack: null,
        currentRadio: null,
        lastResolvedStream: null,
        lyricOffsetMs: 0,
      });
      if (isTauriEnv()) {
        await api.playTrack(item.localTrack.id);
        const after = index + 1 < st.queue.length ? st.queue[index + 1] : null;
        api
          .preloadNextTrack(after?.kind === "local" ? after.id : null)
          .catch(() => {});
        get().fetchLyricsForCurrent(
          item.localTrack.path,
          item.title,
          item.artist,
          item.album,
          item.duration_secs,
          item.id
        );
      }
    } else if (item.kind === "yt" && item.ytTrack) {
      const yt = item.ytTrack;
      set({
        ytResolvingId: yt.video_id,
        currentTrack: null,
        currentYtTrack: yt,
        currentRadio: null,
        lyricOffsetMs: 0,
      });
      if (isTauriEnv()) {
        try {
          const resolved = await api.playYtTrack(
            yt.video_id,
            yt.title,
            yt.artist,
            yt.album,
            yt.duration_secs
          );
          consecutiveStreamFailures = 0;resolveRetriedId = null;
          set({ lastResolvedStream: resolved, ytResolvingId: null });
          get().fetchLyricsForCurrent(
            `ytmusic://${yt.video_id}`,
            yt.title,
            yt.artist,
            yt.album,
            resolved.duration_secs || yt.duration_secs,
            yt.video_id
          );
          get().fetchRelatedForCurrent(yt.video_id, yt.title, yt.artist);
        } catch (e) {
          set({ ytResolvingId: null });
          api.invalidateYtCache(yt.video_id).catch(() => {});
          consecutiveStreamFailures += 1;
          const cur = get();
          if (consecutiveStreamFailures <= 2 && cur.queue.length > 1 && index + 1 < cur.queue.length) {
            get().showToast(`${String(e)} — skipping to next track...`);
            window.setTimeout(() => get().nextTrack(), 600);
          } else {
            get().showToast(String(e));
          }
        }
      }
    }
  },

  playRadioStation: async (station) => {
    set({
      currentTrack: null,
      currentYtTrack: null,
      currentRadio: station,
      lastResolvedStream: null,
      lyrics: null,
    });
    if (isTauriEnv()) {
      try {
        await api.preloadNextTrack(null);
        await api.playStream(station.id, station.stream_url, station.name, station.genre);
        get().showToast(`Tuning into ${station.name}`);
      } catch (e) {
        get().showToast(`Stream error: ${String(e)}`);
      }
    }
  },

  togglePlayPause: async () => {
    const st = get();
    if (!isTauriEnv()) return;
    if (st.playback.is_playing) {
      await api.pause();
    } else if (st.currentTrack || st.currentYtTrack || st.currentRadio) {
      await api.resume();
    } else if (st.tracks.length > 0) {
      await st.playTrackInQueue(st.tracks[0], st.tracks);
    } else if (st.ytHomeSections[0]?.items[0]) {
      await st.playYtTrack(st.ytHomeSections[0].items[0], st.ytHomeSections[0].items);
    }
  },

  nextTrack: async () => {
    const st = get();
    if (st.queue.length === 0) return;
    let nextIdx: number;
    if (st.shuffle) {
      nextIdx = Math.floor(Math.random() * st.queue.length);
    } else if (st.queueIndex + 1 < st.queue.length) {
      nextIdx = st.queueIndex + 1;
    } else if (st.repeatMode === "all") {
      nextIdx = 0;
    } else {
      return;
    }
    await st.playQueueIndex(nextIdx);
  },

  prevTrack: async () => {
    const st = get();
    if (st.playback.position_secs > 3.5) {
      await api.seek(0);
      return;
    }
    if (st.queue.length === 0) return;
    const prevIdx =
      st.queueIndex > 0
        ? st.queueIndex - 1
        : st.repeatMode === "all"
        ? st.queue.length - 1
        : 0;
    await st.playQueueIndex(prevIdx);
  },

  seek: async (secs) => {
    const clamped = Math.max(0, secs);
    // Optimistically update playback.position_secs immediately so lyrics snap on frame 0
    set((s) => ({ playback: { ...s.playback, position_secs: clamped } }));
    if (!isTauriEnv()) return;
    // Debounce rapid scrubber drags (90ms) so FFmpeg never spawns back-to-back processes or stalls
    if (seekDebounceTimer !== null) {
      window.clearTimeout(seekDebounceTimer);
    }
    seekDebounceTimer = window.setTimeout(() => {
      seekDebounceTimer = null;
      api.seek(clamped).catch(() => {});
    }, 90);
  },

  setVolume: async (vol) => {
    const clamped = Math.max(0, Math.min(1, vol));
    set((s) => ({ playback: { ...s.playback, volume: clamped, muted: false } }));
    if (isTauriEnv()) {
      await api.setMuted(false);
      await api.setVolume(clamped);
    }
  },

  toggleMute: async () => {
    const next = !get().playback.muted;
    set((s) => ({ playback: { ...s.playback, muted: next } }));
    if (isTauriEnv()) await api.setMuted(next);
  },

  toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),

  cycleRepeat: () =>
    set((s) => ({
      repeatMode:
        s.repeatMode === "off" ? "all" : s.repeatMode === "all" ? "one" : "off",
    })),

  addToQueue: (track) => {
    set((s) => ({ queue: [...s.queue, localToQueueItem(track)] }));
    get().showToast(`Queued "${track.title}"`);
  },

  addYtToQueue: (track) => {
    set((s) => ({ queue: [...s.queue, ytToQueueItem(track)] }));
    get().showToast(`Queued YT Music: "${track.title}"`);
  },

  playNextLocal: (track) => {
    set((s) => {
      const next = [...s.queue];
      const insertAt = s.queueIndex >= 0 ? s.queueIndex + 1 : 0;
      next.splice(insertAt, 0, localToQueueItem(track));
      return { queue: next };
    });
    get().showToast(`Playing next: "${track.title}"`);
  },

  playNextYt: (track) => {
    set((s) => {
      const next = [...s.queue];
      const insertAt = s.queueIndex >= 0 ? s.queueIndex + 1 : 0;
      next.splice(insertAt, 0, ytToQueueItem(track));
      return { queue: next };
    });
    get().showToast(`Playing next: "${track.title}"`);
  },

  removeFromQueue: (index) => {
    set((s) => {
      const next = s.queue.filter((_, i) => i !== index);
      let nextIdx = s.queueIndex;
      if (index < s.queueIndex) nextIdx -= 1;
      else if (index === s.queueIndex) nextIdx = Math.min(nextIdx, next.length - 1);
      return { queue: next, queueIndex: nextIdx };
    });
  },

  moveQueueItem: (fromIdx, toIdx) => {
    set((s) => {
      if (fromIdx < 0 || toIdx < 0 || fromIdx >= s.queue.length || toIdx >= s.queue.length || fromIdx === toIdx) {
        return s;
      }
      const next = [...s.queue];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      let nextIdx = s.queueIndex;
      if (s.queueIndex === fromIdx) nextIdx = toIdx;
      else if (fromIdx < s.queueIndex && toIdx >= s.queueIndex) nextIdx -= 1;
      else if (fromIdx > s.queueIndex && toIdx <= s.queueIndex) nextIdx += 1;
      return { queue: next, queueIndex: nextIdx };
    });
  },

  clearQueue: () => {
    set({ queue: [], queueIndex: -1 });
    get().showToast("Cleared playback queue");
  },

  saveQueueAsPlaylist: async (name) => {
    const q = get().queue;
    if (q.length === 0) return;
    if (!isTauriEnv()) {
      get().showToast(`Saved ${q.length} queued tracks as "${name}"`);
      return;
    }
    try {
      const pl = await api.createPlaylist(name, `Saved from queue (${q.length} tracks)`);
      for (const item of q) {
        if (item.kind === "local" && item.localTrack) {
          await api.addTrackToPlaylist(pl.id, item.localTrack.id);
        } else if (item.kind === "yt" && item.ytTrack) {
          const yt = item.ytTrack;
          const dbId = await api.upsertYtTrackMetadata(
            yt.video_id,
            yt.title,
            yt.artist,
            yt.album,
            yt.duration_secs,
            yt.thumbnail_url
          );
          await api.addTrackToPlaylist(pl.id, dbId);
        }
      }
      const playlists = await api.listPlaylists();
      set({ playlists });
      get().showToast(`Saved queue (${q.length} tracks) as "${name}"`);
    } catch (e) {
      get().showToast(`Save queue failed: ${String(e)}`);
    }
  },

  updateDsp: async (patch) => {
    const next: DspConfig = { ...get().dsp, ...patch };
    set({ dsp: next });
    if (isTauriEnv()) {
      await api.setDspConfig(next);
      const curve = await api.getEqCurve(next);
      set({ eqCurve: curve });
    }
  },

  refreshDevices: async () => {
    if (!isTauriEnv()) return;
    const devices = await api.listAudioDevices();
    set({ devices });
  },

  savePreset: async (name) => {
    if (!name.trim()) return;
    await api.saveDspPreset(name.trim(), "Custom", get().dsp);
    const customPresets = await api.listDspPresets();
    set({ customPresets });
    get().showToast(`Saved DSP preset "${name.trim()}"`);
  },

  deletePreset: async (name) => {
    await api.deleteDspPreset(name);
    const customPresets = await api.listDspPresets();
    set({ customPresets });
    get().showToast(`Deleted preset "${name}"`);
  },

  applyCollabTheme: async (theme, applySound) => {
    const mode = theme.colorScheme;
    const adaptive = get().appSettings.adaptiveArtworkColors ? get().adaptiveAccent : null;
    applyCollabThemeToDocument(theme, mode, adaptive);
    set({ activeTheme: theme, colorSchemeMode: mode, visualizerStyle: theme.visualizer });
    saveLocalJson("vx_active_theme_id", theme.id);
    saveLocalJson("vx_color_scheme_mode", mode);
    if (isTauriEnv()) {
      api.setSetting("collab_theme_id", theme.id).catch(() => {});
      api.setSetting("color_scheme_mode", mode).catch(() => {});
      if (applySound && Object.keys(theme.dspPatch).length > 0) {
        await get().updateDsp(theme.dspPatch);
      }
    }
    get().showToast(
      applySound && Object.keys(theme.dspPatch).length > 0
        ? `Applied "${theme.name}" + ${theme.soundSignatureName}`
        : `Applied visual theme "${theme.name}"`
    );
  },

  previewThemeLive: (theme) => {
    const adaptive = get().appSettings.adaptiveArtworkColors ? get().adaptiveAccent : null;
    applyCollabThemeToDocument(theme, theme.colorScheme, adaptive);
    set({ activeTheme: theme, colorSchemeMode: theme.colorScheme, visualizerStyle: theme.visualizer });
  },

  saveCustomTheme: async (theme) => {
    const tagged: CollabTheme = { ...theme, isCustom: true };
    const existing = get().customThemes;
    const idx = existing.findIndex((t) => t.id === tagged.id);
    const next =
      idx >= 0 ? existing.map((t, i) => (i === idx ? tagged : t)) : [tagged, ...existing];
    set({
      customThemes: next,
      activeTheme: tagged,
      colorSchemeMode: tagged.colorScheme,
      visualizerStyle: tagged.visualizer,
    });
    applyCollabThemeToDocument(tagged, tagged.colorScheme);
    saveLocalJson("vx_custom_themes", next);
    saveLocalJson("vx_active_theme_id", tagged.id);
    saveLocalJson("vx_color_scheme_mode", tagged.colorScheme);
    if (isTauriEnv()) {
      await api.setSetting("custom_themes_json", JSON.stringify(next));
      await api.setSetting("collab_theme_id", tagged.id);
      await api.setSetting("color_scheme_mode", tagged.colorScheme);
    }
    get().showToast(`Saved custom theme "${tagged.name}"`);
  },

  deleteCustomTheme: async (id) => {
    const next = get().customThemes.filter((t) => t.id !== id);
    const fallback = get().activeTheme.id === id ? COLLAB_THEMES[0] : get().activeTheme;
    set({ customThemes: next, activeTheme: fallback });
    applyCollabThemeToDocument(fallback, fallback.colorScheme);
    saveLocalJson("vx_custom_themes", next);
    if (isTauriEnv()) {
      await api.setSetting("custom_themes_json", JSON.stringify(next));
    }
    get().showToast("Deleted custom theme");
  },

  duplicateThemeToStudio: (theme) => {
    set({ draftTheme: theme, activeTab: "themestudio" });
  },

  importCustomThemeJson: async (jsonStr) => {
    try {
      const parsed = JSON.parse(jsonStr) as Partial<CollabTheme>;
      if (!parsed.bg || !parsed.accent || !parsed.accent2) {
        get().showToast("Invalid theme JSON: missing bg/accent fields");
        return null;
      }
      const imported: CollabTheme = {
        ...COLLAB_THEMES[0],
        ...parsed,
        id: `custom-${Date.now()}`,
        name: parsed.name || "Imported Custom Theme",
        curator: "Imported Theme",
        isCustom: true,
        colorScheme: parsed.colorScheme === "light" ? "light" : "dark",
      };
      await get().saveCustomTheme(imported);
      return imported;
    } catch {
      get().showToast("Could not parse JSON theme file");
      return null;
    }
  },

  setColorSchemeMode: (mode) => {
    const theme = get().activeTheme;
    const adaptive = get().appSettings.adaptiveArtworkColors ? get().adaptiveAccent : null;
    applyCollabThemeToDocument(theme, mode, adaptive);
    set({ colorSchemeMode: mode });
    saveLocalJson("vx_color_scheme_mode", mode);
    if (isTauriEnv()) {
      api.setSetting("color_scheme_mode", mode).catch(() => {});
    }
  },

  cycleColorSchemeMode: () => {
    const cur = get().colorSchemeMode;
    const next: ColorSchemeMode = cur === "dark" ? "light" : cur === "light" ? "auto" : "dark";
    get().setColorSchemeMode(next);
    get().showToast(
      next === "light"
        ? "Appearance: Light Mode"
        : next === "dark"
        ? "Appearance: Dark Mode"
        : "Appearance: Auto (Follow System)"
    );
  },

  updateAppSettings: async (patch) => {
    const next = { ...get().appSettings, ...patch };
    set({ appSettings: next });
    document.documentElement.setAttribute(
      "data-reduce-motion",
      next.reduceMotion ? "true" : "false"
    );
    const adaptive = next.adaptiveArtworkColors ? get().adaptiveAccent : null;
    applyCollabThemeToDocument(get().activeTheme, get().colorSchemeMode, adaptive);
    saveLocalJson("vx_app_settings", next);
    if (isTauriEnv()) {
      await api.setSetting("app_settings_json", JSON.stringify(next));
    }
  },

  setAdaptiveAccent: (colors) => {
    set({ adaptiveAccent: colors });
    if (get().appSettings.adaptiveArtworkColors) {
      applyCollabThemeToDocument(get().activeTheme, get().colorSchemeMode, colors);
    }
  },

  clearAppCache: async () => {
    if (isTauriEnv()) {
      const msg = await api.clearAppCache();
      get().showToast(msg);
    } else {
      get().showToast("Cleared local browser cache");
    }
  },

  loadWrapped: async (period) => {
    const p = period ?? get().wrappedPeriod;
    set({ wrappedPeriod: p });
    if (!isTauriEnv()) return;
    try {
      const wrappedStats = await api.getWrappedStats(p);
      set({ wrappedStats });
    } catch (e) {
      console.error("Wrapped stats error:", e);
    }
  },

  fetchLyricsForCurrent: async (
    path,
    title,
    artist,
    album,
    duration,
    id,
    forceRefresh = false
  ) => {
    if (!isTauriEnv()) return;
    set({ lyricsLoading: true });
    if (!forceRefresh) {
      set({ lyrics: null, lyricsCandidates: [] });
    }
    try {
      const videoId = path.startsWith("ytmusic://") ? path.replace("ytmusic://", "") : null;
      const includeOptional = !!get().appSettings.extraLyricsProviders;
      const bundle = await api.getLyricsCandidates(
        path,
        videoId,
        title,
        artist,
        album,
        duration,
        forceRefresh,
        includeOptional
      );
      const curId = get().currentTrack?.id ?? get().currentYtTrack?.video_id;
      if (curId === id) {
        const active =
          bundle.candidates.find((c) => c.id === bundle.selected_id) ??
          bundle.candidates[0] ??
          null;
        set({
          lyrics: active,
          lyricsCandidates: bundle.candidates,
          lyricsTrackKey: bundle.track_key,
          lyricOffsetMs: bundle.offset_ms,
          lyricsLoading: false,
        });
      }
    } catch {
      set({ lyricsLoading: false });
    }
  },

  refetchLyrics: async () => {
    const lt = get().currentTrack;
    const yt = get().currentYtTrack;
    if (yt) {
      await get().fetchLyricsForCurrent(
        `ytmusic://${yt.video_id}`,
        yt.title,
        yt.artist,
        yt.album,
        yt.duration_secs || get().playback.duration_secs,
        yt.video_id,
        true
      );
      get().showToast("Refreshed lyrics from all enabled sources");
    } else if (lt) {
      await get().fetchLyricsForCurrent(
        lt.path,
        lt.title,
        lt.artist,
        lt.album,
        lt.duration_secs,
        lt.id,
        true
      );
      get().showToast("Refreshed lyrics from all enabled sources");
    }
  },

  selectLyricsCandidate: async (sourceId) => {
    const found = get().lyricsCandidates.find((c) => c.id === sourceId);
    if (!found) return;
    set({ lyrics: found });
    const key = get().lyricsTrackKey;
    if (key && isTauriEnv()) {
      api.selectLyricsSource(key, sourceId).catch(() => {});
    }
    get().showToast(`Switched lyrics source to ${found.source}`);
  },

  importManualLyrics: async (rawContent) => {
    if (!rawContent.trim()) return;
    const key = get().lyricsTrackKey;
    const dur = get().playback.duration_secs || get().currentTrack?.duration_secs || 240;
    if (!isTauriEnv() || !key) {
      get().showToast("Play a track in the desktop app to import manual lyrics");
      return;
    }
    try {
      const res = await api.importManualLyrics(key, rawContent, dur);
      set((s) => {
        const others = s.lyricsCandidates.filter((c) => c.id !== "manual");
        return {
          lyrics: res,
          lyricsCandidates: [res, ...others],
        };
      });
      get().showToast(`Imported manual lyrics (${res.lines.length} lines)`);
    } catch (e) {
      get().showToast(`Import failed: ${String(e)}`);
    }
  },

  fetchRelatedForCurrent: async (videoId, title, artist) => {
    if (!isTauriEnv()) return;
    set({ relatedLoading: true });
    try {
      const raw = await api.ytRelated(videoId, artist, title);
      // Deduplicate against Up Next queue so Related ALWAYS offers distinct recommendations
      const upNextIds = new Set(get().queue.map((q) => q.id));
      if (videoId) upNextIds.add(videoId);
      const distinct = raw.filter((r) => !upNextIds.has(r.video_id));
      set({
        relatedTracks: distinct.length > 0 ? distinct : raw,
        relatedLoading: false,
      });
    } catch {
      set({ relatedLoading: false });
    }
  },

  refreshSmartUpNext: async () => {
    if (!isTauriEnv()) return;
    const yt = get().currentYtTrack;
    const local = get().currentTrack;
    if (yt) {
      try {
        const matched = await api.ytWatchNext(yt.video_id);
        if (matched.length > 0) {
          const curItem = ytToQueueItem(yt);
          const nextQueue = [curItem, ...matched.map(ytToQueueItem)];
          set({ queue: nextQueue, queueIndex: 0 });
          get().showToast(`Updated Up Next with ${matched.length} vibe-matched tracks`);
          get().fetchRelatedForCurrent(yt.video_id, yt.title, yt.artist);
        }
      } catch (e) {
        get().showToast(`Auto-match error: ${String(e)}`);
      }
    } else if (local) {
      try {
        const q = `${local.artist} ${local.genre || ""} similar songs`.trim();
        const found = await api.ytSearch(q, "songs");
        if (found.length > 0) {
          const curItem = localToQueueItem(local);
          set({
            queue: [curItem, ...found.slice(0, 20).map(ytToQueueItem)],
            queueIndex: 0,
          });
          get().showToast(`Matched ${Math.min(20, found.length)} similar tracks to Up Next`);
        }
      } catch (e) {
        get().showToast(`Auto-match error: ${String(e)}`);
      }
    }
  },
}));
