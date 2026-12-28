use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{Duration, Instant};
use parking_lot::Mutex;
use serde_json::Value;

use crate::library::db::LibraryDb;
use crate::library::models::Track;
use crate::library::scanner::scan_single_file;
use crate::ytmusic::models::{
    LosslessBridgeConfig, LosslessStreamQuality, ToolStatus, YtQualityPreview, YtResolvedStream,
};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

struct CachedExtraction {
    stream_url: String,
    codec: String,
    bitrate_kbps: u32,
    sample_rate: u32,
    duration_secs: f64,
    fetched_at: Instant,
}

static STREAM_CACHE: std::sync::LazyLock<Mutex<HashMap<String, CachedExtraction>>> =
    std::sync::LazyLock::new(|| Mutex::new(HashMap::new()));

pub fn app_bin_dir() -> PathBuf {
    dirs::data_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("HarmonicDesktop")
        .join("bin")
}

pub fn find_ytdlp() -> Option<PathBuf> {
    let local = app_bin_dir().join(if cfg!(windows) { "yt-dlp.exe" } else { "yt-dlp" });
    if local.exists() {
        return Some(local);
    }
    let name = if cfg!(windows) { "yt-dlp.exe" } else { "yt-dlp" };
    if let Ok(paths) = std::env::var("PATH") {
        for p in std::env::split_paths(&paths) {
            let candidate = p.join(name);
            if candidate.exists() {
                return Some(candidate);
            }
        }
    }
    None
}

pub fn find_ffmpeg() -> Option<PathBuf> {
    let name = if cfg!(windows) { "ffmpeg.exe" } else { "ffmpeg" };
    let local = app_bin_dir().join(name);
    if local.exists() {
        return Some(local);
    }
    if let Ok(paths) = std::env::var("PATH") {
        for p in std::env::split_paths(&paths) {
            let candidate = p.join(name);
            if candidate.exists() {
                return Some(candidate);
            }
        }
    }
    None
}

pub fn check_tool_status() -> ToolStatus {
    let ytdlp = find_ytdlp();
    let ffmpeg = find_ffmpeg();
    let mut ffmpeg_soxr = false;
    if let Some(ref ff) = ffmpeg {
        let mut cmd = Command::new(ff);
        cmd.arg("-version");
        #[cfg(target_os = "windows")]
        cmd.creation_flags(CREATE_NO_WINDOW);
        if let Ok(out) = cmd.output() {
            let txt = String::from_utf8_lossy(&out.stdout);
            ffmpeg_soxr = txt.contains("enable-libsoxr");
        }
    }
    ToolStatus {
        ytdlp_ready: ytdlp.is_some(),
        ytdlp_path: ytdlp
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default(),
        ffmpeg_ready: ffmpeg.is_some(),
        ffmpeg_soxr,
    }
}

/// Downloads official yt-dlp binary into `%APPDATA%\HarmonicDesktop\bin` if not present.
pub async fn ensure_ytdlp() -> Result<PathBuf, String> {
    if let Some(p) = find_ytdlp() {
        return Ok(p);
    }
    let dir = app_bin_dir();
    std::fs::create_dir_all(&dir).map_err(|e| format!("Failed creating bin dir: {e}"))?;
    let dest = dir.join(if cfg!(windows) { "yt-dlp.exe" } else { "yt-dlp" });
    let url = if cfg!(windows) {
        "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe"
    } else {
        "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp"
    };
    let bytes = reqwest::Client::builder()
        .user_agent("HarmonicDesktop/2.0")
        .build()
        .map_err(|e| format!("{e}"))?
        .get(url)
        .send()
        .await
        .map_err(|e| format!("Failed downloading yt-dlp: {e}"))?
        .bytes()
        .await
        .map_err(|e| format!("Failed reading yt-dlp bytes: {e}"))?;
    std::fs::write(&dest, &bytes).map_err(|e| format!("Failed saving yt-dlp: {e}"))?;
    Ok(dest)
}

