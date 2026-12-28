use std::path::Path;
use lofty::file::TaggedFileExt;
use lofty::probe::Probe;
use lofty::tag::ItemKey;
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Debug, Clone)]
pub struct RawLyricsCandidate {
    pub id: String,
    pub source: String,
    pub raw_text: String,
    pub priority: u8,
}

#[derive(Debug, Deserialize)]
struct LrcLibResponse {
    #[serde(rename = "syncedLyrics")]
    synced_lyrics: Option<String>,
    #[serde(rename = "plainLyrics")]
    plain_lyrics: Option<String>,
    duration: Option<f64>,
}

/// Checks for local `.ttml` and `.lrc` sidecar files next to a local audio track.
pub fn fetch_local_sidecars(track_path: &str) -> Vec<RawLyricsCandidate> {
    let mut out = Vec::new();
    if track_path.is_empty()
        || track_path.starts_with("http")
        || track_path.starts_with("ytmusic://")
    {
        return out;
    }

    let base = Path::new(track_path);
    let ttml_path = base.with_extension("ttml");
    if ttml_path.exists() {
        if let Ok(content) = std::fs::read_to_string(&ttml_path) {
            if !content.trim().is_empty() {
                out.push(RawLyricsCandidate {
                    id: "local-ttml".into(),
                    source: "Local .ttml".into(),
                    raw_text: content,
                    priority: 100,
                });
            }
        }
    }

    let lrc_path = base.with_extension("lrc");
    if lrc_path.exists() {
        if let Ok(content) = std::fs::read_to_string(&lrc_path) {
            if !content.trim().is_empty() {
                out.push(RawLyricsCandidate {
                    id: "local-lrc".into(),
                    source: "Local .lrc".into(),
                    raw_text: content,
                    priority: 95,
                });
            }
        }
    }

    out
}

/// Reads embedded USLT/SYLT/LYRICS tag from a local audio file via `lofty`.
pub fn fetch_embedded(track_path: &str) -> Option<RawLyricsCandidate> {
    if track_path.is_empty()
        || track_path.starts_with("http")
        || track_path.starts_with("ytmusic://")
    {
        return None;
    }
    let tagged = Probe::open(track_path).ok()?.read().ok()?;
    let tag = tagged.primary_tag().or_else(|| tagged.first_tag())?;
    let lyr = tag.get_string(&ItemKey::Lyrics)?;
    if lyr.trim().is_empty() {
        return None;
    }
    Some(RawLyricsCandidate {
        id: "embedded".into(),
        source: "Embedded Tag".into(),
        raw_text: lyr.to_string(),
        priority: 90,
    })
}

