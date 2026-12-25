/**
 * Extracts two complementary vibrant accent colors from an album artwork image URL
 * using an offscreen 32x32 HTML5 Canvas sampler. Returns null if CORS blocks pixel reads.
 */
export async function extractArtworkColors(
  imageUrl: string
): Promise<{ accent: string; accent2: string } | null> {
  if (!imageUrl) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 32;
        canvas.height = 32;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, 32, 32);
        const data = ctx.getImageData(0, 0, 32, 32).data;

        const buckets: { r: number; g: number; b: number; score: number }[] = [];
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 180) continue;
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const l = (max + min) / 510;
          const s = max === min ? 0 : (max - min) / (l > 0.5 ? 510 - max - min : max + min);
          // Favor vibrant mid-luminance pixels (avoid near-black & near-white)
          if (l < 0.16 || l > 0.86 || s < 0.22) continue;
          buckets.push({ r, g, b, score: s * (1 - Math.abs(l - 0.52)) });
        }

        if (buckets.length === 0) return resolve(null);
        buckets.sort((a, b) => b.score - a.score);
        const primary = buckets[0];
        const secondary =
          buckets.find(
            (c) =>
              Math.abs(c.r - primary.r) +
                Math.abs(c.g - primary.g) +
                Math.abs(c.b - primary.b) >
              120
          ) ?? buckets[Math.min(buckets.length - 1, 8)];

        const toHex = (c: { r: number; g: number; b: number }) =>
          "#" +
          [c.r, c.g, c.b]
            .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
            .join("");

        resolve({ accent: toHex(primary), accent2: toHex(secondary) });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = imageUrl;
  });
}
