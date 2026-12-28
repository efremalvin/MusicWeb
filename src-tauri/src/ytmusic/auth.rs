use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::library::db::LibraryDb;
use crate::library::models::Track;
use crate::secrets::{self, KEY_YTM_COOKIE_HEADER, KEY_YTM_SAPISID};
use crate::ytmusic::innertube::{extract_tracks_from_browse_json, INNERTUBE_UA};

const YTM_SESSION_KEY: &str = "ytm_session_v1";
const YTM_ORIGIN: &str = "https://music.youtube.com";

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct YtmSessionStored {
    #[serde(default, skip_serializing)]
    pub cookie_header: String,
    #[serde(default, skip_serializing)]
    pub sapisid: String,
    #[serde(default)]
    pub account_name: String,
    #[serde(default)]
    pub connected_at: i64,
    #[serde(default)]
    pub last_sync_at: i64,
    #[serde(default)]
    pub synced_history: usize,
    #[serde(default)]
    pub synced_likes: usize,
    #[serde(default)]
    pub synced_playlists: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct YtmAuthStatus {
    pub connected: bool,
    pub account_name: String,
    pub connected_at: i64,
    pub last_sync_at: i64,
    pub synced_history: usize,
    pub synced_likes: usize,
    pub synced_playlists: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct YtmSyncSummary {
    pub history_synced: usize,
    pub likes_synced: usize,
    pub playlists_synced: usize,
    pub playlist_tracks_synced: usize,
}

pub fn load_session(db: &LibraryDb) -> YtmSessionStored {
    let mut s = db
        .get_setting(YTM_SESSION_KEY)
        .and_then(|j| serde_json::from_str::<YtmSessionStored>(&j).ok())
        .unwrap_or_default();
    if let Some(ch) = secrets::get(KEY_YTM_COOKIE_HEADER) {
        s.cookie_header = ch;
    }
    if let Some(sap) = secrets::get(KEY_YTM_SAPISID) {
        s.sapisid = sap;
    }
    s
}

pub fn save_session(db: &LibraryDb, session: &YtmSessionStored) -> Result<(), String> {
    secrets::set(KEY_YTM_COOKIE_HEADER, &session.cookie_header)?;
    secrets::set(KEY_YTM_SAPISID, &session.sapisid)?;
    let json = serde_json::to_string(session).map_err(|e| format!("Serialize error: {e}"))?;
    db.set_setting(YTM_SESSION_KEY, &json)
}

pub fn get_status(db: &LibraryDb) -> YtmAuthStatus {
    let s = load_session(db);
    YtmAuthStatus {
        connected: !s.cookie_header.is_empty() && !s.sapisid.is_empty(),
        account_name: s.account_name,
        connected_at: s.connected_at,
        last_sync_at: s.last_sync_at,
        synced_history: s.synced_history,
        synced_likes: s.synced_likes,
        synced_playlists: s.synced_playlists,
    }
}

pub fn disconnect(db: &LibraryDb) -> Result<(), String> {
    let _ = secrets::delete(KEY_YTM_COOKIE_HEADER);
    let _ = secrets::delete(KEY_YTM_SAPISID);
    save_session(db, &YtmSessionStored::default())
}

/// Pure-Rust RFC 3174 SHA-1 implementation for YouTube Music `SAPISIDHASH` authorization headers.
pub fn sha1_hex(input: &[u8]) -> String {
    let mut h0: u32 = 0x67452301;
    let mut h1: u32 = 0xEFCDAB89;
    let mut h2: u32 = 0x98BADCFE;
    let mut h3: u32 = 0x10325476;
    let mut h4: u32 = 0xC3D2E1F0;

    let bit_len = (input.len() as u64) * 8;
    let mut msg = input.to_vec();
    msg.push(0x80);
    while (msg.len() % 64) != 56 {
        msg.push(0);
    }
    msg.extend_from_slice(&bit_len.to_be_bytes());

    for chunk in msg.chunks_exact(64) {
        let mut w = [0u32; 80];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([
                chunk[i * 4],
                chunk[i * 4 + 1],
                chunk[i * 4 + 2],
                chunk[i * 4 + 3],
            ]);
        }
        for i in 16..80 {
            w[i] = (w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]).rotate_left(1);
        }

        let (mut a, mut b, mut c, mut d, mut e) = (h0, h1, h2, h3, h4);
        for (i, &wi) in w.iter().enumerate() {
            let (f, k) = match i {
                0..=19 => ((b & c) | ((!b) & d), 0x5A827999u32),
                20..=39 => (b ^ c ^ d, 0x6ED9EBA1u32),
                40..=59 => ((b & c) | (b & d) | (c & d), 0x8F1BBCDCu32),
                _ => (b ^ c ^ d, 0xCA62C1D6u32),
            };
            let temp = a
                .rotate_left(5)
                .wrapping_add(f)
                .wrapping_add(e)
                .wrapping_add(k)
                .wrapping_add(wi);
            e = d;
            d = c;
            c = b.rotate_left(30);
            b = a;
            a = temp;
        }

        h0 = h0.wrapping_add(a);
        h1 = h1.wrapping_add(b);
        h2 = h2.wrapping_add(c);
        h3 = h3.wrapping_add(d);
        h4 = h4.wrapping_add(e);
    }

    format!("{h0:08x}{h1:08x}{h2:08x}{h3:08x}{h4:08x}")
}

