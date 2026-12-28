import React, { useMemo, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  FolderPlus,
  FileAudio,
  Disc3,
  Search,
  LayoutGrid,
  List,
  ArrowUpDown,
} from "lucide-react";
import { useHarmonicStore } from "../store/useHarmonicStore";
import { isTauriEnv } from "../lib/api";
import { LibraryAlbumsView } from "../components/library/LibraryAlbumsView";
import { LibraryArtistsView } from "../components/library/LibraryArtistsView";
import { LibraryFoldersView } from "../components/library/LibraryFoldersView";
import { LibraryTrackList } from "../components/library/LibraryTrackList";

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
  } = useHarmonicStore();

  const [subView, setSubView] = useState<LibrarySubView>("songs");
  const [filter, setFilter] = useState<QualityFilter>("all");
  const [sortBy, setSortBy] = useState<SortBy>("title");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);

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

  return (
    <div className="h-full flex flex-col p-6 max-w-7xl mx-auto gap-5">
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
              aria-label="Filter local library"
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
                subView === tab ? "bg-surface-3 text-primary" : "text-muted hover:text-primary"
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
                  aria-label="Sort library tracks"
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
                  aria-label="List View"
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    viewMode === "list" ? "bg-[var(--vx-accent)] text-white" : "text-muted hover:text-primary"
                  }`}
                  title="List View"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setViewMode("grid")}
                  aria-label="Grid View"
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

      {subView === "folders" ? (
        <LibraryFoldersView watchedFolders={watchedFolders} onRemoveFolder={removeFolder} />
      ) : subView === "albums" && !selectedGroup ? (
        <LibraryAlbumsView albums={albums} onSelectAlbum={setSelectedGroup} />
      ) : subView === "artists" && !selectedGroup ? (
        <LibraryArtistsView artists={artists} onSelectArtist={setSelectedGroup} />
      ) : filteredTracks.length === 0 ? (
        <div className="rounded-3xl p-14 vx-glass text-center space-y-4">
          <Disc3 className="w-12 h-12 text-subtle mx-auto" />
          <div className="text-base font-semibold text-primary">
            {tracks.length > 0 ? "No matching tracks" : "Your Harmonic Library is Ready"}
          </div>
          <p className="text-xs text-muted max-w-md mx-auto">
            {tracks.length > 0
              ? "Try clearing your search query or switching the quality filter pill back to All."
              : "Add your local music folder or drag-and-drop lossless FLAC, WAV, ALAC, or MP3 files directly into this window."}
          </p>
          {tracks.length > 0 ? (
            <button
              onClick={() => {
                setLibraryFilter("");
                setFilter("all");
                setSelectedGroup(null);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold bg-surface-3 hover:bg-surface-hover text-primary border border-border-strong cursor-pointer"
            >
              Clear Filters
            </button>
          ) : (
            <button
              onClick={handleImportFolder}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold text-white cursor-pointer"
              style={{
                background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
              }}
            >
              <FolderPlus className="w-4 h-4" /> Select Music Folder
            </button>
          )}
        </div>
      ) : (
        <LibraryTrackList
          tracks={filteredTracks}
          playlists={playlists}
          currentTrackId={currentTrack?.id ?? null}
          isPlaying={playback.is_playing}
          viewMode={subView === "songs" ? viewMode : "list"}
          onPlayTrack={(track) => playTrackInQueue(track, filteredTracks)}
          onToggleFavorite={toggleFavorite}
          onAddToQueue={addToQueue}
          onAddToPlaylist={addTrackToPlaylist}
          onDeleteTrack={deleteTrack}
          onContextMenu={(x, y, track) => openContextMenu(x, y, { kind: "local", track })}
        />
      )}
    </div>
  );
};