fn normalize_match(s: &str) -> String {
    s.to_lowercase()
        .chars()
        .filter(|c| c.is_alphanumeric() || c.is_whitespace())
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

/// Tier 1: Check if an exact local Lossless FLAC/WAV/ALAC already exists in Harmonic's library.
fn find_local_lossless_match(db: &LibraryDb, title: &str, artist: &str) -> Option<Track> {
    let want_t = normalize_match(title);
    let want_a = normalize_match(artist);
    if want_t.len() < 2 {
        return None;
    }
    let tracks = db.list_tracks().ok()?;
    tracks.into_iter().find(|t| {
        if !t.is_lossless || !Path::new(&t.path).exists() {
            return false;
        }
        let lt = normalize_match(&t.title);
        let la = normalize_match(&t.artist);
        let title_ok = lt == want_t || lt.contains(&want_t) || want_t.contains(&lt);
        let artist_ok = want_a.is_empty()
            || want_a == "youtube music"
            || la.contains(&want_a)
            || want_a.contains(&la);
        title_ok && artist_ok
    })
}

/// Tier 2: Optional Lossless FLAC Provider Bridge (Subsonic/Navidrome or Custom JSON FLAC API).
async fn try_lossless_bridge(
    cfg: &LosslessBridgeConfig,
    title: &str,
    artist: &str,
) -> Option<(String, String, u32, u16, f64)> {
    if !cfg.enabled {
        return None;
    }
    let client = reqwest::Client::builder()
        .user_agent("HarmonicDesktop/2.0")
        .timeout(Duration::from_secs(7))
        .build()
        .ok()?;

    if cfg.provider_type == "subsonic" && !cfg.base_url.trim().is_empty() {
        let base = cfg.base_url.trim().trim_end_matches('/');
        let query = format!("{artist} {title}");
        let search_url = format!(
            "{base}/rest/search3.view?u={}&p={}&v=1.16.1&c=HarmonicDesktop&f=json&songCount=5&query={}",
            urlencoding::encode(&cfg.username),
            urlencoding::encode(&cfg.password),
            urlencoding::encode(&query)
        );
        let resp = client.get(&search_url).send().await.ok()?;
        let body: Value = resp.json().await.ok()?;
        let songs = body
            .pointer("/subsonic-response/searchResult3/song")
            .and_then(|s| s.as_array())?;
        // Prefer native FLAC/ALAC/WAV entries from Navidrome/Subsonic
        let best = songs
            .iter()
            .find(|s| {
                let suf = s
                    .get("suffix")
                    .and_then(|x| x.as_str())
                    .unwrap_or("")
                    .to_lowercase();
                matches!(suf.as_str(), "flac" | "wav" | "alac" | "aiff")
            })
            .or_else(|| songs.first())?;
        let song_id = best.get("id").and_then(|v| v.as_str())?;
        let suffix = best
            .get("suffix")
            .and_then(|v| v.as_str())
            .unwrap_or("FLAC")
            .to_uppercase();
        let sr = best
            .get("samplingRate")
            .and_then(|v| v.as_u64())
            .unwrap_or(44100) as u32;
        let bits = best
            .get("bitDepth")
            .and_then(|v| v.as_u64())
            .unwrap_or(16) as u16;
        let dur = best
            .get("duration")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0);

        let stream_url = format!(
            "{base}/rest/stream.view?u={}&p={}&v=1.16.1&c=HarmonicDesktop&id={}&format=raw",
            urlencoding::encode(&cfg.username),
            urlencoding::encode(&cfg.password),
            urlencoding::encode(song_id)
        );
        return Some((stream_url, suffix, sr, bits, dur));
    }

    if cfg.provider_type == "custom_json" && !cfg.custom_endpoint_template.trim().is_empty() {
        let query = format!("{artist} {title}");
        let url = cfg
            .custom_endpoint_template
            .replace("{query}", &urlencoding::encode(&query))
            .replace("{title}", &urlencoding::encode(title))
            .replace("{artist}", &urlencoding::encode(artist));
        let resp = client.get(&url).send().await.ok()?;
        if !resp.status().is_success() {
            return None;
        }
        let body: Value = resp.json().await.ok()?;
        let stream_url = body
            .get("flac_url")
            .or_else(|| body.get("stream_url"))
            .or_else(|| body.get("url"))
            .or_else(|| body.pointer("/data/url"))
            .and_then(|v| v.as_str())?
            .to_string();
        if stream_url.starts_with("http") {
            let sr = body
                .get("sample_rate")
                .and_then(|v| v.as_u64())
                .unwrap_or(44100) as u32;
            let bits = body
                .get("bit_depth")
                .and_then(|v| v.as_u64())
                .unwrap_or(16) as u16;
            let dur = body.get("duration").and_then(|v| v.as_f64()).unwrap_or(0.0);
            return Some((stream_url, "FLAC".into(), sr, bits, dur));
        }
    }

    None
}

