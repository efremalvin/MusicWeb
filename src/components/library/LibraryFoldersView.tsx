import React from "react";
import { FolderPlus, Trash2 } from "lucide-react";

interface LibraryFoldersViewProps {
  watchedFolders: string[];
  onRemoveFolder: (folder: string) => void;
}

export const LibraryFoldersView: React.FC<LibraryFoldersViewProps> = ({
  watchedFolders,
  onRemoveFolder,
}) => {
  if (watchedFolders.length === 0) {
    return (
      <div className="rounded-3xl p-12 vx-glass text-center space-y-3">
        <FolderPlus className="w-10 h-10 text-subtle mx-auto" />
        <div className="text-sm font-semibold text-primary">No watched music folders yet</div>
        <p className="text-xs text-muted">
          Add a folder containing FLAC, WAV, or MP3 files — or drag &amp; drop files anywhere in the app.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {watchedFolders.map((folder) => (
        <div
          key={folder}
          className="flex items-center justify-between p-4 rounded-2xl vx-glass"
        >
          <div className="text-sm font-mono-tech text-primary truncate">{folder}</div>
          <button
            onClick={() => onRemoveFolder(folder)}
            aria-label={`Remove folder ${folder}`}
            className="p-2 rounded-lg text-muted hover:text-danger hover:bg-danger/15 cursor-pointer"
            title="Remove folder"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
};
