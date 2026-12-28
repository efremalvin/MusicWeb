import React from "react";
import { Disc3 } from "lucide-react";
import { artworkToUrl } from "../../lib/api";

export interface LibraryAlbumItem {
  name: string;
  artist: string;
  artwork: string | null;
  count: number;
  isHires: boolean;
}

interface LibraryAlbumsViewProps {
  albums: LibraryAlbumItem[];
  onSelectAlbum: (name: string) => void;
}

export const LibraryAlbumsView: React.FC<LibraryAlbumsViewProps> = ({
  albums,
  onSelectAlbum,
}) => {
  if (albums.length === 0) {
    return (
      <div className="rounded-3xl p-12 vx-glass text-center space-y-2">
        <Disc3 className="w-10 h-10 text-subtle mx-auto" />
        <div className="text-sm font-semibold text-primary">No albums yet</div>
        <p className="text-xs text-muted">Import a music folder to browse your album collection.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 overflow-y-auto vx-scroll pr-1">
      {albums.map((alb) => {
        const art = artworkToUrl(alb.artwork);
        return (
          <button
            key={alb.name}
            onClick={() => onSelectAlbum(alb.name)}
            className="rounded-2xl p-3 vx-glass hover:bg-surface-3 text-left transition cursor-pointer"
          >
            <div className="aspect-square rounded-xl overflow-hidden bg-surface-3 mb-3 relative">
              {art ? (
                <img src={art} alt={alb.name} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-surface-3">
                  <Disc3 className="w-10 h-10 text-subtle" />
                </div>
              )}
              {alb.isHires && (
                <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded text-xs font-mono-tech font-bold bg-amber-500 text-black">
                  HI-RES
                </span>
              )}
            </div>
            <div className="text-xs font-semibold text-primary truncate">{alb.name}</div>
            <div className="text-xs text-muted truncate">
              {alb.artist} • {alb.count} tracks
            </div>
          </button>
        );
      })}
    </div>
  );
};
