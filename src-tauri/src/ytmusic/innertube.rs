use serde_json::{json, Value};
use crate::ytmusic::models::{YtPlaylistCard, YtSection, YtTrack};

pub const INNERTUBE_UA: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";

fn client_context() -> Value {
    json!({
        "client": {
            "clientName": "WEB_REMIX",
            "clientVersion": "1.20260101.01.00",
            "hl": "en",
            "gl": "US"
        }
    })
}

fn http_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent(INNERTUBE_UA)
        .timeout(std::time::Duration::from_secs(12))
        .build()
        .map_err(|e| format!("HTTP client build error: {e}"))
}

/// Upscales small Google artwork URLs (`=w60-h60`, `=w120-h120`) to crisp 544x544 square art.
/// Keeps `hqdefault.jpg` on `i.ytimg.com` because many YT Music tracks return 404 for `maxresdefault.jpg`.
pub fn upscale_thumbnail(url: &str) -> String {
    if let Some(pos) = url.find("=w") {
        format!("{}=w544-h544-l90-rj", &url[..pos])
    } else {
        url.to_string()
    }
}

pub fn parse_duration_text(text: &str) -> f64 {
    let parts: Vec<f64> = text
        .trim()
        .split(':')
        .filter_map(|p| p.trim().parse::<f64>().ok())
        .collect();
    match parts.as_slice() {
        [m, s] => m * 60.0 + s,
        [h, m, s] => h * 3600.0 + m * 60.0 + s,
        _ => 0.0,
    }
}

fn extract_runs_text(val: &Value) -> String {
    val.get("runs")
        .and_then(|r| r.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|x| x.get("text").and_then(|t| t.as_str()))
                .collect::<String>()
        })
        .unwrap_or_default()
}

fn extract_best_thumbnail(val: &Value) -> String {
    let thumbs = val
        .pointer("/thumbnail/musicThumbnailRenderer/thumbnail/thumbnails")
        .or_else(|| val.pointer("/thumbnail/thumbnails"))
        .and_then(|t| t.as_array());
    if let Some(arr) = thumbs {
        if let Some(last) = arr.last().and_then(|x| x.get("url")).and_then(|u| u.as_str()) {
            return upscale_thumbnail(last);
        }
    }
    String::new()
}

fn parse_responsive_item(item: &Value) -> Option<YtTrack> {
    let r = item.get("musicResponsiveListItemRenderer")?;
    let video_id = r
        .pointer("/playlistItemData/videoId")
        .or_else(|| {
            r.pointer("/overlay/musicItemThumbnailOverlayRenderer/content/musicPlayButtonRenderer/playNavigationEndpoint/watchEndpoint/videoId")
        })
        .or_else(|| {
            r.pointer("/flexColumns/0/musicResponsiveListItemFlexColumnRenderer/text/runs/0/navigationEndpoint/watchEndpoint/videoId")
        })
        .and_then(|v| v.as_str())?
        .to_string();

    if video_id.len() < 8 {
        return None;
    }

    let flex = r.get("flexColumns").and_then(|f| f.as_array())?;
    let title = flex
        .first()
        .and_then(|c| c.pointer("/musicResponsiveListItemFlexColumnRenderer/text"))
        .map(extract_runs_text)
        .unwrap_or_else(|| "Unknown Track".to_string());

    let mut artist = String::new();
    let mut album = String::new();
    let mut duration_text = String::new();

    if let Some(col1) = flex.get(1) {
        if let Some(runs) = col1
            .pointer("/musicResponsiveListItemFlexColumnRenderer/text/runs")
            .and_then(|v| v.as_array())
        {
            let parts: Vec<&str> = runs
                .iter()
                .filter_map(|x| x.get("text").and_then(|t| t.as_str()))
                .map(str::trim)
                .filter(|s| !s.is_empty() && *s != "•" && *s != "Song" && *s != "Video")
                .collect();

            for part in &parts {
                if part.contains(':') && part.chars().all(|c| c.is_ascii_digit() || c == ':') {
                    duration_text = part.to_string();
                } else if part.ends_with("plays") || part.ends_with("views") {
                    continue;
                } else if artist.is_empty() {
                    artist = part.to_string();
                } else if album.is_empty() && *part != "&" && *part != "," {
                    album = part.to_string();
                }
            }
        }
    }

    if duration_text.is_empty() {
        if let Some(fixed) = r.get("fixedColumns").and_then(|f| f.as_array()) {
            for col in fixed {
                let txt = col
                    .pointer("/musicResponsiveListItemFixedColumnRenderer/text")
                    .map(extract_runs_text)
                    .unwrap_or_default();
                if txt.contains(':') {
                    duration_text = txt;
                    break;
                }
            }
        }
    }

    if artist.is_empty() {
        artist = "YouTube Music".to_string();
    }
    if album.is_empty() {
        album = "Single".to_string();
    }

    let is_explicit = r
        .get("badges")
        .and_then(|b| b.as_array())
        .map(|arr| {
            arr.iter().any(|b| {
                b.pointer("/musicInlineBadgeRenderer/icon/iconType")
                    .and_then(|i| i.as_str())
                    == Some("MUSIC_EXPLICIT_BADGE")
            })
        })
        .unwrap_or(false);

    let thumbnail_url = extract_best_thumbnail(r);
    let duration_secs = parse_duration_text(&duration_text);

    Some(YtTrack {
        video_id,
        title,
        artist,
        album,
        duration_secs,
        duration_text,
        thumbnail_url,
        is_explicit,
    })
}

