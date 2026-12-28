import React, { useEffect, useState } from "react";
import {
  Play,
  ListStart,
  ListPlus,
  Heart,
  FolderOpen,
  Download,
  Radio,
  Trash2,
  ListMusic,
  ChevronRight,
  Activity,
} from "lucide-react";
import { useHarmonicStore } from "../store/useHarmonicStore";
import { api, isTauriEnv } from "../lib/api";

export const ContextMenu: React.FC = () => {
  const {
    contextMenu,
    closeContextMenu,
    playlists,
    ytFavoriteIds,
    playTrackInQueue,
    playYtTrack,
    playNextLocal,
    playNextYt,
    addToQueue,
    addYtToQueue,
    toggleFavorite,
    toggleYtFavorite,
    addTrackToPlaylist,
    addYtTrackToPlaylist,
    downloadYtTrackFlac,
    checkYtTrackQuality,
    deleteTrack,
    showToast,
  } = useHarmonicStore();

  const [showPlaylists, setShowPlaylists] = useState(false);

  useEffect(() => {
    setShowPlaylists(false);
  }, [contextMenu]);

  useEffect(() => {
    if (!contextMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeContextMenu();
      }
    };
    const onClick = () => closeContextMenu();
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("click", onClick);
    };
  }, [contextMenu, closeContextMenu]);

  if (!contextMenu) return null;

  const menuW = 232;
  const menuH = 340;
  const x = Math.min(contextMenu.x, Math.max(8, window.innerWidth - menuW - 12));
  const y = Math.min(contextMenu.y, Math.max(8, window.innerHeight - menuH - 12));

  const target = contextMenu.target;
  const localTrack = target.kind === "local" ? target.track : null;
  const ytTrack = target.kind === "yt" ? target.track : null;
  const isFav = localTrack
    ? !!localTrack.is_favorite
    : !!ytFavoriteIds[ytTrack?.video_id ?? ""];

  const act = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn();
    closeContextMenu();
  };

  return (
    <div
      role="menu"
      style={{ left: x, top: y, width: menuW }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-50 rounded-2xl vx-glass-strong p-1.5 shadow-2xl border border-border-strong space-y-0.5 text-xs"
    >
      <div className="px-2.5 py-1.5 border-b border-border-subtle mb-1">
        <div className="font-semibold text-primary truncate">
          {localTrack?.title ?? ytTrack?.title}
        </div>
        <div className="text-xs text-muted truncate">
          {localTrack?.artist ?? ytTrack?.artist}
        </div>
      </div>

      <button
        role="menuitem"
        onClick={act(() => {
          if (localTrack) playTrackInQueue(localTrack);
          else if (ytTrack) playYtTrack(ytTrack, undefined, true);
        })}
        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-primary vx-hover cursor-pointer"
      >
        <Play className="w-3.5 h-3.5 text-accent-2 fill-current" /> Play Now
      </button>

      <button
        role="menuitem"
        onClick={act(() => {
          if (localTrack) playNextLocal(localTrack);
          else if (ytTrack) playNextYt(ytTrack);
        })}
        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-primary vx-hover cursor-pointer"
      >
        <ListStart className="w-3.5 h-3.5 text-info" /> Play Next
      </button>

      <button
        role="menuitem"
        onClick={act(() => {
          if (localTrack) addToQueue(localTrack);
          else if (ytTrack) addYtToQueue(ytTrack);
        })}
        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-primary vx-hover cursor-pointer"
      >
        <ListPlus className="w-3.5 h-3.5 text-muted" /> Add to Queue
      </button>

      <button
        role="menuitem"
        onClick={act(() => {
          if (localTrack) toggleFavorite(localTrack.id);
          else if (ytTrack) toggleYtFavorite(ytTrack);
        })}
        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-primary vx-hover cursor-pointer"
      >
        <Heart className={`w-3.5 h-3.5 ${isFav ? "fill-danger text-danger" : "text-muted"}`} />
        {isFav ? "Remove from Loved" : "Add to Loved Tracks"}
      </button>

      {/* Add to Playlist expandable */}
      <div>
        <button
          role="menuitem"
          onClick={(e) => {
            e.stopPropagation();
            setShowPlaylists(!showPlaylists);
          }}
          className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-primary vx-hover cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <ListMusic className="w-3.5 h-3.5 text-accent" /> Add to Playlist
          </span>
          <ChevronRight
            className={`w-3.5 h-3.5 text-muted transition ${showPlaylists ? "rotate-90" : ""}`}
          />
        </button>
        {showPlaylists && (
          <div className="pl-4 pr-1 py-1 space-y-0.5 max-h-32 overflow-y-auto vx-scroll">
            {playlists.length === 0 ? (
              <div className="px-2 py-1 text-xs text-subtle">
                Create a playlist first
              </div>
            ) : (
              playlists.map((pl) => (
                <button
                  key={pl.id}
                  onClick={act(() => {
                    if (localTrack) addTrackToPlaylist(pl.id, localTrack.id);
                    else if (ytTrack) addYtTrackToPlaylist(pl.id, ytTrack);
                  })}
                  className="w-full text-left px-2 py-1.5 rounded-lg text-xs text-muted hover:text-primary vx-hover truncate cursor-pointer"
                >
                  + {pl.name}
                </button>
              ))
            )}
          </div>
        )}
      </div>

      <div className="my-1 border-t border-border-subtle" />

      {ytTrack && (
        <>
          <button
            role="menuitem"
            onClick={act(() => playYtTrack(ytTrack, [ytTrack], true))}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-primary vx-hover cursor-pointer"
          >
            <Radio className="w-3.5 h-3.5 text-accent-2" /> Start Endless YT Radio
          </button>
          <button
            role="menuitem"
            onClick={act(() => checkYtTrackQuality(ytTrack))}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-primary vx-hover cursor-pointer"
          >
            <Activity className="w-3.5 h-3.5 text-info" /> Check Source Quality
          </button>
          <button
            role="menuitem"
            onClick={act(() => downloadYtTrackFlac(ytTrack))}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-primary vx-hover cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-success" /> Save Offline as 24-bit FLAC
          </button>
        </>
      )}

      {localTrack && (
        <>
          <button
            role="menuitem"
            onClick={act(() => {
              if (isTauriEnv()) {
                api.revealInExplorer(localTrack.path).catch((e) => showToast(String(e)));
              }
            })}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-primary vx-hover cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-info" /> Open File Location
          </button>
          <button
            role="menuitem"
            onClick={act(() => deleteTrack(localTrack.id))}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-danger vx-hover cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Remove from Library
          </button>
        </>
      )}
    </div>
  );
};
