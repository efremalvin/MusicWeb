import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Shuffle,
  Repeat,
  Repeat1,
  Heart,
  Monitor,
  Smartphone,
  ListMusic,
  Mic2,
  Disc3,
} from "lucide-react";
import { useMobileStore } from "../store/useMobileStore";
import { mobilePlayer, MobilePlayerState } from "../lib/mobilePlayer";

function formatTime(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return "0:00";
  const s = Math.floor(secs);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

export const NowPlayingPage: React.FC = () => {
  const {
    creds,
    outputTarget,
    setOutputTarget,
    desktopOnline,
    desktopState,
    wsError,
    sendRemoteCmd,
  } = useMobileStore();

  const [subTab, setSubTab] = useState<"controls" | "lyrics" | "queue">("controls");
  const [phoneState, setPhoneState] = useState<MobilePlayerState>(() => mobilePlayer.getState());
  const [interpPos, setInterpPos] = useState(0);
  const activeLyricRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => mobilePlayer.subscribe(setPhoneState), []);

  // Smooth local position interpolation for Desktop playback
  useEffect(() => {
    if (!desktopState) return;
    setInterpPos(desktopState.position_secs);
    if (!desktopState.is_playing) return;
    const basePos = desktopState.position_secs;
    const baseAt = Date.now();
    const id = window.setInterval(() => {
      const elapsed = (Date.now() - baseAt) / 1000;
      const next = Math.min(desktopState.duration_secs || 99999, basePos + elapsed);
      setInterpPos(next);
    }, 250);
    return () => window.clearInterval(id);
  }, [desktopState]);

  const activeLyricIdx = useMemo(() => {
    const lines = desktopState?.lyrics?.lines;
    if (!lines || !desktopState?.lyrics?.synced) return -1;
    const t = interpPos + (desktopState.lyrics.offset_ms || 0) / 1000;
    let idx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].time_secs <= t + 0.15) idx = i;
      else break;
    }
    return idx;
  }, [desktopState?.lyrics, interpPos]);

  useEffect(() => {
    if (subTab === "lyrics" && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeLyricIdx, subTab]);

  const isDesktop = outputTarget === "desktop";

  const title = isDesktop
    ? desktopState?.track?.title || "Waiting for Desktop"
    : phoneState.track?.title || "No Phone Audio Playing";
  const artist = isDesktop
    ? desktopState?.track?.artist || (desktopOnline ? creds?.desktopName || "Connected" : "Desktop Offline")
    : phoneState.track?.artist || "Pick a Radio station or Search YouTube Music";
  const artwork = isDesktop ? desktopState?.track?.artwork_url : phoneState.track?.artwork_url;
  const isPlaying = isDesktop ? Boolean(desktopState?.is_playing) : phoneState.isPlaying;
  const position = isDesktop ? interpPos : phoneState.position;
  const duration = isDesktop ? desktopState?.duration_secs || 0 : phoneState.duration;
  const volume = isDesktop ? desktopState?.volume ?? 0.85 : phoneState.volume;
  const muted = isDesktop ? Boolean(desktopState?.muted) : phoneState.volume === 0;
  const qualityBadge = isDesktop
    ? desktopState?.spec
      ? `${desktopState.spec.codec} • ${desktopState.spec.bit_depth}-bit / ${(desktopState.spec.sample_rate / 1000).toFixed(1)}kHz`
      : desktopOnline
        ? "DESKTOP REMOTE"
        : "DESKTOP OFFLINE"
    : phoneState.track?.badge || "PHONE STANDALONE";

  return (
    <div className="flex flex-col h-full px-5 pt-3 pb-4 space-y-4 overflow-y-auto">
      {/* Output Target Switcher */}
      <div className="flex items-center p-1 rounded-2xl bg-white/5 border border-white/10">
        <button
          onClick={() => setOutputTarget("desktop")}
          className={`flex-1 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
            isDesktop
              ? "bg-gradient-to-r from-violet-600 to-cyan-500 text-white shadow-md"
              : "text-zinc-400"
          }`}
        >
          <Monitor className="w-3.5 h-3.5" />
          Desktop
          <span
            className={`w-2 h-2 rounded-full ${
              desktopOnline ? "bg-emerald-400" : "bg-zinc-500"
            }`}
          />
        </button>
        <button
          onClick={() => setOutputTarget("phone")}
          className={`flex-1 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
            !isDesktop
              ? "bg-gradient-to-r from-violet-600 to-cyan-500 text-white shadow-md"
              : "text-zinc-400"
          }`}
        >
          <Smartphone className="w-3.5 h-3.5" />
          Phone Player
        </button>
      </div>

      {/* Connection error banner if any */}
      {isDesktop && wsError && (
        <div className="rounded-2xl px-3.5 py-2.5 bg-rose-500/15 border border-rose-500/30 text-[11px] text-rose-200 leading-relaxed">
          {wsError}
        </div>
      )}

      {/* Desktop Sub-view Switcher (Controls / Lyrics / Queue) */}
      {isDesktop && (
        <div className="flex items-center justify-center gap-2">
          {[
            { id: "controls" as const, label: "Player", icon: Disc3 },
            { id: "lyrics" as const, label: "Live Lyrics", icon: Mic2 },
            { id: "queue" as const, label: `Queue (${desktopState?.queue?.length || 0})`, icon: ListMusic },
          ].map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-medium flex items-center gap-1.5 transition ${
                  active
                    ? "bg-white/15 text-white border border-white/20"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Lyrics View */}
      {isDesktop && subTab === "lyrics" ? (
        <div className="flex-1 rounded-3xl p-5 vx-glass border border-white/10 overflow-y-auto space-y-3">
          {desktopState?.lyrics?.lines?.length ? (
            desktopState.lyrics.lines.map((line, i) => {
              const isActive = i === activeLyricIdx;
              return (
                <div
                  key={`${i}-${line.time_secs}`}
                  ref={isActive ? activeLyricRef : undefined}
                  onClick={() => sendRemoteCmd({ action: "seek", secs: line.time_secs })}
                  className={`text-center transition-all duration-300 cursor-pointer py-1 ${
                    isActive
                      ? "text-white font-bold text-lg scale-[1.02]"
                      : i < activeLyricIdx
                        ? "text-zinc-500 text-sm"
                        : "text-zinc-400 text-sm"
                  }`}
                >
                  {line.text || "♪"}
                </div>
              );
            })
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-zinc-500 text-center">
              No synced lyrics available for the current Desktop track.
            </div>
          )}
        </div>
      ) : isDesktop && subTab === "queue" ? (
        /* Queue View */
        <div className="flex-1 rounded-3xl p-3 vx-glass border border-white/10 overflow-y-auto space-y-1.5">
          {desktopState?.queue?.length ? (
            desktopState.queue.map((item, idx) => {
              const active = idx === desktopState.queue_index;
              return (
                <button
                  key={`${item.id}-${idx}`}
                  onClick={() => sendRemoteCmd({ action: "play_queue_index", index: idx })}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-2xl text-left transition ${
                    active ? "bg-violet-600/25 border border-violet-500/40" : "hover:bg-white/5"
                  }`}
                >
                  {item.artwork_url ? (
                    <img
                      src={item.artwork_url}
                      alt=""
                      className="w-10 h-10 rounded-xl object-cover shrink-0 bg-zinc-800"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-xl bg-zinc-800 flex items-center justify-center shrink-0">
                      <Disc3 className="w-5 h-5 text-zinc-500" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className={`text-xs font-semibold truncate ${active ? "text-cyan-300" : "text-white"}`}>
                      {item.title}
                    </div>
                    <div className="text-[11px] text-zinc-400 truncate">{item.artist}</div>
                  </div>
                  <span className="text-[10px] font-mono text-zinc-500">
                    {formatTime(item.duration_secs)}
                  </span>
                </button>
              );
            })
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-zinc-500">
              Desktop queue is empty. Search tracks to send them to Desktop!
            </div>
          )}
        </div>
      ) : (
        /* Main Player Controls */
        <div className="flex-1 flex flex-col justify-between space-y-4">
          {/* Album Art */}
          <div className="relative mx-auto w-full max-w-[260px] aspect-square rounded-3xl overflow-hidden bg-zinc-900 border border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.65)]">
            {artwork ? (
              <img src={artwork} alt={title} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-violet-900/50 via-zinc-900 to-cyan-900/40">
                <Disc3 className={`w-20 h-20 text-zinc-600 ${isPlaying ? "animate-spin" : ""}`} style={{ animationDuration: "8s" }} />
              </div>
            )}
            <div className="absolute bottom-2.5 left-2.5 right-2.5 flex justify-center">
              <span className="px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md text-[10px] font-mono font-semibold text-cyan-300 border border-white/10 truncate max-w-full">
                {qualityBadge}
              </span>
            </div>
          </div>

          {/* Track Meta + Favorite */}
          <div className="flex items-center justify-between gap-3 px-1">
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold text-white truncate">{title}</h2>
              <p className="text-xs text-zinc-400 truncate">{artist}</p>
              {!isDesktop && phoneState.error && (
                <p className="text-[11px] text-rose-400 mt-1">{phoneState.error}</p>
              )}
            </div>
            {isDesktop && (
              <button
                onClick={() => sendRemoteCmd({ action: "toggle_favorite_current" })}
                className={`p-2.5 rounded-full transition active:scale-90 ${
                  desktopState?.is_favorite
                    ? "text-rose-400 bg-rose-500/15"
                    : "text-zinc-400 bg-white/5"
                }`}
                aria-label="Toggle favorite"
              >
                <Heart className="w-5 h-5" fill={desktopState?.is_favorite ? "currentColor" : "none"} />
              </button>
            )}
          </div>

          {/* Seek Bar */}
          <div className="space-y-1.5 px-1">
            <input
              type="range"
              min={0}
              max={Math.max(1, duration)}
              step={1}
              value={Math.min(duration || 1, position)}
              onChange={(e) => {
                const secs = Number(e.target.value);
                if (isDesktop) {
                  setInterpPos(secs);
                  sendRemoteCmd({ action: "seek", secs });
                } else {
                  mobilePlayer.seek(secs);
                }
              }}
              className="w-full accent-cyan-400 h-1.5 rounded-full cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono text-zinc-500">
              <span>{formatTime(position)}</span>
              <span>{duration > 0 ? formatTime(duration) : "LIVE"}</span>
            </div>
          </div>

          {/* Transport Buttons */}
          <div className="flex items-center justify-between px-2">
            <button
              onClick={() => isDesktop && sendRemoteCmd({ action: "shuffle" })}
              disabled={!isDesktop}
              className={`p-2.5 rounded-full transition ${
                isDesktop && desktopState?.shuffle ? "text-cyan-400" : "text-zinc-500"
              } disabled:opacity-30`}
              aria-label="Shuffle"
            >
              <Shuffle className="w-4 h-4" />
            </button>

            <button
              onClick={() => isDesktop && sendRemoteCmd({ action: "prev" })}
              disabled={!isDesktop}
              className="p-3 rounded-full bg-white/5 text-white active:scale-90 transition disabled:opacity-30"
              aria-label="Previous"
            >
              <SkipBack className="w-6 h-6" />
            </button>

            <button
              onClick={() => {
                if (isDesktop) sendRemoteCmd({ action: "toggle" });
                else mobilePlayer.toggle();
              }}
              className="w-16 h-16 rounded-full bg-gradient-to-br from-violet-600 to-cyan-500 text-white flex items-center justify-center shadow-[0_10px_30px_rgba(124,58,237,0.5)] active:scale-95 transition"
              aria-label={isPlaying ? "Pause" : "Play"}
            >
              {isPlaying ? <Pause className="w-7 h-7" /> : <Play className="w-7 h-7 ml-0.5" />}
            </button>

            <button
              onClick={() => isDesktop && sendRemoteCmd({ action: "next" })}
              disabled={!isDesktop}
              className="p-3 rounded-full bg-white/5 text-white active:scale-90 transition disabled:opacity-30"
              aria-label="Next"
            >
              <SkipForward className="w-6 h-6" />
            </button>

            <button
              onClick={() => isDesktop && sendRemoteCmd({ action: "repeat" })}
              disabled={!isDesktop}
              className={`p-2.5 rounded-full transition ${
                isDesktop && desktopState?.repeat_mode !== "off" ? "text-cyan-400" : "text-zinc-500"
              } disabled:opacity-30`}
              aria-label="Repeat"
            >
              {desktopState?.repeat_mode === "one" ? (
                <Repeat1 className="w-4 h-4" />
              ) : (
                <Repeat className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Volume Slider */}
          <div className="flex items-center gap-3 px-2 pb-1">
            <button
              onClick={() => {
                if (isDesktop) sendRemoteCmd({ action: "mute" });
                else mobilePlayer.setVolume(muted ? 1 : 0);
              }}
              className="text-zinc-400"
              aria-label="Mute"
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round((muted ? 0 : volume) * 100)}
              onChange={(e) => {
                const vol = Number(e.target.value) / 100;
                if (isDesktop) sendRemoteCmd({ action: "volume", volume: vol });
                else mobilePlayer.setVolume(vol);
              }}
              className="flex-1 accent-violet-500 h-1.5 rounded-full"
            />
            <span className="w-8 text-right text-[10px] font-mono text-zinc-400">
              {Math.round((muted ? 0 : volume) * 100)}%
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