fn parse_two_row_item(item: &Value) -> Option<YtTrack> {
    let r = item.get("musicTwoRowItemRenderer")?;
    let video_id = r
        .pointer("/navigationEndpoint/watchEndpoint/videoId")
        .or_else(|| {
            r.pointer("/thumbnailOverlay/musicItemThumbnailOverlayRenderer/content/musicPlayButtonRenderer/playNavigationEndpoint/watchEndpoint/videoId")
        })
        .and_then(|v| v.as_str())?
        .to_string();

    if video_id.len() < 8 {
        return None;
    }

    let title = r
        .get("title")
        .map(extract_runs_text)
        .unwrap_or_else(|| "Unknown Track".to_string());
    let subtitle = r
        .get("subtitle")
        .map(extract_runs_text)
        .unwrap_or_default();
    let artist = subtitle
        .split('•')
        .map(str::trim)
        .find(|s| !s.is_empty() && *s != "Song" && *s != "Video")
        .unwrap_or("YouTube Music")
        .to_string();
    let thumbnail_url = r
        .pointer("/thumbnailRenderer/musicThumbnailRenderer/thumbnail/thumbnails")
        .and_then(|a| a.as_array())
        .and_then(|a| a.last())
        .and_then(|x| x.get("url"))
        .and_then(|u| u.as_str())
        .map(upscale_thumbnail)
        .unwrap_or_default();

    Some(YtTrack {
        video_id,
        title,
        artist,
        album: "YouTube Music".to_string(),
        duration_secs: 0.0,
        duration_text: String::new(),
        thumbnail_url,
        is_explicit: false,
    })
}

fn parse_playlist_panel_item(item: &Value) -> Option<YtTrack> {
    let r = item
        .get("playlistPanelVideoRenderer")
        .or_else(|| {
            item.pointer("/playlistPanelVideoWrapperRenderer/primaryRenderer/playlistPanelVideoRenderer")
        })?;

    let video_id = r.get("videoId").and_then(|v| v.as_str())?.to_string();
    let title = r
        .get("title")
        .map(extract_runs_text)
        .unwrap_or_else(|| "Unknown Track".to_string());
    let byline = r
        .get("longBylineText")
        .or_else(|| r.get("shortBylineText"))
        .map(extract_runs_text)
        .unwrap_or_default();
    let mut parts = byline.split('•').map(str::trim).filter(|s| !s.is_empty());
    let artist = parts.next().unwrap_or("YouTube Music").to_string();
    let album = parts.next().unwrap_or("Radio Mix").to_string();
    let duration_text = r
        .get("lengthText")
        .map(extract_runs_text)
        .unwrap_or_default();
    let duration_secs = parse_duration_text(&duration_text);
    let thumbnail_url = extract_best_thumbnail(r);

    Some(YtTrack {
        video_id,
        title,
        artist,
        album,
        duration_secs,
        duration_text,
        thumbnail_url,
        is_explicit: false,
    })
}

