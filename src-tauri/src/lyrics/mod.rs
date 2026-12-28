pub mod align;
pub mod parser;
pub mod providers;

use crate::library::db::LibraryDb;
use crate::library::models::{LyricsBundle, LyricsResult};
use align::enrich_timings;
use parser::parse_auto;
use providers::{
    fetch_better_lyrics_ttml, fetch_embedded, fetch_local_sidecars, fetch_lrclib,
    fetch_lyricsplus_syllable, fetch_netease_optional, fetch_ytmusic_lyrics, RawLyricsCandidate,
};

pub fn make_track_key(artist: &str, title: &str, album: &str) -> String {
    format!(
        "{}::{}::{}",
        artist.trim().to_lowercase(),
        title.trim().to_lowercase(),
        album.trim().to_lowercase()
    )
}

pub fn sync_type_rank(sync_type: &str) -> u8 {
    match sync_type {
        "syllable" => 4,
        "word" => 3,
        "line" => 2,
        _ => 1,
    }
}

pub fn build_lyrics_result(
    id: &str,
    source: &str,
    raw: &str,
    duration_secs: f64,
    offset_ms: i64,
) -> LyricsResult {
    let (mut lines, synced, has_word_timing) = parse_auto(raw);
    if synced {
        enrich_timings(&mut lines, duration_secs);
    }
    let is_ttml = raw.contains("<tt") || (raw.contains("<p ") && raw.contains("begin="));
    let sync_type = if !synced || lines.is_empty() {
        "unsynced"
    } else if has_word_timing && (id.contains("ttml") || is_ttml) {
        "syllable"
    } else if has_word_timing {
        "word"
    } else {
        "line"
    };
    LyricsResult {
        id: id.to_string(),
        source: source.to_string(),
        synced: synced && !lines.is_empty(),
        has_word_timing,
        sync_type: sync_type.to_string(),
        lines,
        plain_text: raw.to_string(),
        offset_ms,
    }
}

