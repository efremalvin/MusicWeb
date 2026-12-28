import React from "react";
import { Check, Trash2 } from "lucide-react";
import { CollabTheme } from "../../types";

interface SavedThemesGalleryProps {
  themes: CollabTheme[];
  activeThemeId: string;
  onApply: (theme: CollabTheme) => void;
  onDelete: (id: string) => void;
}

export const SavedThemesGallery: React.FC<SavedThemesGalleryProps> = ({
  themes,
  activeThemeId,
  onApply,
  onDelete,
}) => {
  if (themes.length === 0) return null;

  return (
    <section className="space-y-3 pt-2 border-t border-border-subtle">
      <h2 className="font-display font-bold text-base text-primary">
        My Saved Custom Themes ({themes.length})
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {themes.map((t) => {
          const isCurrent = activeThemeId === t.id;
          return (
            <div
              key={t.id}
              className={`rounded-2xl p-4 vx-glass flex items-center justify-between gap-3 ${
                isCurrent ? "ring-2 ring-[var(--vx-accent)]" : ""
              }`}
            >
              <button
                onClick={() => onApply(t)}
                className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
              >
                <div
                  className="w-10 h-10 rounded-xl shrink-0 border border-border-strong flex items-center justify-center"
                  style={{
                    background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})`,
                  }}
                >
                  {isCurrent && <Check className="w-4 h-4 text-white" />}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-primary truncate">{t.name}</div>
                  <div className="text-xs font-mono-tech text-muted uppercase">
                    {t.colorScheme} • {t.pattern}
                  </div>
                </div>
              </button>
              <button
                onClick={() => onDelete(t.id)}
                aria-label={`Delete ${t.name}`}
                className="p-1.5 rounded-lg text-subtle hover:text-danger vx-hover cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
};