/// Searches YouTube Music Songs (or Videos/All) directly via InnerTube `WEB_REMIX`.
pub async fn search_yt_music(query: &str, filter: &str) -> Result<Vec<YtTrack>, String> {
    if query.trim().is_empty() {
        return Ok(Vec::new());
    }
    let client = http_client()?;
    let mut payload = json!({
        "context": client_context(),
        "query": query.trim(),
    });
    // Filter params: Songs = EgWKAQIIAWoMEAMQBBAJEAoQBRAV, Videos = EgWKAQIQAWoMEAMQBBAJEAoQBRAV
    match filter {
        "songs" => {
            payload["params"] = json!("EgWKAQIIAWoMEAMQBBAJEAoQBRAV");
        }
        "videos" => {
            payload["params"] = json!("EgWKAQIQAWoMEAMQBBAJEAoQBRAV");
        }
        _ => {}
    }

    let resp = client
        .post("https://music.youtube.com/youtubei/v1/search?prettyPrint=false")
        .header("Origin", "https://music.youtube.com")
        .header("Referer", "https://music.youtube.com/")
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("YT Music search request failed: {e}"))?;

    let body: Value = resp
        .json()
        .await
        .map_err(|e| format!("YT Music search JSON error: {e}"))?;

    let mut tracks = Vec::new();
    let mut seen = std::collections::HashSet::new();

    if let Some(sections) = body
        .pointer("/contents/tabbedSearchResultsRenderer/tabs/0/tabRenderer/content/sectionListRenderer/contents")
        .and_then(|c| c.as_array())
    {
        for sec in sections {
            if let Some(items) = sec.pointer("/musicShelfRenderer/contents").and_then(|c| c.as_array()) {
                for item in items {
                    if let Some(t) = parse_responsive_item(item) {
                        if seen.insert(t.video_id.clone()) {
                            tracks.push(t);
                        }
                    }
                }
            }
            if let Some(top_card) = sec.get("musicCardShelfRenderer") {
                if let Some(vid) = top_card
                    .pointer("/title/runs/0/navigationEndpoint/watchEndpoint/videoId")
                    .and_then(|v| v.as_str())
                {
                    if seen.insert(vid.to_string()) {
                        let title = top_card
                            .get("title")
                            .map(extract_runs_text)
                            .unwrap_or_else(|| "Top Result".into());
                        let sub = top_card
                            .get("subtitle")
                            .map(extract_runs_text)
                            .unwrap_or_default();
                        let artist = sub
                            .split('•')
                            .map(str::trim)
                            .nth(1)
                            .unwrap_or("YouTube Music")
                            .to_string();
                        let thumb = top_card
                            .pointer("/thumbnail/musicThumbnailRenderer/thumbnail/thumbnails")
                            .and_then(|a| a.as_array())
                            .and_then(|a| a.last())
                            .and_then(|x| x.get("url"))
                            .and_then(|u| u.as_str())
                            .map(upscale_thumbnail)
                            .unwrap_or_default();
                        tracks.insert(
                            0,
                            YtTrack {
                                video_id: vid.to_string(),
                                title,
                                artist,
                                album: "Top Result".into(),
                                duration_secs: 0.0,
                                duration_text: String::new(),
                                thumbnail_url: thumb,
                                is_explicit: false,
                            },
                        );
                    }
                }
            }
        }
    }

    Ok(tracks)
}

/// Recursively extracts all unique `YtTrack` items from any InnerTube browse JSON response.
pub fn extract_tracks_from_browse_json(val: &Value) -> Vec<YtTrack> {
    fn walk(v: &Value, out: &mut Vec<YtTrack>, seen: &mut std::collections::HashSet<String>) {
        match v {
            Value::Object(map) => {
                if let Some(t) = parse_responsive_item(v).or_else(|| parse_two_row_item(v)) {
                    if seen.insert(t.video_id.clone()) {
                        out.push(t);
                    }
                }
                for child in map.values() {
                    walk(child, out, seen);
                }
            }
            Value::Array(arr) => {
                for child in arr {
                    walk(child, out, seen);
                }
            }
            _ => {}
        }
    }
    let mut out = Vec::new();
    let mut seen = std::collections::HashSet::new();
    walk(val, &mut out, &mut seen);
    out
}

