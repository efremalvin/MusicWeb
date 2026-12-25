use serde::{Deserialize, Serialize};

pub const EQ_FREQUENCIES: [f64; 10] = [
    31.0, 62.0, 125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0, 8000.0, 16000.0,
];

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum FilterKind {
    Peaking,
    LowShelf,
    HighShelf,
    LowPass,
    HighPass,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct PeqBand {
    pub enabled: bool,
    pub freq_hz: f64,
    pub gain_db: f64,
    pub q: f64,
    pub kind: FilterKind,
}

impl Default for PeqBand {
    fn default() -> Self {
        Self {
            enabled: false,
            freq_hz: 1000.0,
            gain_db: 0.0,
            q: 1.41,
            kind: FilterKind::Peaking,
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum SpatialProfile {
    Off,
    DolbyResonance,
    Virtual712,
    DiracStudio,
    ConcertHall,
    Cinema,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ReplayGainMode {
    Off,
    Track,
    Album,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum OutputMode {
    WasapiShared,
    WasapiExclusive,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct DspConfig {
    pub bit_perfect: bool,
    pub output_mode: OutputMode,
    pub device_name: Option<String>,
    pub pre_amp_db: f64,
    pub clean_boost: bool,
    pub limiter_enabled: bool,
    pub eq_enabled: bool,
    pub eq_bands: [f64; 10],
    pub peq_enabled: bool,
    pub peq_bands: Vec<PeqBand>,
    pub bass_boost_db: f64,
    pub tube_warmth: f64,   // 0.0..=1.0
    pub punch: f64,         // -1.0..=1.0
    pub ring_out: f64,      // -1.0..=1.0
    pub add_air: f64,       // 0.0..=1.0
    pub stereo_width: f64,  // 0.0..=2.0 (1.0 = natural)
    pub spatial_profile: SpatialProfile,
    pub spatial_room_size: f64, // 0.0..=1.0
    pub spatial_depth: f64,     // 0.0..=1.0
    pub orbit_enabled: bool,
    pub orbit_speed_hz: f64,    // 0.05..=1.0
    pub spatial_pad_enabled: bool,
    pub listener_x: f64,        // -1.0..=1.0 (left/right)
    pub listener_y: f64,        // -1.0..=1.0 (back/front)
    pub head_tracking_enabled: bool,
    pub head_yaw_deg: f64,      // -90..=90
    pub head_pitch_deg: f64,    // -45..=45
    pub crossfade_secs: f64,    // 0.0..=12.0
    pub automix_enabled: bool,
    pub bass_swap_enabled: bool,
    pub replay_gain_mode: ReplayGainMode,
}

impl Default for DspConfig {
    fn default() -> Self {
        Self {
            bit_perfect: false,
            output_mode: OutputMode::WasapiShared,
            device_name: None,
            pre_amp_db: 0.0,
            clean_boost: true,
            limiter_enabled: true,
            eq_enabled: true,
            eq_bands: [0.0; 10],
            peq_enabled: false,
            peq_bands: vec![
                PeqBand { enabled: true, freq_hz: 60.0, gain_db: 0.0, q: 1.0, kind: FilterKind::LowShelf },
                PeqBand { enabled: true, freq_hz: 250.0, gain_db: 0.0, q: 1.4, kind: FilterKind::Peaking },
                PeqBand { enabled: true, freq_hz: 1200.0, gain_db: 0.0, q: 1.4, kind: FilterKind::Peaking },
                PeqBand { enabled: true, freq_hz: 4500.0, gain_db: 0.0, q: 1.4, kind: FilterKind::Peaking },
                PeqBand { enabled: true, freq_hz: 12000.0, gain_db: 0.0, q: 0.9, kind: FilterKind::HighShelf },
            ],
            bass_boost_db: 0.0,
            tube_warmth: 0.0,
            punch: 0.0,
            ring_out: 0.0,
            add_air: 0.0,
            stereo_width: 1.0,
            spatial_profile: SpatialProfile::Off,
            spatial_room_size: 0.45,
            spatial_depth: 0.5,
            orbit_enabled: false,
            orbit_speed_hz: 0.18,
            spatial_pad_enabled: false,
            listener_x: 0.0,
            listener_y: 0.65,
            head_tracking_enabled: false,
            head_yaw_deg: 0.0,
            head_pitch_deg: 0.0,
            crossfade_secs: 0.0,
            automix_enabled: false,
            bass_swap_enabled: true,
            replay_gain_mode: ReplayGainMode::Off,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioDeviceInfo {
    pub name: String,
    pub is_default: bool,
    pub max_sample_rate: u32,
    pub channels: u16,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioSpec {
    pub codec: String,
    pub sample_rate: u32,
    pub bit_depth: u16,
    pub bitrate_kbps: u32,
    pub channels: u16,
    pub is_lossless: bool,
    pub is_hires: bool,
    pub output_mode_active: String,
    pub output_sample_rate: u32,
    pub dsp_active: bool,
    #[serde(default)]
    pub source_tier: String,
    #[serde(default)]
    pub source_detail: String,
    #[serde(default)]
    pub is_upscaled: bool,
}

impl Default for AudioSpec {
    fn default() -> Self {
        Self {
            codec: "IDLE".to_string(),
            sample_rate: 48000,
            bit_depth: 24,
            bitrate_kbps: 0,
            channels: 2,
            is_lossless: false,
            is_hires: false,
            output_mode_active: "WASAPI Shared".to_string(),
            output_sample_rate: 48000,
            dsp_active: false,
            source_tier: "idle".to_string(),
            source_detail: String::new(),
            is_upscaled: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlaybackStateEvent {
    pub is_playing: bool,
    pub position_secs: f64,
    pub duration_secs: f64,
    pub volume: f32,
    pub muted: bool,
    pub track_id: Option<String>,
    pub track_path: Option<String>,
    pub spec: AudioSpec,
    pub automix_active: bool,
    pub headroom_reduction_db: f64,
    pub limiter_gr_db: f64,
    pub notice: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TelemetryEvent {
    pub spectrum: Vec<f32>,
    pub peak_l: f32,
    pub peak_r: f32,
    pub rms_l: f32,
    pub rms_r: f32,
    pub clipping: bool,
    pub headroom_db: f64,
    pub limiter_gr_db: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FrequencyPoint {
    pub freq_hz: f64,
    pub gain_db: f64,
}
