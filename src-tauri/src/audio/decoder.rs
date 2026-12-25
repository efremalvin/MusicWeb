use std::fs::File;
use std::io::Read;
use std::path::Path;
use symphonia::core::audio::{AudioBufferRef, Signal};
use symphonia::core::codecs::{
    CodecParameters, Decoder, DecoderOptions, CODEC_TYPE_ALAC, CODEC_TYPE_FLAC,
    CODEC_TYPE_PCM_F32BE, CODEC_TYPE_PCM_F32LE, CODEC_TYPE_PCM_F64BE, CODEC_TYPE_PCM_F64LE,
    CODEC_TYPE_PCM_S16BE, CODEC_TYPE_PCM_S16LE, CODEC_TYPE_PCM_S24BE, CODEC_TYPE_PCM_S24LE,
    CODEC_TYPE_PCM_S32BE, CODEC_TYPE_PCM_S32LE, CODEC_TYPE_PCM_U8,
};
use symphonia::core::errors::Error as SymphoniaError;
use symphonia::core::formats::{FormatOptions, FormatReader, SeekMode, SeekTo};
use symphonia::core::io::{MediaSourceStream, ReadOnlySource};
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;
use symphonia::core::units::Time;

use crate::audio::types::AudioSpec;

pub struct TrackDecoder {
    format: Box<dyn FormatReader>,
    decoder: Box<dyn Decoder>,
    track_id: u32,
    pub sample_rate: u32,
    pub channels: u16,
    pub duration_secs: f64,
    pub spec: AudioSpec,
    pub is_stream: bool,
    pending: Vec<(f64, f64)>,
    pending_idx: usize,
    decoded_frames: u64,
}

fn codec_info(params: &CodecParameters, path_or_url: &str) -> (String, bool) {
    let c = params.codec;
    if c == CODEC_TYPE_FLAC {
        return ("FLAC".into(), true);
    }
    if c == CODEC_TYPE_ALAC {
        return ("ALAC".into(), true);
    }
    if [
        CODEC_TYPE_PCM_S16LE,
        CODEC_TYPE_PCM_S16BE,
        CODEC_TYPE_PCM_S24LE,
        CODEC_TYPE_PCM_S24BE,
        CODEC_TYPE_PCM_S32LE,
        CODEC_TYPE_PCM_S32BE,
        CODEC_TYPE_PCM_F32LE,
        CODEC_TYPE_PCM_F32BE,
        CODEC_TYPE_PCM_F64LE,
        CODEC_TYPE_PCM_F64BE,
        CODEC_TYPE_PCM_U8,
    ]
    .contains(&c)
    {
        let ext = Path::new(path_or_url)
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("PCM")
            .to_uppercase();
        let name = if ext == "AIF" || ext == "AIFF" {
            "AIFF".to_string()
        } else if ext == "WAV" {
            "WAV".to_string()
        } else {
            "PCM".to_string()
        };
        return (name, true);
    }

    let ext = Path::new(path_or_url)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("AUDIO")
        .to_uppercase();
    let label = match ext.as_str() {
        "MP3" => "MP3",
        "M4A" | "AAC" => "AAC",
        "OGG" => "OGG",
        "OPUS" => "OPUS",
        "FLAC" => return ("FLAC".into(), true),
        _ => "AUDIO",
    };
    (label.to_string(), false)
}

