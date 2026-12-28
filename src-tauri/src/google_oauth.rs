use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use chrono::Utc;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

use crate::library::db::LibraryDb;
use crate::library::models::Track;
use crate::secrets::{
    self, KEY_GOOGLE_ACCESS_TOKEN, KEY_GOOGLE_CLIENT_SECRET, KEY_GOOGLE_REFRESH_TOKEN,
};

const OAUTH_STORAGE_KEY: &str = "google_oauth_state_v1";

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct GoogleOAuthStored {
    #[serde(default)]
    pub client_id: String,
    #[serde(default, skip_serializing)]
    pub client_secret: String,
    #[serde(default, skip_serializing)]
    pub access_token: String,
    #[serde(default, skip_serializing)]
    pub refresh_token: String,
    #[serde(default)]
    pub expires_at: i64,
    #[serde(default)]
    pub email: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub picture: String,
    #[serde(default)]
    pub last_sync_at: i64,
    #[serde(default)]
    pub synced_playlists: usize,
    #[serde(default)]
    pub synced_likes: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GoogleOAuthStatus {
    pub connected: bool,
    pub client_id: String,
    pub has_client_secret: bool,
    pub email: String,
    pub name: String,
    pub picture: String,
    pub last_sync_at: i64,
    pub synced_playlists: usize,
    pub synced_likes: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GoogleSyncSummary {
    pub playlists_synced: usize,
    pub tracks_synced: usize,
    pub likes_synced: usize,
}

pub fn load_stored(db: &LibraryDb) -> GoogleOAuthStored {
    let mut s = db
        .get_setting(OAUTH_STORAGE_KEY)
        .and_then(|j| serde_json::from_str::<GoogleOAuthStored>(&j).ok())
        .unwrap_or_default();
    if let Some(cs) = secrets::get(KEY_GOOGLE_CLIENT_SECRET) {
        s.client_secret = cs;
    }
    if let Some(at) = secrets::get(KEY_GOOGLE_ACCESS_TOKEN) {
        s.access_token = at;
    }
    if let Some(rt) = secrets::get(KEY_GOOGLE_REFRESH_TOKEN) {
        s.refresh_token = rt;
    }
    s
}

pub fn save_stored(db: &LibraryDb, data: &GoogleOAuthStored) -> Result<(), String> {
    if !data.client_secret.is_empty() {
        secrets::set(KEY_GOOGLE_CLIENT_SECRET, &data.client_secret)?;
    }
    secrets::set(KEY_GOOGLE_ACCESS_TOKEN, &data.access_token)?;
    secrets::set(KEY_GOOGLE_REFRESH_TOKEN, &data.refresh_token)?;
    let json = serde_json::to_string(data).map_err(|e| format!("Serialize error: {e}"))?;
    db.set_setting(OAUTH_STORAGE_KEY, &json)
}

pub fn get_status(db: &LibraryDb) -> GoogleOAuthStatus {
    let s = load_stored(db);
    GoogleOAuthStatus {
        connected: !s.access_token.is_empty() || !s.refresh_token.is_empty(),
        client_id: s.client_id,
        has_client_secret: !s.client_secret.is_empty(),
        email: s.email,
        name: s.name,
        picture: s.picture,
        last_sync_at: s.last_sync_at,
        synced_playlists: s.synced_playlists,
        synced_likes: s.synced_likes,
    }
}

pub fn disconnect(db: &LibraryDb) -> Result<(), String> {
    let mut s = load_stored(db);
    s.access_token.clear();
    s.refresh_token.clear();
    s.expires_at = 0;
    s.email.clear();
    s.name.clear();
    s.picture.clear();
    let _ = secrets::delete(KEY_GOOGLE_ACCESS_TOKEN);
    let _ = secrets::delete(KEY_GOOGLE_REFRESH_TOKEN);
    save_stored(db, &s)
}

pub fn clear_client_secret(db: &LibraryDb) -> Result<GoogleOAuthStatus, String> {
    secrets::delete(KEY_GOOGLE_CLIENT_SECRET)?;
    Ok(get_status(db))
}

fn generate_pkce_pair() -> (String, String) {
    let mut bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut bytes);
    let verifier = URL_SAFE_NO_PAD.encode(bytes);
    let mut hasher = Sha256::new();
    hasher.update(verifier.as_bytes());
    let challenge = URL_SAFE_NO_PAD.encode(hasher.finalize());
    (verifier, challenge)
}

fn open_in_browser(url: &str) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        std::process::Command::new("cmd")
            .args(["/C", "start", "", url])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("Failed opening browser: {e}"))?;
    }
    #[cfg(not(target_os = "windows"))]
    {
        std::process::Command::new("xdg-open")
            .arg(url)
            .spawn()
            .map_err(|e| format!("Failed opening browser: {e}"))?;
    }
    Ok(())
}

