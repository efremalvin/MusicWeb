import { LosslessStreamQuality } from "../types";

export interface QualityTierInfo {
  id: LosslessStreamQuality;
  label: string;
  shortLabel: string;
  bitrateLabel: string;
  dataUsage: string;
  description: string;
  badgeClass: string;
}

export const AUDIO_QUALITY_TIERS: QualityTierInfo[] = [
  {
    id: "data_saver",
    label: "Data Saver",
    shortLabel: "Saver",
    bitrateLabel: "~48–64 kbps",
    dataUsage: "~22 MB/jam",
    description: "Hemat kuota maksimal (Opus/AAC ringan, tanpa upsampling SoXR).",
    badgeClass: "vx-badge-success",
  },
  {
    id: "medium",
    label: "Medium",
    shortLabel: "Medium",
    bitrateLabel: "~96–128 kbps",
    dataUsage: "~55 MB/jam",
    description: "Seimbang antara kejernihan audio dan pemakaian kuota/CPU.",
    badgeClass: "vx-badge-info",
  },
  {
    id: "flac24_48",
    label: "High Quality",
    shortLabel: "High",
    bitrateLabel: "160–256k → 24/48",
    dataUsage: "~85 MB/jam",
    description: "Stream YT Music terbaik menuju pipeline 24-bit / 48 kHz DSP.",
    badgeClass: "vx-badge-accent",
  },
  {
    id: "flac24_96",
    label: "Lossless / FLAC",
    shortLabel: "Lossless",
    bitrateLabel: "FLAC / 24-96 SoXR",
    dataUsage: "300–900 MB/jam",
    description:
      "Prioritas True Lossless (Local Vault / Bridge FLAC); fallback YT → 24/96 SoXR PCM.",
    badgeClass: "vx-badge-warn",
  },
];

export function getQualityTierInfo(q: LosslessStreamQuality): QualityTierInfo {
  if (q === "direct_native") {
    return AUDIO_QUALITY_TIERS[2];
  }
  return AUDIO_QUALITY_TIERS.find((t) => t.id === q) ?? AUDIO_QUALITY_TIERS[3];
}
