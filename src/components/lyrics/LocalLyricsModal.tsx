import React, { useId, useRef, useState } from "react";
import { X, Upload, RefreshCw, Search, FileText } from "lucide-react";
import { useHarmonicStore } from "../../store/useHarmonicStore";
import { Modal } from "../Modal";

interface LocalLyricsModalProps {
  open: boolean;
  onClose: () => void;
}

export const LocalLyricsModal: React.FC<LocalLyricsModalProps> = ({ open, onClose }) => {
  const {
    lyrics,
    lyricsCandidates,
    lyricsLoading,
    selectLyricsCandidate,
    importManualLyrics,
    refetchLyrics,
  } = useHarmonicStore();

  const [query, setQuery] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const titleId = useId();

  if (!open) return null;

  const filtered = lyricsCandidates.filter((c) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      c.source.toLowerCase().includes(q) ||
      (c.sync_type || "").toLowerCase().includes(q)
    );
  });

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      importManualLyrics(String(reader.result ?? ""));
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="LocalLyrics DB"
      labelledBy={titleId}
      className="relative w-full max-w-md rounded-2xl border border-white/15 bg-[#12111a]/92 backdrop-blur-2xl shadow-2xl overflow-hidden vx-apple-tab-enter"
    >
      <div className="px-4 h-12 border-b border-white/10 flex items-center justify-between">
        <span id={titleId} className="text-sm font-display font-bold text-white">
          LocalLyrics DB
        </span>
        <button
          onClick={onClose}
          aria-label="Close LocalLyrics DB"
          className="p-1.5 rounded-lg text-white/65 hover:text-white hover:bg-white/10 vx-interactive cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

        <div className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-white/45 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search sources..."
                className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-white/[0.07] border border-white/10 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-white/30"
              />
            </div>

            <button
              onClick={() => refetchLyrics()}
              disabled={lyricsLoading}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white vx-interactive cursor-pointer disabled:opacity-50"
              title="Reset / Refetch Online Lyrics"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${lyricsLoading ? "animate-spin" : ""}`} />
              Reset
            </button>

            <button
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white text-black text-xs font-semibold hover:bg-white/90 vx-interactive cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload TTML
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".ttml,.xml,.lrc,.txt"
              onChange={handleFile}
              className="hidden"
            />
          </div>

          <div className="min-h-[150px] max-h-60 overflow-y-auto vx-scroll space-y-1.5">
            {filtered.length === 0 ? (
              <div className="h-36 flex flex-col items-center justify-center text-white/45 gap-2">
                <FileText className="w-6 h-6 opacity-50" />
                <span className="text-xs">No lyrics saved yet — upload a .ttml or .lrc file</span>
              </div>
            ) : (
              filtered.map((c) => {
                const active = lyrics?.id === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => selectLyricsCandidate(c.id)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left vx-interactive cursor-pointer ${
                      active
                        ? "bg-white/15 border border-white/25 text-white"
                        : "bg-white/[0.04] hover:bg-white/10 border border-transparent text-white/75"
                    }`}
                  >
                    <div>
                      <div className="text-xs font-semibold">{c.source}</div>
                      <div className="text-xs text-white/50">
                        {c.lines.length} lines • {c.sync_type || (c.synced ? "synced" : "plain")}
                      </div>
                    </div>
                    {active && (
                      <span className="px-2 py-0.5 rounded-full bg-white text-black text-xs font-bold">
                        Active
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
    </Modal>
  );
};
