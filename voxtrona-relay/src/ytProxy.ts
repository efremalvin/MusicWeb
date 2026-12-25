import { YtSearchTrack } from "./types.js";

const INNERTUBE_SEARCH_URL = "https://music.youtube.com/youtubei/v1/search?prettyPrint=false";
const INNERTUBE_PLAYER_URL = "https://music.youtube.com/youtubei/v1/player?prettyPrint=false";

function parseDurationText(text: string): number {
  const parts = text
    .trim()
    .split(":")
    .map((p) => Number(p))
    .filter((n) => Number.isFinite(n));
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function pickBestThumb(thumbs: unknown): string {
  if (!Array.isArray(thumbs) || thumbs.length === 0) return "";
  const last = thumbs[thumbs.length - 1] as { url?: string };
  const url = last?.url || "";
  if (url.includes("googleusercontent.com")) {
    return url.replace(/=w\d+-h\d+[^&]*/, "=w544-h544-l90-rj");
  }
  return url;
}

function collectRenderers(node: unknown, out: Record<string, unknown>[]) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectRenderers(item, out);
    return;
  }
  const obj = node as Record<string, unknown>;
  if (obj.musicResponsiveListItemRenderer && typeof obj.musicResponsiveListItemRenderer === "object") {
    out.push(obj.musicResponsiveListItemRenderer as Record<string, unknown>);
  }
  for (const val of Object.values(obj)) {
    if (val && typeof val === "object") {
      collectRenderers(val, out);
    }
  }
}

export async function searchYtMusic(query: string): Promise<YtSearchTrack[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const body = {
    context: {
      client: {
        clientName: "WEB_REMIX",
        clientVersion: "1.20250115.01.00",
        hl: "en",
        gl: "US",
      },
    },
    query: trimmed,
    params: "EgWKAQIIAWoMEA4QChADEAQQCRAF", // Songs filter
  };

  const resp = await fetch(INNERTUBE_SEARCH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
      Origin: "https://music.youtube.com",
      Referer: "https://music.youtube.com/",
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    throw new Error(`YouTube Music search failed (${resp.status})`);
  }

  const json = await resp.json();
  const renderers: Record<string, unknown>[] = [];
  collectRenderers(json, renderers);

  const seen = new Set<string>();
  const results: YtSearchTrack[] = [];

  for (const r of renderers) {
    const playlistData = r.playlistItemData as { videoId?: string } | undefined;
    const overlay = r.overlay as {
      musicItemThumbnailOverlayRenderer?: {
        content?: {
          musicPlayButtonRenderer?: {
            playNavigationEndpoint?: { watchEndpoint?: { videoId?: string } };
          };
        };
      };
    } | undefined;

    const videoId =
      playlistData?.videoId ||
      overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint
        ?.videoId;

    if (!videoId || seen.has(videoId)) continue;

    const flexCols = (r.flexColumns as Array<{
      musicResponsiveListItemFlexColumnRenderer?: {
        text?: { runs?: Array<{ text?: string }> };
      };
    }>) || [];

    const col0Runs = flexCols[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
    const col1Runs = flexCols[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];

    const title = col0Runs.map((x) => x.text || "").join("").trim();
    if (!title) continue;

    const metaParts = col1Runs
      .map((x) => (x.text || "").trim())
      .filter((t) => t && t !== "•" && t !== "·" && t !== "Song" && t !== "Video");

    let durationText = "";
    let durationSecs = 0;
    const cleanedMeta: string[] = [];
    for (const part of metaParts) {
      if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(part)) {
        durationText = part;
        durationSecs = parseDurationText(part);
      } else if (!/plays|views/i.test(part)) {
        cleanedMeta.push(part);
      }
    }

    const artist = cleanedMeta[0] || "Unknown Artist";
    const album = cleanedMeta[1] || "YouTube Music";

    const thumbs = (r.thumbnail as { musicThumbnailRenderer?: { thumbnail?: { thumbnails?: unknown } } })
      ?.musicThumbnailRenderer?.thumbnail?.thumbnails;
    const thumbnail_url = pickBestThumb(thumbs) || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    const badges = JSON.stringify(r.badges || "");
    const is_explicit = badges.includes("MUSIC_EXPLICIT_BADGE");

    seen.add(videoId);
    results.push({
      video_id: videoId,
      title,
      artist,
      album,
      duration_secs: durationSecs,
      duration_text: durationText || "0:00",
      thumbnail_url,
      is_explicit,
    });

    if (results.length >= 25) break;
  }

  return results;
}

export interface ResolvedMobileAudio {
  url: string;
  mimeType: string;
  bitrate: number;
}

const streamCache = new Map<string, { data: ResolvedMobileAudio; expiresAt: number }>();

async function resolveViaInnertubeAndroid(videoId: string): Promise<ResolvedMobileAudio | null> {
  const resp = await fetch(INNERTUBE_PLAYER_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "com.google.android.apps.youtube.music/7.29.52 (Linux; U; Android 14)",
    },
    body: JSON.stringify({
      videoId,
      context: {
        client: {
          clientName: "ANDROID_MUSIC",
          clientVersion: "7.29.52",
          androidSdkVersion: 34,
          hl: "en",
          gl: "US",
        },
      },
      contentCheckOk: true,
      racyCheckOk: true,
    }),
  });

  if (!resp.ok) return null;
  const data = (await resp.json()) as {
    streamingData?: {
      adaptiveFormats?: Array<{
        url?: string;
        mimeType?: string;
        bitrate?: number;
      }>;
    };
  };

  const formats = data.streamingData?.adaptiveFormats || [];
  const audioFormats = formats
    .filter((f) => f.url && f.mimeType && f.mimeType.startsWith("audio/"))
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));

  const best =
    audioFormats.find((f) => f.mimeType?.includes("audio/mp4")) ||
    audioFormats.find((f) => f.mimeType?.includes("audio/webm")) ||
    audioFormats[0];

  if (!best?.url) return null;
  return {
    url: best.url,
    mimeType: (best.mimeType || "audio/mp4").split(";")[0],
    bitrate: best.bitrate || 128000,
  };
}

const PIPED_INSTANCES = [
  "https://pipedapi.kavin.rocks",
  "https://pipedapi.adminforge.de",
  "https://api.piped.yt",
];

async function resolveViaPiped(videoId: string): Promise<ResolvedMobileAudio | null> {
  for (const base of PIPED_INSTANCES) {
    try {
      const resp = await fetch(`${base}/streams/${encodeURIComponent(videoId)}`, {
        signal: AbortSignal.timeout(5000),
      });
      if (!resp.ok) continue;
      const data = (await resp.json()) as {
        audioStreams?: Array<{ url?: string; mimeType?: string; bitrate?: number }>;
      };
      const streams = (data.audioStreams || [])
        .filter((s) => s.url)
        .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
      const best = streams.find((s) => s.mimeType?.includes("mp4")) || streams[0];
      if (best?.url) {
        return {
          url: best.url,
          mimeType: (best.mimeType || "audio/mp4").split(";")[0],
          bitrate: best.bitrate || 128000,
        };
      }
    } catch {
      // try next instance
    }
  }
  return null;
}

export async function resolveYtAudioStream(videoId: string): Promise<ResolvedMobileAudio> {
  const cached = streamCache.get(videoId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const resolved = (await resolveViaInnertubeAndroid(videoId)) || (await resolveViaPiped(videoId));
  if (!resolved) {
    throw new Error("Could not resolve YouTube Music audio stream");
  }

  streamCache.set(videoId, { data: resolved, expiresAt: Date.now() + 20 * 60 * 1000 });
  return resolved;
}