/// Fetches YouTube Music Home & Quick Picks carousels directly from InnerTube (personalized if signed in).
pub async fn fetch_yt_home(auth_headers: Option<(String, String)>) -> Result<Vec<YtSection>, String> {
    let client = http_client()?;
    let payload = json!({
        "context": client_context(),
        "browseId": "FEmusic_home"
    });

    let mut sections = Vec::new();

    let mut req = client
        .post("https://music.youtube.com/youtubei/v1/browse?prettyPrint=false")
        .header("Origin", "https://music.youtube.com")
        .header("Referer", "https://music.youtube.com/");
    if let Some((cookie, auth)) = auth_headers {
        req = req
            .header("X-Origin", "https://music.youtube.com")
            .header("Cookie", cookie)
            .header("Authorization", auth);
    }

    if let Ok(resp) = req.json(&payload).send().await {
        if let Ok(body) = resp.json::<Value>().await {
            if let Some(raw_secs) = body
                .pointer("/contents/singleColumnBrowseResultsRenderer/tabs/0/tabRenderer/content/sectionListRenderer/contents")
                .and_then(|c| c.as_array())
            {
                for sec in raw_secs {
                    if let Some(carousel) = sec.get("musicCarouselShelfRenderer") {
                        let title = carousel
                            .pointer("/header/musicCarouselShelfBasicHeaderRenderer/title")
                            .map(extract_runs_text)
                            .unwrap_or_else(|| "Quick Picks".into());
                        let mut items = Vec::new();
                        if let Some(contents) = carousel.get("contents").and_then(|c| c.as_array()) {
                            for c in contents {
                                if let Some(t) = parse_responsive_item(c).or_else(|| parse_two_row_item(c)) {
                                    items.push(t);
                                }
                            }
                        }
                        if !items.is_empty() {
                            sections.push(YtSection { title, items });
                        }
                    }
                }
            }
        }
    }

    // Ensure rich audiophile discovery shelves are always populated even on fresh visitor sessions
    if sections.len() < 2 {
        let curated_queries = [
            ("Audiophile Master Showcase", "Daft Punk Random Access Memories"),
            ("Trending Global Hits", "The Weeknd Blinding Lights"),
            ("Acoustic & Studio Sessions", "Norah Jones Billie Eilish acoustic"),
        ];
        for (sec_title, q) in curated_queries {
            if let Ok(found) = search_yt_music(q, "songs").await {
                if !found.is_empty() {
                    sections.push(YtSection {
                        title: sec_title.to_string(),
                        items: found.into_iter().take(8).collect(),
                    });
                }
            }
        }
    }

    Ok(sections)
}

/// Fetches up to 30 related YouTube Music Watch-Next Radio tracks for seamless endless playback.
pub async fn fetch_yt_watch_next(video_id: &str) -> Result<Vec<YtTrack>, String> {
    let client = http_client()?;
    let payload = json!({
        "context": client_context(),
        "videoId": video_id,
        "playlistId": format!("RDAMVM{video_id}"),
        "isAudioOnly": true
    });

    let resp = client
        .post("https://music.youtube.com/youtubei/v1/next?prettyPrint=false")
        .header("Origin", "https://music.youtube.com")
        .header("Referer", "https://music.youtube.com/")
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("YT Music radio request failed: {e}"))?;

    let body: Value = resp
        .json()
        .await
        .map_err(|e| format!("YT Music radio JSON error: {e}"))?;

    let mut tracks = Vec::new();
    let mut seen = std::collections::HashSet::new();
    seen.insert(video_id.to_string());

    if let Some(items) = body
        .pointer("/contents/singleColumnMusicWatchNextResultsRenderer/tabbedRenderer/watchNextTabbedResultsRenderer/tabs/0/tabRenderer/content/musicQueueRenderer/content/playlistPanelRenderer/contents")
        .and_then(|c| c.as_array())
    {
        for item in items {
            if let Some(t) = parse_playlist_panel_item(item) {
                if seen.insert(t.video_id.clone()) {
                    tracks.push(t);
                    if tracks.len() >= 30 {
                        break;
                    }
                }
            }
        }
    }

    Ok(tracks)
}