pub fn invalidate_stream_cache(video_id: &str) {
    let mut cache = STREAM_CACHE.lock();
    let prefix = format!("{video_id}::");
    cache.retain(|k, _| k != video_id && !k.starts_with(&prefix));
}

pub fn clear_all_stream_cache() {
    STREAM_CACHE.lock().clear();
}

fn format_ytdlp_error(raw_stderr: &str, used_cookies: bool) -> String {
    let lower = raw_stderr.to_lowercase();
    if lower.contains("sign in to confirm")
        || lower.contains("confirm you’re not a bot")
        || lower.contains("confirm you're not a bot")
    {
        if used_cookies {
            return "YouTube requested account verification even with browser cookies. Please ensure you are signed into YouTube Music in the selected browser.".to_string();
        }
        return "YouTube rate-limit / verification triggered. Open Lossless Bridge settings and enable 'Use Browser Cookies' (Edge/Chrome/Firefox) or try another track.".to_string();
    }
    if lower.contains("http error 429") || lower.contains("too many requests") {
        return "YouTube Music rate limit (HTTP 429). Retried alternate clients; wait a moment or enable Browser Cookies in Lossless Bridge settings.".to_string();
    }
    if lower.contains("video unavailable") || lower.contains("private video") {
        return "This YouTube Music track is unavailable or region-restricted.".to_string();
    }
    format!(
        "YouTube Music stream extraction failed: {}",
        raw_stderr.lines().last().unwrap_or(raw_stderr).trim()
    )
}

/// Extracts an audio stream URL from YouTube Music via `yt-dlp` matching the requested quality tier,
/// with multi-client fallback (`default`, `android,web`, `tv,ios`) and optional browser cookies.
pub async fn extract_yt_audio_url(
    video_id: &str,
    cookies_browser: &str,
    quality: LosslessStreamQuality,
) -> Result<(String, String, u32, u32, f64), String> {
    let cache_key = format!("{}::{}", video_id, quality.cache_key());
    {
        let cache = STREAM_CACHE.lock();
        if let Some(entry) = cache.get(&cache_key) {
            if entry.fetched_at.elapsed() < Duration::from_secs(20 * 60) {
                return Ok((
                    entry.stream_url.clone(),
                    entry.codec.clone(),
                    entry.bitrate_kbps,
                    entry.sample_rate,
                    entry.duration_secs,
                ));
            }
        }
    }

    let ytdlp = ensure_ytdlp().await?;
    let vid = video_id.to_string();
    let browser = cookies_browser.trim().to_lowercase();
    let format_selector = quality.ytdlp_format();

    let res = tokio::task::spawn_blocking(move || -> Result<(String, String, u32, u32, f64), String> {
        let client_profiles: &[Option<&str>] = &[
            None,
            Some("youtube:player_client=android,web"),
            Some("youtube:player_client=tv,ios"),
        ];

        let valid_browser = matches!(
            browser.as_str(),
            "edge" | "chrome" | "firefox" | "brave" | "opera" | "vivaldi"
        );
        let mut last_err = String::from("Unknown yt-dlp error");

        for profile in client_profiles {
            let mut cmd = Command::new(&ytdlp);
            cmd.args([
                "--no-playlist",
                "--no-warnings",
                "--socket-timeout",
                "10",
                "-f",
                format_selector,
            ]);
            if let Some(ext_args) = profile {
                cmd.args(["--extractor-args", ext_args]);
            }
            if valid_browser {
                cmd.args(["--cookies-from-browser", &browser]);
            }
            cmd.args([
                "--print",
                "%(acodec)s|%(abr)s|%(asr)s|%(duration)s|%(url)s",
                &format!("https://music.youtube.com/watch?v={vid}"),
            ]);
            #[cfg(target_os = "windows")]
            cmd.creation_flags(CREATE_NO_WINDOW);

            match cmd.output() {
                Ok(output) if output.status.success() => {
                    let stdout = String::from_utf8_lossy(&output.stdout);
                    if let Some(line) = stdout.lines().rev().find(|l| l.contains("|http")) {
                        let parts: Vec<&str> = line.splitn(5, '|').collect();
                        if parts.len() == 5 {
                            let codec = parts[0].trim().to_uppercase();
                            let abr = parts[1].trim().parse::<f64>().unwrap_or(138.0).round() as u32;
                            let asr = parts[2].trim().parse::<f64>().unwrap_or(48000.0).round() as u32;
                            let dur = parts[3].trim().parse::<f64>().unwrap_or(0.0);
                            let url = parts[4].trim().to_string();
                            return Ok((url, codec, abr, asr, dur));
                        }
                    }
                    last_err = "No playable audio stream URL returned by yt-dlp".to_string();
                }
                Ok(output) => {
                    let stderr = String::from_utf8_lossy(&output.stderr);
                    last_err = format_ytdlp_error(&stderr, valid_browser);
                    // Unavailable video won't succeed on other player_clients
                    if stderr.to_lowercase().contains("video unavailable") {
                        break;
                    }
                }
                Err(e) => {
                    last_err = format!("Failed launching yt-dlp: {e}");
                    break;
                }
            }
        }

        Err(last_err)
    })
    .await
    .map_err(|e| format!("Extraction thread error: {e}"))??;

    {
        let mut cache = STREAM_CACHE.lock();
        cache.insert(
            cache_key,
            CachedExtraction {
                stream_url: res.0.clone(),
                codec: res.1.clone(),
                bitrate_kbps: res.2,
                sample_rate: res.3,
                duration_secs: res.4,
                fetched_at: Instant::now(),
            },
        );
    }

    Ok(res)
}