/// Runs the official Google OAuth 2.0 Desktop Loopback flow (`http://127.0.0.1:<port>/callback`).
pub async fn connect_google_oauth(
    db: &LibraryDb,
    client_id: &str,
    client_secret: &str,
) -> Result<GoogleOAuthStatus, String> {
    let cid = client_id.trim().to_string();
    let incoming_secret = client_secret.trim().to_string();
    let csec = if !incoming_secret.is_empty() {
        incoming_secret
    } else {
        secrets::get(KEY_GOOGLE_CLIENT_SECRET).unwrap_or_default()
    };
    if cid.is_empty() {
        return Err("Google OAuth Client ID is required.".to_string());
    }

    let (code_verifier, code_challenge) = generate_pkce_pair();

    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| format!("Failed binding local OAuth callback port: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("Local addr error: {e}"))?
        .port();
    let redirect_uri = format!("http://127.0.0.1:{port}/oauth/callback");

    let scope = "https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email";
    let auth_url = format!(
        "https://accounts.google.com/o/oauth2/v2/auth?client_id={}&redirect_uri={}&response_type=code&scope={}&access_type=offline&prompt=consent&code_challenge={}&code_challenge_method=S256",
        urlencoding::encode(&cid),
        urlencoding::encode(&redirect_uri),
        urlencoding::encode(scope),
        urlencoding::encode(&code_challenge),
    );

    open_in_browser(&auth_url)?;

    // Wait up to 180 seconds for the user to complete Google Sign-In in their browser
    let code = tokio::time::timeout(std::time::Duration::from_secs(180), async {
        let (mut socket, _) = listener
            .accept()
            .await
            .map_err(|e| format!("Callback accept error: {e}"))?;
        let mut buf = vec![0u8; 4096];
        let n = socket
            .read(&mut buf)
            .await
            .map_err(|e| format!("Callback read error: {e}"))?;
        let req = String::from_utf8_lossy(&buf[..n]);
        let first_line = req.lines().next().unwrap_or("");
        let path = first_line.split_whitespace().nth(1).unwrap_or("");

        let mut auth_code: Option<String> = None;
        let mut oauth_err: Option<String> = None;
        if let Some((_, query)) = path.split_once('?') {
            for pair in query.split('&') {
                if let Some((k, v)) = pair.split_once('=') {
                    let decoded = urlencoding::decode(v).unwrap_or_default().into_owned();
                    if k == "code" {
                        auth_code = Some(decoded);
                    } else if k == "error" {
                        oauth_err = Some(decoded);
                    }
                }
            }
        }

        let html = if auth_code.is_some() {
            "<html><body style='font-family:sans-serif;background:#0b0e18;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh'><div><h2>Harmonic Connected!</h2><p>You can close this tab and return to Harmonic Music Desktop.</p></div></body></html>"
        } else {
            "<html><body style='font-family:sans-serif;background:#0b0e18;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh'><div><h2>Google Sign-In Cancelled</h2><p>You can close this tab and try again in Harmonic.</p></div></body></html>"
        };
        let resp = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
            html.len(),
            html
        );
        let _ = socket.write_all(resp.as_bytes()).await;
        let _ = socket.shutdown().await;

        if let Some(err) = oauth_err {
            return Err(format!("Google OAuth cancelled/error: {err}"));
        }
        auth_code.ok_or_else(|| "No authorization code received from Google".to_string())
    })
    .await
    .map_err(|_| "Timed out waiting for Google Sign-In (3 minutes).".to_string())??;

    // Exchange authorization code for access_token + refresh_token
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| format!("HTTP error: {e}"))?;

    let mut form = vec![
        ("code", code.as_str()),
        ("client_id", cid.as_str()),
        ("redirect_uri", redirect_uri.as_str()),
        ("grant_type", "authorization_code"),
        ("code_verifier", code_verifier.as_str()),
    ];
    if !csec.is_empty() {
        form.push(("client_secret", csec.as_str()));
    }

    let token_resp: Value = client
        .post("https://oauth2.googleapis.com/token")
        .form(&form)
        .send()
        .await
        .map_err(|e| format!("Token exchange network error: {e}"))?
        .json()
        .await
        .map_err(|e| format!("Token JSON parse error: {e}"))?;

    if let Some(err) = token_resp.get("error").and_then(|v| v.as_str()) {
        let desc = token_resp
            .get("error_description")
            .and_then(|v| v.as_str())
            .unwrap_or(err);
        return Err(format!("Google OAuth token error: {desc}"));
    }

    let access_token = token_resp
        .get("access_token")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "Missing access_token from Google".to_string())?
        .to_string();
    let refresh_token = token_resp
        .get("refresh_token")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let expires_in = token_resp
        .get("expires_in")
        .and_then(|v| v.as_i64())
        .unwrap_or(3600);

    let mut stored = load_stored(db);
    stored.client_id = cid;
    stored.client_secret = csec;
    stored.access_token = access_token.clone();
    if !refresh_token.is_empty() {
        stored.refresh_token = refresh_token;
    }
    stored.expires_at = Utc::now().timestamp() + expires_in - 60;

    if let Ok(resp) = client
        .get("https://www.googleapis.com/oauth2/v2/userinfo")
        .bearer_auth(&access_token)
        .send()
        .await
    {
        if let Ok(info) = resp.json::<Value>().await {
            stored.email = info
                .get("email")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            stored.name = info
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or("Google Account")
                .to_string();
            stored.picture = info
                .get("picture")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
        }
    }

    save_stored(db, &stored)?;
    Ok(get_status(db))
}