/// Fetches distinct discovery recommendations from YouTube Music's official "Related" tab
/// (separate from the Watch-Next / Up Next queue).
pub async fn fetch_yt_related(
    video_id: Option<&str>,
    artist: &str,
    title: &str,
) -> Result<Vec<YtTrack>, String> {
    let client = http_client()?;

    if let Some(vid) = video_id.filter(|v| v.len() >= 8) {
        let next_payload = json!({
            "context": client_context(),
            "videoId": vid,
            "isAudioOnly": true
        });
        if let Ok(resp) = client
            .post("https://music.youtube.com/youtubei/v1/next?prettyPrint=false")
            .header("Origin", "https://music.youtube.com")
            .header("Referer", "https://music.youtube.com/")
            .json(&next_payload)
            .send()
            .await
        {
            if let Ok(body) = resp.json::<Value>().await {
                let mut related_browse_id: Option<String> = None;
                if let Some(tabs) = body
                    .pointer("/contents/singleColumnMusicWatchNextResultsRenderer/tabbedRenderer/watchNextTabbedResultsRenderer/tabs")
                    .and_then(|t| t.as_array())
                {
                    for tab in tabs {
                        if let Some(tr) = tab.get("tabRenderer") {
                            let tab_title = tr.get("title").and_then(|v| v.as_str()).unwrap_or("");
                            if tab_title.eq_ignore_ascii_case("related") {
                                related_browse_id = tr
                                    .pointer("/endpoint/browseEndpoint/browseId")
                                    .and_then(|v| v.as_str())
                                    .map(|s| s.to_string());
                                break;
                            }
                        }
                    }
                }

                if let Some(bid) = related_browse_id {
                    let browse_payload = json!({
                        "context": client_context(),
                        "browseId": bid
                    });
                    if let Ok(b_resp) = client
                        .post("https://music.youtube.com/youtubei/v1/browse?prettyPrint=false")
                        .header("Origin", "https://music.youtube.com")
                        .header("Referer", "https://music.youtube.com/")
                        .json(&browse_payload)
                        .send()
                        .await
                    {
                        if let Ok(b_json) = b_resp.json::<Value>().await {
                            let mut items: Vec<YtTrack> = extract_tracks_from_browse_json(&b_json)
                                .into_iter()
                                .filter(|t| t.video_id != vid)
                                .take(24)
                                .collect();
                            if !items.is_empty() {
                                return Ok(items.drain(..).collect());
                            }
                        }
                    }
                }
            }
        }
    }

    // Fallback for local tracks or when Related tab has no browseId:
    // search similar vibe / artist mixes on YouTube Music
    let q = if !artist.trim().is_empty() && artist != "YouTube Music" {
        format!("{artist} mix similar songs")
    } else {
        format!("{title} similar songs")
    };
    let mut found = search_yt_music(&q, "songs").await.unwrap_or_default();
    if let Some(vid) = video_id {
        found.retain(|t| t.video_id != vid);
    }
    Ok(found.into_iter().take(20).collect())
}

/// Fetches Viral YouTube Shorts, Global Trending, and Local Trending shelves for Home & Explore.
pub async fn fetch_yt_explore_charts(
    auth_headers: Option<(String, String)>,
) -> Result<Vec<YtSection>, String> {
    let (shorts_res, global_res, local_res, home_res) = tokio::join!(
        search_yt_music("Viral YouTube Shorts songs hits 2026", "songs"),
        search_yt_music("Global Top 50 hits 2026", "songs"),
        search_yt_music("Top 50 Indonesia trending hits populer", "songs"),
        fetch_yt_home(auth_headers),
    );

    let mut sections = Vec::new();
    if let Ok(items) = shorts_res {
        if !items.is_empty() {
            sections.push(YtSection {
                title: "Viral di YouTube Shorts".to_string(),
                items: items.into_iter().take(10).collect(),
            });
        }
    }
    if let Ok(items) = global_res {
        if !items.is_empty() {
            sections.push(YtSection {
                title: "Trending Global".to_string(),
                items: items.into_iter().take(10).collect(),
            });
        }
    }
    if let Ok(items) = local_res {
        if !items.is_empty() {
            sections.push(YtSection {
                title: "Trending Sekarang".to_string(),
                items: items.into_iter().take(10).collect(),
            });
        }
    }
    if let Ok(home_secs) = home_res {
        for sec in home_secs.into_iter().take(2) {
            if !sec.items.is_empty() {
                sections.push(sec);
            }
        }
    }
    Ok(sections)
}