pub fn build_tier3_resolution(
    video_id: &str,
    url: String,
    codec: String,
    abr: u32,
    src_sr: u32,
    dur: f64,
    quality: LosslessStreamQuality,
) -> YtResolvedStream {
    let (target_sr, target_bits, is_upscaled, label) = match quality {
        LosslessStreamQuality::DataSaver => (
            src_sr.max(44100),
            16u16,
            false,
            format!("YT Data Saver • {} {}k (~22 MB/h)", codec, abr),
        ),
        LosslessStreamQuality::Medium => (
            48000u32,
            16u16,
            false,
            format!("YT Medium • {} {}k (~55 MB/h)", codec, abr),
        ),
        LosslessStreamQuality::Flac24_96 => (
            96000u32,
            24u16,
            true,
            format!("YT Music • {} {}k → PCM 24/96 (SoXR Upsampled)", codec, abr),
        ),
        LosslessStreamQuality::Flac24_48 => (
            48000u32,
            24u16,
            true,
            format!("YT Music • {} {}k → PCM 24/48 (High Quality)", codec, abr),
        ),
        LosslessStreamQuality::DirectNative => (
            src_sr.max(44100),
            16u16,
            false,
            format!("YT Music • {} {}k (Lossy Native → 64-bit DSP)", codec, abr),
        ),
    };

    YtResolvedStream {
        video_id: video_id.to_string(),
        stream_url: url,
        is_local_file: false,
        source_tier: "yt_music_upsampled".to_string(),
        source_codec: codec,
        source_bitrate_kbps: abr,
        source_sample_rate: src_sr,
        target_sample_rate: target_sr,
        target_bit_depth: target_bits,
        duration_secs: dur,
        is_true_lossless: false,
        is_upscaled,
        quality_label: label,
    }
}