fn clean_lyrics_title(raw: &str) -> String {
    let mut s = raw.to_string();
    // Strip bracketed/parenthesized noise like (Official Video), [HD], (Lyrics), (feat. X)
    for (open, close) in [('(', ')'), ('[', ']'), ('【', '】')] {
        while let Some(start) = s.find(open) {
            if let Some(rel_end) = s[start + open.len_utf8()..].find(close) {
                let end = start + open.len_utf8() + rel_end + close.len_utf8();
                s.replace_range(start..end, " ");
            } else {
                break;
            }
        }
    }
    if let Some(pipe) = s.find('|') {
        s.truncate(pipe);
    }
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn clean_lyrics_artist(raw: &str) -> String {
    let s = raw
        .trim()
        .trim_end_matches(" - Topic")
        .trim_end_matches("VEVO")
        .trim();
    // Take primary artist before "&", ",", "feat.", "ft."
    let cut = s
        .split(" feat.")
        .next()
        .unwrap_or(s)
        .split(" ft.")
        .next()
        .unwrap_or(s)
        .split(',')
        .next()
        .unwrap_or(s);
    cut.trim().to_string()
}

/// Fetches synced and/or plain lyrics from LRCLIB (free, no API key required).
pub async fn fetch_lrclib(
    artist: &str,
    title: &str,
    album: &str,
    duration_secs: f64,
) -> Vec<RawLyricsCandidate> {
    let mut out = Vec::new();
    let Ok(client) = reqwest::Client::builder()
        .user_agent("HarmonicDesktop/1.0 (https://harmonic.local)")
        .timeout(std::time::Duration::from_secs(7))
        .build()
    else {
        return out;
    };

    let clean_t = clean_lyrics_title(title);
    let clean_a = clean_lyrics_artist(artist);
    let q_title = if clean_t.is_empty() { title } else { &clean_t };
    let q_artist = if clean_a.is_empty() { artist } else { &clean_a };

    let url = format!(
        "https://lrclib.net/api/get?artist_name={}&track_name={}&album_name={}&duration={}",
        urlencoding::encode(q_artist),
        urlencoding::encode(q_title),
        urlencoding::encode(album),
        duration_secs.round() as i64
    );

    if let Ok(resp) = client.get(&url).send().await {
        if resp.status().is_success() {
            if let Ok(data) = resp.json::<LrcLibResponse>().await {
                if let Some(synced) = data.synced_lyrics.filter(|s| !s.trim().is_empty()) {
                    out.push(RawLyricsCandidate {
                        id: "lrclib-synced".into(),
                        source: "LRCLIB Synced".into(),
                        raw_text: synced,
                        priority: 85,
                    });
                }
                if let Some(plain) = data.plain_lyrics.filter(|s| !s.trim().is_empty()) {
                    out.push(RawLyricsCandidate {
                        id: "lrclib-plain".into(),
                        source: "LRCLIB Plain".into(),
                        raw_text: plain,
                        priority: 40,
                    });
                }
            }
        }
    }

    // Fallback search endpoint: pick the synced candidate whose duration matches the track closest!
    if !out.iter().any(|c| c.id == "lrclib-synced") {
        let queries = [
            format!("{q_artist} {q_title}"),
            q_title.to_string(),
        ];
        for q in queries {
            if q.trim().is_empty() {
                continue;
            }
            let search_url = format!(
                "https://lrclib.net/api/search?q={}",
                urlencoding::encode(&q)
            );
            if let Ok(resp) = client.get(&search_url).send().await {
                if resp.status().is_success() {
                    if let Ok(list) = resp.json::<Vec<LrcLibResponse>>().await {
                        let best = list
                            .into_iter()
                            .filter(|x| {
                                x.synced_lyrics
                                    .as_deref()
                                    .map(|s| !s.trim().is_empty())
                                    .unwrap_or(false)
                            })
                            .min_by(|a, b| {
                                let da = if duration_secs > 10.0 {
                                    (a.duration.unwrap_or(duration_secs) - duration_secs).abs()
                                } else {
                                    0.0
                                };
                                let db = if duration_secs > 10.0 {
                                    (b.duration.unwrap_or(duration_secs) - duration_secs).abs()
                                } else {
                                    0.0
                                };
                                da.partial_cmp(&db).unwrap_or(std::cmp::Ordering::Equal)
                            });
                        if let Some(best) = best {
                            if let Some(synced) = best.synced_lyrics {
                                out.push(RawLyricsCandidate {
                                    id: "lrclib-synced".into(),
                                    source: "LRCLIB Synced".into(),
                                    raw_text: synced,
                                    priority: 82,
                                });
                                break;
                            }
                        }
                    }
                }
            }
        }
    }

    out
}

/// Fetches official YouTube Music lyrics via InnerTube `/next` -> Lyrics tab `browseId` -> `/browse`.
pub async fn fetch_ytmusic_lyrics(video_id: &str) -> Option<RawLyricsCandidate> {
    if video_id.trim().len() < 8 {
        return None;
    }

    let client = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36")
        .timeout(std::time::Duration::from_secs(6))
        .build()
        .ok()?;

    let context = json!({
        "client": {
            "clientName": "WEB_REMIX",
            "clientVersion": "1.20260101.01.00",
            "hl": "en",
            "gl": "US"
        }
    });

    // Step 1: Discover Lyrics tab browseId from `/youtubei/v1/next`
    let next_body = json!({
        "context": context,
        "videoId": video_id
    });
    let next_resp: Value = client
        .post("https://music.youtube.com/youtubei/v1/next?prettyPrint=false")
        .header("Origin", "https://music.youtube.com")
        .json(&next_body)
        .send()
        .await
        .ok()?
        .json()
        .await
        .ok()?;

    let tabs = next_resp
        .pointer("/contents/singleColumnMusicWatchNextResultsRenderer/tabbedRenderer/watchNextTabbedResultsRenderer/tabs")
        .and_then(|t| t.as_array())?;

    let mut browse_id: Option<String> = None;
    for tab in tabs {
        if let Some(tr) = tab.get("tabRenderer") {
            let title = tr.get("title").and_then(|v| v.as_str()).unwrap_or("");
            if title.eq_ignore_ascii_case("lyrics") {
                browse_id = tr
                    .pointer("/endpoint/browseEndpoint/browseId")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string());
                break;
            }
        }
    }

    let browse_id = browse_id?;

    // Step 2: Fetch lyrics content via `/youtubei/v1/browse`
    let browse_body = json!({
        "context": context,
        "browseId": browse_id
    });
    let browse_resp: Value = client
        .post("https://music.youtube.com/youtubei/v1/browse?prettyPrint=false")
        .header("Origin", "https://music.youtube.com")
        .json(&browse_body)
        .send()
        .await
        .ok()?
        .json()
        .await
        .ok()?;

    let text = browse_resp
        .pointer("/contents/sectionListRenderer/contents/0/musicDescriptionShelfRenderer/description/runs")
        .and_then(|r| r.as_array())
        .map(|runs| {
            runs.iter()
                .filter_map(|x| x.get("text").and_then(|t| t.as_str()))
                .collect::<String>()
        })
        .unwrap_or_default();

    if text.trim().is_empty() {
        return None;
    }

    Some(RawLyricsCandidate {
        id: "ytmusic".into(),
        source: "YouTube Music".into(),
        raw_text: text,
        priority: 60,
    })
}

