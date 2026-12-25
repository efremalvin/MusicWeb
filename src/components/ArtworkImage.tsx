import React, { useEffect, useState } from "react";
import { Disc3 } from "lucide-react";

interface ArtworkImageProps {
  src: string | null | undefined;
  videoId?: string;
  alt: string;
  className?: string;
  iconClassName?: string;
  spin?: boolean;
  loading?: "lazy" | "eager";
}

/**
 * Resilient album artwork component:
 * - Uses `referrerPolicy="no-referrer"` so Google/YouTube CDNs never reject requests
 * - Automatically falls back from `maxresdefault.jpg` -> `hqdefault.jpg` -> YT video thumbnail -> vinyl placeholder
 */
export const ArtworkImage: React.FC<ArtworkImageProps> = ({
  src,
  videoId,
  alt,
  className = "w-full h-full object-cover",
  iconClassName = "w-8 h-8 text-white/70",
  spin = false,
  loading = "lazy",
}) => {
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setAttempt(0);
  }, [src, videoId]);

  const candidates: string[] = [];
  if (src) {
    candidates.push(src);
    if (src.includes("maxresdefault.jpg")) {
      candidates.push(src.replace("maxresdefault.jpg", "hqdefault.jpg"));
    }
    if (src.includes("=w544-h544")) {
      candidates.push(src.replace(/=w544-h544[^&]*/, "=w226-h226-l90-rj"));
    }
  }
  if (videoId && videoId.length >= 8) {
    const ytFallback = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
    if (!candidates.includes(ytFallback)) {
      candidates.push(ytFallback);
    }
  }

  const activeUrl = candidates[attempt] ?? null;

  if (!activeUrl) {
    return (
      <div
        className="w-full h-full flex items-center justify-center"
        style={{
          background: "linear-gradient(135deg, var(--vx-accent), #0f172a)",
        }}
      >
        <Disc3
          className={`${iconClassName} ${spin ? "animate-spin" : ""}`}
          style={spin ? { animationDuration: "8s" } : undefined}
        />
      </div>
    );
  }

  return (
    <img
      src={activeUrl}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setAttempt((a) => a + 1)}
      className={className}
    />
  );
};