impl TrackDecoder {
    pub fn open_path(path: &str) -> Result<Self, String> {
        let is_url = path.starts_with("http://") || path.starts_with("https://");
        let (mss, hint, file_size) = if is_url {
            let resp = reqwest::blocking::Client::builder()
                .user_agent("VoxtronaDesktop/1.0")
                .build()
                .map_err(|e| format!("HTTP client error: {e}"))?
                .get(path)
                .send()
                .map_err(|e| format!("Stream connection failed: {e}"))?;
            if !resp.status().is_success() {
                return Err(format!("Stream HTTP {}", resp.status()));
            }
            let mut hint = Hint::new();
            let lower = path.to_lowercase();
            if lower.contains("flac") {
                hint.with_extension("flac");
            } else if lower.contains("aac") {
                hint.with_extension("aac");
            } else if lower.contains("ogg") {
                hint.with_extension("ogg");
            } else if lower.contains("mp3") {
                hint.with_extension("mp3");
            }
            let src = ReadOnlySource::new(resp);
            (MediaSourceStream::new(Box::new(src), Default::default()), hint, 0u64)
        } else {
            let file = File::open(path).map_err(|e| format!("Cannot open file '{path}': {e}"))?;
            let size = file.metadata().map(|m| m.len()).unwrap_or(0);
            let mut hint = Hint::new();
            if let Some(ext) = Path::new(path).extension().and_then(|e| e.to_str()) {
                hint.with_extension(ext);
            }
            (MediaSourceStream::new(Box::new(file), Default::default()), hint, size)
        };

        let probed = symphonia::default::get_probe()
            .format(&hint, mss, &FormatOptions::default(), &MetadataOptions::default())
            .map_err(|e| format!("Unsupported or corrupted audio format: {e}"))?;

        let format = probed.format;
        let track = format
            .tracks()
            .iter()
            .find(|t| t.codec_params.codec != symphonia::core::codecs::CODEC_TYPE_NULL)
            .ok_or_else(|| "No playable audio track found".to_string())?;

        let track_id = track.id;
        let params = track.codec_params.clone();
        let sample_rate = params.sample_rate.unwrap_or(44100);
        let channels = params.channels.map(|c| c.count() as u16).unwrap_or(2);
        let bit_depth = params.bits_per_sample.unwrap_or(16) as u16;
        let duration_secs = params
            .n_frames
            .map(|f| f as f64 / sample_rate as f64)
            .unwrap_or(0.0);

        let (codec, is_lossless) = codec_info(&params, path);
        let bitrate_kbps = if duration_secs > 0.1 && file_size > 0 {
            ((file_size as f64 * 8.0) / duration_secs / 1000.0) as u32
        } else if is_lossless {
            (sample_rate * bit_depth as u32 * channels as u32) / 1000
        } else {
            320
        };
        let is_hires = is_lossless && (sample_rate > 48000 || bit_depth >= 24);

        let decoder = symphonia::default::get_codecs()
            .make(&params, &DecoderOptions::default())
            .map_err(|e| format!("Codec initialization failed: {e}"))?;

        let spec = AudioSpec {
            codec,
            sample_rate,
            bit_depth,
            bitrate_kbps,
            channels,
            is_lossless,
            is_hires,
            output_mode_active: "WASAPI Shared".to_string(),
            output_sample_rate: sample_rate,
            dsp_active: true,
            source_tier: if is_url {
                "hires_radio".to_string()
            } else if is_lossless {
                "local_lossless".to_string()
            } else {
                "local_file".to_string()
            },
            source_detail: if is_url {
                "Direct HTTP Lossless Stream".to_string()
            } else {
                "Native Symphonia Local Decode".to_string()
            },
            is_upscaled: false,
        };

        Ok(Self {
            format,
            decoder,
            track_id,
            sample_rate,
            channels,
            duration_secs,
            spec,
            is_stream: is_url,
            pending: Vec::with_capacity(4096),
            pending_idx: 0,
            decoded_frames: 0,
        })
    }

    pub fn position_secs(&self) -> f64 {
        self.decoded_frames as f64 / self.sample_rate.max(1) as f64
    }

