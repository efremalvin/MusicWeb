import React, { useEffect, useState } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import {
  ListMusic,
  Plus,
  Play,
  Trash2,
  Download,
  Heart,
  X,
  Pencil,
  Check,
  ArrowUp,
  ArrowDown,
  ListPlus,
  Compass,
} from "lucide-react";
import { useHarmonicStore } from "../store/useHarmonicStore";
import { ArtworkImage } from "../components/ArtworkImage";
import { api, formatTime, isTauriEnv } from "../lib/api";
import { Track, YtPlaylistCard } from "../types";

const COVER_GRADIENTS = [
  "linear-gradient(135deg, #7c3aed, #06b6d4)",
  "linear-gradient(135deg, #f43f5e, #f59e0b)",
  "linear-gradient(135deg, #10b981, #3b82f6)",
  "linear-gradient(135deg, #ec4899, #8b5cf6)",
  "linear-gradient(135deg, #0ea5e9, #1d4ed8)",
  "linear-gradient(135deg, #18181b, #52525b)",
];

export const PlaylistsPage: React.FC = () => {
  const {
    playlists,
    playlistCovers,
    setPlaylistCover,
    tracks,
    favoriteTracks,
    recommendedPlaylists,
    loadExplore,
    createPlaylist,
    deletePlaylist,
    renamePlaylist,
    reorderPlaylistTracks,
    addTrackToPlaylist,
    importYtPlaylistAsCustom,
    playDbTrackSmart,
    playYtTrack,
    openContextMenu,
    showToast,
  } = useHarmonicStore();

  const [selectedId, setSelectedId] = useState<string>("favorites");
  const [playlistTracks, setPlaylistTracks] = useState<Track[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newCover, setNewCover] = useState(COVER_GRADIENTS[0]);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [showAddPicker, setShowAddPicker] = useState(false);

  useEffect(() => {
    loadExplore();
  }, [loadExplore]);

  useEffect(() => {
    setEditing(false);
    setShowAddPicker(false);
    if (selectedId === "favorites") {
      if (isTauriEnv()) {
        api
          .listFavoriteTracks()
          .then(setPlaylistTracks)
          .catch(() => setPlaylistTracks(tracks.filter((t) => t.is_favorite)));
      } else {
        setPlaylistTracks(tracks.filter((t) => t.is_favorite));
      }
    } else if (isTauriEnv()) {
      api.getPlaylistTracks(selectedId).then(setPlaylistTracks).catch(() => setPlaylistTracks([]));
    }
  }, [selectedId, tracks, playlists]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const prevIds = new Set(playlists.map((p) => p.id));
    await createPlaylist(newName.trim(), newDesc.trim());
    const latest = useHarmonicStore.getState().playlists.find((p) => !prevIds.has(p.id));
    if (latest) {
      setPlaylistCover(latest.id, newCover);
      setSelectedId(latest.id);
    }
    setNewName("");
    setNewDesc("");
    setShowCreate(false);
  };

  const handleExportM3u = async () => {
    if (!isTauriEnv() || selectedId === "favorites") return;
    const outPath = await save({
      defaultPath: "harmonic-playlist.m3u8",
      filters: [{ name: "M3U8 Playlist", extensions: ["m3u8", "m3u"] }],
    });
    if (outPath) {
      const count = await api.exportPlaylistM3u(selectedId, outPath);
      showToast(`Exported ${count} tracks`);
    }
  };

  const handleRemoveTrack = async (trackId: string) => {
    if (selectedId === "favorites") return;
    await api.removeTrackFromPlaylist(selectedId, trackId);
    const updated = await api.getPlaylistTracks(selectedId);
    setPlaylistTracks(updated);
  };

  const handleMoveTrack = async (idx: number, dir: -1 | 1) => {
    if (selectedId === "favorites") return;
    const target = idx + dir;
    if (target < 0 || target >= playlistTracks.length) return;
    const next = [...playlistTracks];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setPlaylistTracks(next);
    await reorderPlaylistTracks(
      selectedId,
      next.map((x) => x.id)
    );
  };

  const handleImportYtRec = async (pl: YtPlaylistCard) => {
    try {
      const items = await api.ytPlaylistTracks(pl.browse_id);
      if (items.length === 0) {
        showToast("Playlist has no playable tracks");
        return;
      }
      await importYtPlaylistAsCustom(pl, items);
    } catch (e) {
      showToast(String(e));
    }
  };

  const handlePlayYtRec = async (pl: YtPlaylistCard) => {
    try {
      const items = await api.ytPlaylistTracks(pl.browse_id);
      if (items.length > 0) {
        playYtTrack(items[0], items, true);
      }
    } catch (e) {
      showToast(String(e));
    }
  };

  const selectedMeta =
    selectedId === "favorites"
      ? { name: "Favorites", description: "" }
      : playlists.find((p) => p.id === selectedId);
  const selectedCover = playlistCovers[selectedId];

  const renderCover = (cover: string | undefined, sizeClass = "w-9 h-9") => {
    if (cover && (cover.startsWith("http") || cover.startsWith("data:"))) {
      return (
        <div className={`${sizeClass} rounded-xl overflow-hidden shrink-0`}>
          <ArtworkImage src={cover} alt="Cover" />
        </div>
      );
    }
    return (
      <div
        className={`${sizeClass} rounded-xl flex items-center justify-center shrink-0 text-white`}
        style={{ background: cover || COVER_GRADIENTS[0] }}
      >
        <ListMusic className="w-4 h-4" />
      </div>
    );
  };

  const addableTracks = [...favoriteTracks, ...tracks].filter(
    (t, idx, arr) =>
      arr.findIndex((x) => x.id === t.id) === idx && !playlistTracks.some((p) => p.id === t.id)
  );

  return (
    <div className="p-5 sm:p-6 max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 h-full">
      {/* Left Column: Custom Playlists + YT Recommendations */}
      <div className="lg:col-span-4 space-y-4 overflow-y-auto vx-scroll pr-1">
        <div className="flex items-center justify-between">
          <h1 className="font-display font-bold text-xl text-primary">Playlists</h1>
          <button
            onClick={() => setShowCreate((v) => !v)}
            aria-label="New Custom Playlist"
            title="New Custom Playlist"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold text-white cursor-pointer"
            style={{
              background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
            }}
          >
            <Plus className="w-3.5 h-3.5" /> New
          </button>
        </div>

        {showCreate && (
          <form onSubmit={handleCreate} className="rounded-2xl p-3.5 vx-glass space-y-2.5">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Playlist name..."
              autoFocus
              className="w-full px-3 py-2 rounded-xl text-xs vx-input text-primary focus:outline-none"
            />
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Note (optional)"
              className="w-full px-3 py-2 rounded-xl text-xs vx-input focus:outline-none"
            />
            <div className="flex items-center gap-1.5">
              {COVER_GRADIENTS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setNewCover(g)}
                  className={`w-6 h-6 rounded-lg cursor-pointer transition ${
                    newCover === g ? "ring-2 ring-white scale-110" : "opacity-75 hover:opacity-100"
                  }`}
                  style={{ background: g }}
                />
              ))}
            </div>
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-3 py-1.5 rounded-xl text-xs bg-surface-3 text-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
                style={{ background: "var(--vx-accent)" }}
              >
                Create
              </button>
            </div>
          </form>
        )}

        <div className="space-y-1.5">
          <button
            onClick={() => setSelectedId("favorites")}
            className={`w-full flex items-center justify-between p-2.5 rounded-2xl text-left vx-interactive cursor-pointer ${
              selectedId === "favorites"
                ? "border border-transparent shadow-sm"
                : "vx-glass hover:bg-surface-3"
            }`}
            style={
              selectedId === "favorites"
                ? { background: "color-mix(in srgb, var(--vx-accent) 20%, transparent)" }
                : undefined
            }
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl vx-badge-danger flex items-center justify-center">
                <Heart className="w-4 h-4 fill-current" />
              </div>
              <div>
                <div className="text-sm font-semibold text-primary">Favorites</div>
                <div className="text-xs text-muted">{favoriteTracks.length} tracks</div>
              </div>
            </div>
          </button>

          {playlists.map((pl) => (
            <div
              key={pl.id}
              onClick={() => setSelectedId(pl.id)}
              className={`flex items-center justify-between p-2.5 rounded-2xl vx-interactive cursor-pointer ${
                selectedId === pl.id
                  ? "border border-transparent shadow-sm"
                  : "vx-glass hover:bg-surface-3"
              }`}
              style={
                selectedId === pl.id
                  ? { background: "color-mix(in srgb, var(--vx-accent) 20%, transparent)" }
                  : undefined
              }
            >
              <div className="flex items-center gap-3 min-w-0">
                {renderCover(playlistCovers[pl.id])}
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-primary truncate">{pl.name}</div>
                  <div className="text-xs text-muted">{pl.track_count} tracks</div>
                </div>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  deletePlaylist(pl.id);
                  if (selectedId === pl.id) setSelectedId("favorites");
                }}
                aria-label="Delete Playlist"
                className="p-1.5 rounded-lg text-subtle hover:text-danger cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          {playlists.length === 0 && (
            <div className="rounded-2xl p-4 border border-dashed border-border-subtle text-center space-y-1">
              <div className="text-xs font-semibold text-primary">No custom playlists yet</div>
              <p className="text-xs text-muted">
                Click the + button above to create your first playlist.
              </p>
            </div>
          )}
        </div>

        {/* Recommended YouTube Music Playlists */}
        {recommendedPlaylists.length > 0 && (
          <div className="pt-3 border-t border-border-subtle space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-accent-2" /> YT Music Picks
            </div>
            <div className="space-y-1.5">
              {recommendedPlaylists.slice(0, 5).map((rec) => (
                <div
                  key={rec.browse_id}
                  onClick={() => handlePlayYtRec(rec)}
                  className="group flex items-center gap-2.5 p-2 rounded-xl vx-glass hover:bg-surface-3 transition cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0">
                    <ArtworkImage src={rec.thumbnail_url} alt={rec.title} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-primary truncate">{rec.title}</div>
                    <div className="text-xs text-muted truncate">{rec.subtitle}</div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleImportYtRec(rec);
                    }}
                    aria-label="Save to Custom Playlists"
                    title="Save to Custom Playlists"
                    className="p-1.5 rounded-lg text-muted hover:text-primary hover:bg-surface-hover cursor-pointer"
                  >
                    <ListPlus className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right Column: Selected Playlist Detail */}
      <div className="lg:col-span-8 rounded-3xl p-5 vx-glass flex flex-col min-h-[420px]">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border-subtle">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            {selectedId === "favorites" ? (
              <div className="w-12 h-12 rounded-2xl vx-badge-danger flex items-center justify-center shrink-0">
                <Heart className="w-6 h-6 fill-current" />
              </div>
            ) : (
              renderCover(selectedCover, "w-12 h-12")
            )}

            {editing && selectedId !== "favorites" ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!editName.trim()) return;
                  await renamePlaylist(selectedId, editName.trim(), editDesc.trim());
                  setEditing(false);
                }}
                className="flex flex-wrap items-center gap-2 flex-1"
              >
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg text-sm font-bold vx-input focus:outline-none"
                />
                <input
                  type="text"
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  placeholder="Note"
                  className="px-2.5 py-1.5 rounded-lg text-xs vx-input focus:outline-none flex-1 min-w-[120px]"
                />
                <button
                  type="submit"
                  aria-label="Save playlist changes"
                  title="Save"
                  className="p-1.5 rounded-lg bg-[var(--vx-accent)] text-white cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  aria-label="Cancel editing playlist"
                  title="Cancel"
                  className="p-1.5 rounded-lg bg-surface-3 text-muted cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="font-display font-bold text-lg text-primary truncate">
                    {selectedMeta?.name ?? "Playlist"}
                  </h2>
                  {selectedId !== "favorites" && (
                    <button
                      onClick={() => {
                        setEditName(selectedMeta?.name ?? "");
                        setEditDesc(selectedMeta?.description ?? "");
                        setEditing(true);
                      }}
                      aria-label="Rename Playlist"
                      className="p-1 rounded-lg text-muted hover:text-primary hover:bg-surface-3 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="text-xs text-muted">{playlistTracks.length} tracks</div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {selectedId !== "favorites" && (
              <>
                <button
                  onClick={() => setShowAddPicker((v) => !v)}
                  aria-label="Add Tracks"
                  title="Add Tracks"
                  className="p-2 rounded-full bg-surface-3 vx-hover text-primary cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  onClick={handleExportM3u}
                  aria-label="Export M3U8"
                  title="Export M3U8"
                  className="p-2 rounded-full bg-surface-3 vx-hover text-primary cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                </button>
              </>
            )}
            {playlistTracks.length > 0 && (
              <button
                onClick={() => playDbTrackSmart(playlistTracks[0], playlistTracks)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white cursor-pointer"
                style={{
                  background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
                }}
              >
                <Play className="w-3.5 h-3.5 fill-current" /> Play
              </button>
            )}
          </div>
        </div>

        {/* Quick Add Songs Drawer */}
        {showAddPicker && selectedId !== "favorites" && (
          <div className="mt-3 p-3 rounded-2xl bg-surface-3 border border-border-subtle space-y-2 max-h-44 overflow-y-auto vx-scroll">
            <div className="flex items-center justify-between text-xs font-semibold text-muted">
              <span>Quick Add from Favorites & Library</span>
              <button
                onClick={() => setShowAddPicker(false)}
                aria-label="Close quick add"
                title="Close"
                className="cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {addableTracks.length === 0 ? (
              <div className="text-xs text-subtle">No more tracks available to add.</div>
            ) : (
              addableTracks.slice(0, 20).map((t) => (
                <button
                  key={t.id}
                  onClick={async () => {
                    await addTrackToPlaylist(selectedId, t.id);
                    const updated = await api.getPlaylistTracks(selectedId);
                    setPlaylistTracks(updated);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-surface-hover text-left text-xs cursor-pointer"
                >
                  <span className="truncate text-primary">
                    {t.title} <span className="text-muted">— {t.artist}</span>
                  </span>
                  <Plus className="w-3.5 h-3.5 text-accent-2 shrink-0" />
                </button>
              ))
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto vx-scroll mt-3 space-y-0.5">
          {playlistTracks.length === 0 ? (
            <div className="h-52 flex flex-col items-center justify-center text-center gap-2 px-4">
              <ListMusic className="w-8 h-8 text-subtle opacity-60" />
              <div className="text-sm font-semibold text-primary">
                {selectedId === "favorites" ? "No favorite tracks yet" : "This playlist is empty"}
              </div>
              <p className="text-xs text-muted max-w-xs">
                {selectedId === "favorites"
                  ? "Tap the heart icon on any song to collect your favorites here."
                  : "Use Add Tracks above or right-click any song in your library to add it."}
              </p>
            </div>
          ) : (
            playlistTracks.map((t, idx) => (
              <div
                key={t.id}
                onClick={() => playDbTrackSmart(t, playlistTracks)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (t.path.startsWith("ytmusic://")) {
                    openContextMenu(e.clientX, e.clientY, {
                      kind: "yt",
                      track: {
                        video_id: t.path.replace("ytmusic://", ""),
                        title: t.title,
                        artist: t.artist,
                        album: t.album,
                        duration_secs: Math.round(t.duration_secs),
                        duration_text: formatTime(t.duration_secs),
                        thumbnail_url: t.artwork_path ?? "",
                        is_explicit: false,
                      },
                    });
                  } else {
                    openContextMenu(e.clientX, e.clientY, { kind: "local", track: t });
                  }
                }}
                className="group flex items-center justify-between p-2 rounded-xl hover:bg-surface-3 transition cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-5 text-xs font-mono-tech text-subtle">{idx + 1}</span>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-primary truncate">{t.title}</div>
                    <div className="text-xs text-muted truncate">{t.artist}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-mono-tech text-subtle">
                    {t.duration_secs > 0 ? formatTime(t.duration_secs) : ""}
                  </span>
                  {selectedId !== "favorites" && (
                    <div className="hidden group-hover:flex items-center gap-0.5">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMoveTrack(idx, -1);
                        }}
                        disabled={idx === 0}
                        aria-label="Move track up"
                        title="Move up"
                        className="p-1 text-subtle hover:text-primary disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMoveTrack(idx, 1);
                        }}
                        disabled={idx === playlistTracks.length - 1}
                        aria-label="Move track down"
                        title="Move down"
                        className="p-1 text-subtle hover:text-primary disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveTrack(t.id);
                        }}
                        aria-label="Remove track from playlist"
                        title="Remove"
                        className="p-1 text-subtle hover:text-danger cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