pub fn build_sapisidhash(sapisid: &str) -> String {
    let ts = Utc::now().timestamp();
    let hash = sha1_hex(format!("{ts} {sapisid} {YTM_ORIGIN}").as_bytes());
    format!("SAPISIDHASH {ts}_{hash}")
}

/// Returns `(Cookie, Authorization)` headers if the user has signed into YouTube Music.
pub fn get_auth_headers(db: &LibraryDb) -> Option<(String, String)> {
    let s = load_session(db);
    if s.cookie_header.is_empty() || s.sapisid.is_empty() {
        return None;
    }
    Some((s.cookie_header, build_sapisidhash(&s.sapisid)))
}

async fn authed_browse(
    client: &reqwest::Client,
    cookie: &str,
    auth: &str,
    browse_id: &str,
) -> Result<Value, String> {
    let payload = json!({
        "context": {
            "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": "1.20260101.01.00",
                "hl": "en",
                "gl": "US"
            }
        },
        "browseId": browse_id
    });

    let resp = client
        .post("https://music.youtube.com/youtubei/v1/browse?prettyPrint=false")
        .header("Origin", YTM_ORIGIN)
        .header("X-Origin", YTM_ORIGIN)
        .header("Referer", "https://music.youtube.com/")
        .header("Cookie", cookie)
        .header("Authorization", auth)
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("YT Music browse request failed: {e}"))?;

    resp.json::<Value>()
        .await
        .map_err(|e| format!("YT Music browse JSON error: {e}"))
}

fn upsert_yt_track_row(
    db: &LibraryDb,
    video_id: &str,
    title: &str,
    artist: &str,
    album: &str,
    duration_secs: f64,
    thumb: &str,
    is_favorite: bool,
) -> Result<String, String> {
    let id = format!("yt:{video_id}");
    let track = Track {
        id: id.clone(),
        path: format!("ytmusic://{video_id}"),
        title: title.to_string(),
        artist: artist.to_string(),
        album: album.to_string(),
        album_artist: artist.to_string(),
        genre: "YouTube Music".to_string(),
        year: None,
        track_number: None,
        disc_number: None,
        duration_secs,
        codec: "OPUS".to_string(),
        sample_rate: 48000,
        bit_depth: 16,
        bitrate_kbps: 138,
        channels: 2,
        is_lossless: false,
        is_hires: false,
        artwork_path: if thumb.is_empty() {
            None
        } else {
            Some(thumb.to_string())
        },
        replay_gain_track: None,
        replay_gain_album: None,
        is_favorite,
        play_count: 0,
        added_at: Utc::now().timestamp(),
        last_played_at: None,
    };
    db.upsert_track(&track)?;
    Ok(id)
}

fn extract_playlist_browse_ids(val: &Value, out: &mut Vec<(String, String)>) {
    match val {
        Value::Object(map) => {
            if let Some(two_row) = map.get("musicTwoRowItemRenderer") {
                let bid = two_row
                    .pointer("/navigationEndpoint/browseEndpoint/browseId")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                if bid.starts_with("VL") && bid != "VLLM" && bid != "VLSE" {
                    let title = two_row
                        .pointer("/title/runs")
                        .and_then(|r| r.as_array())
                        .map(|arr| {
                            arr.iter()
                                .filter_map(|x| x.get("text").and_then(|t| t.as_str()))
                                .collect::<String>()
                        })
                        .unwrap_or_else(|| "YT Music Playlist".to_string());
                    if !out.iter().any(|(id, _)| id == bid) {
                        out.push((bid.to_string(), title));
                    }
                }
            }
            for v in map.values() {
                extract_playlist_browse_ids(v, out);
            }
        }
        Value::Array(arr) => {
            for v in arr {
                extract_playlist_browse_ids(v, out);
            }
        }
        _ => {}
    }
}

