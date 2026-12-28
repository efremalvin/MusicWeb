use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct YtTrack {
    pub video_id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub duration_secs: f64,
    pub duration_text: String,
    pub thumbnail_url: String,
    pub is_explicit: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct YtSection {
    pub title: String,
    pub items: Vec<YtTrack>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct YtPlaylistCard {
    pub browse_id: String,
    pub title: String,
    pub subtitle: String,
    pub thumbnail_url: String,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum LosslessStreamQuality {
    /// ~48–64 kbps Opus/AAC (~22 MB/hour), zero upsampling, skips remote lossless bridge
    DataSaver,
    /// ~96–128 kbps Opus/AAC (~55 MB/hour), 48 kHz native decode, skips remote lossless bridge
    Medium,
    /// Native bestaudio (~138–256 kbps Opus/AAC) direct to 64-bit DSP
    DirectNative,
    /// High Quality: bestaudio (~160–256 kbps) -> 24-bit / 48 kHz PCM
    Flac24_48,
    /// Lossless / Hi-Res Master: prefers Local Vault & Lossless Bridge FLAC; YT fallback -> 24/96 SoXR PCM
    Flac24_96,
}

impl LosslessStreamQuality {
    pub fn ytdlp_format(&self) -> &'static str {
        match self {
            Self::DataSaver => "bestaudio[abr<=70]/worstaudio/bestaudio",
            Self::Medium => "bestaudio[abr<=135]/bestaudio/best",
            Self::DirectNative | Self::Flac24_48 | Self::Flac24_96 => {
                "bestaudio[acodec=opus]/bestaudio/best"
            }
        }
    }

    pub fn cache_key(&self) -> &'static str {
        match self {
            Self::DataSaver => "data_saver",
            Self::Medium => "medium",
            Self::DirectNative => "direct_native",
            Self::Flac24_48 => "flac24_48",
            Self::Flac24_96 => "flac24_96",
        }
    }

    pub fn allow_remote_lossless_bridge(&self) -> bool {
        !matches!(self, Self::DataSaver | Self::Medium)
    }
}

impl Default for LosslessStreamQuality {
    fn default() -> Self {
        Self::Flac24_96
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LosslessBridgeConfig {
    pub enabled: bool,
    pub provider_type: String, // "subsonic" | "custom_json"
    pub base_url: String,
    pub username: String,
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub has_password: bool,
    pub custom_endpoint_template: String,
    pub stream_quality: LosslessStreamQuality,
    pub download_dir: String,
    #[serde(default)]
    pub cookies_browser: String, // "" | "edge" | "chrome" | "firefox" | "brave"
}

impl LosslessBridgeConfig {
    /// Strips any plaintext password before serializing to SQLite or returning to the frontend UI.
    pub fn sanitized(&self) -> Self {
        let mut out = self.clone();
        out.has_password = !self.password.is_empty() || self.has_password;
        out.password.clear();
        out
    }
}

impl Default for LosslessBridgeConfig {
    fn default() -> Self {
        let dl = dirs::audio_dir()
            .unwrap_or_else(|| dirs::home_dir().unwrap_or_default().join("Music"))
            .join("Harmonic FLAC");
        Self {
            enabled: false,
            provider_type: "subsonic".to_string(),
            base_url: String::new(),
            username: String::new(),
            password: String::new(),
            has_password: false,
            custom_endpoint_template: String::new(),
            stream_quality: LosslessStreamQuality::Flac24_96,
            download_dir: dl.to_string_lossy().to_string(),
            cookies_browser: String::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct YtResolvedStream {
    pub video_id: String,
    pub stream_url: String,
    pub is_local_file: bool,
    pub source_tier: String, // "local_lossless" | "lossless_bridge" | "yt_music_upsampled"
    pub source_codec: String,
    pub source_bitrate_kbps: u32,
    pub source_sample_rate: u32,
    pub target_sample_rate: u32,
    pub target_bit_depth: u16,
    pub duration_secs: f64,
    pub is_true_lossless: bool,
    #[serde(default)]
    pub is_upscaled: bool,
    pub quality_label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct YtQualityPreview {
    pub video_id: String,
    pub source_tier: String,
    pub is_true_lossless: bool,
    pub is_upscaled: bool,
    pub badge_label: String,
    pub detail_label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolStatus {
    pub ytdlp_ready: bool,
    pub ytdlp_path: String,
    pub ffmpeg_ready: bool,
    pub ffmpeg_soxr: bool,
}
