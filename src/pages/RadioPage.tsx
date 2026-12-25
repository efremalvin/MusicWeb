import React, { useState } from "react";
import { Radio, Play, Waves, Link2, Star, Trash2, Save } from "lucide-react";
import { useVoxtronaStore } from "../store/useVoxtronaStore";

export const RadioPage: React.FC = () => {
  const {
    radioStations,
    customRadioStations,
    favoriteRadioIds,
    currentRadio,
    playback,
    playRadioStation,
    addCustomRadioStation,
    deleteCustomRadioStation,
    toggleFavoriteRadio,
  } = useVoxtronaStore();

  const [customUrl, setCustomUrl] = useState("");
  const [customName, setCustomName] = useState("");
  const [customGenre, setCustomGenre] = useState("");

  const allStations = [...customRadioStations, ...radioStations].sort((a, b) => {
    const fa = favoriteRadioIds[a.id] ? 1 : 0;
    const fb = favoriteRadioIds[b.id] ? 1 : 0;
    return fb - fa;
  });

  const handlePlayOrSaveCustom = (saveOnly: boolean) => {
    if (!customUrl.trim()) return;
    const station = {
      id: `custom-${Date.now()}`,
      name: customName.trim() || "Custom Audiophile Stream",
      genre: customGenre.trim() || "Custom Live Stream",
      stream_url: customUrl.trim(),
      codec: customUrl.toLowerCase().includes("flac") ? "FLAC" : "STREAM",
      quality_badge: customUrl.toLowerCase().includes("flac")
        ? "CUSTOM LOSSLESS FLAC"
        : "CUSTOM LIVE STREAM",
      description: customUrl.trim(),
    };
    addCustomRadioStation(station);
    if (!saveOnly) playRadioStation(station);
    setCustomName("");
    setCustomGenre("");
    setCustomUrl("");
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl text-primary flex items-center gap-2.5">
          <Radio className="w-6 h-6 text-info" /> Hi-Res & Lossless FLAC Radio
        </h1>
        <p className="text-xs text-muted mt-1">
          Curated native lossless FLAC broadcasts + your own saved custom radio stations routed through Voxtrona's 64-bit DSP.
        </p>
      </div>

      {/* Radio Stations Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {allStations.map((st) => {
          const isCurrent = currentRadio?.id === st.id && playback.is_playing;
          const isCustom = st.id.startsWith("custom-");
          const isFav = !!favoriteRadioIds[st.id];
          return (
            <div
              key={st.id}
              className={`rounded-3xl p-5 vx-glass flex flex-col justify-between gap-4 transition ${
                isCurrent ? "ring-2 ring-[var(--vx-accent-2)]" : ""
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono-tech font-bold px-2.5 py-0.5 rounded-full vx-badge-info">
                    {st.quality_badge}
                  </span>
                  <div className="flex items-center gap-1">
                    {isCurrent && (
                      <span className="text-[10px] font-mono-tech text-success flex items-center gap-1 animate-pulse mr-1">
                        <Waves className="w-3.5 h-3.5" /> ON AIR
                      </span>
                    )}
                    <button
                      onClick={() => toggleFavoriteRadio(st.id)}
                      aria-label={`Favorite ${st.name}`}
                      className="p-1 rounded-lg text-muted hover:text-warn vx-hover cursor-pointer"
                    >
                      <Star className={`w-3.5 h-3.5 ${isFav ? "fill-warn text-warn" : ""}`} />
                    </button>
                    {isCustom && (
                      <button
                        onClick={() => deleteCustomRadioStation(st.id)}
                        aria-label={`Delete ${st.name}`}
                        className="p-1 rounded-lg text-muted hover:text-danger vx-hover cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <h3 className="font-display font-bold text-base text-primary">{st.name}</h3>
                <div className="text-xs text-[var(--vx-accent-2)]">{st.genre}</div>
                <p className="text-xs text-muted leading-relaxed truncate">{st.description}</p>
              </div>
              <button
                onClick={() => playRadioStation(st)}
                className="w-full py-2.5 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-2 transition hover:brightness-110 cursor-pointer"
                style={{
                  background: isCurrent
                    ? "var(--vx-success)"
                    : "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
                }}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {isCurrent ? "Currently Streaming" : "Tune In"}
              </button>
            </div>
          );
        })}
      </div>

      {/* Add & Save Custom Stream URL */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handlePlayOrSaveCustom(false);
        }}
        className="rounded-3xl p-5 vx-glass space-y-3"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-primary">
          <Link2 className="w-4 h-4 text-[var(--vx-accent)]" />
          Add & Save Custom FLAC / OGG / MP3 Radio Stream
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Station Name"
            className="md:col-span-3 px-3.5 py-2.5 rounded-xl text-xs vx-input"
          />
          <input
            type="text"
            value={customGenre}
            onChange={(e) => setCustomGenre(e.target.value)}
            placeholder="Genre (optional)"
            className="md:col-span-2 px-3.5 py-2.5 rounded-xl text-xs vx-input"
          />
          <input
            type="url"
            value={customUrl}
            onChange={(e) => setCustomUrl(e.target.value)}
            placeholder="https://stream.example.com/lossless.flac"
            className="md:col-span-4 px-3.5 py-2.5 rounded-xl text-xs vx-input font-mono-tech"
          />
          <button
            type="button"
            onClick={() => handlePlayOrSaveCustom(true)}
            className="md:col-span-1 py-2.5 rounded-xl text-xs font-semibold bg-surface-3 vx-hover text-primary border border-border-subtle flex items-center justify-center cursor-pointer"
            title="Save station without playing"
          >
            <Save className="w-4 h-4" />
          </button>
          <button
            type="submit"
            className="md:col-span-2 py-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
            style={{
              background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
            }}
          >
            Save & Play
          </button>
        </div>
      </form>
    </div>
  );
};