/// Syncs YouTube Music Listening History, Liked Songs, and User Playlists using the signed-in session.
pub async fn sync_ytm_account(db: &LibraryDb) -> Result<YtmSyncSummary, String> {
    let (cookie, auth) = get_auth_headers(db)
        .ok_or_else(|| "Not signed into YouTube Music. Click 'Login YouTube Music' first.".to_string())?;

    let client = reqwest::Client::builder()
        .user_agent(INNERTUBE_UA)
        .timeout(std::time::Duration::from_secs(8))
        .build()
        .map_err(|e| format!("HTTP error: {e}"))?;

    let mut history_synced = 0usize;
    let mut likes_synced = 0usize;
    let mut playlists_synced = 0usize;
    let mut playlist_tracks_synced = 0usize;

    let existing_playlists = db.list_playlists().unwrap_or_default();

    // Fetch History, Liked Songs, and Playlists in parallel for snappy 2-4s sync!
    let (hist_res, likes_res, pls_res) = tokio::join!(
        authed_browse(&client, &cookie, &auth, "FEmusic_history"),
        authed_browse(&client, &cookie, &auth, "VLLM"),
        authed_browse(&client, &cookie, &auth, "FEmusic_liked_playlists"),
    );

    // 1. Listening History (`FEmusic_history`)
    if let Ok(hist_json) = hist_res {
        let hist_tracks = extract_tracks_from_browse_json(&hist_json);
        if !hist_tracks.is_empty() {
            let pl_name = "YT • Listening History";
            let pl_id = if let Some(p) = existing_playlists.iter().find(|p| p.name == pl_name) {
                p.id.clone()
            } else {
                db.create_playlist(pl_name, "Synced from your YouTube Music listening history")
                    .map(|p| p.id)
                    .unwrap_or_default()
            };
            if !pl_id.is_empty() {
                for t in hist_tracks.into_iter().take(50) {
                    if let Ok(tid) = upsert_yt_track_row(
                        db,
                        &t.video_id,
                        &t.title,
                        &t.artist,
                        &t.album,
                        t.duration_secs,
                        &t.thumbnail_url,
                        false,
                    ) {
                        let _ = db.add_track_to_playlist(&pl_id, &tid);
                        history_synced += 1;
                    }
                }
            }
        }
    }

    // 2. Liked Songs (`VLLM` / `FEmusic_liked_videos`)
    let likes_tracks = match likes_res {
        Ok(j) => {
            let mut list = extract_tracks_from_browse_json(&j);
            if list.is_empty() {
                if let Ok(j2) = authed_browse(&client, &cookie, &auth, "FEmusic_liked_videos").await {
                    list = extract_tracks_from_browse_json(&j2);
                }
            }
            list
        }
        Err(_) => Vec::new(),
    };

    for t in likes_tracks.into_iter().take(100) {
        if upsert_yt_track_row(
            db,
            &t.video_id,
            &t.title,
            &t.artist,
            &t.album,
            t.duration_secs,
            &t.thumbnail_url,
            true,
        )
        .is_ok()
        {
            likes_synced += 1;
        }
    }

    // 3. User Playlists (`FEmusic_liked_playlists`)
    if let Ok(pls_json) = pls_res {
        let mut found_pls = Vec::new();
        extract_playlist_browse_ids(&pls_json, &mut found_pls);
        for (bid, title) in found_pls.into_iter().take(8) {
            let pl_name = format!("YT • {title}");
            let pl_id = if let Some(p) = existing_playlists.iter().find(|p| p.name == pl_name) {
                p.id.clone()
            } else {
                match db.create_playlist(&pl_name, "Synced from YouTube Music") {
                    Ok(p) => p.id,
                    Err(_) => continue,
                }
            };
            if let Ok(pl_body) = authed_browse(&client, &cookie, &auth, &bid).await {
                let tracks = extract_tracks_from_browse_json(&pl_body);
                for t in tracks.into_iter().take(50) {
                    if let Ok(tid) = upsert_yt_track_row(
                        db,
                        &t.video_id,
                        &t.title,
                        &t.artist,
                        &title,
                        t.duration_secs,
                        &t.thumbnail_url,
                        false,
                    ) {
                        let _ = db.add_track_to_playlist(&pl_id, &tid);
                        playlist_tracks_synced += 1;
                    }
                }
            }
            playlists_synced += 1;
        }
    }

    let mut s = load_session(db);
    s.last_sync_at = Utc::now().timestamp();
    s.synced_history = history_synced;
    s.synced_likes = likes_synced;
    s.synced_playlists = playlists_synced;
    save_session(db, &s)?;

    Ok(YtmSyncSummary {
        history_synced,
        likes_synced,
        playlists_synced,
        playlist_tracks_synced,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sha1_matches_nist_vector() {
        assert_eq!(
            sha1_hex(b"abc"),
            "a9993e364706816aba3e25717850c26c9cd0d89d"
        );
        assert_eq!(
            sha1_hex(b""),
            "da39a3ee5e6b4b0d3255bfef95601890afd80709"
        );
    }
}