/// Optional NetEase Cloud Music lyrics provider (OFF by default unless user enables in Settings).
pub async fn fetch_netease_optional(artist: &str, title: &str) -> Option<RawLyricsCandidate> {
    let client = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")
        .timeout(std::time::Duration::from_secs(5))
        .build()
        .ok()?;

    let search_url = format!(
        "https://music.163.com/api/search/get/web?s={}&type=1&offset=0&total=true&limit=3",
        urlencoding::encode(&format!("{artist} {title}"))
    );
    let search_json: Value = client
        .get(&search_url)
        .header("Referer", "https://music.163.com/")
        .send()
        .await
        .ok()?
        .json()
        .await
        .ok()?;

    let song_id = search_json
        .pointer("/result/songs/0/id")
        .and_then(|v| v.as_i64())?;

    let lrc_url = format!(
        "https://music.163.com/api/song/lyric?id={song_id}&lv=1&kv=1&tv=-1"
    );
    let lrc_json: Value = client
        .get(&lrc_url)
        .header("Referer", "https://music.163.com/")
        .send()
        .await
        .ok()?
        .json()
        .await
        .ok()?;

    let lrc = lrc_json
        .pointer("/lrc/lyric")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim();
    if lrc.is_empty() {
        return None;
    }

    // Append translated lyrics if present so parser merges duplicate timestamps as translations!
    let tlyric = lrc_json
        .pointer("/tlyric/lyric")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim();
    let combined = if !tlyric.is_empty() {
        format!("{lrc}\n{tlyric}")
    } else {
        lrc.to_string()
    };

    Some(RawLyricsCandidate {
        id: "netease".into(),
        source: "NetEase Synced".into(),
        raw_text: combined,
        priority: 75,
    })
}

