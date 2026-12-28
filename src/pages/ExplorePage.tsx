import React, { useEffect, useState } from "react";
import { Play, RefreshCw, ListPlus, X } from "lucide-react";
import { useHarmonicStore } from "../store/useHarmonicStore";
import { ArtworkImage } from "../components/ArtworkImage";
import { CardGridSkeleton, TrackListSkeleton } from "../components/Skeletons";
import { api, formatTime } from "../lib/api";
import { YtPlaylistCard, YtTrack } from "../types";

const GENRES = [
  { label: "All", query: "" },
  { label: "Pop", query: "Top Pop Hits 2026" },
  { label: "Indonesia", query: "Lagu Indonesia Hits Populer" },
  { label: "Indie", query: "Indie Chill Dream Pop" },
  { label: "Acoustic", query: "Acoustic Coffeehouse Sessions" },
  { label: "Jazz", query: "Vocal Jazz Lounge" },
  { label: "Rock", query: "Classic Modern Rock Anthems" },
  { label: "Electronic", query: "Synthwave Electronic Beats" },
  { label: "K-Pop", query: "K-Pop Top Hits" },
  { label: "Lo-Fi", query: "Lofi Chill Study Beats" },
];

export const ExplorePage: React.FC = () => {
  const {
    exploreSections,
    exploreLoading,
    recommendedPlaylists,
    loadExplore,
    playYtTrack,
    importYtPlaylistAsCustom,
    openContextMenu,
  } = useHarmonicStore();

  const [selectedGenre, setSelectedGenre] = useState("All");
  const [genreTracks, setGenreTracks] = useState<YtTrack[]>([]);
  const [genreLoading, setGenreLoading] = useState(false);

  const [previewPl, setPreviewPl] = useState<YtPlaylistCard | null>(null);
  const [previewTracks, setPreviewTracks] = useState<YtTrack[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);

  useEffect(() => {
    loadExplore();
  }, [loadExplore]);

  const handleSelectGenre = async (label: string, query: string) => {
    setSelectedGenre(label);
    if (!query) {
      setGenreTracks([]);
      return;
    }
    setGenreLoading(true);
    try {
      const found = await api.ytSearch(query, "songs");
      setGenreTracks(found.slice(0, 16));
    } catch {
      setGenreTracks([]);
    } finally {
      setGenreLoading(false);
    }
  };

  const handleOpenPlaylist = async (pl: YtPlaylistCard) => {
    setPreviewPl(pl);
    setPreviewTracks([]);
    setPreviewLoading(true);
    try {
      const items = await api.ytPlaylistTracks(pl.browse_id);
      setPreviewTracks(items);
    } catch {
      setPreviewTracks([]);
    } finally {
      setPreviewLoading(false);
    }
  };

  return (
    <div className="p-5 sm:p-6 max-w-6xl mx-auto space-y-7">
      {/* Top Genre Filter Strip + Refresh */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto vx-scroll pb-0.5">
          {GENRES.map((g) => (
            <button
              key={g.label}
              onClick={() => handleSelectGenre(g.label, g.query)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition cursor-pointer ${
                selectedGenre === g.label
                  ? "bg-[var(--vx-accent)] text-white border-transparent"
                  : "bg-surface-3 text-muted hover:text-primary border-border-subtle"
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => loadExplore(true)}
          disabled={exploreLoading}
          aria-label="Refresh Explore"
          title="Refresh"
          className="p-2 rounded-full bg-surface-3 vx-hover text-muted hover:text-primary border border-border-subtle shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${exploreLoading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Genre Results when a specific genre pill is active */}
      {selectedGenre !== "All" && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-primary">{selectedGenre}</h2>
            {genreTracks.length > 0 && (
              <button
                onClick={() => playYtTrack(genreTracks[0], genreTracks, true)}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-surface-3 vx-hover text-primary cursor-pointer"
              >
                <Play className="w-3 h-3 fill-current" /> Play All
              </button>
            )}
          </div>
          {genreLoading ? (
            <CardGridSkeleton count={8} />
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-3.5">
              {genreTracks.map((item) => (
                <div
                  key={item.video_id}
                  onClick={() => playYtTrack(item, genreTracks, true)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    openContextMenu(e.clientX, e.clientY, { kind: "yt", track: item });
                  }}
                  className="group rounded-2xl p-3 vx-glass hover:bg-surface-3 transition cursor-pointer"
                >
                  <div className="relative aspect-square rounded-xl overflow-hidden bg-surface-3 mb-2">
                    <ArtworkImage
                      src={item.thumbnail_url}
                      videoId={item.video_id}
                      alt={item.title}
                      iconClassName="w-8 h-8 text-white/60"
                    />
                    <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                      <div className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-lg">
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      </div>
                    </div>
                  </div>
                  <div className="text-xs font-semibold text-primary truncate" title={item.title}>
                    {item.title}
                  </div>
                  <div className="text-xs text-muted truncate">{item.artist}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Viral YT Shorts, Trending Global & Trending Sekarang FIRST */}
      {exploreLoading && exploreSections.length === 0 ? (
        <CardGridSkeleton count={8} />
      ) : (
        exploreSections.map((sec) => (
          <section key={sec.title} className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-base text-primary">{sec.title}</h2>
              {sec.items.length > 0 && (
                <button
                  onClick={() => playYtTrack(sec.items[0], sec.items, true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-surface-3 vx-hover text-primary cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" /> Play All
                </button>
              )}
            </div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-3.5">
              {sec.items.slice(0, 8).map((item) => (
                <div
                  key={item.video_id}
                  onClick={() => playYtTrack(item, sec.items, true)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    openContextMenu(e.clientX, e.clientY, { kind: "yt", track: item });
                  }}
                  className="group rounded-2xl p-3 vx-glass hover:bg-surface-3 vx-interactive cursor-pointer"
                >
                  <div className="relative aspect-square rounded-xl overflow-hidden bg-surface-3 mb-2">
                    <ArtworkImage
                      src={item.thumbnail_url}
                      videoId={item.video_id}
                      alt={item.title}
                      iconClassName="w-8 h-8 text-white/60"
                    />
                    <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                      <div className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-lg">
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      </div>
                    </div>
                  </div>
                  <div className="text-xs font-semibold text-primary truncate" title={item.title}>
                    {item.title}
                  </div>
                  <div className="text-xs text-muted truncate">{item.artist}</div>
                </div>
              ))}
            </div>
          </section>
        ))
      )}

      {/* Recommended YouTube Music Playlists AFTER Viral/Trending */}
      {recommendedPlaylists.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display font-bold text-base text-primary">
            YouTube Music Playlists
          </h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-3.5">
            {recommendedPlaylists.slice(0, 8).map((pl) => (
              <button
                key={pl.browse_id}
                onClick={() => handleOpenPlaylist(pl)}
                className="group rounded-2xl p-3 vx-glass hover:bg-surface-3 text-left vx-interactive cursor-pointer"
              >
                <div className="relative aspect-square rounded-xl overflow-hidden bg-surface-3 mb-2">
                  <ArtworkImage
                    src={pl.thumbnail_url}
                    alt={pl.title}
                    iconClassName="w-8 h-8 text-white/60"
                  />
                  <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                    <div className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-lg">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </div>
                  </div>
                </div>
                <div className="text-xs font-semibold text-primary truncate" title={pl.title}>
                  {pl.title}
                </div>
                <div className="text-xs text-muted truncate">{pl.subtitle}</div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Playlist Preview Modal */}
      {previewPl && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewPl(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[80vh] rounded-3xl vx-glass-strong border border-border-strong shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="p-4 border-b border-border-subtle flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0">
                  <ArtworkImage src={previewPl.thumbnail_url} alt={previewPl.title} />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-primary truncate">{previewPl.title}</div>
                  <div className="text-xs text-muted truncate">{previewPl.subtitle}</div>
                </div>
              </div>
              <button
                onClick={() => setPreviewPl(null)}
                className="p-1.5 rounded-lg text-muted hover:text-primary cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {previewTracks.length > 0 && (
              <div className="px-4 py-2.5 border-b border-border-subtle flex items-center gap-2">
                <button
                  onClick={() => {
                    playYtTrack(previewTracks[0], previewTracks, true);
                    setPreviewPl(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold text-white cursor-pointer"
                  style={{
                    background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
                  }}
                >
                  <Play className="w-3.5 h-3.5 fill-current" /> Play All
                </button>
                <button
                  onClick={async () => {
                    await importYtPlaylistAsCustom(previewPl, previewTracks);
                    setPreviewPl(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-surface-3 vx-hover text-primary border border-border-subtle cursor-pointer"
                >
                  <ListPlus className="w-3.5 h-3.5" /> Save Playlist
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto vx-scroll p-2 space-y-0.5">
              {previewLoading ? (
                <TrackListSkeleton rows={6} compact />
              ) : (
                previewTracks.map((t, i) => (
                  <div
                    key={`${t.video_id}-${i}`}
                    onClick={() => {
                      playYtTrack(t, previewTracks, true);
                      setPreviewPl(null);
                    }}
                    className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-surface-3 cursor-pointer"
                  >
                    <span className="w-5 text-xs font-mono-tech text-subtle">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-primary truncate">{t.title}</div>
                      <div className="text-xs text-muted truncate">{t.artist}</div>
                    </div>
                    <span className="text-xs font-mono-tech text-subtle">
                      {t.duration_secs > 0 ? formatTime(t.duration_secs) : ""}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