/// Non-streaming quality pre-check: checks Tier 1 (Local Lossless) and Tier 2 (Lossless Bridge)
/// without triggering a `yt-dlp` stream extraction.
pub async fn preview_yt_quality_tier(
    db: &LibraryDb,
    bridge_cfg: &LosslessBridgeConfig,
    video_id: &str,
    title: &str,
    artist: &str,
) -> YtQualityPreview {
    if let Some(local) = find_local_lossless_match(db, title, artist) {
        return YtQualityPreview {
            video_id: video_id.to_string(),
            source_tier: "local_lossless".to_string(),
            is_true_lossless: true,
            is_upscaled: false,
            badge_label: format!("TRUE {} {}/{}", local.codec, local.bit_depth, local.sample_rate / 1000),
            detail_label: format!(
                "TRUE LOSSLESS {} • {}-bit / {:.1} kHz (Local Vault)",
                local.codec,
                local.bit_depth,
                local.sample_rate as f64 / 1000.0
            ),
        };
    }

    if let Some((_, codec, sr, bits, _)) = try_lossless_bridge(bridge_cfg, title, artist).await {
        return YtQualityPreview {
            video_id: video_id.to_string(),
            source_tier: "lossless_bridge".to_string(),
            is_true_lossless: true,
            is_upscaled: false,
            badge_label: format!("TRUE {} {}/{}", codec, bits, sr / 1000),
            detail_label: format!(
                "TRUE LOSSLESS {} • {}-bit / {:.1} kHz (Lossless Bridge)",
                codec,
                bits,
                sr as f64 / 1000.0
            ),
        };
    }

    let (is_upscaled, badge, detail) = match bridge_cfg.stream_quality {
        LosslessStreamQuality::DataSaver => (
            false,
            "DATA SAVER ~64k".to_string(),
            "YT Music Data Saver (~48–64 kbps Opus/AAC, ~22 MB/hour)".to_string(),
        ),
        LosslessStreamQuality::Medium => (
            false,
            "MEDIUM ~128k".to_string(),
            "YT Music Medium Quality (~96–128 kbps Opus/AAC, ~55 MB/hour)".to_string(),
        ),
        LosslessStreamQuality::Flac24_96 => (
            true,
            "OPUS → 24/96 PCM".to_string(),
            "YT Music Lossy Stream (Opus/AAC) → SoXR 24-bit/96kHz PCM Upsampled".to_string(),
        ),
        LosslessStreamQuality::Flac24_48 => (
            true,
            "HIGH → 24/48 PCM".to_string(),
            "YT Music High Quality (Opus/AAC) → 24-bit/48kHz Studio PCM".to_string(),
        ),
        LosslessStreamQuality::DirectNative => (
            false,
            "YT LOSSY DIRECT".to_string(),
            "YT Music Native Opus/AAC Stream → 64-bit DSP".to_string(),
        ),
    };

    YtQualityPreview {
        video_id: video_id.to_string(),
        source_tier: "yt_music_upsampled".to_string(),
        is_true_lossless: false,
        is_upscaled,
        badge_label: badge,
        detail_label: detail,
    }
}

/// Lightweight metadata-only Cold-Start Probe for the upcoming queue track.
/// Downloads ZERO audio bytes: checks Local Vault first, then `STREAM_CACHE`, and finally
/// resolves only the audio URL metadata (~5-15 KB) to confirm playability and warm `STREAM_CACHE`.
pub async fn cold_start_probe_yt_track(
    db: &LibraryDb,
    bridge_cfg: &LosslessBridgeConfig,
    video_id: &str,
    title: &str,
    artist: &str,
) -> Result<bool, String> {
    if find_local_lossless_match(db, title, artist).is_some() {
        return Ok(true);
    }
    let _ = extract_yt_audio_url(
        video_id,
        &bridge_cfg.cookies_browser,
        bridge_cfg.stream_quality,
    )
    .await?;
    Ok(true)
}