/// Fetches true Syllable-synced / Word-synced lyrics (Apple Music / Musixmatch TTML JSON)
/// from the public LyricsPlus / KPoe API, returning a pre-parsed `LyricsResult` with exact
/// syllable or word timestamps (`sync_type: "syllable" | "word" | "line"`).
pub async fn fetch_lyricsplus_syllable(
    artist: &str,
    title: &str,
    album: &str,
    duration_secs: f64,
    offset_ms: i64,
) -> Option<crate::library::models::LyricsResult> {
    use crate::library::models::{LyricLine, LyricWord, LyricsResult};

    let clean_t = clean_lyrics_title(title);
    let clean_a = clean_lyrics_artist(artist);
    let q_title = if clean_t.is_empty() { title } else { &clean_t };
    let q_artist = if clean_a.is_empty() { artist } else { &clean_a };

    let client = reqwest::Client::builder()
        .user_agent("HarmonicDesktop/1.0")
        .timeout(std::time::Duration::from_secs(5))
        .build()
        .ok()?;

    let mirrors = [
        "https://lyricsplus.binimum.org",
        "https://lyricsplus.atomix.one",
        "https://lyricsplus.prjktla.workers.dev",
        "https://lyricsplus-seven.vercel.app",
    ];

    let query = format!(
        "title={}&artist={}&album={}&duration={}&source=apple,lyricsplus,musixmatch",
        urlencoding::encode(q_title),
        urlencoding::encode(q_artist),
        urlencoding::encode(album),
        duration_secs.round() as i64
    );

    let mut body_opt: Option<Value> = None;
    for base in mirrors {
        let url = format!("{base}/v2/lyrics/get?{query}");
        if let Ok(resp) = client.get(&url).send().await {
            if resp.status().is_success() {
                if let Ok(v) = resp.json::<Value>().await {
                    if v.get("lyrics")
                        .and_then(|x| x.as_array())
                        .map(|a| !a.is_empty())
                        .unwrap_or(false)
                    {
                        body_opt = Some(v);
                        break;
                    }
                }
            }
        }
    }
    let body = body_opt?;
    let raw_type = body
        .get("type")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_lowercase();
    let arr = body.get("lyrics").and_then(|v| v.as_array())?;
    if arr.is_empty() {
        return None;
    }

    let mut lines = Vec::with_capacity(arr.len());
    let mut plain_parts = Vec::with_capacity(arr.len());
    let mut any_syllabus = false;

    for item in arr {
        let time_ms = item.get("time").and_then(|v| v.as_f64()).unwrap_or(0.0);
        let dur_ms = item.get("duration").and_then(|v| v.as_f64()).unwrap_or(0.0);
        let text = item
            .get("text")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        if text.is_empty() {
            continue;
        }
        plain_parts.push(text.clone());

        let voice = item
            .pointer("/element/singer")
            .and_then(|v| v.as_str())
            .map(|s| s.to_lowercase());
        let is_bg = item
            .pointer("/element/isBackground")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);

        let mut words = Vec::new();
        if let Some(syls) = item.get("syllabus").and_then(|v| v.as_array()) {
            for s in syls {
                let st = s.get("time").and_then(|v| v.as_f64()).unwrap_or(time_ms) / 1000.0;
                let sd = s.get("duration").and_then(|v| v.as_f64()).unwrap_or(150.0) / 1000.0;
                let stext = s.get("text").and_then(|v| v.as_str()).unwrap_or("");
                if !stext.is_empty() {
                    any_syllabus = true;
                    words.push(LyricWord {
                        time_secs: st,
                        end_secs: (st + sd).max(st + 0.06),
                        text: stext.to_string(),
                        estimated: false,
                    });
                }
            }
        }

        lines.push(LyricLine {
            time_secs: time_ms / 1000.0,
            end_secs: (time_ms + dur_ms) / 1000.0,
            text,
            words,
            voice,
            is_bg,
            translation: None,
        });
    }

    if lines.is_empty() {
        return None;
    }

    let sync_type = if raw_type == "syllable" && any_syllabus {
        "syllable"
    } else if raw_type == "word" && any_syllabus {
        "word"
    } else if any_syllabus {
        "syllable"
    } else {
        "line"
    };

    let source_label = match sync_type {
        "syllable" => "LyricsPlus Syllable",
        "word" => "LyricsPlus Word",
        _ => "LyricsPlus Line",
    };

    Some(LyricsResult {
        id: format!("lyricsplus-{sync_type}"),
        source: source_label.to_string(),
        synced: true,
        has_word_timing: any_syllabus,
        sync_type: sync_type.to_string(),
        lines,
        plain_text: plain_parts.join("\n"),
        offset_ms,
    })
}

/// Fetches Apple Music-grade Syllable/Word TTML lyrics from Better Lyrics (`lyrics-api.boidu.dev/getLyrics`).
/// Ideal for YouTube Music tracks where rich TTML syllable timing + nested `x-bg` vocals are available.
pub async fn fetch_better_lyrics_ttml(
    artist: &str,
    title: &str,
    album: &str,
    duration_secs: f64,
) -> Option<RawLyricsCandidate> {
    let clean_t = clean_lyrics_title(title);
    let clean_a = clean_lyrics_artist(artist);
    let q_title = if clean_t.is_empty() { title } else { &clean_t };
    let q_artist = if clean_a.is_empty() { artist } else { &clean_a };
    if q_title.trim().is_empty() {
        return None;
    }

    let client = reqwest::Client::builder()
        .user_agent("HarmonicDesktop/1.0")
        .timeout(std::time::Duration::from_secs(5))
        .build()
        .ok()?;

    let mut params = format!(
        "s={}&a={}",
        urlencoding::encode(q_title),
        urlencoding::encode(q_artist)
    );
    if !album.trim().is_empty() {
        params.push_str(&format!("&al={}", urlencoding::encode(album.trim())));
    }
    if duration_secs > 5.0 {
        params.push_str(&format!("&d={}", duration_secs.round() as i64));
    }

    let mirrors = [
        "https://lyrics-api.boidu.dev",
        "https://lyrics-api.binimum.org",
    ];

    for base in mirrors {
        let url = format!("{base}/getLyrics?{params}");
        if let Ok(resp) = client.get(&url).send().await {
            if resp.status().is_success() {
                if let Ok(body) = resp.json::<Value>().await {
                    if let Some(ttml) = body
                        .get("ttml")
                        .or_else(|| body.pointer("/data/lyrics"))
                        .or_else(|| body.get("lyrics"))
                        .and_then(|v| v.as_str())
                        .map(|s| s.trim().to_string())
                        .filter(|s| !s.is_empty())
                    {
                        return Some(RawLyricsCandidate {
                            id: "better-lyrics-ttml".into(),
                            source: "Better Lyrics TTML".into(),
                            raw_text: ttml,
                            priority: 105,
                        });
                    }
                }
            }
        }
    }
    None
}
