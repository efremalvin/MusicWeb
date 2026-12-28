import React, { useState } from "react";
import { Search, Play, Monitor, ListPlus, Loader2, Heart } from "lucide-react";
import { useMobileStore } from "../store/useMobileStore";

export const SearchPage: React.FC = () => {
  const {
    searchResults,
    searchLoading,
    searchYt,
    playYtOnPhone,
    sendRemoteCmd,
    toggleMobileFavorite,
    snapshot,
    showToast,
  } = useMobileStore();
  const [query, setQuery] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    searchYt(query);
  };

  const favIds = new Set(snapshot.favorites.map((f) => f.video_id || f.id));

  return (
    <div className="flex flex-col h-full px-4 pt-3 pb-4 space-y-3">
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search YouTube Music..."
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white/8 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-400"
          />
        </div>
        <button
          type="submit"
          disabled={searchLoading}
          className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-violet-600 to-cyan-500 text-xs font-semibold text-white active:scale-95 transition disabled:opacity-50"
        >
          {searchLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Go"}
        </button>
      </form>

      <div className="flex-1 overflow-y-auto space-y-2 pb-4">
        {searchResults.length === 0 && !searchLoading ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-2 text-zinc-500">
            <Search className="w-10 h-10 opacity-30" />
            <p className="text-xs">
              Search any song to play directly on your phone or send straight to Harmonic Desktop&apos;s
              queue.
            </p>
          </div>
        ) : (
          searchResults.map((track) => {
            const isFav = favIds.has(track.video_id);
            return (
              <div
                key={track.video_id}
                className="p-2.5 rounded-2xl vx-glass border border-white/8 flex items-center gap-3"
              >
                <img
                  src={track.thumbnail_url}
                  alt=""
                  className="w-12 h-12 rounded-xl object-cover bg-zinc-800 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-white truncate">{track.title}</div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    {track.artist} • {track.duration_text}
                  </div>
                  <div className="flex items-center gap-1.5 mt-1.5">
                    <button
                      onClick={() => playYtOnPhone(track)}
                      className="px-2.5 py-1 rounded-lg bg-white/10 text-[10px] font-semibold text-white inline-flex items-center gap-1 active:scale-95"
                    >
                      <Play className="w-3 h-3" /> Phone
                    </button>
                    <button
                      onClick={() => {
                        sendRemoteCmd({ action: "play_yt_now", track });
                        showToast(`Playing "${track.title}" on Desktop`);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-violet-600/30 border border-violet-500/40 text-[10px] font-semibold text-violet-200 inline-flex items-center gap-1 active:scale-95"
                    >
                      <Monitor className="w-3 h-3" /> Play PC
                    </button>
                    <button
                      onClick={() => {
                        sendRemoteCmd({ action: "enqueue_yt", track });
                        showToast(`Queued "${track.title}" on Desktop`);
                      }}
                      className="px-2 py-1 rounded-lg bg-cyan-500/20 border border-cyan-500/30 text-[10px] font-semibold text-cyan-200 inline-flex items-center gap-1 active:scale-95"
                      title="Add to Desktop Queue"
                    >
                      <ListPlus className="w-3 h-3" /> Queue
                    </button>
                    <button
                      onClick={() =>
                        toggleMobileFavorite({
                          id: `yt-${track.video_id}`,
                          video_id: track.video_id,
                          title: track.title,
                          artist: track.artist,
                          album: track.album,
                          duration_secs: track.duration_secs,
                          artwork_url: track.thumbnail_url,
                        })
                      }
                      className={`ml-auto p-1 rounded-lg ${isFav ? "text-rose-400" : "text-zinc-500"}`}
                      aria-label="Favorite"
                    >
                      <Heart className="w-3.5 h-3.5" fill={isFav ? "currentColor" : "none"} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