    pub fn seek(&mut self, secs: f64) -> Result<(), String> {
        if self.is_stream {
            return Ok(());
        }
        let target = secs.clamp(0.0, self.duration_secs.max(0.0));
        let ts = Time::from(target);
        self.format
            .seek(
                SeekMode::Accurate,
                SeekTo::Time {
                    time: ts,
                    track_id: Some(self.track_id),
                },
            )
            .map_err(|e| format!("Seek failed: {e}"))?;
        self.decoder.reset();
        self.pending.clear();
        self.pending_idx = 0;
        self.decoded_frames = (target * self.sample_rate as f64) as u64;
        Ok(())
    }

    fn decode_next_packet(&mut self) -> bool {
        self.pending.clear();
        self.pending_idx = 0;

        loop {
            let packet = match self.format.next_packet() {
                Ok(p) => p,
                Err(SymphoniaError::IoError(ref e))
                    if e.kind() == std::io::ErrorKind::UnexpectedEof =>
                {
                    return false;
                }
                Err(SymphoniaError::ResetRequired) => {
                    self.decoder.reset();
                    continue;
                }
                Err(_) => return false,
            };

            if packet.track_id() != self.track_id {
                continue;
            }

            let decoded = match self.decoder.decode(&packet) {
                Ok(d) => d,
                Err(SymphoniaError::DecodeError(_)) => continue,
                Err(_) => return false,
            };

            Self::convert_buffer_to_stereo_f64(&decoded, &mut self.pending);
            if !self.pending.is_empty() {
                return true;
            }
        }
    }

    fn convert_buffer_to_stereo_f64(buf: &AudioBufferRef<'_>, out: &mut Vec<(f64, f64)>) {
        macro_rules! push_samples {
            ($b:expr, $scale:expr) => {{
                let frames = $b.frames();
                let chans = $b.spec().channels.count();
                if chans == 1 {
                    let c0 = $b.chan(0);
                    for i in 0..frames {
                        let s = c0[i] as f64 * $scale;
                        out.push((s, s));
                    }
                } else if chans >= 2 {
                    let c0 = $b.chan(0);
                    let c1 = $b.chan(1);
                    for i in 0..frames {
                        out.push((c0[i] as f64 * $scale, c1[i] as f64 * $scale));
                    }
                }
            }};
        }

        match buf {
            AudioBufferRef::F64(b) => push_samples!(b, 1.0),
            AudioBufferRef::F32(b) => push_samples!(b, 1.0),
            AudioBufferRef::S32(b) => push_samples!(b, 1.0 / 2147483648.0),
            AudioBufferRef::S24(b) => {
                let frames = b.frames();
                let chans = b.spec().channels.count();
                let scale = 1.0 / 8388608.0;
                if chans == 1 {
                    let c0 = b.chan(0);
                    for i in 0..frames {
                        let s = c0[i].inner() as f64 * scale;
                        out.push((s, s));
                    }
                } else if chans >= 2 {
                    let c0 = b.chan(0);
                    let c1 = b.chan(1);
                    for i in 0..frames {
                        out.push((c0[i].inner() as f64 * scale, c1[i].inner() as f64 * scale));
                    }
                }
            }
            AudioBufferRef::S16(b) => push_samples!(b, 1.0 / 32768.0),
            AudioBufferRef::S8(b) => push_samples!(b, 1.0 / 128.0),
            AudioBufferRef::U8(b) => {
                let frames = b.frames();
                let chans = b.spec().channels.count();
                if chans == 1 {
                    let c0 = b.chan(0);
                    for i in 0..frames {
                        let s = (c0[i] as f64 - 128.0) / 128.0;
                        out.push((s, s));
                    }
                } else if chans >= 2 {
                    let c0 = b.chan(0);
                    let c1 = b.chan(1);
                    for i in 0..frames {
                        out.push(((c0[i] as f64 - 128.0) / 128.0, (c1[i] as f64 - 128.0) / 128.0));
                    }
                }
            }
            AudioBufferRef::U16(b) => {
                let frames = b.frames();
                let chans = b.spec().channels.count();
                if chans == 1 {
                    let c0 = b.chan(0);
                    for i in 0..frames {
                        let s = (c0[i] as f64 - 32768.0) / 32768.0;
                        out.push((s, s));
                    }
                } else if chans >= 2 {
                    let c0 = b.chan(0);
                    let c1 = b.chan(1);
                    for i in 0..frames {
                        out.push((
                            (c0[i] as f64 - 32768.0) / 32768.0,
                            (c1[i] as f64 - 32768.0) / 32768.0,
                        ));
                    }
                }
            }
            AudioBufferRef::U24(b) => {
                let frames = b.frames();
                let chans = b.spec().channels.count();
                if chans == 1 {
                    let c0 = b.chan(0);
                    for i in 0..frames {
                        let s = (c0[i].inner() as f64 - 8388608.0) / 8388608.0;
                        out.push((s, s));
                    }
                } else if chans >= 2 {
                    let c0 = b.chan(0);
                    let c1 = b.chan(1);
                    for i in 0..frames {
                        out.push((
                            (c0[i].inner() as f64 - 8388608.0) / 8388608.0,
                            (c1[i].inner() as f64 - 8388608.0) / 8388608.0,
                        ));
                    }
                }
            }
            AudioBufferRef::U32(b) => {
                let frames = b.frames();
                let chans = b.spec().channels.count();
                if chans == 1 {
                    let c0 = b.chan(0);
                    for i in 0..frames {
                        let s = (c0[i] as f64 - 2147483648.0) / 2147483648.0;
                        out.push((s, s));
                    }
                } else if chans >= 2 {
                    let c0 = b.chan(0);
                    let c1 = b.chan(1);
                    for i in 0..frames {
                        out.push((
                            (c0[i] as f64 - 2147483648.0) / 2147483648.0,
                            (c1[i] as f64 - 2147483648.0) / 2147483648.0,
                        ));
                    }
                }
            }
        }
    }

