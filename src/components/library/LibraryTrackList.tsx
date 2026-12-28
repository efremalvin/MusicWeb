import React, { useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  Play,
  Heart,
  ListPlus,
  Trash2,
  Disc3,
  Plus,
  Sparkles,
} from "lucide-react";
import { artworkToUrl, formatSampleRate, formatTime } from "../../lib/api";
import { Playlist, Track } from "../../types";

interface LibraryTrackListProps {
  tracks: Track[];
  playlists: Playlist[];
  currentTrackId: string | null;
  isPlaying: boolean;
  viewMode: "list" | "grid";
  onPlayTrack: (track: Track) => void;
  onToggleFavorite: (trackId: string) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (playlistId: string, trackId: string) => void;
  onDeleteTrack: (trackId: string) => void;
  onContextMenu: (x: number, y: number, track: Track) => void;
}

export const LibraryTrackList: React.FC<LibraryTrackListProps> = ({
  tracks,
  playlists,
  currentTrackId,
  isPlaying,
  viewMode,
  onPlayTrack,
  onToggleFavorite,
  onAddToQueue,
  onAddToPlaylist,
  onDeleteTrack,
  onContextMenu,
}) => {
  const [playlistMenuTrackId, setPlaylistMenuTrackId] = useState<string | null>(null);
  const scrollParentRef = useRef<HTMLDivElement | null>(null);

  const rowVirtualizer = useVirtualizer({
    count: tracks.length,
    getScrollElement: () => scrollParentRef.current,
    estimateSize: () => 56,
    overscan: 12,
  });

  if (viewMode === "grid") {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto vx-scroll grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 pr-1">
        {tracks.map((track) => {
          const art = artworkToUrl(track.artwork_path);
          const active = currentTrackId === track.id;
          return (
            <div
              key={track.id}
              onClick={() => onPlayTrack(track)}
              onContextMenu={(e) => {
                e.preventDefault();
                onContextMenu(e.clientX, e.clientY, track);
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
                  <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded text-xs font-mono-tech font-bold vx-badge-info">
                    {track.codec} {track.bit_depth}/{formatSampleRate(track.sample_rate)}
                  </span>
                </div>
                <div className="text-xs font-semibold text-primary truncate">{track.title}</div>
                <div className="text-xs text-muted truncate mt-0.5">{track.artist}</div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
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
          const track = tracks[vRow.index];
          const active = currentTrackId === track.id;
          const art = artworkToUrl(track.artwork_path);

          return (
            <div
              key={track.id}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: `${vRow.size}px`,
                transform: `translateY(${vRow.start}px)`,
              }}
              onDoubleClick={() => onPlayTrack(track)}
              onContextMenu={(e) => {
                e.preventDefault();
                onContextMenu(e.clientX, e.clientY, track);
              }}
              className={`group flex items-center gap-3 px-4 rounded-xl transition cursor-pointer ${
                active
                  ? "bg-surface-3 border border-[var(--vx-accent)]/40"
                  : "hover:bg-surface-3 border border-transparent"
              }`}
            >
              <button
                onClick={() => onPlayTrack(track)}
                aria-label={`Play ${track.title}`}
                className="w-7 text-center text-xs font-mono-tech text-subtle group-hover:text-primary cursor-pointer"
              >
                {active && isPlaying ? (
                  <Sparkles className="w-3.5 h-3.5 text-[var(--vx-accent-2)] inline animate-pulse" />
                ) : (
                  <span className="group-hover:hidden">{vRow.index + 1}</span>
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
                <div
                  className={`text-sm font-medium truncate ${
                    active ? "text-[var(--vx-accent-2)]" : "text-primary"
                  }`}
                >
                  {track.title}
                </div>
                <div className="text-xs text-muted truncate">
                  {track.artist} • {track.album}
                </div>
              </div>

              <div className="hidden md:flex items-center gap-1.5 shrink-0">
                <span
                  className="text-xs font-mono-tech px-2 py-0.5 rounded-md font-semibold"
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

              <div className="flex items-center gap-1 shrink-0 relative">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFavorite(track.id);
                  }}
                  aria-label={track.is_favorite ? "Remove from Favorites" : "Add to Favorites"}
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
                    onAddToQueue(track);
                  }}
                  aria-label="Add to Queue"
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
                      aria-label="Add to Playlist"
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
                              onAddToPlaylist(pl.id, track.id);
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
                    onDeleteTrack(track.id);
                  }}
                  aria-label="Remove from Library"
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
        })}
      </div>
    </div>
  );
};