/// Full 3-Tier Smart Resolver for any YouTube Music track.
pub async fn resolve_yt_track_stream(
    db: &LibraryDb,
    bridge_cfg: &LosslessBridgeConfig,
    video_id: &str,
    title: &str,
    artist: &str,
) -> Result<YtResolvedStream, String> {
    // Tier 1: Local Lossless Vault / Offline FLAC Cache Match
    if let Some(local) = find_local_lossless_match(db, title, artist) {
        return Ok(YtResolvedStream {
            video_id: video_id.to_string(),
            stream_url: local.path,
            is_local_file: true,
            source_tier: "local_lossless".to_string(),
            source_codec: local.codec.clone(),
            source_bitrate_kbps: local.bitrate_kbps,
            source_sample_rate: local.sample_rate,
            target_sample_rate: local.sample_rate,
            target_bit_depth: local.bit_depth,
            duration_secs: local.duration_secs,
            is_true_lossless: true,
            is_upscaled: false,
            quality_label: format!(
                "TRUE LOSSLESS {} • {}-bit / {:.1} kHz (Local Vault)",
                local.codec,
                local.bit_depth,
                local.sample_rate as f64 / 1000.0
            ),
        });
    }

    // Tier 2: Connected Lossless FLAC Provider Bridge (skipped in Data Saver / Medium modes)
    if bridge_cfg.stream_quality.allow_remote_lossless_bridge() {
        if let Some((url, codec, sr, bits, dur)) = try_lossless_bridge(bridge_cfg, title, artist).await {
            return Ok(YtResolvedStream {
                video_id: video_id.to_string(),
                stream_url: url,
                is_local_file: false,
                source_tier: "lossless_bridge".to_string(),
                source_codec: codec.clone(),
                source_bitrate_kbps: (sr * bits as u32 * 2) / 1000,
                source_sample_rate: sr,
                target_sample_rate: sr,
                target_bit_depth: bits,
                duration_secs: dur,
                is_true_lossless: true,
                is_upscaled: false,
                quality_label: format!(
                    "TRUE LOSSLESS {} • {}-bit / {:.1} kHz (Lossless Bridge)",
                    codec,
                    bits,
                    sr as f64 / 1000.0
                ),
            });
        }
    }

    // Tier 3: Live YouTube Music Stream matched to selected quality tier
    let (url, codec, abr, src_sr, dur) = extract_yt_audio_url(
        video_id,
        &bridge_cfg.cookies_browser,
        bridge_cfg.stream_quality,
    )
    .await?;

    Ok(build_tier3_resolution(
        video_id,
        url,
        codec,
        abr,
        src_sr,
        dur,
        bridge_cfg.stream_quality,
    ))
}

fn sanitize_filename(s: &str) -> String {
    let cleaned: String = s
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            _ => c,
        })
        .collect();
    cleaned.trim().chars().take(80).collect()
}