    #[inline(always)]
    pub fn next_frame(&mut self) -> Option<(f64, f64)> {
        if self.pending_idx >= self.pending.len() {
            if !self.decode_next_packet() {
                return None;
            }
        }
        let f = self.pending[self.pending_idx];
        self.pending_idx += 1;
        self.decoded_frames += 1;
        Some(f)
    }
}

/// High-precision cubic Hermite resampler wrapper.
/// When `input_sr == output_sr`, performs zero-copy 1:1 passthrough (bit-perfect!).
pub struct ResampledDeck {
    pub decoder: TrackDecoder,
    target_sr: u32,
    phase: f64,
    ratio: f64,
    hist: [(f64, f64); 4],
    primed: bool,
    eof: bool,
}

impl ResampledDeck {
    pub fn new(decoder: TrackDecoder, target_sr: u32) -> Self {
        let ratio = decoder.sample_rate as f64 / target_sr.max(8000) as f64;
        Self {
            decoder,
            target_sr,
            phase: 0.0,
            ratio,
            hist: [(0.0, 0.0); 4],
            primed: false,
            eof: false,
        }
    }

    pub fn set_target_sr(&mut self, target_sr: u32) {
        self.target_sr = target_sr;
        self.ratio = self.decoder.sample_rate as f64 / target_sr.max(8000) as f64;
    }

    pub fn seek(&mut self, secs: f64) -> Result<(), String> {
        self.decoder.seek(secs)?;
        self.phase = 0.0;
        self.hist = [(0.0, 0.0); 4];
        self.primed = false;
        self.eof = false;
        Ok(())
    }

    #[inline(always)]
    fn hermite(y0: f64, y1: f64, y2: f64, y3: f64, t: f64) -> f64 {
        let c0 = y1;
        let c1 = 0.5 * (y2 - y0);
        let c2 = y0 - 2.5 * y1 + 2.0 * y2 - 0.5 * y3;
        let c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
        ((c3 * t + c2) * t + c1) * t + c0
    }