async fn ensure_valid_access_token(
    db: &LibraryDb,
    client: &reqwest::Client,
) -> Result<String, String> {
    let mut stored = load_stored(db);
    if stored.access_token.is_empty() && stored.refresh_token.is_empty() {
        return Err("Google Account is not connected.".to_string());
    }
    if !stored.access_token.is_empty() && Utc::now().timestamp() < stored.expires_at {
        return Ok(stored.access_token);
    }
    if stored.refresh_token.is_empty() {
        return Err("Google OAuth session expired. Please reconnect your account.".to_string());
    }

    let mut form = vec![
        ("client_id", stored.client_id.as_str()),
        ("refresh_token", stored.refresh_token.as_str()),
        ("grant_type", "refresh_token"),
    ];
    if !stored.client_secret.is_empty() {
        form.push(("client_secret", stored.client_secret.as_str()));
    }

    let resp: Value = client
        .post("https://oauth2.googleapis.com/token")
        .form(&form)
        .send()
        .await
        .map_err(|e| format!("Token refresh failed: {e}"))?
        .json()
        .await
        .map_err(|e| format!("Token refresh parse failed: {e}"))?;

    let new_token = resp
        .get("access_token")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "Failed to refresh Google access token. Please reconnect.".to_string())?
        .to_string();
    let expires_in = resp.get("expires_in").and_then(|v| v.as_i64()).unwrap_or(3600);

    stored.access_token = new_token.clone();
    stored.expires_at = Utc::now().timestamp() + expires_in - 60;
    save_stored(db, &stored)?;
    Ok(new_token)
}

fn parse_iso8601_duration(iso: &str) -> f64 {
    // Parses PT3M45S or PT1H2M10S
    let s = iso.trim_start_matches("PT");
    let mut total = 0.0;
    let mut num = String::new();
    for ch in s.chars() {
        if ch.is_ascii_digit() {
            num.push(ch);
        } else {
            let val: f64 = num.parse().unwrap_or(0.0);
            num.clear();
            match ch {
                'H' => total += val * 3600.0,
                'M' => total += val * 60.0,
                'S' => total += val,
                _ => {}
            }
        }
    }
    total
}

