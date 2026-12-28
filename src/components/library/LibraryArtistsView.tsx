import React from "react";
import { Disc3 } from "lucide-react";

export interface LibraryArtistItem {
  name: string;
  count: number;
  albums: Set<string>;
  artwork: string | null;
}

interface LibraryArtistsViewProps {
  artists: LibraryArtistItem[];
  onSelectArtist: (name: string) => void;
}

export const LibraryArtistsView: React.FC<LibraryArtistsViewProps> = ({
  artists,
  onSelectArtist,
}) => {
  if (artists.length === 0) {
    return (
      <div className="rounded-3xl p-12 vx-glass text-center space-y-2">
        <Disc3 className="w-10 h-10 text-subtle mx-auto" />
        <div className="text-sm font-semibold text-primary">No artists yet</div>
        <p className="text-xs text-muted">Import a music folder to browse your artists.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 overflow-y-auto vx-scroll pr-1">
      {artists.map((ar) => (
        <button
          key={ar.name}
          onClick={() => onSelectArtist(ar.name)}
          className="rounded-2xl p-4 vx-glass hover:bg-surface-3 text-left flex items-center gap-3.5 transition cursor-pointer"
        >
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center font-display font-bold text-lg text-white shrink-0"
            style={{
              background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
            }}
          >
            {ar.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-primary truncate">{ar.name}</div>
            <div className="text-xs text-muted">
              {ar.albums.size} albums • {ar.count} tracks
            </div>
          </div>
        </button>
      ))}
    </div>
  );
};