    #[inline(always)]
    pub fn next_frame(&mut self) -> Option<(f64, f64)> {
        if self.decoder.sample_rate == self.target_sr {
            return self.decoder.next_frame();
        }
        if self.eof {
            return None;
        }
        if !self.primed {
            for slot in &mut self.hist {
                *slot = self.decoder.next_frame().unwrap_or((0.0, 0.0));
            }
            self.primed = true;
        }
        while self.phase >= 1.0 {
            self.phase -= 1.0;
            self.hist[0] = self.hist[1];
            self.hist[1] = self.hist[2];
            self.hist[2] = self.hist[3];
            match self.decoder.next_frame() {
                Some(f) => self.hist[3] = f,
                None => {
                    self.eof = true;
                    return None;
                }
            }
        }
        let l = Self::hermite(
            self.hist[0].0,
            self.hist[1].0,
            self.hist[2].0,
            self.hist[3].0,
            self.phase,
        );
        let r = Self::hermite(
            self.hist[0].1,
            self.hist[1].1,
            self.hist[2].1,
            self.hist[3].1,
            self.phase,
        );
        self.phase += self.ratio;
        Some((l, r))
    }
}

#[allow(dead_code)]
fn _assert_read_sync<T: Read + Send + Sync>() {}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::audio::dsp::DspPipeline;
    use crate::audio::fft::SpectrumAnalyzer;
    use crate::audio::types::{DspConfig, SpatialProfile};
    use crate::library::scanner::scan_single_file;

    #[test]
    fn decodes_hires_24bit_96khz_flac_through_dsp_and_fft() {
        let sample_path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .unwrap()
            .join("sample-lossless")
            .join("01 - Midnight Resonance (24-96 Hi-Res).flac");
        if !sample_path.exists() {
            return;
        }

        // 1. Verify Lofty scanner extracts Hi-Res metadata accurately
        let track = scan_single_file(&sample_path, &std::env::temp_dir()).expect("scan failed");
        assert_eq!(track.codec, "FLAC");
        assert_eq!(track.sample_rate, 96000);
        assert_eq!(track.bit_depth, 24);
        assert!(track.is_lossless);
        assert!(track.is_hires);
        assert!(track.title.contains("Midnight Resonance"));

        // 2. Verify Symphonia lossless decoder + 64-bit DSP + FFT telemetry
        let mut dec = TrackDecoder::open_path(sample_path.to_str().unwrap()).expect("open failed");
        assert_eq!(dec.spec.codec, "FLAC");
        assert_eq!(dec.spec.sample_rate, 96000);
        assert!(dec.spec.is_hires);

        let mut cfg = DspConfig::default();
        cfg.eq_bands[2] = 3.0;
        cfg.tube_warmth = 0.4;
        cfg.spatial_profile = SpatialProfile::DolbyResonance;
        let mut dsp = DspPipeline::new(dec.sample_rate as f64, &cfg);
        let mut fft = SpectrumAnalyzer::new();

        // Seek into middle of track (past fade-in) and decode 4096 frames
        dec.seek(4.0).expect("seek failed");
        for _ in 0..4096 {
            let (l, r) = dec.next_frame().expect("expected frame");
            let (dl, dr) = dsp.process_frame(l, r);
            assert!(dl.is_finite() && dr.is_finite());
            assert!(dl.abs() <= 1.0 && dr.abs() <= 1.0);
            fft.push_frame(dl as f32, dr as f32);
        }

        let (bins, peak_l, peak_r, rms_l, rms_r, clipping) = fft.snapshot(96000);
        assert_eq!(bins.len(), 64);
        assert!(!clipping);
        assert!(peak_l > 0.05 && peak_r > 0.05, "Expected audible signal peaks");
        assert!(rms_l > 0.01 && rms_r > 0.01, "Expected audible RMS");
        assert!(bins.iter().any(|&b| b > 0.2), "Expected active FFT spectrum bands");
    }
}

