import React, { useState } from "react";
import {
  X,
  Play,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  RefreshCw,
  Compass,
  ListPlus,
  Wand2,
} from "lucide-react";
import { useVoxtronaStore } from "../store/useVoxtronaStore";
import { ArtworkImage } from "./ArtworkImage";
import { LyricsView } from "./lyrics/LyricsView";
import { TrackListSkeleton } from "./Skeletons";
import { artworkToUrl } from "../lib/api";

export const NowPlayingRail: React.FC = () => {
  const {
    rightPanelOpen,
    setRightPanelOpen,
    rightPanelTab,
    setRightPanelTab,
    queue,
    queueIndex,
    currentTrack,
    currentYtTrack,
    currentRadio,
    playback,
    lyrics,
    lyricsCandidates,
    lyricsLoading,
    lyricOffsetMs,
    relatedTracks,
    relatedLoading,
    playQueueIndex,
    playYtTrack,
    addYtToQueue,
    seek,
    removeFromQueue,
    moveQueueItem,
    clearQueue,
    saveQueueAsPlaylist,
    openContextMenu,
    refetchLyrics,
    selectLyricsCandidate,
    refreshSmartUpNext,
    appSettings,
    updateAppSettings,
  } = useVoxtronaStore();

  const fontSizes: ("sm" | "md" | "lg" | "xl")[] = ["sm", "md", "lg", "xl"];
  const curFontSize = appSettings.lyricsFontSize ?? "md";
  const stepFontSize = (delta: -1 | 1) => {
    const idx = fontSizes.indexOf(curFontSize);
    const next = fontSizes[Math.max(0, Math.min(fontSizes.length - 1, idx + delta))];
    updateAppSettings({ lyricsFontSize: next });
  };

  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [savingQueue, setSavingQueue] = useState(false);
  const [queuePlName, setQueuePlName] = useState("");

  if (!rightPanelOpen) return null;

  const prefersReduced =
    appSettings.reduceMotion ||
    (typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

  const artUrl =
    currentYtTrack?.thumbnail_url || artworkToUrl(currentTrack?.artwork_path) || null;
  const title =
    currentYtTrack?.title ?? currentTrack?.title ?? currentRadio?.name ?? "No track playing";
  const artist =
    currentYtTrack?.artist ?? currentTrack?.artist ?? currentRadio?.genre ?? "";

  return (
    <aside className="w-76 shrink-0 border-l border-border-subtle vx-chrome flex flex-col h-full">
      {/* Clean Minimal Tab Header (like Spotify Queue / Related / Lyrics) */}
      <div className="px-4 h-12 border-b border-border-subtle flex items-center justify-between shrink-0">
        <div className="flex items-center gap-4">
          {(
            [
              ["queue", "Queue"],
              ["related", "Related"],
              ["lyrics", "Lyrics"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setRightPanelTab(id)}
              className={`relative py-3 text-xs font-semibold transition cursor-pointer ${
                rightPanelTab === id ? "text-primary" : "text-muted hover:text-primary"
              }`}
            >
              {label}
              {rightPanelTab === id && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-[var(--vx-accent-2)]" />
              )}
            </button>
          ))}
        </div>
        <button
          onClick={() => setRightPanelOpen(false)}
          aria-label="Close panel"
          className="p-1.5 rounded-lg text-muted hover:text-primary hover:bg-surface-3 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* TAB 1: QUEUE (Now Playing + Next Up with Thumbnails) */}
      {rightPanelTab === "queue" ? (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Now Playing Compact Row */}
          {(currentYtTrack || currentTrack || currentRadio) && (
            <div className="px-4 pt-3 pb-2 space-y-2 shrink-0">
              <div className="text-[11px] font-semibold text-muted">Now playing</div>
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-lg overflow-hidden bg-surface-3 shrink-0">
                  <ArtworkImage
                    src={artUrl}
                    videoId={currentYtTrack?.video_id}
                    alt={title}
                    iconClassName="w-5 h-5 text-white/70"
                    loading="eager"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-[var(--vx-accent-2)] truncate">
                    {title}
                  </div>
                  <div className="text-[11px] text-muted truncate">{artist}</div>
                </div>
              </div>
            </div>
          )}

          {/* Next Up Header + Compact Icon Actions */}
          <div className="px-4 pt-2 pb-1.5 flex items-center justify-between gap-2 shrink-0">
            {savingQueue ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!queuePlName.trim()) return;
                  await saveQueueAsPlaylist(queuePlName.trim());
                  setQueuePlName("");
                  setSavingQueue(false);
                }}
                className="flex items-center gap-1.5 w-full"
              >
                <input
                  type="text"
                  value={queuePlName}
                  onChange={(e) => setQueuePlName(e.target.value)}
                  placeholder="Playlist name..."
                  autoFocus
                  className="flex-1 min-w-0 px-2 py-1 rounded-lg text-[11px] vx-input focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-2 py-1 rounded-lg text-[10px] font-semibold bg-[var(--vx-accent)] text-white cursor-pointer"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setSavingQueue(false)}
                  className="p-1 text-muted hover:text-primary cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </form>
            ) : (
              <>
                <span className="text-[11px] font-semibold text-muted">Next up</span>
                <div className="flex items-center gap-0.5">
                  <button
                    onClick={() => refreshSmartUpNext()}
                    aria-label="Match Vibe"
                    title="Auto-match Next up to current song"
                    className="p-1.5 rounded-lg text-muted hover:text-primary hover:bg-surface-3 cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                  </button>
                  {queue.length > 0 && (
                    <>
                      <button
                        onClick={() => setSavingQueue(true)}
                        aria-label="Save Queue as Playlist"
                        title="Save as Playlist"
                        className="p-1.5 rounded-lg text-muted hover:text-primary hover:bg-surface-3 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={clearQueue}
                        aria-label="Clear Queue"
                        title="Clear Queue"
                        className="p-1.5 rounded-lg text-muted hover:text-danger hover:bg-danger/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="flex-1 overflow-y-auto vx-scroll px-2 pb-3 space-y-0.5">
            {queue.length === 0 ? (
              <div className="h-40 flex items-center justify-center text-center text-subtle px-4 text-xs">
                Queue is empty
              </div>
            ) : (
              queue.map((item, idx) => {
                const active = idx === queueIndex;
                return (
                  <div
                    key={`${item.id}-${idx}`}
                    draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIdx !== null && dragIdx !== idx) {
                        moveQueueItem(dragIdx, idx);
                      }
                      setDragIdx(null);
                    }}
                    onDragEnd={() => setDragIdx(null)}
                    onClick={() => playQueueIndex(idx)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      if (item.kind === "yt" && item.ytTrack) {
                        openContextMenu(e.clientX, e.clientY, { kind: "yt", track: item.ytTrack });
                      } else if (item.kind === "local" && item.localTrack) {
                        openContextMenu(e.clientX, e.clientY, { kind: "local", track: item.localTrack });
                      }
                    }}
                    className={`group flex items-center gap-2.5 p-1.5 rounded-xl transition cursor-pointer ${
                      active ? "bg-surface-3" : "hover:bg-surface-3/70"
                    } ${dragIdx === idx ? "opacity-50" : ""}`}
                  >
                    <div className="relative w-9 h-9 rounded-lg overflow-hidden bg-surface-3 shrink-0">
                      <ArtworkImage
                        src={item.artwork_url}
                        videoId={item.ytTrack?.video_id}
                        alt={item.title}
                        iconClassName="w-4 h-4 text-white/60"
                      />
                      {active && (
                        <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                          <Play className="w-3.5 h-3.5 text-white fill-current" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-xs font-medium truncate ${
                          active ? "text-[var(--vx-accent-2)]" : "text-primary"
                        }`}
                      >
                        {item.title}
                      </div>
                      <div className="text-[11px] text-muted truncate">{item.artist}</div>
                    </div>

                    <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                      {idx > 0 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            moveQueueItem(idx, idx - 1);
                          }}
                          className="p-1 rounded hover:bg-surface-hover text-muted hover:text-primary cursor-pointer"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                      )}
                      {idx < queue.length - 1 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            moveQueueItem(idx, idx + 1);
                          }}
                          className="p-1 rounded hover:bg-surface-hover text-muted hover:text-primary cursor-pointer"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFromQueue(idx);
                        }}
                        className="p-1 rounded hover:bg-danger/15 text-muted hover:text-danger cursor-pointer"
                        title="Remove"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : rightPanelTab === "lyrics" ? (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-3 py-2 border-b border-border-subtle flex flex-wrap items-center justify-between gap-1.5 shrink-0">
            <div className="flex flex-wrap items-center gap-1">
              {lyricsCandidates.map((cand) => (
                <button
                  key={cand.id}
                  onClick={() => selectLyricsCandidate(cand.id)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap cursor-pointer ${
                    lyrics?.id === cand.id
                      ? "bg-[var(--vx-accent)] text-white"
                      : "bg-surface-3 text-muted hover:text-primary"
                  }`}
                >
                  {cand.source}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 ml-auto">
              <button
                onClick={() => stepFontSize(-1)}
                disabled={curFontSize === "sm"}
                aria-label="Decrease lyrics font size"
                title="Smaller font"
                className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-surface-3 text-muted hover:text-primary disabled:opacity-35 cursor-pointer"
              >
                A-
              </button>
              <button
                onClick={() => stepFontSize(1)}
                disabled={curFontSize === "xl"}
                aria-label="Increase lyrics font size"
                title="Larger font"
                className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-surface-3 text-muted hover:text-primary disabled:opacity-35 cursor-pointer"
              >
                A+
              </button>
              <button
                onClick={() => refetchLyrics()}
                disabled={lyricsLoading}
                className="p-1 rounded-lg text-muted hover:text-primary hover:bg-surface-3 shrink-0 cursor-pointer"
                title="Refetch lyrics"
              >
                <RefreshCw className={`w-3 h-3 ${lyricsLoading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>
          <LyricsView
            lyrics={lyrics}
            loading={lyricsLoading}
            positionSecs={playback.position_secs}
            isPlaying={playback.is_playing}
            offsetMs={lyricOffsetMs}
            active={rightPanelOpen && rightPanelTab === "lyrics"}
            mode="rail"
            fontSize={curFontSize}
            reducedMotion={prefersReduced}
            onSeek={(t) => seek(t)}
          />
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto vx-scroll p-2 space-y-0.5">
          {relatedLoading ? (
            <TrackListSkeleton rows={6} compact />
          ) : relatedTracks.length === 0 ? (
            <div className="h-44 flex flex-col items-center justify-center text-center text-subtle px-4">
              <Compass className="w-6 h-6 mb-2 opacity-40" />
              <p className="text-xs">Play a track to see Related picks</p>
            </div>
          ) : (
            relatedTracks.map((rt) => (
              <div
                key={rt.video_id}
                onClick={() => playYtTrack(rt, undefined, true)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openContextMenu(e.clientX, e.clientY, { kind: "yt", track: rt });
                }}
                className="group flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-surface-3/70 transition cursor-pointer"
              >
                <div className="w-9 h-9 rounded-lg overflow-hidden bg-surface-3 shrink-0">
                  <ArtworkImage
                    src={rt.thumbnail_url}
                    videoId={rt.video_id}
                    alt={rt.title}
                    iconClassName="w-4 h-4 text-white/60"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-primary truncate" title={rt.title}>
                    {rt.title}
                  </div>
                  <div className="text-[11px] text-muted truncate">{rt.artist}</div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    addYtToQueue(rt);
                  }}
                  className="p-1.5 rounded-lg text-muted hover:text-primary hover:bg-surface-hover opacity-0 group-hover:opacity-100 transition cursor-pointer"
                  title="Add to Queue"
                >
                  <ListPlus className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </aside>
  );
};
