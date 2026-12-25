use serde::{Deserialize, Serialize};
use crate::audio::types::DspConfig;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Track {
    pub id: String,
    pub path: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub album_artist: String,
    pub genre: String,
    pub year: Option<i32>,
    pub track_number: Option<i32>,
    pub disc_number: Option<i32>,
    pub duration_secs: f64,
    pub codec: String,
    pub sample_rate: u32,
    pub bit_depth: u16,
    pub bitrate_kbps: u32,
    pub channels: u16,
    pub is_lossless: bool,
    pub is_hires: bool,
    pub artwork_path: Option<String>,
    pub replay_gain_track: Option<f64>,
    pub replay_gain_album: Option<f64>,
    pub is_favorite: bool,
    pub play_count: i64,
    pub added_at: i64,
    pub last_played_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Playlist {
    pub id: String,
    pub name: String,
    pub description: String,
    pub track_count: i64,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RadioStation {
    pub id: String,
    pub name: String,
    pub genre: String,
    pub stream_url: String,
    pub codec: String,
    pub quality_badge: String,
    pub description: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DspPresetRecord {
    pub id: String,
    pub name: String,
    pub category: String,
    pub config: DspConfig,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TopItem {
    pub name: String,
    pub subtitle: String,
    pub play_count: i64,
    pub total_secs: f64,
    pub artwork_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FormatStat {
    pub codec: String,
    pub count: i64,
    pub is_lossless: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WrappedStats {
    pub period: String,
    pub total_seconds: f64,
    pub total_plays: i64,
    pub unique_tracks: i64,
    pub unique_artists: i64,
    pub lossless_pct: f64,
    pub hires_pct: f64,
    pub archetype_title: String,
    pub archetype_subtitle: String,
    pub archetype_badge: String,
    pub peak_hour: u8,
    pub hourly_distribution: Vec<u32>,
    pub top_tracks: Vec<TopItem>,
    pub top_artists: Vec<TopItem>,
    pub top_albums: Vec<TopItem>,
    pub format_breakdown: Vec<FormatStat>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LyricWord {
    pub time_secs: f64,
    #[serde(default)]
    pub end_secs: f64,
    pub text: String,
    #[serde(default)]
    pub estimated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LyricLine {
    pub time_secs: f64,
    #[serde(default)]
    pub end_secs: f64,
    pub text: String,
    pub words: Vec<LyricWord>,
    #[serde(default)]
    pub voice: Option<String>,
    #[serde(default)]
    pub is_bg: bool,
    #[serde(default)]
    pub translation: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LyricsResult {
    #[serde(default)]
    pub id: String,
    pub source: String,
    pub synced: bool,
    #[serde(default)]
    pub has_word_timing: bool,
    /// Precision tier: "syllable" | "word" | "line" | "unsynced"
    #[serde(default)]
    pub sync_type: String,
    pub lines: Vec<LyricLine>,
    pub plain_text: String,
    #[serde(default)]
    pub offset_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LyricsBundle {
    pub track_key: String,
    pub selected_id: String,
    pub offset_ms: i64,
    pub candidates: Vec<LyricsResult>,
}

pub fn default_hires_radio_stations() -> Vec<RadioStation> {
    vec![
        RadioStation {
            id: "radio-rp-main-flac".into(),
            name: "Radio Paradise — Main Mix".into(),
            genre: "Eclectic Rock / Indie / Audiophile".into(),
            stream_url: "https://stream.radioparadise.com/flac".into(),
            codec: "FLAC".into(),
            quality_badge: "LOSSLESS FLAC 16/44.1".into(),
            description: "Listener-supported commercial-free lossless FLAC audiophile broadcast.".into(),
        },
        RadioStation {
            id: "radio-rp-mellow-flac".into(),
            name: "Radio Paradise — Mellow Mix".into(),
            genre: "Acoustic / Chill / Folk".into(),
            stream_url: "https://stream.radioparadise.com/mellow-flac".into(),
            codec: "FLAC".into(),
            quality_badge: "LOSSLESS FLAC 16/44.1".into(),
            description: "Laid-back, warm acoustic and soulful sessions in pure lossless FLAC.".into(),
        },
        RadioStation {
            id: "radio-rp-global-flac".into(),
            name: "Radio Paradise — Global Mix".into(),
            genre: "World / Ambient / Fusion".into(),
            stream_url: "https://stream.radioparadise.com/global-flac".into(),
            codec: "FLAC".into(),
            quality_badge: "LOSSLESS FLAC 16/44.1".into(),
            description: "Global grooves, organic instruments, and spatial soundscapes in FLAC.".into(),
        },
        RadioStation {
            id: "radio-rp-rock-flac".into(),
            name: "Radio Paradise — Rock Mix".into(),
            genre: "Classic & Modern Rock".into(),
            stream_url: "https://stream.radioparadise.com/rock-flac".into(),
            codec: "FLAC".into(),
            quality_badge: "LOSSLESS FLAC 16/44.1".into(),
            description: "High-dynamic-range rock masters streamed without lossy compression.".into(),
        },
        RadioStation {
            id: "radio-motherearth-hires".into(),
            name: "Mother Earth Radio — Studio Hi-Res".into(),
            genre: "Audiophile / Vinyl / Jazz / Electronic".into(),
            stream_url: "https://motherearth.streamserver24.com/listen/motherearth/motherearth.flac".into(),
            codec: "FLAC".into(),
            quality_badge: "HI-RES FLAC 24/192".into(),
            description: "German audiophile vinyl & master-tape stream in high-resolution FLAC.".into(),
        },
    ]
}