/// Multi-source parallel Lyrics Resolver returning all ranked candidates + persisted selection & offset.
#[allow(clippy::too_many_arguments)]
pub async fn resolve_lyrics_bundle(
    db: &LibraryDb,
    track_path: &str,
    video_id: Option<&str>,
    title: &str,
    artist: &str,
    album: &str,
    duration_secs: f64,
    force_refresh: bool,
    include_optional_providers: bool,
) -> LyricsBundle {
    let track_key = make_track_key(artist, title, album);
    let offset_ms = db.get_lyrics_offset(&track_key);
    let saved_selection = db.get_lyrics_selected_source(&track_key);

    let mut raw_candidates: Vec<RawLyricsCandidate> = Vec::new();

    // 0. User-imported manual lyrics (highest priority if present)
    if let Some(manual_raw) = db.get_manual_lyrics(&track_key) {
        if !manual_raw.trim().is_empty() {
            raw_candidates.push(RawLyricsCandidate {
                id: "manual".into(),
                source: "Manual Import".into(),
                raw_text: manual_raw,
                priority: 110,
            });
        }
    }

    // 1. Local .ttml / .lrc sidecars & embedded tags
    raw_candidates.extend(fetch_local_sidecars(track_path));
    if let Some(emb) = fetch_embedded(track_path) {
        raw_candidates.push(emb);
    }

    // 2. Cached online sources (unless force_refresh)
    let bl_cache_key = format!("{track_key}::better-lyrics-ttml");
    let lrclib_cache_key = format!("{track_key}::lrclib-synced");
    let lrclib_plain_key = format!("{track_key}::lrclib-plain");
    let yt_cache_key = format!("{track_key}::ytmusic");
    let netease_cache_key = format!("{track_key}::netease");

    let mut need_better_lyrics = force_refresh;
    let mut need_lrclib = force_refresh;
    let mut need_yt = force_refresh;
    let mut need_netease = force_refresh && include_optional_providers;

    if !force_refresh {
        if let Some((src, _synced, raw)) = db.get_cached_lyrics(&bl_cache_key) {
            raw_candidates.push(RawLyricsCandidate {
                id: "better-lyrics-ttml".into(),
                source: format!("{src} (Cached)"),
                raw_text: raw,
                priority: 105,
            });
        } else {
            need_better_lyrics = true;
        }
        if let Some((src, _synced, raw)) = db.get_cached_lyrics(&lrclib_cache_key) {
            raw_candidates.push(RawLyricsCandidate {
                id: "lrclib-synced".into(),
                source: format!("{src} (Cached)"),
                raw_text: raw,
                priority: 85,
            });
        } else {
            need_lrclib = true;
        }
        if let Some((src, _synced, raw)) = db.get_cached_lyrics(&lrclib_plain_key) {
            raw_candidates.push(RawLyricsCandidate {
                id: "lrclib-plain".into(),
                source: format!("{src} (Cached)"),
                raw_text: raw,
                priority: 40,
            });
        }
        if let Some((src, _synced, raw)) = db.get_cached_lyrics(&yt_cache_key) {
            raw_candidates.push(RawLyricsCandidate {
                id: "ytmusic".into(),
                source: format!("{src} (Cached)"),
                raw_text: raw,
                priority: 60,
            });
        } else if video_id.is_some() {
            need_yt = true;
        }
        if include_optional_providers {
            if let Some((src, _synced, raw)) = db.get_cached_lyrics(&netease_cache_key) {
                raw_candidates.push(RawLyricsCandidate {
                    id: "netease".into(),
                    source: format!("{src} (Cached)"),
                    raw_text: raw,
                    priority: 75,
                });
            } else {
                need_netease = true;
            }
        }
    }

    // 3. Parallel online fetches for uncached providers (Better Lyrics TTML + LyricsPlus + LRCLIB + YT Music)
    let bl_fut = async {
        if need_better_lyrics {
            fetch_better_lyrics_ttml(artist, title, album, duration_secs).await
        } else {
            None
        }
    };
    let lyricsplus_fut = fetch_lyricsplus_syllable(artist, title, album, duration_secs, offset_ms);
    let lrclib_fut = async {
        if need_lrclib {
            fetch_lrclib(artist, title, album, duration_secs).await
        } else {
            Vec::new()
        }
    };
    let yt_fut = async {
        if need_yt {
            if let Some(vid) = video_id {
                fetch_ytmusic_lyrics(vid).await
            } else {
                None
            }
        } else {
            None
        }
    };
    let netease_fut = async {
        if need_netease {
            fetch_netease_optional(artist, title).await
        } else {
            None
        }
    };

    let (bl_res, lp_res, lrclib_res, yt_res, netease_res) =
        tokio::join!(bl_fut, lyricsplus_fut, lrclib_fut, yt_fut, netease_fut);

    if let Some(c) = bl_res {
        db.save_cached_lyrics(&bl_cache_key, &c.source, true, &c.raw_text);
        raw_candidates.push(c);
    }

    for c in lrclib_res {
        let key = format!("{track_key}::{}", c.id);
        let synced = c.id.contains("synced");
        db.save_cached_lyrics(&key, &c.source, synced, &c.raw_text);
        raw_candidates.push(c);
    }
    if let Some(c) = yt_res {
        db.save_cached_lyrics(&yt_cache_key, &c.source, false, &c.raw_text);
        raw_candidates.push(c);
    }
    if let Some(c) = netease_res {
        db.save_cached_lyrics(&netease_cache_key, &c.source, true, &c.raw_text);
        raw_candidates.push(c);
    }

    // Build all candidates, then rank strictly by Sync Priority:
    // Syllable (4) > Word (3) > Line (2) > Unsynced (1), with manual import first
    raw_candidates.sort_by(|a, b| b.priority.cmp(&a.priority));
    let mut seen = std::collections::HashSet::new();
    let mut candidates: Vec<LyricsResult> = Vec::new();
    if let Some(mut lp) = lp_res {
        if lp.synced && !lp.has_word_timing {
            enrich_timings(&mut lp.lines, duration_secs);
        }
        if !lp.lines.is_empty() && seen.insert(lp.id.clone()) {
            candidates.push(lp);
        }
    }
    for c in raw_candidates {
        if seen.insert(c.id.clone()) {
            let built = build_lyrics_result(&c.id, &c.source, &c.raw_text, duration_secs, offset_ms);
            if !built.lines.is_empty() {
                candidates.push(built);
            }
        }
    }

    candidates.sort_by(|a, b| {
        let a_manual = u8::from(a.id == "manual");
        let b_manual = u8::from(b.id == "manual");
        b_manual
            .cmp(&a_manual)
            .then_with(|| sync_type_rank(&b.sync_type).cmp(&sync_type_rank(&a.sync_type)))
    });

    // Pick saved selection if still available, else highest-priority (Syllable > Word > Line > Unsynced)
    let selected_id = saved_selection
        .filter(|sid| candidates.iter().any(|c| c.id == *sid))
        .or_else(|| candidates.first().map(|c| c.id.clone()))
        .unwrap_or_default();

    LyricsBundle {
        track_key,
        selected_id,
        offset_ms,
        candidates,
    }
}