/// Fetches recommended YouTube Music playlists from InnerTube search (`playlists` filter).
pub async fn fetch_yt_recommended_playlists(query: Option<&str>) -> Result<Vec<YtPlaylistCard>, String> {
    let client = http_client()?;
    let q = query.filter(|s| !s.trim().is_empty()).unwrap_or("Top Hits Chill Mix Playlist");
    let payload = json!({
        "context": client_context(),
        "query": q,
        "params": "Eg-KAQwIABAAGAAgACgBMABqChAEEAMQCRAFEAo%3D"
    });

    let resp = client
        .post("https://music.youtube.com/youtubei/v1/search?prettyPrint=false")
        .header("Origin", "https://music.youtube.com")
        .header("Referer", "https://music.youtube.com/")
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("YT Music playlist search failed: {e}"))?;

    let body: Value = resp
        .json()
        .await
        .map_err(|e| format!("YT Music playlist JSON error: {e}"))?;

    let mut out: Vec<YtPlaylistCard> = Vec::new();
    let mut seen = std::collections::HashSet::new();

    fn walk_pl(
        v: &Value,
        out: &mut Vec<YtPlaylistCard>,
        seen: &mut std::collections::HashSet<String>,
    ) {
        match v {
            Value::Object(map) => {
                if let Some(r) = map.get("musicResponsiveListItemRenderer") {
                    if let Some(bid) = r
                        .pointer("/navigationEndpoint/browseEndpoint/browseId")
                        .and_then(|x| x.as_str())
                    {
                        if bid.starts_with("VL") && seen.insert(bid.to_string()) {
                            let flex = r.get("flexColumns").and_then(|f| f.as_array());
                            let title = flex
                                .and_then(|f| f.first())
                                .and_then(|c| c.pointer("/musicResponsiveListItemFlexColumnRenderer/text"))
                                .map(extract_runs_text)
                                .unwrap_or_else(|| "YouTube Music Playlist".to_string());
                            let subtitle = flex
                                .and_then(|f| f.get(1))
                                .and_then(|c| c.pointer("/musicResponsiveListItemFlexColumnRenderer/text"))
                                .map(extract_runs_text)
                                .unwrap_or_else(|| "YouTube Music".to_string());
                            let thumbnail_url = extract_best_thumbnail(r);
                            out.push(YtPlaylistCard {
                                browse_id: bid.to_string(),
                                title,
                                subtitle,
                                thumbnail_url,
                            });
                        }
                    }
                }
                for child in map.values() {
                    walk_pl(child, out, seen);
                }
            }
            Value::Array(arr) => {
                for child in arr {
                    walk_pl(child, out, seen);
                }
            }
            _ => {}
        }
    }

    walk_pl(&body, &mut out, &mut seen);
    Ok(out.into_iter().take(12).collect())
}

/// Loads all playable tracks inside a YouTube Music playlist `browse_id` (e.g., `VLPL...`).
pub async fn fetch_yt_playlist_tracks(browse_id: &str) -> Result<Vec<YtTrack>, String> {
    let client = http_client()?;
    let payload = json!({
        "context": client_context(),
        "browseId": browse_id
    });
    let resp = client
        .post("https://music.youtube.com/youtubei/v1/browse?prettyPrint=false")
        .header("Origin", "https://music.youtube.com")
        .header("Referer", "https://music.youtube.com/")
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("YT Music playlist browse failed: {e}"))?;
    let body: Value = resp
        .json()
        .await
        .map_err(|e| format!("YT Music playlist JSON error: {e}"))?;
    Ok(extract_tracks_from_browse_json(&body)
        .into_iter()
        .take(50)
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_durations_and_upscales_thumbnails() {
        assert_eq!(parse_duration_text("3:45"), 225.0);
        assert_eq!(parse_duration_text("1:02:10"), 3730.0);
        assert_eq!(
            upscale_thumbnail("https://lh3.googleusercontent.com/abc=w60-h60-l90-rj"),
            "https://lh3.googleusercontent.com/abc=w544-h544-l90-rj"
        );
    }
}
