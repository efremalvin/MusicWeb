import React, { useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { open } from "@tauri-apps/plugin-dialog";
import {
  Play,
  Heart,
  FolderPlus,
  FileAudio,
  ListPlus,
  Trash2,
  Disc3,
  Plus,
  Sparkles,
  Search,
  LayoutGrid,
  List,
  ArrowUpDown,
} from "lucide-react";
import { useVoxtronaStore } from "../store/useVoxtronaStore";
import { artworkToUrl, formatSampleRate, formatTime, isTauriEnv } from "../lib/api";
import { Track } from "../types";

type LibrarySubView = "songs" | "albums" | "artists" | "folders";
type QualityFilter = "all" | "lossless" | "hires" | "favorites";
type SortBy = "title" | "artist" | "recent" | "quality";

export const LibraryPage: React.FC = () => {
  const {
    tracks,
    watchedFolders,
    playlists,
    libraryFilter,
    setLibraryFilter,
    currentTrack,
    playback,
    playTrackInQueue,
    toggleFavorite,
    addToQueue,
    addTrackToPlaylist,
    scanFolder,
    importFiles,
    removeFolder,
    deleteTrack,
    openContextMenu,
  } = useVoxtronaStore();

  const [subView, setSubView] = useState<LibrarySubView>("songs");
  const [filter, setFilter] = useState<QualityFilter>("all");
  const [sortBy, setSortBy] = useState<SortBy>("title");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const [playlistMenuTrackId, setPlaylistMenuTrackId] = useState<string | null>(null);

  const filteredTracks = useMemo(() => {
    const q = libraryFilter.trim().toLowerCase();
    const list = tracks.filter((t) => {
      if (filter === "lossless" && !t.is_lossless) return false;
      if (filter === "hires" && !t.is_hires) return false;
      if (filter === "favorites" && !t.is_favorite) return false;
      if (selectedGroup) {
        if (subView === "albums" && t.album !== selectedGroup) return false;
        if (subView === "artists" && t.artist !== selectedGroup) return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q) ||
        t.codec.toLowerCase().includes(q) ||
        `${t.bit_depth}-bit`.includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === "artist") return a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title);
      if (sortBy === "recent") return b.added_at - a.added_at;
      if (sortBy === "quality") {
        const qa = (a.is_hires ? 2 : a.is_lossless ? 1 : 0) * 1000000 + a.sample_rate;
        const qb = (b.is_hires ? 2 : b.is_lossless ? 1 : 0) * 1000000 + b.sample_rate;
        return qb - qa;
      }
      return a.title.localeCompare(b.title);
    });
  }, [tracks, filter, libraryFilter, selectedGroup, subView, sortBy]);

  const albums = useMemo(() => {
    const map = new Map<string, { name: string; artist: string; artwork: string | null; count: number; isHires: boolean }>();
    for (const t of tracks) {
      const existing = map.get(t.album);
      if (existing) {
        existing.count += 1;
        if (t.is_hires) existing.isHires = true;
      } else {
        map.set(t.album, {
          name: t.album,
          artist: t.album_artist || t.artist,
          artwork: t.artwork_path,
          count: 1,
          isHires: t.is_hires,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [tracks]);

  const artists = useMemo(() => {
    const map = new Map<string, { name: string; count: number; albums: Set<string>; artwork: string | null }>();
    for (const t of tracks) {
      const existing = map.get(t.artist);
      if (existing) {
        existing.count += 1;
        existing.albums.add(t.album);
      } else {
        map.set(t.artist, {
          name: t.artist,
          count: 1,
          albums: new Set([t.album]),
          artwork: t.artwork_path,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [tracks]);

  const scrollParentRef = useRef<HTMLDivElement | null>(null);
  const rowVirtualizer = useVirtualizer({
    count: filteredTracks.length,
    getScrollElement: () => scrollParentRef.current,
    estimateSize: () => 56,
    overscan: 12,
  });

  const handleImportFolder = async () => {
    if (!isTauriEnv()) return;
    const dir = await open({ directory: true, multiple: false });
    if (typeof dir === "string" && dir) await scanFolder(dir);
  };

  const handleImportFiles = async () => {
    if (!isTauriEnv()) return;
    const files = await open({
      multiple: true,
      filters: [
        {
          name: "Audio Files",
          extensions: ["flac", "wav", "alac", "aiff", "mp3", "m4a", "aac", "ogg", "opus"],
        },
      ],
    });
    if (Array.isArray(files) && files.length > 0) {
      await importFiles(files as string[]);
    } else if (typeof files === "string") {
      await importFiles([files]);
    }
  };

  const renderTrackRow = (track: Track, idx: number, style?: React.CSSProperties) => {
    const active = currentTrack?.id === track.id;
    const art = artworkToUrl(track.artwork_path);

    return (
      <div
        key={track.id}
        style={style}
        onDoubleClick={() => playTrackInQueue(track, filteredTracks)}
        onContextMenu={(e) => {
          e.preventDefault();
          openContextMenu(e.clientX, e.clientY, { kind: "local", track });
        }}
        className={`group flex items-center gap-3 px-4 rounded-xl transition cursor-pointer ${
          active
            ? "bg-surface-3 border border-[var(--vx-accent)]/40"
            : "hover:bg-surface-3 border border-transparent"
        }`}
      >
        <button
          onClick={() => playTrackInQueue(track, filteredTracks)}
          className="w-7 text-center text-xs font-mono-tech text-subtle group-hover:text-primary cursor-pointer"
        >
          {active && playback.is_playing ? (
            <Sparkles className="w-3.5 h-3.5 text-[var(--vx-accent-2)] inline animate-pulse" />
          ) : (
            <span className="group-hover:hidden">{idx + 1}</span>
          )}
          <Play className="w-3.5 h-3.5 hidden group-hover:inline fill-current" />
        </button>

        <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 bg-surface-3 border border-border-strong">
          {art ? (
            <img src={art} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-surface-3">
              <Disc3 className="w-4 h-4 text-subtle" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className={`text-sm font-medium truncate ${active ? "text-[var(--vx-accent-2)]" : "text-primary"}`}>
            {track.title}
          </div>
          <div className="text-xs text-muted truncate">
            {track.artist} • {track.album}
          </div>
        </div>

        {/* Technical Lossless / Hi-Res Pill */}
        <div className="hidden md:flex items-center gap-1.5 shrink-0">
          <span
            className="text-[10px] font-mono-tech px-2 py-0.5 rounded-md font-semibold"
            style={{
              background: track.is_hires
                ? "rgba(245, 158, 11, 0.16)"
                : track.is_lossless
                ? "rgba(56, 189, 248, 0.16)"
                : "rgba(255, 255, 255, 0.06)",
              color: track.is_hires
                ? "#fcd34d"
                : track.is_lossless
                ? "#7dd3fc"
                : "#a1a1aa",
            }}
          >
            {track.is_hires ? "HI-RES " : ""}
            {track.codec} {track.bit_depth}/{formatSampleRate(track.sample_rate)}
          </span>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 shrink-0 relative">
          <button
            onClick={(e) => {
              e.stopPropagation();
              toggleFavorite(track.id);
            }}
            className="p-1.5 rounded-lg hover:bg-surface-3 cursor-pointer"
            title="Favorite"
          >
            <Heart
              className={`w-3.5 h-3.5 ${
                track.is_favorite ? "fill-danger text-danger" : "text-subtle"
              }`}
            />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              addToQueue(track);
            }}
            className="p-1.5 rounded-lg text-subtle hover:text-primary hover:bg-surface-3 cursor-pointer"
            title="Add to Queue"
          >
            <ListPlus className="w-3.5 h-3.5" />
          </button>
          {playlists.length > 0 && (
            <div className="relative">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setPlaylistMenuTrackId(playlistMenuTrackId === track.id ? null : track.id);
                }}
                className="p-1.5 rounded-lg text-subtle hover:text-primary hover:bg-surface-3 cursor-pointer"
                title="Add to Playlist"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              {playlistMenuTrackId === track.id && (
                <div className="absolute right-0 top-8 z-30 w-44 rounded-xl vx-glass-strong p-1.5 shadow-2xl">
                  {playlists.map((pl) => (
                    <button
                      key={pl.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        addTrackToPlaylist(pl.id, track.id);
                        setPlaylistMenuTrackId(null);
                      }}
                      className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-surface-3 text-primary truncate cursor-pointer"
                    >
                      + {pl.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <button
            onClick={(e) => {
              e.stopPropagation();
              deleteTrack(track.id);
            }}
            className="p-1.5 rounded-lg text-subtle hover:text-danger hover:bg-danger/10 cursor-pointer opacity-0 group-hover:opacity-100 transition"
            title="Remove from Library"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <span className="w-11 text-right text-xs font-mono-tech text-subtle">
            {formatTime(track.duration_secs)}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="h-full flex flex-col p-6 max-w-7xl mx-auto gap-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div>
          <h1 className="font-display font-bold text-2xl text-primary">Music Library</h1>
          <p className="text-xs text-muted">
            {filteredTracks.length} tracks shown • Supports FLAC, WAV, ALAC, AIFF, MP3, AAC, OGG, OPUS
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={libraryFilter}
              onChange={(e) => setLibraryFilter(e.target.value)}
              placeholder="Filter local library..."
              className="w-48 h-8 pl-8 pr-3 rounded-xl text-xs bg-surface-3 border border-border-strong text-primary placeholder:text-subtle focus:outline-none focus:border-[var(--vx-accent)]"
            />
          </div>
          <button
            onClick={handleImportFiles}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-surface-3 hover:bg-surface-3 text-primary border border-border-strong cursor-pointer"
          >
            <FileAudio className="w-3.5 h-3.5 text-info" /> Import Files
          </button>
          <button
            onClick={handleImportFolder}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
            style={{
              background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
            }}
          >
            <FolderPlus className="w-3.5 h-3.5" /> Add Folder
          </button>
        </div>
      </div>

      {/* Sub-view Tabs + Quality Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="inline-flex p-1 rounded-xl bg-surface-3 border border-border-subtle">
          {(["songs", "albums", "artists", "folders"] as LibrarySubView[]).map((tab) => (
            <button
              key={tab}
              onClick={() => {
                setSubView(tab);
                setSelectedGroup(null);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${
                subView === tab
                  ? "bg-surface-3 text-primary"
                  : "text-muted hover:text-primary"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            {(
              [
                ["all", "All"],
                ["lossless", "Lossless"],
                ["hires", "Hi-Res 24-bit+"],
                ["favorites", "Favorites"],
              ] as [QualityFilter, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setFilter(id)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                  filter === id
                    ? "bg-[var(--vx-accent)]/18 border-[var(--vx-accent)] text-primary"
                    : "bg-surface-3 border-border-subtle text-muted hover:text-primary"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {subView === "songs" && (
            <div className="flex items-center gap-1.5">
              <div className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-surface-3 border border-border-subtle">
                <ArrowUpDown className="w-3 h-3 text-muted" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortBy)}
                  className="bg-transparent text-xs text-primary focus:outline-none cursor-pointer"
                >
                  <option value="title">Title A–Z</option>
                  <option value="artist">Artist A–Z</option>
                  <option value="recent">Recently Added</option>
                  <option value="quality">Highest Quality</option>
                </select>
              </div>
              <div className="inline-flex p-0.5 rounded-xl bg-surface-3 border border-border-subtle">
                <button
                  onClick={() => setViewMode("list")}
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    viewMode === "list" ? "bg-[var(--vx-accent)] text-white" : "text-muted hover:text-primary"
                  }`}
                  title="List View"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setViewMode("grid")}
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    viewMode === "grid" ? "bg-[var(--vx-accent)] text-white" : "text-muted hover:text-primary"
                  }`}
                  title="Grid View"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {selectedGroup && (
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setSelectedGroup(null)}
            className="text-xs px-3 py-1 rounded-full bg-surface-3 text-info hover:bg-surface-3 cursor-pointer"
          >
            ← Back to all {subView}
          </button>
          <span className="text-sm font-semibold text-primary">{selectedGroup}</span>
        </div>
      )}

      {/* Content Area */}
      {subView === "folders" ? (
        <div className="space-y-3">
          {watchedFolders.length === 0 ? (
            <div className="rounded-3xl p-12 vx-glass text-center space-y-3">
              <FolderPlus className="w-10 h-10 text-subtle mx-auto" />
              <div className="text-sm font-semibold text-primary">No watched music folders yet</div>
              <p className="text-xs text-muted">
                Add a folder containing FLAC, WAV, or MP3 files — or drag & drop files anywhere in the app.
              </p>
            </div>
          ) : (
            watchedFolders.map((folder) => (
              <div
                key={folder}
                className="flex items-center justify-between p-4 rounded-2xl vx-glass"
              >
                <div className="text-sm font-mono-tech text-primary truncate">{folder}</div>
                <button
                  onClick={() => removeFolder(folder)}
                  className="p-2 rounded-lg text-muted hover:text-danger hover:hover:bg-danger/15 cursor-pointer"
                  title="Remove folder"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      ) : subView === "albums" && !selectedGroup ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 overflow-y-auto vx-scroll pr-1">
          {albums.map((alb) => {
            const art = artworkToUrl(alb.artwork);
            return (
              <button
                key={alb.name}
                onClick={() => setSelectedGroup(alb.name)}
                className="rounded-2xl p-3 vx-glass hover:bg-surface-3 text-left transition cursor-pointer"
              >
                <div className="aspect-square rounded-xl overflow-hidden bg-surface-3 mb-3 relative">
                  {art ? (
                    <img src={art} alt={alb.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-surface-3">
                      <Disc3 className="w-10 h-10 text-subtle" />
                    </div>
                  )}
                  {alb.isHires && (
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded text-[9px] font-mono-tech font-bold bg-amber-500 text-black">
                      HI-RES
                    </span>
                  )}
                </div>
                <div className="text-xs font-semibold text-primary truncate">{alb.name}</div>
                <div className="text-[11px] text-muted truncate">
                  {alb.artist} • {alb.count} tracks
                </div>
              </button>
            );
          })}
        </div>
      ) : subView === "artists" && !selectedGroup ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 overflow-y-auto vx-scroll pr-1">
          {artists.map((ar) => (
            <button
              key={ar.name}
              onClick={() => setSelectedGroup(ar.name)}
              className="rounded-2xl p-4 vx-glass hover:bg-surface-3 text-left flex items-center gap-3.5 transition cursor-pointer"
            >
              <div
                className="w-12 h-12 rounded-full flex items-center justify-center font-display font-bold text-lg text-white shrink-0"
                style={{
                  background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
                }}
              >
                {ar.name.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-primary truncate">{ar.name}</div>
                <div className="text-xs text-muted">
                  {ar.albums.size} albums • {ar.count} tracks
                </div>
              </div>
            </button>
          ))}
        </div>
      ) : filteredTracks.length === 0 ? (
        <div className="rounded-3xl p-14 vx-glass text-center space-y-4">
          <Disc3 className="w-12 h-12 text-subtle mx-auto" />
          <div className="text-base font-semibold text-primary">Your Voxtrona Library is Ready</div>
          <p className="text-xs text-muted max-w-md mx-auto">
            Add your local music folder or drag-and-drop lossless FLAC, WAV, ALAC, or MP3 files directly into this window.
          </p>
          <button
            onClick={handleImportFolder}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold text-white cursor-pointer"
            style={{
              background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
            }}
          >
            <FolderPlus className="w-4 h-4" /> Select Music Folder
          </button>
        </div>
      ) : viewMode === "grid" && subView === "songs" ? (
        <div className="flex-1 min-h-0 overflow-y-auto vx-scroll grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 pr-1">
          {filteredTracks.map((track) => {
            const art = artworkToUrl(track.artwork_path);
            const active = currentTrack?.id === track.id;
            return (
              <div
                key={track.id}
                onClick={() => playTrackInQueue(track, filteredTracks)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openContextMenu(e.clientX, e.clientY, { kind: "local", track });
                }}
                className={`group rounded-2xl p-3 vx-glass hover:bg-surface-3 transition cursor-pointer flex flex-col justify-between ${
                  active ? "ring-2 ring-[var(--vx-accent-2)]" : ""
                }`}
              >
                <div>
                  <div className="aspect-square rounded-xl overflow-hidden bg-surface-3 mb-2.5 relative">
                    {art ? (
                      <img src={art} alt={track.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-surface-3">
                        <Disc3 className="w-9 h-9 text-subtle" />
                      </div>
                    )}
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded text-[9px] font-mono-tech font-bold vx-badge-info">
                      {track.codec} {track.bit_depth}/{formatSampleRate(track.sample_rate)}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-primary truncate">{track.title}</div>
                  <div className="text-[11px] text-muted truncate mt-0.5">{track.artist}</div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div
          ref={scrollParentRef}
          className="flex-1 min-h-0 overflow-y-auto vx-scroll rounded-2xl vx-glass p-2"
        >
          <div
            style={{
              height: `${rowVirtualizer.getTotalSize()}px`,
              width: "100%",
              position: "relative",
            }}
          >
            {rowVirtualizer.getVirtualItems().map((vRow) => {
              const track = filteredTracks[vRow.index];
              return renderTrackRow(track, vRow.index, {
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: `${vRow.size}px`,
                transform: `translateY(${vRow.start}px)`,
              });
            })}
          </div>
        </div>
      )}
    </div>
  );
};
