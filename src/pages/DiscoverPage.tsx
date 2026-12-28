import React, { useEffect } from "react";
import { Play, Compass, Clock, Flame, Disc3 } from "lucide-react";
import { useHarmonicStore } from "../store/useHarmonicStore";
import { ArtworkImage } from "../components/ArtworkImage";
import { artworkToUrl, formatTime } from "../lib/api";

export const DiscoverPage: React.FC = () => {
  const {
    mostPlayed,
    recentlyPlayed,
    tracks,
    exploreSections,
    loadExplore,
    loadHistoryAndFavorites,
    playDbTrackSmart,
    playYtTrack,
    playTrackInQueue,
    setActiveTab,
    openContextMenu,
  } = useHarmonicStore();

  useEffect(() => {
    loadHistoryAndFavorites();
    loadExplore();
  }, [loadHistoryAndFavorites, loadExplore]);

  const localLossless = tracks.filter((t) => t.is_lossless).slice(0, 6);
  const viralAndTrending = exploreSections.slice(0, 3);

  return (
    <div className="p-5 sm:p-6 max-w-6xl mx-auto space-y-7">
      {/* Section 1: Most Played (Sorted by highest play count) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="font-display font-bold text-lg text-primary flex items-center gap-2">
            <Flame className="w-4 h-4 text-[var(--vx-accent-2)]" />
            Most Played
          </h1>
          {mostPlayed.length > 0 && (
            <button
              onClick={() => playDbTrackSmart(mostPlayed[0], mostPlayed)}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-surface-3 vx-hover text-primary cursor-pointer"
            >
              <Play className="w-3 h-3 fill-current" /> Play All
            </button>
          )}
        </div>

        {mostPlayed.length === 0 ? (
          <div className="rounded-3xl p-8 vx-glass flex flex-wrap items-center justify-between gap-4">
            <div className="text-sm font-medium text-primary">
              Play a few songs to build your Most Played list.
            </div>
            <button
              onClick={() => setActiveTab("explore")}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white cursor-pointer"
              style={{
                background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
              }}
            >
              <Compass className="w-4 h-4" /> Explore
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-3.5">
            {mostPlayed.slice(0, 12).map((t) => {
              const isYt = t.path.startsWith("ytmusic://");
              const vid = isYt ? t.path.replace("ytmusic://", "") : undefined;
              const art = isYt ? t.artwork_path : artworkToUrl(t.artwork_path);
              return (
                <div
                  key={t.id}
                  onClick={() => playDbTrackSmart(t, mostPlayed)}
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
                  className="group rounded-2xl p-3 vx-glass hover:bg-surface-3 transition cursor-pointer"
                >
                  <div className="relative aspect-square rounded-xl overflow-hidden bg-surface-3 mb-2">
                    <ArtworkImage
                      src={art}
                      videoId={vid}
                      alt={t.title}
                      iconClassName="w-8 h-8 text-white/60"
                    />
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md text-xs font-mono-tech font-bold bg-black/70 text-white backdrop-blur">
                      {t.play_count}×
                    </span>
                    <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                      <div className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-lg">
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      </div>
                    </div>
                  </div>
                  <div className="text-xs font-semibold text-primary truncate" title={t.title}>
                    {t.title}
                  </div>
                  <div className="text-xs text-muted truncate">{t.artist}</div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Recently Played */}
      {recentlyPlayed.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-primary flex items-center gap-2">
              <Clock className="w-4 h-4 text-info" />
              Recently Played
            </h2>
            <button
              onClick={() => setActiveTab("history")}
              className="text-xs text-muted hover:text-primary cursor-pointer"
            >
              See all →
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {recentlyPlayed.slice(0, 6).map((t) => {
              const isYt = t.path.startsWith("ytmusic://");
              const vid = isYt ? t.path.replace("ytmusic://", "") : undefined;
              const art = isYt ? t.artwork_path : artworkToUrl(t.artwork_path);
              return (
                <button
                  key={t.id}
                  onClick={() => playDbTrackSmart(t, recentlyPlayed)}
                  className="flex items-center gap-3 p-2 rounded-2xl vx-glass hover:bg-surface-3 text-left transition cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-xl overflow-hidden bg-surface-3 shrink-0">
                    <ArtworkImage src={art} videoId={vid} alt={t.title} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-primary truncate">{t.title}</div>
                    <div className="text-xs text-muted truncate">{t.artist}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Section 3: Viral di YouTube Shorts, Trending Global & Trending Sekarang (before Local Lossless) */}
      {viralAndTrending.map((sec) => (
        <section key={sec.title} className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-primary">{sec.title}</h2>
            <div className="flex items-center gap-2">
              {sec.items.length > 0 && (
                <button
                  onClick={() => playYtTrack(sec.items[0], sec.items, true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-surface-3 vx-hover text-primary cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" /> Play All
                </button>
              )}
              <button
                onClick={() => setActiveTab("explore")}
                className="text-xs text-muted hover:text-primary cursor-pointer"
              >
                Explore →
              </button>
            </div>
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-3.5">
            {sec.items.slice(0, 6).map((item) => (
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
      ))}

      {/* Section 4: Local Lossless Vault */}
      {localLossless.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-primary flex items-center gap-2">
              <Disc3 className="w-4 h-4 text-warn" />
              Local Lossless
            </h2>
            <button
              onClick={() => setActiveTab("library")}
              className="text-xs text-muted hover:text-primary cursor-pointer"
            >
              Library →
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {localLossless.map((t) => (
              <button
                key={t.id}
                onClick={() => playTrackInQueue(t, localLossless)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openContextMenu(e.clientX, e.clientY, { kind: "local", track: t });
                }}
                className="flex items-center gap-3 p-2 rounded-2xl vx-glass hover:bg-surface-3 text-left transition cursor-pointer"
              >
                <div className="w-11 h-11 rounded-xl overflow-hidden bg-surface-3 shrink-0">
                  <ArtworkImage src={artworkToUrl(t.artwork_path)} alt={t.title} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-primary truncate">{t.title}</div>
                  <div className="text-xs text-muted truncate">{t.artist}</div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
