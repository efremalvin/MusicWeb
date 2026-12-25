import React, { useEffect } from "react";
import { Sparkles, Clock, Disc3, Award, BarChart3, Headphones, Download } from "lucide-react";
import { useVoxtronaStore } from "../store/useVoxtronaStore";

export const WrappedPage: React.FC = () => {
  const { wrappedPeriod, wrappedStats, loadWrapped, showToast } = useVoxtronaStore();

  useEffect(() => {
    loadWrapped(wrappedPeriod);
  }, []);

  const stats = wrappedStats;
  const totalMins = stats ? Math.round(stats.total_seconds / 60) : 0;
  const maxHourVal = stats ? Math.max(1, ...stats.hourly_distribution) : 1;

  const handleExportWrappedPng = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1200, 630);
    grad.addColorStop(0, "#0b0e18");
    grad.addColorStop(0.55, "#171330");
    grad.addColorStop(1, "#0b1a2a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1200, 630);

    // Glow accent
    const rad = ctx.createRadialGradient(980, 120, 20, 980, 120, 420);
    rad.addColorStop(0, "rgba(124, 58, 237, 0.45)");
    rad.addColorStop(0.6, "rgba(56, 189, 248, 0.2)");
    rad.addColorStop(1, "transparent");
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, 1200, 630);

    ctx.fillStyle = "#38bdf8";
    ctx.font = "700 18px 'JetBrains Mono', monospace";
    ctx.fillText(
      `VOXTRONA WRAPPED • ${wrappedPeriod.toUpperCase()} • ${stats?.archetype_badge ?? "AUDIOPHILE"}`,
      64,
      82
    );

    ctx.fillStyle = "#ffffff";
    ctx.font = "700 52px 'Space Grotesk', sans-serif";
    ctx.fillText(stats?.archetype_title ?? "Audiophile Devotee", 64, 152);

    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.font = "400 20px Inter, sans-serif";
    ctx.fillText(
      (stats?.archetype_subtitle ?? "64-Bit Lossless Listening Profile").slice(0, 88),
      64,
      194
    );

    const cards = [
      { label: "MINUTES LISTENED", val: `${totalMins}`, sub: `${stats?.total_plays ?? 0} sessions` },
      {
        label: "LOSSLESS RATIO",
        val: `${(stats?.lossless_pct ?? 0).toFixed(0)}%`,
        sub: `${(stats?.hires_pct ?? 0).toFixed(0)}% Hi-Res 24-bit+`,
      },
      { label: "UNIQUE ARTISTS", val: `${stats?.unique_artists ?? 0}`, sub: "Library & Stream" },
      {
        label: "PEAK HOUR",
        val: stats ? `${stats.peak_hour.toString().padStart(2, "0")}:00` : "21:00",
        sub: "Local Rhythm",
      },
    ];

    cards.forEach((c, i) => {
      const x = 64 + i * 276;
      const y = 248;
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.beginPath();
      ctx.roundRect(x, y, 256, 138, 20);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.stroke();

      ctx.fillStyle = "rgba(255,255,255,0.6)";
      ctx.font = "600 13px 'JetBrains Mono', monospace";
      ctx.fillText(c.label, x + 20, y + 36);

      ctx.fillStyle = "#ffffff";
      ctx.font = "700 42px 'Space Grotesk', sans-serif";
      ctx.fillText(c.val, x + 20, y + 92);

      ctx.fillStyle = "#38bdf8";
      ctx.font = "500 14px Inter, sans-serif";
      ctx.fillText(c.sub, x + 20, y + 120);
    });

    // Top 3 Tracks footer
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.font = "700 14px 'JetBrains Mono', monospace";
    ctx.fillText("TOP TRACKS", 64, 442);

    const top3 = stats?.top_tracks.slice(0, 3) ?? [];
    if (top3.length === 0) {
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.font = "400 18px Inter, sans-serif";
      ctx.fillText("Start listening to populate your Top Tracks card.", 64, 480);
    } else {
      top3.forEach((t, idx) => {
        ctx.fillStyle = "#ffffff";
        ctx.font = "600 20px Inter, sans-serif";
        ctx.fillText(`#${idx + 1}  ${t.name} — ${t.subtitle} (${t.play_count} plays)`, 64, 480 + idx * 36);
      });
    }

    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.font = "500 14px 'JetBrains Mono', monospace";
    ctx.fillText("Voxtrona Music Desktop • 64-Bit Audiophile Engine", 64, 594);

    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `voxtrona-wrapped-${wrappedPeriod}.png`;
    a.click();
    showToast("Exported Voxtrona Wrapped Card (PNG)");
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl text-primary flex items-center gap-2.5">
            <Sparkles className="w-6 h-6 text-warn" />
            Voxtrona Wrapped & Listening Profile
          </h1>
          <p className="text-xs text-muted mt-0.5">
            Your private local listening intelligence, audio quality breakdown & listener archetype
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportWrappedPng}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-surface-3 hover:bg-surface-hover text-primary border border-border-strong cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-accent-2" /> Export Card (PNG)
          </button>

          <div className="inline-flex p-1 rounded-xl bg-surface-3 border border-border-strong">
          {(
            [
              ["month", "This Month"],
              ["year", "This Year"],
              ["all", "All Time"],
            ] as ["month" | "year" | "all", string][]
          ).map(([p, label]) => (
            <button
              key={p}
              onClick={() => loadWrapped(p)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                wrappedPeriod === p
                  ? "bg-[var(--vx-accent)] text-white"
                  : "text-muted hover:text-primary"
              }`}
            >
              {label}
            </button>
          ))}
          </div>
        </div>
      </div>

      {/* Archetype Hero Card */}
      <section className="relative rounded-3xl p-7 vx-glass overflow-hidden border border-border-strong">
        <div
          className="absolute -right-20 -bottom-24 w-80 h-80 rounded-full blur-3xl opacity-35 pointer-events-none"
          style={{
            background: "radial-gradient(circle, var(--vx-accent-2), var(--vx-accent), transparent)",
          }}
        />
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono-tech font-bold vx-badge-warn">
              <Award className="w-3.5 h-3.5" />
              LISTENER ARCHETYPE • {stats?.archetype_badge ?? "AUDIOPHILE"}
            </span>
            <h2 className="font-display font-bold text-3xl text-primary">
              {stats?.archetype_title ?? "Audiophile Devotee"}
            </h2>
            <p className="text-sm text-muted max-w-xl">
              {stats?.archetype_subtitle ??
                "Play your favorite lossless tracks to unlock personalized listening stories and quality breakdowns."}
            </p>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <div className="rounded-2xl p-4 vx-input">
              <div className="text-[10px] font-mono-tech text-muted uppercase">Minutes Listened</div>
              <div className="text-2xl font-display font-bold text-primary mt-1">{totalMins}</div>
              <div className="text-[11px] text-subtle">{stats?.total_plays ?? 0} sessions</div>
            </div>
            <div className="rounded-2xl p-4 vx-input">
              <div className="text-[10px] font-mono-tech text-muted uppercase">Lossless Ratio</div>
              <div className="text-2xl font-display font-bold text-info mt-1">
                {(stats?.lossless_pct ?? 0).toFixed(0)}%
              </div>
              <div className="text-[11px] text-warn">
                {(stats?.hires_pct ?? 0).toFixed(0)}% Hi-Res 24-bit+
              </div>
            </div>
            <div className="rounded-2xl p-4 vx-input">
              <div className="text-[10px] font-mono-tech text-muted uppercase">Unique Artists</div>
              <div className="text-2xl font-display font-bold text-primary mt-1">
                {stats?.unique_artists ?? 0}
              </div>
            </div>
            <div className="rounded-2xl p-4 vx-input">
              <div className="text-[10px] font-mono-tech text-muted uppercase">Peak Hour</div>
              <div className="text-2xl font-display font-bold text-accent-2 mt-1">
                {stats ? `${stats.peak_hour.toString().padStart(2, "0")}:00` : "21:00"}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Top Tracks & Top Artists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-3xl p-5 vx-glass space-y-3">
          <h3 className="font-display font-bold text-base text-primary flex items-center gap-2">
            <Disc3 className="w-4 h-4 text-[var(--vx-accent-2)]" /> Top Tracks
          </h3>
          {stats && stats.top_tracks.length > 0 ? (
            <div className="space-y-2">
              {stats.top_tracks.map((item, idx) => (
                <div
                  key={`${item.name}-${idx}`}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-surface-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 text-center font-mono-tech text-xs font-bold text-[var(--vx-accent-2)]">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-primary truncate">{item.name}</div>
                      <div className="text-xs text-muted truncate">{item.subtitle}</div>
                    </div>
                  </div>
                  <span className="text-xs font-mono-tech text-muted shrink-0">
                    {item.play_count} plays
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-subtle py-8 text-center">
              Listen to tracks for at least 30 seconds to build your Wrapped Top Tracks!
            </p>
          )}
        </div>

        <div className="rounded-3xl p-5 vx-glass space-y-3">
          <h3 className="font-display font-bold text-base text-primary flex items-center gap-2">
            <Headphones className="w-4 h-4 text-accent-2" /> Top Artists
          </h3>
          {stats && stats.top_artists.length > 0 ? (
            <div className="space-y-2">
              {stats.top_artists.map((item, idx) => (
                <div
                  key={`${item.name}-${idx}`}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-surface-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 text-center font-mono-tech text-xs font-bold text-accent-2">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-primary truncate">{item.name}</div>
                      <div className="text-xs text-muted truncate">{item.subtitle}</div>
                    </div>
                  </div>
                  <span className="text-xs font-mono-tech text-muted shrink-0">
                    {Math.round(item.total_secs / 60)} min
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-subtle py-8 text-center">
              Your top artists will appear here automatically as you listen.
            </p>
          )}
        </div>
      </div>

      {/* 24-Hour Listening Rhythm + Library Codec Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-3xl p-5 vx-glass space-y-4">
          <h3 className="font-display font-bold text-base text-primary flex items-center gap-2">
            <Clock className="w-4 h-4 text-info" /> 24-Hour Listening Clock
          </h3>
          <div className="h-36 flex items-end gap-1.5 pt-4">
            {(stats?.hourly_distribution ?? new Array(24).fill(0)).map((val, h) => {
              const pct = Math.max(6, (val / maxHourVal) * 100);
              return (
                <div key={h} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  <div
                    className="w-full rounded-t-md transition-all"
                    title={`${h}:00 — ${val} plays`}
                    style={{
                      height: `${pct}%`,
                      background:
                        val > 0
                          ? "linear-gradient(to top, var(--vx-accent), var(--vx-accent-2))"
                          : "rgba(255,255,255,0.08)",
                    }}
                  />
                  {h % 4 === 0 && (
                    <span className="text-[9px] font-mono-tech text-subtle">{h}h</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-3xl p-5 vx-glass space-y-3">
          <h3 className="font-display font-bold text-base text-primary flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-warn" /> Library Codec Vault
          </h3>
          {stats && stats.format_breakdown.length > 0 ? (
            <div className="space-y-2.5">
              {stats.format_breakdown.map((f) => (
                <div key={f.codec} className="flex items-center justify-between text-xs">
                  <span className="font-mono-tech font-semibold text-primary flex items-center gap-2">
                    {f.codec}
                    {f.is_lossless && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded vx-badge-info">
                        LOSSLESS
                      </span>
                    )}
                  </span>
                  <span className="font-mono-tech text-muted">{f.count} files</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-subtle py-8 text-center">
              Import local music to see your codec purity breakdown.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
