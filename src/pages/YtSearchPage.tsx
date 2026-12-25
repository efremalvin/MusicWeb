import React, { useEffect, useState } from "react";
import {
  Search,
  Play,
  Download,
  ListPlus,
  Loader2,
  Radio,
  Sparkles,
  ShieldCheck,
  Activity,
  Heart,
  Clock,
  X,
} from "lucide-react";
import { useVoxtronaStore } from "../store/useVoxtronaStore";
import { ArtworkImage } from "../components/ArtworkImage";
import { TrackListSkeleton } from "../components/Skeletons";

const SUGGESTED_SEARCHES = [
  "Daft Punk Random Access Memories",
  "Hans Zimmer Interstellar",
  "Coldplay Fix You",
  "Tulus Monokrom",
  "NIKI Lowkey",
  "Billie Eilish Birds of a Feather",
  "Arctic Monkeys Do I Wanna Know",
  "Joe Hisaishi Studio Ghibli",
];

export const YtSearchPage: React.FC = () => {
  const {
    ytQuery,
    ytSearchResults,
    ytSearchLoading,
    ytSearchFilter,
    ytSearchHistory,
    ytFavoriteIds,
    ytResolvingId,
    ytCheckingQualityIds,
    qualityPreviews,
    ytDownloadingIds,
    currentYtTrack,
    tracks,
    searchYtMusic,
    clearYtSearchHistory,
    toggleYtFavorite,
    openContextMenu,
    checkYtTrackQuality,
    playYtTrack,
    downloadYtTrackFlac,
    addYtToQueue,
  } = useVoxtronaStore();

  const [inputVal, setInputVal] = useState(ytQuery);

  useEffect(() => {
    setInputVal(ytQuery);
  }, [ytQuery]);

  // Live instant search-as-you-type (starts from 1 character, without spamming history!)
  useEffect(() => {
    const q = inputVal.trim();
    if (q.length < 1) return;
    const t = window.setTimeout(() => {
      searchYtMusic(q, ytSearchFilter, false);
    }, 260);
    return () => window.clearTimeout(t);
  }, [inputVal]);

  const hasLocalLosslessMatch = (title: string, artist: string) => {
    const nt = title.toLowerCase().trim();
    const na = artist.toLowerCase().trim();
    return tracks.some(
      (t) =>
        t.is_lossless &&
        (t.title.toLowerCase().includes(nt) || nt.includes(t.title.toLowerCase())) &&
        (!na || na === "youtube music" || t.artist.toLowerCase().includes(na))
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputVal.trim()) return;
    searchYtMusic(inputVal.trim(), ytSearchFilter);
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl text-primary flex items-center gap-2.5">
          <Search className="w-6 h-6 text-[var(--vx-accent-2)]" />
          YouTube Music Search & Stream
        </h1>
        <p className="text-xs text-muted mt-0.5">
          True lossless auto-upgrades via Local Vault or Lossless Bridge; native YT Music streams via Opus/AAC → SoXR 24/96 PCM upsampling
        </p>
      </div>

      {/* Search Form + Filter Toggle */}
      <form onSubmit={handleSubmit} className="flex flex-wrap gap-2.5">
        <div className="relative flex-1 min-w-[260px]">
          <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            placeholder="Search songs, artists, albums, live concerts on YouTube Music..."
            className="w-full h-11 pl-10 pr-4 rounded-2xl text-sm vx-input text-primary placeholder:text-subtle focus:outline-none focus:border-[var(--vx-accent-2)]"
          />
        </div>

        <div className="inline-flex p-1 rounded-2xl bg-surface-3 border border-border-strong">
          {(
            [
              ["songs", "Songs"],
              ["videos", "Videos & Live"],
              ["all", "All"],
            ] as const
          ).map(([f, label]) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                if (inputVal.trim()) searchYtMusic(inputVal.trim(), f);
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                ytSearchFilter === f
                  ? "bg-surface-3 text-primary"
                  : "text-muted hover:text-primary"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="submit"
          disabled={ytSearchLoading}
          className="px-6 h-11 rounded-2xl text-xs font-bold text-white cursor-pointer disabled:opacity-60"
          style={{
            background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
          }}
        >
          {ytSearchLoading ? "Searching..." : "Search"}
        </button>
      </form>

      {/* Recent Search History Pills */}
      {ytSearchHistory.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-subtle flex items-center gap-1 mr-1">
            <Clock className="w-3 h-3" /> Recent:
          </span>
          {ytSearchHistory.map((h) => (
            <button
              key={h}
              onClick={() => {
                setInputVal(h);
                searchYtMusic(h, ytSearchFilter);
              }}
              className="px-2.5 py-1 rounded-full text-[11px] bg-surface-3 vx-hover text-muted hover:text-primary border border-border-subtle cursor-pointer"
            >
              {h}
            </button>
          ))}
          <button
            onClick={clearYtSearchHistory}
            aria-label="Clear search history"
            className="p-1 rounded-full text-subtle hover:text-danger cursor-pointer"
            title="Clear history"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Results List */}
      {ytSearchLoading ? (
        <TrackListSkeleton rows={8} />
      ) : ytSearchResults.length === 0 ? (
        <div className="rounded-3xl p-10 vx-glass space-y-5 text-center">
          <Sparkles className="w-10 h-10 text-[var(--vx-accent-2)] mx-auto opacity-80" />
          <div>
            <div className="text-base font-bold text-primary">Try an Instant Audiophile Search</div>
            <p className="text-xs text-muted mt-1">
              Every track streams directly through Voxtrona's 64-bit DSP + SoXR 24/96 lossless mastering engine.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2 max-w-2xl mx-auto">
            {SUGGESTED_SEARCHES.map((q) => (
              <button
                key={q}
                onClick={() => {
                  setInputVal(q);
                  searchYtMusic(q, "songs");
                }}
                className="px-3.5 py-1.5 rounded-full text-xs bg-surface-3 hover:bg-surface-3 text-primary border border-border-strong transition cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-3xl vx-glass p-2 space-y-1">
          {ytSearchResults.map((track, idx) => {
            const active = currentYtTrack?.video_id === track.video_id;
            const resolving = ytResolvingId === track.video_id;
            const checking = !!ytCheckingQualityIds[track.video_id];
            const preview = qualityPreviews[track.video_id];
            const trueLossless =
              hasLocalLosslessMatch(track.title, track.artist) || preview?.is_true_lossless;
            const downloading = !!ytDownloadingIds[track.video_id];

            return (
              <div
                key={track.video_id}
                onDoubleClick={() => playYtTrack(track, ytSearchResults, true)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openContextMenu(e.clientX, e.clientY, { kind: "yt", track });
                }}
                className={`group flex items-center gap-3.5 p-2.5 rounded-2xl transition cursor-pointer ${
                  active
                    ? "bg-surface-3 border border-[var(--vx-accent-2)]/50"
                    : "hover:bg-surface-3 border border-transparent"
                }`}
              >
                <button
                  onClick={() => playYtTrack(track, ytSearchResults, true)}
                  className="w-8 text-center text-xs font-mono-tech text-subtle group-hover:text-primary cursor-pointer"
                >
                  {resolving ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[var(--vx-accent-2)] inline" />
                  ) : (
                    <>
                      <span className="group-hover:hidden">{idx + 1}</span>
                      <Play className="w-4 h-4 hidden group-hover:inline fill-current text-[var(--vx-accent-2)]" />
                    </>
                  )}
                </button>

                <div className="w-11 h-11 rounded-xl overflow-hidden bg-surface-3 shrink-0 border border-border-strong">
                  <ArtworkImage
                    src={track.thumbnail_url}
                    videoId={track.video_id}
                    alt={track.title}
                    iconClassName="w-5 h-5 text-white/60"
                  />
                </div>

                <div
                  className="min-w-0 flex-1"
                  onClick={() => playYtTrack(track, ytSearchResults, true)}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-sm font-semibold truncate ${
                        active ? "text-[var(--vx-accent-2)]" : "text-primary"
                      }`}
                    >
                      {track.title}
                    </span>
                    {track.is_explicit && (
                      <span className="text-[9px] font-bold px-1 py-0.2 rounded bg-surface-3 text-muted">
                        E
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted truncate">
                    {track.artist} • {track.album}
                  </div>
                </div>

                <span
                  className={`hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono-tech font-semibold border ${
                    trueLossless
                      ? "bg-emerald-500/15 text-success border-emerald-400/30"
                      : preview
                      ? "vx-badge-warn border-amber-400/30"
                      : "bg-surface-3 text-muted border-border-strong"
                  }`}
                >
                  {trueLossless && <ShieldCheck className="w-3 h-3" />}
                  {trueLossless
                    ? preview?.badge_label ?? "TRUE LOSSLESS"
                    : preview?.badge_label ?? "YT STREAM"}
                </span>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => toggleYtFavorite(track)}
                    aria-label="Like track"
                    title="Add to Loved Tracks"
                    className="p-2 rounded-xl text-muted hover:text-danger vx-hover transition cursor-pointer"
                  >
                    <Heart
                      className={`w-4 h-4 ${
                        ytFavoriteIds[track.video_id] ? "fill-danger text-danger" : ""
                      }`}
                    />
                  </button>
                  <button
                    onClick={() => checkYtTrackQuality(track)}
                    disabled={checking}
                    title="Cek Kualitas Sumber (Tier 1/2/3 tanpa memutar)"
                    className="p-2 rounded-xl text-muted hover:text-info hover:bg-surface-3 transition cursor-pointer"
                  >
                    {checking ? (
                      <Loader2 className="w-4 h-4 animate-spin text-info" />
                    ) : (
                      <Activity className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    onClick={() => playYtTrack(track, [track], true)}
                    title="Start Endless YT Music Radio from this track"
                    className="p-2 rounded-xl text-muted hover:text-accent-2 hover:bg-surface-3 transition cursor-pointer"
                  >
                    <Radio className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => addYtToQueue(track)}
                    title="Add to Queue"
                    className="p-2 rounded-xl text-muted hover:text-primary hover:bg-surface-3 transition cursor-pointer"
                  >
                    <ListPlus className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => downloadYtTrackFlac(track)}
                    disabled={downloading}
                    title="Download & Master Offline as 24-bit Tagged FLAC"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-surface-3 hover:bg-[var(--vx-accent)] text-primary hover:text-primary transition cursor-pointer disabled:opacity-60"
                  >
                    {downloading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden sm:inline">{downloading ? "Saving..." : "FLAC"}</span>
                  </button>
                  <span className="w-11 text-right text-xs font-mono-tech text-subtle">
                    {track.duration_text || "—"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