/// Downloads any YouTube Music track into a studio-tagged 24-bit `.flac` file with embedded artwork
/// and automatically indexes it into Harmonic's local SQLite Lossless Library.
pub async fn download_yt_track_as_flac(
    db: &LibraryDb,
    bridge_cfg: &LosslessBridgeConfig,
    video_id: &str,
    title: &str,
    artist: &str,
    album: &str,
    thumbnail_url: &str,
) -> Result<Track, String> {
    let ffmpeg = find_ffmpeg().ok_or_else(|| "ffmpeg not found in PATH".to_string())?;
    let resolved = resolve_yt_track_stream(db, bridge_cfg, video_id, title, artist).await?;

    let out_dir = PathBuf::from(&bridge_cfg.download_dir);
    std::fs::create_dir_all(&out_dir).map_err(|e| format!("Cannot create download dir: {e}"))?;

    let file_stem = format!("{} - {}", sanitize_filename(artist), sanitize_filename(title));
    let out_flac = out_dir.join(format!("{file_stem}.flac"));

    // Download square cover art if available
    let cover_tmp = std::env::temp_dir().join(format!("vx_cover_{video_id}.jpg"));
    let mut has_cover = false;
    if thumbnail_url.starts_with("http") {
        if let Ok(resp) = reqwest::get(thumbnail_url).await {
            if let Ok(bytes) = resp.bytes().await {
                if bytes.len() > 512 && std::fs::write(&cover_tmp, &bytes).is_ok() {
                    has_cover = true;
                }
            }
        }
    }

    let target_sr = match bridge_cfg.stream_quality {
        LosslessStreamQuality::Flac24_96 => 96000,
        _ => 48000,
    };

    let stream_url = resolved.stream_url.clone();
    let out_flac_clone = out_flac.clone();
    let cover_clone = cover_tmp.clone();
    let title_s = title.to_string();
    let artist_s = artist.to_string();
    let album_s = album.to_string();

    tokio::task::spawn_blocking(move || -> Result<(), String> {
        let mut cmd = Command::new(&ffmpeg);
        cmd.args(["-y", "-loglevel", "error"]);
        if stream_url.starts_with("http") {
            cmd.args([
                "-user_agent",
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36",
            ]);
            if !stream_url.contains(".m3u8") {
                cmd.args(["-reconnect", "1", "-reconnect_streamed", "1", "-reconnect_delay_max", "5"]);
            }
        }
        cmd.args(["-i", &stream_url]);
        if has_cover {
            cmd.args(["-i", cover_clone.to_str().unwrap_or("")]);
        }
        cmd.args([
            "-map",
            "0:a:0",
            "-af",
            &format!("aresample=resampler=soxr:precision=33:osr={target_sr}"),
            "-c:a",
            "flac",
            "-compression_level",
            "8",
            "-sample_fmt",
            "s32",
            "-bits_per_raw_sample",
            "24",
        ]);
        if has_cover {
            cmd.args([
                "-map",
                "1:v:0",
                "-c:v",
                "mjpeg",
                "-disposition:v",
                "attached_pic",
            ]);
        }
        cmd.args([
            "-metadata",
            &format!("title={title_s}"),
            "-metadata",
            &format!("artist={artist_s}"),
            "-metadata",
            &format!("album={album_s}"),
            "-metadata",
            "comment=Mastered to 24-bit FLAC by Harmonic Desktop",
            out_flac_clone.to_str().unwrap_or("output.flac"),
        ]);
        #[cfg(target_os = "windows")]
        cmd.creation_flags(CREATE_NO_WINDOW);

        let status = cmd
            .status()
            .map_err(|e| format!("Failed executing ffmpeg FLAC encoder: {e}"))?;
        if has_cover {
            let _ = std::fs::remove_file(&cover_clone);
        }
        if !status.success() {
            return Err("FFmpeg FLAC export failed".to_string());
        }
        Ok(())
    })
    .await
    .map_err(|e| format!("Download task error: {e}"))??;

    let _ = db.add_watched_folder(&bridge_cfg.download_dir);
    let track = scan_single_file(&out_flac, &db.artwork_dir)
        .ok_or_else(|| "Failed to index downloaded FLAC track".to_string())?;
    db.upsert_track(&track)?;
    Ok(track)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::audio::dsp::DspPipeline;
    use crate::audio::ffmpeg_decoder::FfmpegStreamDecoder;
    use crate::audio::fft::SpectrumAnalyzer;
    use crate::audio::types::{AudioSpec, DspConfig};
    use crate::ytmusic::innertube::{fetch_yt_watch_next, search_yt_music};

    #[tokio::test]
    async fn live_yt_music_search_and_soxr_flac_stream_pipeline() {
        let status = check_tool_status();
        assert!(status.ytdlp_ready, "yt-dlp binary must be available");
        assert!(status.ffmpeg_ready, "ffmpeg must be available");

        // 1. Live InnerTube YouTube Music Search
        let tracks = search_yt_music("Daft Punk Get Lucky", "songs")
            .await
            .expect("YT Music search failed");
        assert!(!tracks.is_empty(), "Expected live YT Music search results");
        let first = &tracks[0];
        assert!(first.video_id.len() >= 8);
        assert!(first.thumbnail_url.starts_with("http"));

        // 2. Live Watch-Next Endless Radio
        let radio = fetch_yt_watch_next(&first.video_id)
            .await
            .expect("Watch-next radio failed");
        assert!(!radio.is_empty(), "Expected related YT Music radio tracks");

        // 3. Live Stream Extraction + Real-Time FFmpeg SoXR 24/96 PCM Decode + 64-bit DSP + FFT
        let (url, codec, abr, sr, dur) =
            extract_yt_audio_url(&first.video_id, "", LosslessStreamQuality::Flac24_96)
                .await
                .expect("YT audio URL extraction failed");
        assert!(url.starts_with("http"));
        assert!(abr > 30);
        assert!(sr >= 44100);

        let spec = AudioSpec {
            codec: codec.clone(),
            sample_rate: 96000,
            bit_depth: 24,
            bitrate_kbps: abr,
            channels: 2,
            is_lossless: false,
            is_hires: false,
            output_mode_active: "WASAPI Shared".into(),
            output_sample_rate: 96000,
            dsp_active: true,
            source_tier: "yt_music_upsampled".into(),
            source_detail: format!("YT Music • {} {}k → PCM 24/96 (SoXR Upsampled)", codec, abr),
            is_upscaled: true,
        };

        let mut dec = FfmpegStreamDecoder::open(&url, 96000, dur, spec, 10.0)
            .expect("FfmpegStreamDecoder failed to open live YT Music stream");
        let cfg = DspConfig::default();
        let mut dsp = DspPipeline::new(96000.0, &cfg);
        let mut fft = SpectrumAnalyzer::new();

        for _ in 0..4096 {
            let (l, r) = dec.next_frame().expect("Expected live PCM frame from YT Music stream");
            let (dl, dr) = dsp.process_frame(l, r);
            assert!(dl.is_finite() && dr.is_finite());
            fft.push_frame(dl as f32, dr as f32);
        }

        let (bins, peak_l, peak_r, rms_l, rms_r, _) = fft.snapshot(96000);
        assert_eq!(bins.len(), 64);
        assert!(peak_l > 0.01 || peak_r > 0.01, "Expected real audible music signal from YT Music");
        assert!(rms_l > 0.005 || rms_r > 0.005, "Expected real RMS energy");
        assert!(bins.iter().any(|&v| v > 0.1), "Expected active FFT bands from live YT Music stream");
    }

    #[test]
    fn tier3_yt_music_never_claims_true_lossless_and_marks_upscaled() {
        let r_upsampled = build_tier3_resolution(
            "abc12345678",
            "https://example.com/audio.webm".into(),
            "OPUS".into(),
            138,
            48000,
            210.0,
            LosslessStreamQuality::Flac24_96,
        );
        assert!(!r_upsampled.is_true_lossless);
        assert!(r_upsampled.is_upscaled);
        assert_eq!(r_upsampled.source_tier, "yt_music_upsampled");
        assert!(!r_upsampled.quality_label.to_uppercase().contains("FLAC"));
        assert!(r_upsampled.quality_label.contains("Upsampled"));

        let r_native = build_tier3_resolution(
            "abc12345678",
            "https://example.com/audio.webm".into(),
            "OPUS".into(),
            138,
            48000,
            210.0,
            LosslessStreamQuality::DirectNative,
        );
        assert!(!r_native.is_true_lossless);
        assert!(!r_native.is_upscaled);
        assert!(!r_native.quality_label.to_uppercase().contains("FLAC"));
    }

    #[test]
    fn quality_tiers_map_to_expected_ytdlp_formats_and_rates() {
        assert!(LosslessStreamQuality::DataSaver.ytdlp_format().contains("abr<=70"));
        assert!(!LosslessStreamQuality::DataSaver.allow_remote_lossless_bridge());
        assert!(LosslessStreamQuality::Medium.ytdlp_format().contains("abr<=135"));
        assert!(!LosslessStreamQuality::Medium.allow_remote_lossless_bridge());
        assert!(LosslessStreamQuality::Flac24_48.allow_remote_lossless_bridge());
        assert!(LosslessStreamQuality::Flac24_96.allow_remote_lossless_bridge());

        let ds = build_tier3_resolution(
            "abc12345678",
            "https://example.com/low.webm".into(),
            "OPUS".into(),
            56,
            48000,
            200.0,
            LosslessStreamQuality::DataSaver,
        );
        assert!(!ds.is_true_lossless);
        assert!(!ds.is_upscaled);
        assert_eq!(ds.target_bit_depth, 16);
        assert!(ds.quality_label.contains("Data Saver"));

        let med = build_tier3_resolution(
            "abc12345678",
            "https://example.com/med.webm".into(),
            "OPUS".into(),
            128,
            48000,
            200.0,
            LosslessStreamQuality::Medium,
        );
        assert!(!med.is_true_lossless);
        assert!(!med.is_upscaled);
        assert_eq!(med.target_sample_rate, 48000);
        assert!(med.quality_label.contains("Medium"));
    }
}

