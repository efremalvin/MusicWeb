import React, { useState } from "react";
import {
  Heart,
  ListMusic,
  Clock,
  Radio,
  SlidersHorizontal,
  RefreshCw,
  Play,
  Monitor,
} from "lucide-react";
import { DEFAULT_RADIO_STATIONS, useMobileStore } from "../store/useMobileStore";
import { SyncTrackItem } from "../types";

type LibTab = "favorites" | "playlists" | "history" | "radio" | "dsp";

export const LibraryPage: React.FC = () => {
  const {
    snapshot,
    pullLibrarySnapshot,
    playYtOnPhone,
    playRadioOnPhone,
    sendRemoteCmd,
    showToast,
  } = useMobileStore();
  const [tab, setTab] = useState<LibTab>("favorites");
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    await pullLibrarySnapshot().catch(() => {});
    setRefreshing(false);
    showToast("Library synced from Cloud Relay");
  };

  const playSyncItem = (item: SyncTrackItem, target: "phone" | "desktop") => {
    if (!item.video_id) {
      showToast("Local desktop file — play from Desktop");
      return;
    }
    const ytTrack = {
      video_id: item.video_id,
      title: item.title,
      artist: item.artist,
      album: item.album,
      duration_secs: item.duration_secs,
      duration_text: "",
      thumbnail_url: item.artwork_url || `https://i.ytimg.com/vi/${item.video_id}/hqdefault.jpg`,
      is_explicit: false,
    };
    if (target === "phone") {
      playYtOnPhone(ytTrack);
    } else {
      sendRemoteCmd({ action: "play_yt_now", track: ytTrack });
      showToast(`Playing "${item.title}" on Desktop`);
    }
  };

  const allRadio = [...DEFAULT_RADIO_STATIONS, ...(snapshot.custom_radio || [])];

  return (
    <div className="flex flex-col h-full px-4 pt-3 pb-4 space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="text-base font-bold text-white">Synced Library</h1>
        <button
          onClick={handleRefresh}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/8 text-[11px] font-medium text-zinc-200 active:scale-95"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Sync
        </button>
      </div>

      {/* Horizontal Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {[
          { id: "favorites" as const, label: `Favorites (${snapshot.favorites.length})`, icon: Heart },
          { id: "playlists" as const, label: `Playlists (${snapshot.playlists.length})`, icon: ListMusic },
          { id: "history" as const, label: "History", icon: Clock },
          { id: "radio" as const, label: "FLAC Radio", icon: Radio },
          { id: "dsp" as const, label: `DSP (${snapshot.dsp_presets.length})`, icon: SlidersHorizontal },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 transition ${
                active
                  ? "bg-gradient-to-r from-violet-600 to-cyan-500 text-white"
                  : "bg-white/6 text-zinc-400"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto space-y-2 pb-4">
        {tab === "favorites" &&
          (snapshot.favorites.length === 0 ? (
            <p className="text-center text-xs text-zinc-500 py-10">
              No synced favorites yet. Tap Sync on Desktop or favorite songs here.
            </p>
          ) : (
            snapshot.favorites.map((item) => (
              <div
                key={item.id}
                className="p-2.5 rounded-2xl vx-glass border border-white/8 flex items-center gap-3"
              >
                {item.artwork_url ? (
                  <img src={item.artwork_url} alt="" className="w-11 h-11 rounded-xl object-cover bg-zinc-800" />
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-zinc-800 flex items-center justify-center">
                    <Heart className="w-4 h-4 text-rose-400" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-white truncate">{item.title}</div>
                  <div className="text-[11px] text-zinc-400 truncate">{item.artist}</div>
                </div>
                {item.video_id && (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => playSyncItem(item, "phone")}
                      className="p-2 rounded-xl bg-white/10 text-white"
                      title="Play on Phone"
                    >
                      <Play className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => playSyncItem(item, "desktop")}
                      className="p-2 rounded-xl bg-violet-600/30 text-violet-200"
                      title="Play on Desktop"
                    >
                      <Monitor className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))
          ))}

        {tab === "playlists" &&
          (snapshot.playlists.length === 0 ? (
            <p className="text-center text-xs text-zinc-500 py-10">No synced playlists yet.</p>
          ) : (
            snapshot.playlists.map((pl) => (
              <div key={pl.id} className="p-3.5 rounded-2xl vx-glass border border-white/8 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-white">{pl.name}</div>
                    <div className="text-[11px] text-zinc-400">{pl.tracks.length} tracks</div>
                  </div>
                </div>
                {pl.tracks.slice(0, 5).map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-2 text-[11px] text-zinc-300 pt-1 border-t border-white/5">
                    <span className="truncate flex-1">{t.title} — {t.artist}</span>
                    {t.video_id && (
                      <button
                        onClick={() => playSyncItem(t, "desktop")}
                        className="text-cyan-400 font-semibold shrink-0"
                      >
                        Play PC
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ))
          ))}

        {tab === "history" &&
          (snapshot.history.length === 0 ? (
            <p className="text-center text-xs text-zinc-500 py-10">No play history synced yet.</p>
          ) : (
            snapshot.history.map((item, i) => (
              <div
                key={`${item.id}-${i}`}
                className="p-2.5 rounded-2xl vx-glass border border-white/8 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-white truncate">{item.title}</div>
                  <div className="text-[11px] text-zinc-400 truncate">{item.artist}</div>
                </div>
                {item.video_id && (
                  <button
                    onClick={() => playSyncItem(item, "phone")}
                    className="p-2 rounded-xl bg-white/10 text-white"
                  >
                    <Play className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))
          ))}

        {tab === "radio" &&
          allRadio.map((st) => (
            <div key={st.id} className="p-3.5 rounded-2xl vx-glass border border-white/8 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-white">{st.name}</div>
                  <div className="text-[11px] text-zinc-400">{st.genre}</div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 text-[10px] font-mono shrink-0">
                  {st.quality_badge}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => playRadioOnPhone(st)}
                  className="flex-1 py-2 rounded-xl bg-white/10 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 active:scale-95"
                >
                  <Play className="w-3.5 h-3.5" /> Play on Phone
                </button>
                <button
                  onClick={() => {
                    sendRemoteCmd({ action: "play_radio", station: st });
                    showToast(`Sent "${st.name}" to Desktop`);
                  }}
                  className="flex-1 py-2 rounded-xl bg-violet-600/30 border border-violet-500/40 text-xs font-semibold text-violet-200 inline-flex items-center justify-center gap-1.5 active:scale-95"
                >
                  <Monitor className="w-3.5 h-3.5" /> Play on Desktop
                </button>
              </div>
            </div>
          ))}

        {tab === "dsp" &&
          (snapshot.dsp_presets.length === 0 ? (
            <p className="text-center text-xs text-zinc-500 py-10">
              No custom DSP presets synced from Desktop yet.
            </p>
          ) : (
            snapshot.dsp_presets.map((preset) => (
              <div
                key={preset.id}
                className="p-3.5 rounded-2xl vx-glass border border-white/8 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-xs font-bold text-white">{preset.name}</div>
                  <div className="text-[11px] text-zinc-400">{preset.category}</div>
                </div>
                <button
                  onClick={() => {
                    sendRemoteCmd({
                      action: "apply_dsp_preset",
                      name: preset.name,
                      config: preset.config,
                    });
                    showToast(`Applied DSP "${preset.name}" to Desktop`);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 text-[11px] font-semibold text-white active:scale-95"
                >
                  Apply to PC
                </button>
              </div>
            ))
          ))}
      </div>
    </div>
  );
};
