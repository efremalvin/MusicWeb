import React from "react";
import { X, ShieldCheck, Cpu, Speaker, Disc3, ArrowDown, Radio } from "lucide-react";
import { useVoxtronaStore } from "../store/useVoxtronaStore";
import { formatSampleRate } from "../lib/api";
import { getQualityTierInfo } from "../lib/audioQuality";

export const SignalPathPopover: React.FC = () => {
  const {
    signalPathOpen,
    setSignalPathOpen,
    playback,
    dsp,
    currentTrack,
    currentYtTrack,
    currentRadio,
    lastResolvedStream,
    bridgeConfig,
  } = useVoxtronaStore();

  if (!signalPathOpen) return null;

  const activeTier = getQualityTierInfo(bridgeConfig.stream_quality);

  const spec = playback.spec;
  const activeDspFeatures: string[] = [];
  if (!dsp.bit_perfect) {
    if (dsp.eq_enabled && dsp.eq_bands.some((v) => Math.abs(v) > 0.05))
      activeDspFeatures.push("10-Band EQ");
    if (dsp.peq_enabled && dsp.peq_bands.some((b) => b.enabled && Math.abs(b.gain_db) > 0.05))
      activeDspFeatures.push("Precision PEQ");
    if (dsp.bass_boost_db > 0.1) activeDspFeatures.push(`Bass +${dsp.bass_boost_db.toFixed(1)}dB`);
    if (dsp.tube_warmth > 0.02)
      activeDspFeatures.push(`Tube ${Math.round(dsp.tube_warmth * 100)}%`);
    if (Math.abs(dsp.punch) > 0.02 || Math.abs(dsp.ring_out) > 0.02)
      activeDspFeatures.push("Transient Shaper");
    if (dsp.add_air > 0.02) activeDspFeatures.push(`Air +${Math.round(dsp.add_air * 100)}%`);
    if (dsp.spatial_profile !== "off") activeDspFeatures.push(`Spatial (${dsp.spatial_profile})`);
    if (dsp.orbit_enabled) activeDspFeatures.push("8D Orbit");
    if (dsp.clean_boost) activeDspFeatures.push("Clean Boost");
  }

  const activeTitle =
    currentYtTrack?.title ?? currentTrack?.title ?? currentRadio?.name ?? "No Active Source";

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => setSignalPathOpen(false)}
    >
      <div
        className="w-full max-w-md rounded-3xl p-6 vx-glass-strong shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-lg text-primary">
              Audiophile Signal Path
            </h3>
            <p className="text-xs text-muted">
              Transparent end-to-end streaming, SoXR mastering & WASAPI telemetry
            </p>
          </div>
          <button
            onClick={() => setSignalPathOpen(false)}
            className="p-1.5 rounded-lg text-muted hover:text-primary hover:bg-surface-3 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          {/* Stage 1: Source & Resolver Tier */}
          <div className="rounded-2xl p-3.5 bg-surface-3 border border-border-subtle flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl vx-badge-warn flex items-center justify-center shrink-0">
              {currentYtTrack || currentRadio ? (
                <Radio className="w-5 h-5" />
              ) : (
                <Disc3 className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-primary truncate">{activeTitle}</div>
                {spec.codec !== "IDLE" && (
                  <span
                    className={`text-[9px] font-mono-tech px-1.5 py-0.5 rounded font-bold shrink-0 ${
                      spec.is_lossless
                        ? "vx-badge-success"
                        : "vx-badge-warn"
                    }`}
                  >
                    {spec.is_lossless
                      ? "TRUE LOSSLESS"
                      : spec.is_upscaled
                      ? "LOSSY → UPSAMPLED"
                      : "LOSSY SOURCE"}
                  </span>
                )}
              </div>
                <div className="text-[11px] font-mono-tech text-muted mt-0.5">
                  {spec.source_detail ||
                    `${spec.codec} • ${spec.bit_depth}-bit / ${formatSampleRate(spec.sample_rate)}`}
                </div>
                <div className="text-[10px] font-mono-tech text-muted mt-0.5">
                  Quality Profile:{" "}
                  <span className="text-primary font-semibold">
                    {activeTier.label} ({activeTier.dataUsage})
                  </span>
                </div>
              {lastResolvedStream && (
                <div className="text-[10px] font-mono-tech text-info mt-0.5">
                  Source: {lastResolvedStream.source_codec} ({lastResolvedStream.source_bitrate_kbps} kbps
                  {lastResolvedStream.is_true_lossless ? ", Lossless" : ", Lossy"}) →{" "}
                  {lastResolvedStream.target_bit_depth}-bit /{" "}
                  {formatSampleRate(lastResolvedStream.target_sample_rate)} PCM
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-center">
            <ArrowDown className="w-4 h-4 text-subtle" />
          </div>

          {/* Stage 2: 64-Bit DSP Engine */}
          <div className="rounded-2xl p-3.5 bg-surface-3 border border-border-subtle flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                dsp.bit_perfect
                  ? "vx-badge-success"
                  : "vx-badge-accent"
              }`}
            >
              {dsp.bit_perfect ? <ShieldCheck className="w-5 h-5" /> : <Cpu className="w-5 h-5" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-primary">
                {dsp.bit_perfect
                  ? "Bit-Perfect Direct Bypass"
                  : "Voxtrona 64-Bit IEEE Float DSP"}
              </div>
              <div className="text-[11px] text-muted mt-0.5">
                {dsp.bit_perfect
                  ? "Zero DSP coloration — exact PCM sample integrity"
                  : activeDspFeatures.length > 0
                  ? activeDspFeatures.join(" • ")
                  : "Transparent 64-bit unity stage"}
              </div>
              {!dsp.bit_perfect && playback.headroom_reduction_db < -0.1 && (
                <div className="text-[10px] font-mono-tech text-info mt-1">
                  Clean Boost Headroom: {playback.headroom_reduction_db.toFixed(1)} dB
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-center">
            <ArrowDown className="w-4 h-4 text-subtle" />
          </div>

          {/* Stage 3: Hardware Output */}
          <div className="rounded-2xl p-3.5 bg-surface-3 border border-border-subtle flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl vx-badge-info flex items-center justify-center shrink-0">
              <Speaker className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-primary">
                {dsp.device_name ?? "Default Windows Audio Device"}
              </div>
              <div className="text-[11px] font-mono-tech text-info">
                {spec.output_mode_active} • {formatSampleRate(spec.output_sample_rate)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
