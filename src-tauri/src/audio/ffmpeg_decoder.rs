use std::io::{BufReader, Read};
use std::process::{Child, ChildStdout, Command, Stdio};
use crate::audio::types::AudioSpec;
use crate::ytmusic::stream::find_ffmpeg;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

/// Real-Time Streaming FFmpeg Lossless PCM Pipeline.
/// Pulls live YouTube Music, Lossless FLAC Bridge, or Hi-Res FLAC Radio HTTP streams,
/// applies 33-bit SoXR linear-phase resampling to `target_sr`, and streams stereo 64-bit IEEE float
/// PCM frames straight into Harmonic's 64-bit Rust DSP chain with instant `-ss` seek support.
pub struct FfmpegStreamDecoder {
    url: String,
    pub sample_rate: u32,
    pub duration_secs: f64,
    pub spec: AudioSpec,
    child: Option<Child>,
    reader: Option<BufReader<ChildStdout>>,
    start_offset_secs: f64,
    decoded_frames: u64,
    buf: Vec<u8>,
}

impl FfmpegStreamDecoder {
    pub fn open(
        url: &str,
        target_sr: u32,
        duration_secs: f64,
        spec: AudioSpec,
        start_secs: f64,
    ) -> Result<Self, String> {
        let mut dec = Self {
            url: url.to_string(),
            sample_rate: target_sr.max(44100),
            duration_secs,
            spec,
            child: None,
            reader: None,
            start_offset_secs: start_secs.max(0.0),
            decoded_frames: 0,
            buf: vec![0u8; 16], // 1 stereo f64le frame = 16 bytes
        };
        dec.spawn_ffmpeg(start_secs.max(0.0))?;
        Ok(dec)
    }

    fn spawn_ffmpeg(&mut self, start_secs: f64) -> Result<(), String> {
        self.kill_child();
        let ffmpeg = find_ffmpeg().ok_or_else(|| "ffmpeg not found in PATH".to_string())?;
        let mut cmd = Command::new(&ffmpeg);
        cmd.args(["-loglevel", "error", "-nostdin"]);
        if self.url.starts_with("http") {
            cmd.args([
                "-rw_timeout",
                "10000000",
                "-user_agent",
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36",
            ]);
            if !self.url.contains(".m3u8") {
                cmd.args([
                    "-reconnect",
                    "1",
                    "-reconnect_streamed",
                    "1",
                    "-reconnect_on_network_error",
                    "1",
                    "-reconnect_delay_max",
                    "3",
                ]);
            }
        }
        if start_secs > 0.1 {
            cmd.args(["-ss", &format!("{start_secs:.3}")]);
        }
        cmd.args([
            "-i",
            &self.url,
            "-vn",
            "-af",
            &format!("aresample=resampler=soxr:precision=33:osr={}", self.sample_rate),
            "-ac",
            "2",
            "-f",
            "f64le",
            "-acodec",
            "pcm_f64le",
            "pipe:1",
        ]);
        cmd.stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null());
        #[cfg(target_os = "windows")]
        cmd.creation_flags(CREATE_NO_WINDOW);

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("Failed spawning ffmpeg streaming pipeline: {e}"))?;
        let stdout = child
            .stdout
            .take()
            .ok_or_else(|| "Failed capturing ffmpeg stdout pipe".to_string())?;

        self.reader = Some(BufReader::with_capacity(65536, stdout));
        self.child = Some(child);
        self.start_offset_secs = start_secs;
        self.decoded_frames = 0;
        Ok(())
    }

    fn kill_child(&mut self) {
        self.reader = None;
        if let Some(mut c) = self.child.take() {
            let _ = c.kill();
            let _ = c.wait();
        }
    }

    pub fn position_secs(&self) -> f64 {
        self.start_offset_secs + (self.decoded_frames as f64 / self.sample_rate.max(1) as f64)
    }

    pub fn seek(&mut self, secs: f64) -> Result<(), String> {
        let clamped = if self.duration_secs > 0.5 {
            secs.clamp(0.0, (self.duration_secs - 0.25).max(0.0))
        } else {
            secs.max(0.0)
        };
        self.spawn_ffmpeg(clamped)
    }

    #[inline(always)]
    pub fn next_frame(&mut self) -> Option<(f64, f64)> {
        let reader = self.reader.as_mut()?;
        if reader.read_exact(&mut self.buf).is_err() {
            return None;
        }
        let l = f64::from_le_bytes(self.buf[0..8].try_into().ok()?);
        let r = f64::from_le_bytes(self.buf[8..16].try_into().ok()?);
        self.decoded_frames += 1;
        Some((l, r))
    }
}

impl Drop for FfmpegStreamDecoder {
    fn drop(&mut self) {
        self.kill_child();
    }
}