fn upsert_yt_track(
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

/// Syncs user's Google YouTube Playlists & Liked Videos via official YouTube Data API v3.
pub async fn sync_youtube_library(db: &LibraryDb) -> Result<GoogleSyncSummary, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| format!("HTTP error: {e}"))?;

    let token = ensure_valid_access_token(db, &client).await?;

    let mut likes_synced = 0usize;
    let mut playlists_synced = 0usize;
    let mut tracks_synced = 0usize;

    // 1. Sync Liked Videos / Songs (`videos?myRating=like`)
    let likes_resp: Value = client
        .get("https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&myRating=like&maxResults=50")
        .bearer_auth(&token)
        .send()
        .await
        .map_err(|e| format!("YouTube API likes request failed: {e}"))?
        .json()
        .await
        .map_err(|e| format!("YouTube API likes parse failed: {e}"))?;

    if let Some(err_msg) = likes_resp.pointer("/error/message").and_then(|v| v.as_str()) {
        return Err(format!("YouTube Data API error: {err_msg}"));
    }

    if let Some(items) = likes_resp.get("items").and_then(|v| v.as_array()) {
        for item in items {
            let Some(vid) = item.get("id").and_then(|v| v.as_str()) else {
                continue;
            };
            let title = item
                .pointer("/snippet/title")
                .and_then(|v| v.as_str())
                .unwrap_or("Unknown Track");
            let artist = item
                .pointer("/snippet/channelTitle")
                .and_then(|v| v.as_str())
                .unwrap_or("YouTube Music")
                .trim_end_matches(" - Topic");
            let thumb = item
                .pointer("/snippet/thumbnails/high/url")
                .or_else(|| item.pointer("/snippet/thumbnails/medium/url"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let dur = item
                .pointer("/contentDetails/duration")
                .and_then(|v| v.as_str())
                .map(parse_iso8601_duration)
                .unwrap_or(0.0);

            if upsert_yt_track(db, vid, title, artist, "YouTube Liked", dur, thumb, true).is_ok() {
                likes_synced += 1;
            }
        }
    }

    // 2. Sync User Playlists (`playlists?mine=true`)
    let pl_resp: Value = client
        .get("https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&mine=true&maxResults=25")
        .bearer_auth(&token)
        .send()
        .await
        .map_err(|e| format!("YouTube API playlists request failed: {e}"))?
        .json()
        .await
        .map_err(|e| format!("YouTube API playlists parse failed: {e}"))?;

    let existing_playlists = db.list_playlists().unwrap_or_default();

    if let Some(pl_items) = pl_resp.get("items").and_then(|v| v.as_array()) {
        for pl in pl_items {
            let Some(yt_pl_id) = pl.get("id").and_then(|v| v.as_str()) else {
                continue;
            };
            let title = pl
                .pointer("/snippet/title")
                .and_then(|v| v.as_str())
                .unwrap_or("YouTube Playlist");
            let pl_name = format!("YT • {title}");
            let desc = pl
                .pointer("/snippet/description")
                .and_then(|v| v.as_str())
                .unwrap_or("Synced from Google YouTube Account");

            let local_pl_id = if let Some(found) = existing_playlists.iter().find(|p| p.name == pl_name) {
                found.id.clone()
            } else {
                match db.create_playlist(&pl_name, desc) {
                    Ok(created) => created.id,
                    Err(_) => continue,
                }
            };

            let items_url = format!(
                "https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId={}&maxResults=50",
                urlencoding::encode(yt_pl_id)
            );
            if let Ok(resp) = client.get(&items_url).bearer_auth(&token).send().await {
                if let Ok(items_json) = resp.json::<Value>().await {
                    if let Some(entries) = items_json.get("items").and_then(|v| v.as_array()) {
                        for entry in entries {
                            let Some(vid) = entry
                                .pointer("/contentDetails/videoId")
                                .or_else(|| entry.pointer("/snippet/resourceId/videoId"))
                                .and_then(|v| v.as_str())
                            else {
                                continue;
                            };
                            let t_title = entry
                                .pointer("/snippet/title")
                                .and_then(|v| v.as_str())
                                .unwrap_or("Unknown Track");
                            if t_title == "Deleted video" || t_title == "Private video" {
                                continue;
                            }
                            let t_artist = entry
                                .pointer("/snippet/videoOwnerChannelTitle")
                                .or_else(|| entry.pointer("/snippet/channelTitle"))
                                .and_then(|v| v.as_str())
                                .unwrap_or("YouTube Music")
                                .trim_end_matches(" - Topic");
                            let t_thumb = entry
                                .pointer("/snippet/thumbnails/high/url")
                                .or_else(|| entry.pointer("/snippet/thumbnails/medium/url"))
                                .and_then(|v| v.as_str())
                                .unwrap_or("");

                            if let Ok(db_tid) =
                                upsert_yt_track(db, vid, t_title, t_artist, title, 0.0, t_thumb, false)
                            {
                                let _ = db.add_track_to_playlist(&local_pl_id, &db_tid);
                                tracks_synced += 1;
                            }
                        }
                    }
                }
            }
            playlists_synced += 1;
        }
    }

    let mut stored = load_stored(db);
    stored.last_sync_at = Utc::now().timestamp();
    stored.synced_playlists = playlists_synced;
    stored.synced_likes = likes_synced;
    save_stored(db, &stored)?;

    Ok(GoogleSyncSummary {
        playlists_synced,
        tracks_synced,
        likes_synced,
    })
}
