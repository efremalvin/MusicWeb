import React, { useEffect, useMemo, useState } from "react";
import { Heart, Play, Shuffle, Search } from "lucide-react";
import { useVoxtronaStore } from "../store/useVoxtronaStore";
import { ArtworkImage } from "../components/ArtworkImage";
import { artworkToUrl, formatTime } from "../lib/api";

export const FavoritesPage: React.FC = () => {
  const {
    favoriteTracks,
    loadHistoryAndFavorites,
    playDbTrackSmart,
    toggleFavorite,
    toggleYtFavorite,
    openContextMenu,
  } = useVoxtronaStore();

  const [query, setQuery] = useState("");

  useEffect(() => {
    loadHistoryAndFavorites();
  }, [loadHistoryAndFavorites]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return favoriteTracks;
    return favoriteTracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q)
    );
  }, [favoriteTracks, query]);

  const handleShuffle = () => {
    if (filtered.length === 0) return;
    const shuffled = [...filtered].sort(() => Math.random() - 0.5);
    playDbTrackSmart(shuffled[0], shuffled);
  };

  return (
    <div className="p-5 sm:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl vx-badge-danger flex items-center justify-center">
            <Heart className="w-5 h-5 fill-current" />
          </div>
          <div>
            <h1 className="font-display font-bold text-xl text-primary">Favorites</h1>
            <div className="text-xs text-muted">{filtered.length} tracks</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter..."
              className="w-40 h-8 pl-8 pr-3 rounded-full text-xs bg-surface-3 border border-border-subtle text-primary placeholder:text-subtle focus:outline-none focus:border-[var(--vx-accent-2)]"
            />
          </div>
          {filtered.length > 0 && (
            <>
              <button
                onClick={handleShuffle}
                aria-label="Shuffle Favorites"
                title="Shuffle"
                className="p-2 rounded-full bg-surface-3 vx-hover text-primary border border-border-subtle cursor-pointer"
              >
                <Shuffle className="w-4 h-4" />
              </button>
              <button
                onClick={() => playDbTrackSmart(filtered[0], filtered)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white cursor-pointer"
                style={{
                  background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
                }}
              >
                <Play className="w-3.5 h-3.5 fill-current" /> Play
              </button>
            </>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl p-12 vx-glass text-center text-muted text-xs space-y-2">
          <Heart className="w-8 h-8 mx-auto opacity-30" />
          <div>No favorite tracks yet</div>
        </div>
      ) : (
        <div className="rounded-3xl vx-glass p-2 space-y-0.5">
          {filtered.map((t, idx) => {
            const isYt = t.path.startsWith("ytmusic://");
            const vid = isYt ? t.path.replace("ytmusic://", "") : undefined;
            const art = isYt ? t.artwork_path : artworkToUrl(t.artwork_path);
            return (
              <div
                key={t.id}
                onClick={() => playDbTrackSmart(t, filtered)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (isYt && vid) {
                    openContextMenu(e.clientX, e.clientY, {
                      kind: "yt",
                      track: {
                        video_id: vid,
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
                className="group flex items-center gap-3 p-2 rounded-xl hover:bg-surface-3 transition cursor-pointer"
              >
                <span className="w-6 text-center text-[11px] font-mono-tech text-subtle">
                  {idx + 1}
                </span>
                <div className="w-10 h-10 rounded-lg overflow-hidden bg-surface-3 shrink-0">
                  <ArtworkImage
                    src={art}
                    videoId={vid}
                    alt={t.title}
                    iconClassName="w-4 h-4 text-white/60"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-primary truncate" title={t.title}>
                    {t.title}
                  </div>
                  <div className="text-xs text-muted truncate">{t.artist}</div>
                </div>
                <button
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (isYt && vid) {
                      await toggleYtFavorite({
                        video_id: vid,
                        title: t.title,
                        artist: t.artist,
                        album: t.album,
                        duration_secs: Math.round(t.duration_secs),
                        duration_text: formatTime(t.duration_secs),
                        thumbnail_url: t.artwork_path ?? "",
                        is_explicit: false,
                      });
                    } else {
                      await toggleFavorite(t.id);
                    }
                    loadHistoryAndFavorites();
                  }}
                  aria-label="Remove Favorite"
                  className="p-1.5 rounded-lg hover:bg-surface-hover cursor-pointer"
                >
                  <Heart className="w-4 h-4 fill-danger text-danger" />
                </button>
                <span className="w-10 text-right text-xs font-mono-tech text-subtle">
                  {t.duration_secs > 0 ? formatTime(t.duration_secs) : ""}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
