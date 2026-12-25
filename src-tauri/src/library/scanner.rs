use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use std::path::Path;
use chrono::Utc;
use lofty::file::{AudioFile, TaggedFileExt};
use lofty::picture::MimeType;
use lofty::probe::Probe;
use lofty::tag::{Accessor, ItemKey};
use uuid::Uuid;
use walkdir::WalkDir;

use crate::library::db::LibraryDb;
use crate::library::models::Track;

const SUPPORTED_EXTS: &[&str] = &[
    "flac", "wav", "alac", "aiff", "aif", "mp3", "m4a", "aac", "ogg", "opus", "wv",
];

pub fn is_supported_audio(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|ext| SUPPORTED_EXTS.contains(&ext.to_lowercase().as_str()))
        .unwrap_or(false)
}

fn parse_rg_db(raw: &str) -> Option<f64> {
    raw.trim()
        .trim_end_matches("dB")
        .trim_end_matches("db")
        .trim()
        .parse::<f64>()
        .ok()
}

fn save_artwork_if_needed(artwork_dir: &Path, key: &str, data: &[u8], mime: Option<&MimeType>) -> Option<String> {
    let ext = match mime {
        Some(MimeType::Png) => "png",
        Some(MimeType::Gif) => "gif",
        Some(MimeType::Unknown(ref s)) if s.contains("webp") => "webp",
        _ => "jpg",
    };
    let mut hasher = DefaultHasher::new();
    key.hash(&mut hasher);
    let hash = hasher.finish();
    let filename = format!("{hash:016x}.{ext}");
    let out_path = artwork_dir.join(filename);
    if !out_path.exists() {
        if std::fs::write(&out_path, data).is_err() {
            return None;
        }
    }
    Some(out_path.to_string_lossy().to_string())
}

fn find_folder_artwork(audio_path: &Path) -> Option<String> {
    let parent = audio_path.parent()?;
    for name in [
        "cover.jpg",
        "cover.png",
        "folder.jpg",
        "folder.png",
        "front.jpg",
        "front.png",
        "album.jpg",
        "artwork.jpg",
    ] {
        let candidate = parent.join(name);
        if candidate.exists() {
            return Some(candidate.to_string_lossy().to_string());
        }
    }
    None
}

pub fn scan_single_file(path: &Path, artwork_dir: &Path) -> Option<Track> {
    if !path.is_file() || !is_supported_audio(path) {
        return None;
    }

    let path_str = path.to_string_lossy().to_string();
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("AUDIO")
        .to_uppercase();

    let fallback_title = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Unknown Track")
        .to_string();

    let mut title = fallback_title;
    let mut artist = "Unknown Artist".to_string();
    let mut album = "Unknown Album".to_string();
    let mut album_artist = String::new();
    let mut genre = "Unknown".to_string();
    let mut year: Option<i32> = None;
    let mut track_number: Option<i32> = None;
    let mut disc_number: Option<i32> = None;
    let mut duration_secs = 0.0;
    let mut sample_rate = 44100u32;
    let mut bit_depth = 16u16;
    let mut bitrate_kbps = 0u32;
    let mut channels = 2u16;
    let mut artwork_path: Option<String> = None;
    let mut replay_gain_track: Option<f64> = None;
    let mut replay_gain_album: Option<f64> = None;

    if let Ok(tagged) = Probe::open(path).and_then(|p| p.read()) {
        let props = tagged.properties();
        duration_secs = props.duration().as_secs_f64();
        sample_rate = props.sample_rate().unwrap_or(44100);
        bit_depth = props.bit_depth().unwrap_or(16) as u16;
        bitrate_kbps = props.audio_bitrate().unwrap_or(0);
        channels = props.channels().unwrap_or(2) as u16;

        if let Some(tag) = tagged.primary_tag().or_else(|| tagged.first_tag()) {
            if let Some(t) = tag.title() {
                if !t.trim().is_empty() {
                    title = t.to_string();
                }
            }
            if let Some(a) = tag.artist() {
                if !a.trim().is_empty() {
                    artist = a.to_string();
                }
            }
            if let Some(al) = tag.album() {
                if !al.trim().is_empty() {
                    album = al.to_string();
                }
            }
            if let Some(aa) = tag.get_string(&ItemKey::AlbumArtist) {
                album_artist = aa.to_string();
            }
            if let Some(g) = tag.genre() {
                if !g.trim().is_empty() {
                    genre = g.to_string();
                }
            }
            year = tag.year().map(|y| y as i32);
            track_number = tag.track().map(|n| n as i32);
            disc_number = tag.disk().map(|n| n as i32);

            if let Some(rg_t) = tag.get_string(&ItemKey::ReplayGainTrackGain) {
                replay_gain_track = parse_rg_db(rg_t);
            }
            if let Some(rg_a) = tag.get_string(&ItemKey::ReplayGainAlbumGain) {
                replay_gain_album = parse_rg_db(rg_a);
            }

            if let Some(pic) = tag.pictures().first() {
                let art_key = format!("{}::{}", artist, album);
                artwork_path = save_artwork_if_needed(artwork_dir, &art_key, pic.data(), pic.mime_type());
            }
        }
    }

    if album_artist.is_empty() {
        album_artist = artist.clone();
    }
    if artwork_path.is_none() {
        artwork_path = find_folder_artwork(path);
    }

    let codec = match ext.as_str() {
        "AIF" | "AIFF" => "AIFF".to_string(),
        "M4A" => {
            if bitrate_kbps > 550 {
                "ALAC".to_string()
            } else {
                "AAC".to_string()
            }
        }
        other => other.to_string(),
    };

    let is_lossless = matches!(codec.as_str(), "FLAC" | "WAV" | "ALAC" | "AIFF" | "WV");
    let is_hires = is_lossless && (sample_rate > 48000 || bit_depth >= 24);
    if bitrate_kbps == 0 && duration_secs > 0.1 {
        if let Ok(meta) = std::fs::metadata(path) {
            bitrate_kbps = ((meta.len() as f64 * 8.0) / duration_secs / 1000.0) as u32;
        }
    }

    Some(Track {
        id: Uuid::new_v4().to_string(),
        path: path_str,
        title,
        artist,
        album,
        album_artist,
        genre,
        year,
        track_number,
        disc_number,
        duration_secs,
        codec,
        sample_rate,
        bit_depth,
        bitrate_kbps,
        channels,
        is_lossless,
        is_hires,
        artwork_path,
        replay_gain_track,
        replay_gain_album,
        is_favorite: false,
        play_count: 0,
        added_at: Utc::now().timestamp(),
        last_played_at: None,
    })
}

pub fn scan_folder_into_db(folder: &Path, db: &LibraryDb) -> Result<usize, String> {
    if !folder.exists() {
        return Err(format!("Folder does not exist: {}", folder.display()));
    }
    let mut count = 0usize;
    for entry in WalkDir::new(folder).follow_links(true).into_iter().flatten() {
        if entry.file_type().is_file() && is_supported_audio(entry.path()) {
            if let Some(track) = scan_single_file(entry.path(), &db.artwork_dir) {
                if db.upsert_track(&track).is_ok() {
                    count += 1;
                }
            }
        }
    }
    Ok(count)
}
