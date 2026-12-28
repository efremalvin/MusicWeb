import React, { useEffect, useState } from "react";
import { Palette, Paintbrush } from "lucide-react";
import { useHarmonicStore } from "../store/useHarmonicStore";
import { CollabHubPage } from "./CollabHubPage";
import { ThemeStudioPage } from "./ThemeStudioPage";

export const ThemesPage: React.FC = () => {
  const { activeTab, draftTheme } = useHarmonicStore();
  const [sub, setSub] = useState<"gallery" | "studio">(
    activeTab === "themestudio" || draftTheme ? "studio" : "gallery"
  );

  useEffect(() => {
    if (activeTab === "themestudio" || draftTheme) {
      setSub("studio");
    }
  }, [activeTab, draftTheme]);

  return (
    <div className="flex flex-col h-full">
      <div className="px-6 pt-5 pb-2 max-w-7xl w-full mx-auto flex items-center justify-between gap-4 shrink-0">
        <div className="inline-flex p-1 rounded-xl bg-surface-3 border border-border-subtle">
          <button
            onClick={() => setSub("gallery")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              sub === "gallery"
                ? "bg-[var(--vx-accent)] text-white shadow"
                : "text-muted hover:text-primary"
            }`}
          >
            <Palette className="w-3.5 h-3.5" /> Gallery
          </button>
          <button
            onClick={() => setSub("studio")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              sub === "studio"
                ? "bg-[var(--vx-accent)] text-white shadow"
                : "text-muted hover:text-primary"
            }`}
          >
            <Paintbrush className="w-3.5 h-3.5" /> Studio
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0">
        {sub === "gallery" ? <CollabHubPage /> : <ThemeStudioPage />}
      </div>
    </div>
  );
};