/// Backward-compatible single-result lyrics resolver.
pub async fn resolve_lyrics(
    db: &LibraryDb,
    track_path: &str,
    title: &str,
    artist: &str,
    album: &str,
    duration_secs: f64,
) -> LyricsResult {
    let vid = track_path.strip_prefix("ytmusic://");
    let bundle = resolve_lyrics_bundle(
        db,
        track_path,
        vid,
        title,
        artist,
        album,
        duration_secs,
        false,
        false,
    )
    .await;

    bundle
        .candidates
        .iter()
        .find(|c| c.id == bundle.selected_id)
        .cloned()
        .unwrap_or(LyricsResult {
            id: String::new(),
            source: "None".to_string(),
            synced: false,
            has_word_timing: false,
            sync_type: "unsynced".to_string(),
            lines: Vec::new(),
            plain_text: String::new(),
            offset_ms: bundle.offset_ms,
        })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::lyrics::parser::{parse_lrc, parse_ttml};

    #[test]
    fn parses_standard_and_enhanced_lrc() {
        let sample = "[00:12.50]Hello <00:12.50>Harmonic <00:13.20>World\n[00:18.00][01:02.25]Chorus line";
        let lines = parse_lrc(sample);
        assert_eq!(lines.len(), 3);
        assert!((lines[0].time_secs - 12.5).abs() < 0.01);
        assert_eq!(lines[0].words.len(), 2);
        assert!((lines[1].time_secs - 18.0).abs() < 0.01);
        assert!((lines[2].time_secs - 62.25).abs() < 0.01);
        assert_eq!(lines[2].text, "Chorus line");
    }

    #[test]
    fn parses_duet_bg_and_translation_lrc() {
        let sample = "[00:10.00]v1: First singer\n[00:10.00]Penyanyi pertama\n[00:14.00]v2: (ooh yeah)";
        let lines = parse_lrc(sample);
        assert_eq!(lines.len(), 2);
        assert_eq!(lines[0].voice.as_deref(), Some("v1"));
        assert_eq!(lines[0].text, "First singer");
        assert_eq!(lines[0].translation.as_deref(), Some("Penyanyi pertama"));
        assert_eq!(lines[1].voice.as_deref(), Some("v2"));
        assert!(lines[1].is_bg);
    }

    #[test]
    fn parses_ttml_with_word_spans_and_duet() {
        let ttml = r#"
        <tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata">
          <body><div>
            <p begin="00:05.00" end="00:08.50" ttm:agent="v2">
              <span begin="00:05.00" end="00:06.20">Hello</span>
              <span begin="00:06.30" end="00:08.00">World</span>
              <span ttm:role="x-translation">Halo Dunia</span>
            </p>
          </div></body>
        </tt>"#;
        let lines = parse_ttml(ttml);
        assert_eq!(lines.len(), 1);
        assert_eq!(lines[0].voice.as_deref(), Some("v2"));
        assert_eq!(lines[0].words.len(), 2);
        assert!(!lines[0].words[0].estimated);
        assert_eq!(lines[0].translation.as_deref(), Some("Halo Dunia"));
    }

    #[test]
    fn estimates_syllable_weighted_word_timings() {
        let res = build_lyrics_result(
            "test",
            "Test",
            "[00:00.00]Hi extraordinary\n[00:04.00]End",
            10.0,
            0,
        );
        assert!(res.synced);
        assert!(!res.has_word_timing);
        assert_eq!(res.lines[0].words.len(), 2);
        assert!(res.lines[0].words[0].estimated);
        let d0 = res.lines[0].words[0].end_secs - res.lines[0].words[0].time_secs;
        let d1 = res.lines[0].words[1].end_secs - res.lines[0].words[1].time_secs;
        assert!(d1 > d0 * 2.0, "Longer multi-syllable word should get proportionally more time");
    }

    #[test]
    fn parses_spicy_lyrics_syllable_and_nested_bg_ttml() {
        let ttml = r#"
        <tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata">
          <body><div>
            <p begin="00:10.000" end="00:14.000" ttm:agent="v1">
              <span begin="00:10.000" end="00:10.250">To</span><span begin="00:10.250" end="00:10.500">ge</span><span begin="00:10.500" end="00:10.800">ther</span> <span begin="00:10.900" end="00:11.500">now</span>
              <span ttm:role="x-bg"><span begin="00:12.000" end="00:12.600">(oh</span> <span begin="00:12.600" end="00:13.400">yeah)</span></span>
            </p>
          </div></body>
        </tt>"#;
        let res = build_lyrics_result("manual", "Manual Import", ttml, 30.0, 0);
        assert_eq!(res.sync_type, "syllable");
        assert_eq!(res.lines.len(), 2);
        // Main line syllables joined without spurious spaces between "To", "ge", "ther"
        assert_eq!(res.lines[0].words.len(), 4);
        assert_eq!(res.lines[0].words[0].text, "To");
        assert_eq!(res.lines[0].words[1].text, "ge");
        assert_eq!(res.lines[0].words[2].text, "ther ");
        assert_eq!(res.lines[0].words[3].text, "now ");
        assert!(!res.lines[0].is_bg);
        // Nested background vocal extracted as synced bg line
        assert!(res.lines[1].is_bg);
        assert_eq!(res.lines[1].words.len(), 2);
        assert!((res.lines[1].time_secs - 12.0).abs() < 0.01);
    }
}
