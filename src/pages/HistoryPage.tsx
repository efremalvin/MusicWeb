import React, { useEffect } from "react";
import { Clock, Play, Trash2 } from "lucide-react";
import { useVoxtronaStore } from "../store/useVoxtronaStore";
import { ArtworkImage } from "../components/ArtworkImage";
import { artworkToUrl, formatTime } from "../lib/api";

function formatRelative(ts: number | null): string {
  if (!ts) return "";
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - ts);
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export const HistoryPage: React.FC = () => {
  const {
    recentlyPlayed,
    loadHistoryAndFavorites,
    clearPlayHistory,
    playDbTrackSmart,
    openContextMenu,
  } = useVoxtronaStore();

  useEffect(() => {
    loadHistoryAndFavorites();
  }, [loadHistoryAndFavorites]);

  return (
    <div className="p-5 sm:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl vx-badge-info flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display font-bold text-xl text-primary">History</h1>
            <div className="text-xs text-muted">{recentlyPlayed.length} tracks</div>
          </div>
        </div>

        {recentlyPlayed.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => playDbTrackSmart(recentlyPlayed[0], recentlyPlayed)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white cursor-pointer"
              style={{
                background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
              }}
            >
              <Play className="w-3.5 h-3.5 fill-current" /> Play
            </button>
            <button
              onClick={() => clearPlayHistory()}
              aria-label="Clear History"
              title="Clear History"
              className="p-2 rounded-full bg-surface-3 hover:bg-danger/15 text-muted hover:text-danger border border-border-subtle cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {recentlyPlayed.length === 0 ? (
        <div className="rounded-3xl p-12 vx-glass text-center text-muted text-xs space-y-2">
          <Clock className="w-8 h-8 mx-auto opacity-30" />
          <div>No listening history yet</div>
        </div>
      ) : (
        <div className="rounded-3xl vx-glass p-2 space-y-0.5">
          {recentlyPlayed.map((t, idx) => {
            const isYt = t.path.startsWith("ytmusic://");
            const vid = isYt ? t.path.replace("ytmusic://", "") : undefined;
            const art = isYt ? t.artwork_path : artworkToUrl(t.artwork_path);
            return (
              <div
                key={`${t.id}-${idx}`}
                onClick={() => playDbTrackSmart(t, recentlyPlayed)}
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
                <span className="text-[11px] font-mono-tech text-accent-2 shrink-0">
                  {t.play_count}×
                </span>
                <span className="text-[11px] text-subtle w-16 text-right shrink-0">
                  {formatRelative(t.last_played_at)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
