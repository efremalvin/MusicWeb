use std::path::Path;
use std::sync::Arc;
use parking_lot::Mutex;
use tauri::{Manager, State, WebviewUrl, WebviewWindowBuilder};

use crate::audio::dsp::eq::EqualizerStage;
use crate::audio::engine::{AudioCommand, AudioEngineHandle};
use crate::audio::output::list_output_devices;
use crate::audio::types::{AudioDeviceInfo, AudioSpec, DspConfig, FrequencyPoint, PlaybackStateEvent};
use crate::google_oauth::{
    clear_client_secret as clear_google_client_secret, connect_google_oauth,
    disconnect as disconnect_google, get_status as get_google_status, sync_youtube_library,
    GoogleOAuthStatus, GoogleSyncSummary,
};
use crate::library::db::LibraryDb;
use crate::library::models::{
    default_hires_radio_stations, DspPresetRecord, LyricsBundle, LyricsResult, Playlist,
    RadioStation, Track, WrappedStats,
};
use crate::library::scanner::{scan_folder_into_db, scan_single_file};
use crate::lyrics::{build_lyrics_result, resolve_lyrics, resolve_lyrics_bundle};
use crate::os::smtc::SmtcManager;
use crate::secrets::{self, KEY_LOSSLESS_BRIDGE_PASSWORD};
use crate::ytmusic::auth::{
    disconnect as disconnect_ytm_auth, get_auth_headers as get_ytm_auth_headers,
    get_status as get_ytm_auth_status, load_session as load_ytm_session,
    save_session as save_ytm_session, sync_ytm_account, YtmAuthStatus, YtmSyncSummary,
};
use crate::ytmusic::innertube::{
    fetch_yt_explore_charts, fetch_yt_home, fetch_yt_playlist_tracks,
    fetch_yt_recommended_playlists, fetch_yt_related, fetch_yt_watch_next, search_yt_music,
};
use crate::ytmusic::models::{
    LosslessBridgeConfig, ToolStatus, YtPlaylistCard, YtQualityPreview, YtResolvedStream,
    YtSection, YtTrack,
};
use crate::ytmusic::stream::{
    check_tool_status, clear_all_stream_cache, cold_start_probe_yt_track, download_yt_track_as_flac,
    ensure_ytdlp, invalidate_stream_cache, preview_yt_quality_tier, resolve_yt_track_stream,
};

pub struct AppState {
    pub engine: AudioEngineHandle,
    pub db: Arc<LibraryDb>,
    pub smtc: Mutex<SmtcManager>,
    pub bridge_cfg: Mutex<LosslessBridgeConfig>,
}

#[tauri::command]
pub fn play_track(state: State<'_, AppState>, track_id: String) -> Result<(), String> {
    let track = state
        .db
        .get_track_by_id(&track_id)?
        .ok_or_else(|| "Track not found in library".to_string())?;
    state.engine.send(AudioCommand::Play {
        track_id: track.id.clone(),
        path: track.path.clone(),
        replay_gain_track: track.replay_gain_track,
        replay_gain_album: track.replay_gain_album,
    });
    let mut smtc = state.smtc.lock();
    smtc.update_metadata(&track.title, &track.artist, &track.album, track.duration_secs);
    smtc.update_playback(true);
    Ok(())
}

#[tauri::command]
pub fn play_stream(
    state: State<'_, AppState>,
    id: String,
    url: String,
    title: String,
    artist: String,
) -> Result<(), String> {
    let is_flac = url.to_lowercase().contains("flac");
    let spec = AudioSpec {
        codec: if is_flac { "FLAC".into() } else { "STREAM".into() },
        sample_rate: 48000,
        bit_depth: 24,
        bitrate_kbps: if is_flac { 1411 } else { 320 },
        channels: 2,
        is_lossless: is_flac,
        is_hires: url.to_lowercase().contains("motherearth"),
        output_mode_active: "WASAPI Shared".into(),
        output_sample_rate: 48000,
        dsp_active: !state.engine.get_dsp_config().bit_perfect,
        source_tier: "hires_radio".into(),
        source_detail: "Direct Lossless FLAC Web Radio".into(),
        is_upscaled: false,
    };
    state.engine.send(AudioCommand::PlayOnlineStream {
        track_id: id,
        stream_url: url,
        target_sr: 48000,
        duration_secs: 0.0,
        spec,
    });
    let mut smtc = state.smtc.lock();
    smtc.update_metadata(&title, &artist, "Hi-Res FLAC Stream", 0.0);
    smtc.update_playback(true);
    Ok(())
}

// --- YouTube Music InnerTube + 3-Tier Lossless FLAC Resolver Commands ---

#[tauri::command]
pub async fn yt_search(query: String, filter: String) -> Result<Vec<YtTrack>, String> {
    search_yt_music(&query, &filter).await
}

#[tauri::command]
pub async fn yt_home(state: State<'_, AppState>) -> Result<Vec<YtSection>, String> {
    let auth = get_ytm_auth_headers(&state.db);
    fetch_yt_home(auth).await
}

#[tauri::command]
pub async fn yt_watch_next(video_id: String) -> Result<Vec<YtTrack>, String> {
    fetch_yt_watch_next(&video_id).await
}

#[tauri::command]
pub async fn yt_related(
    video_id: Option<String>,
    artist: String,
    title: String,
) -> Result<Vec<YtTrack>, String> {
    fetch_yt_related(video_id.as_deref(), &artist, &title).await
}

#[tauri::command]
pub async fn yt_explore_charts(state: State<'_, AppState>) -> Result<Vec<YtSection>, String> {
    let auth = get_ytm_auth_headers(&state.db);
    fetch_yt_explore_charts(auth).await
}

#[tauri::command]
pub async fn yt_recommended_playlists(query: Option<String>) -> Result<Vec<YtPlaylistCard>, String> {
    fetch_yt_recommended_playlists(query.as_deref()).await
}

#[tauri::command]
pub async fn yt_playlist_tracks(browse_id: String) -> Result<Vec<YtTrack>, String> {
    fetch_yt_playlist_tracks(&browse_id).await
}

#[tauri::command]
pub async fn check_yt_quality(
    state: State<'_, AppState>,
    video_id: String,
    title: String,
    artist: String,
) -> Result<YtQualityPreview, String> {
    let bridge_cfg = state.bridge_cfg.lock().clone();
    Ok(preview_yt_quality_tier(&state.db, &bridge_cfg, &video_id, &title, &artist).await)
}

#[tauri::command]
pub fn invalidate_yt_cache(video_id: String) {
    invalidate_stream_cache(&video_id);
}

#[tauri::command]
pub async fn yt_cold_start_probe(
    state: State<'_, AppState>,
    video_id: String,
    title: String,
    artist: String,
) -> Result<bool, String> {
    let bridge_cfg = state.bridge_cfg.lock().clone();
    cold_start_probe_yt_track(&state.db, &bridge_cfg, &video_id, &title, &artist).await
}

#[tauri::command]
pub async fn play_yt_track(
    state: State<'_, AppState>,
    video_id: String,
    title: String,
    artist: String,
    album: String,
    duration_secs: f64,
) -> Result<YtResolvedStream, String> {
    let bridge_cfg = state.bridge_cfg.lock().clone();
    let resolved =
        resolve_yt_track_stream(&state.db, &bridge_cfg, &video_id, &title, &artist).await?;

    let eff_dur = if resolved.duration_secs > 1.0 {
        resolved.duration_secs
    } else {
        duration_secs
    };

    if resolved.is_local_file {
        state.engine.send(AudioCommand::Play {
            track_id: video_id.clone(),
            path: resolved.stream_url.clone(),
            replay_gain_track: None,
            replay_gain_album: None,
        });
    } else {
        let is_true_lossless = resolved.is_true_lossless;
        let spec = AudioSpec {
            codec: resolved.source_codec.clone(),
            sample_rate: resolved.target_sample_rate,
            bit_depth: resolved.target_bit_depth,
            bitrate_kbps: resolved.source_bitrate_kbps,
            channels: 2,
            is_lossless: is_true_lossless,
            is_hires: is_true_lossless
                && (resolved.target_sample_rate > 48000 || resolved.target_bit_depth >= 24),
            output_mode_active: "WASAPI Shared".into(),
            output_sample_rate: resolved.target_sample_rate,
            dsp_active: !state.engine.get_dsp_config().bit_perfect,
            source_tier: resolved.source_tier.clone(),
            source_detail: resolved.quality_label.clone(),
            is_upscaled: resolved.is_upscaled,
        };
        state.engine.send(AudioCommand::PlayOnlineStream {
            track_id: video_id.clone(),
            stream_url: resolved.stream_url.clone(),
            target_sr: resolved.target_sample_rate,
            duration_secs: eff_dur,
            spec,
        });
    }

    let mut smtc = state.smtc.lock();
    smtc.update_metadata(&title, &artist, &album, eff_dur);
    smtc.update_playback(true);
    drop(smtc);

    // Track YT Music play in SQLite history & Most Played (id = "yt:<video_id>")
    let yt_db_id = format!("yt:{video_id}");
    let existing_fav = state
        .db
        .list_favorite_tracks()
        .map(|list| list.iter().any(|t| t.id == yt_db_id))
        .unwrap_or(false);
    let yt_row = Track {
        id: yt_db_id.clone(),
        path: format!("ytmusic://{video_id}"),
        title: title.clone(),
        artist: artist.clone(),
        album: album.clone(),
        album_artist: artist.clone(),
        genre: "YouTube Music".to_string(),
        year: None,
        track_number: None,
        disc_number: None,
        duration_secs: eff_dur,
        codec: resolved.source_codec.clone(),
        sample_rate: resolved.target_sample_rate,
        bit_depth: resolved.target_bit_depth,
        bitrate_kbps: resolved.source_bitrate_kbps,
        channels: 2,
        is_lossless: resolved.is_true_lossless,
        is_hires: resolved.is_true_lossless && resolved.target_bit_depth >= 24,
        artwork_path: Some(format!("https://i.ytimg.com/vi/{video_id}/hqdefault.jpg")),
        replay_gain_track: None,
        replay_gain_album: None,
        is_favorite: existing_fav,
        play_count: 0,
        added_at: chrono::Utc::now().timestamp(),
        last_played_at: None,
    };
    let _ = state.db.upsert_track(&yt_row);
    let _ = state.db.record_play(&yt_db_id, eff_dur.max(30.0));

    Ok(resolved)
}

#[tauri::command]
pub async fn download_yt_flac(
    state: State<'_, AppState>,
    video_id: String,
    title: String,
    artist: String,
    album: String,
    thumbnail_url: String,
) -> Result<Track, String> {
    let bridge_cfg = state.bridge_cfg.lock().clone();
    download_yt_track_as_flac(
        &state.db,
        &bridge_cfg,
        &video_id,
        &title,
        &artist,
        &album,
        &thumbnail_url,
    )
    .await
}

#[tauri::command]
pub fn get_lossless_bridge_config(state: State<'_, AppState>) -> LosslessBridgeConfig {
    state.bridge_cfg.lock().sanitized()
}

#[tauri::command]
pub fn set_lossless_bridge_config(
    state: State<'_, AppState>,
    mut config: LosslessBridgeConfig,
) -> Result<LosslessBridgeConfig, String> {
    let incoming_pw = config.password.trim().to_string();
    if !incoming_pw.is_empty() {
        secrets::set(KEY_LOSSLESS_BRIDGE_PASSWORD, &incoming_pw)?;
        config.password = incoming_pw;
    } else {
        config.password = secrets::get(KEY_LOSSLESS_BRIDGE_PASSWORD).unwrap_or_default();
    }
    config.has_password = !config.password.is_empty();

    let quality_changed = state.bridge_cfg.lock().stream_quality != config.stream_quality;
    let sanitized = config.sanitized();
    *state.bridge_cfg.lock() = config;
    if quality_changed {
        clear_all_stream_cache();
    }
    if let Ok(json) = serde_json::to_string(&sanitized) {
        state.db.set_setting("lossless_bridge_config", &json)?;
    }
    Ok(sanitized)
}

#[tauri::command]
pub fn clear_lossless_bridge_password(
    state: State<'_, AppState>,
) -> Result<LosslessBridgeConfig, String> {
    secrets::delete(KEY_LOSSLESS_BRIDGE_PASSWORD)?;
    let sanitized = {
        let mut guard = state.bridge_cfg.lock();
        guard.password.clear();
        guard.has_password = false;
        guard.sanitized()
    };
    if let Ok(json) = serde_json::to_string(&sanitized) {
        state.db.set_setting("lossless_bridge_config", &json)?;
    }
    Ok(sanitized)
}

#[tauri::command]
pub fn get_streaming_tools_status() -> ToolStatus {
    check_tool_status()
}

#[tauri::command]
pub async fn bootstrap_ytdlp() -> Result<String, String> {
    let p = ensure_ytdlp().await?;
    Ok(p.to_string_lossy().to_string())
}

#[tauri::command]
pub fn preload_next_track(state: State<'_, AppState>, track_id: Option<String>) -> Result<(), String> {
    match track_id {
        Some(id) => {
            if let Some(track) = state.db.get_track_by_id(&id)? {
                state.engine.send(AudioCommand::PreloadNext {
                    track_id: track.id,
                    path: track.path,
                    replay_gain_track: track.replay_gain_track,
                    replay_gain_album: track.replay_gain_album,
                });
            }
        }
        None => {
            state.engine.send(AudioCommand::ClearPreload);
        }
    }
    Ok(())
}

#[tauri::command]
pub fn pause_playback(state: State<'_, AppState>) {
    state.engine.send(AudioCommand::Pause);
    state.smtc.lock().update_playback(false);
}

#[tauri::command]
pub fn resume_playback(state: State<'_, AppState>) {
    state.engine.send(AudioCommand::Resume);
    state.smtc.lock().update_playback(true);
}

#[tauri::command]
pub fn stop_playback(state: State<'_, AppState>) {
    state.engine.send(AudioCommand::Stop);
    state.smtc.lock().update_playback(false);
}

#[tauri::command]
pub fn seek_playback(state: State<'_, AppState>, secs: f64) {
    state.engine.send(AudioCommand::Seek(secs));
}

#[tauri::command]
pub fn set_volume(state: State<'_, AppState>, volume: f32) {
    state.engine.send(AudioCommand::SetVolume(volume));
}

#[tauri::command]
pub fn set_muted(state: State<'_, AppState>, muted: bool) {
    state.engine.send(AudioCommand::SetMuted(muted));
}

#[tauri::command]
pub fn get_playback_state(state: State<'_, AppState>) -> PlaybackStateEvent {
    state.engine.get_state()
}

// --- DSP & Audio Hardware Commands ---

#[tauri::command]
pub fn get_dsp_config(state: State<'_, AppState>) -> DspConfig {
    state.engine.get_dsp_config()
}

#[tauri::command]
pub fn set_dsp_config(state: State<'_, AppState>, config: DspConfig) -> Result<(), String> {
    state.engine.send(AudioCommand::UpdateDsp(config.clone()));
    if let Ok(json) = serde_json::to_string(&config) {
        let _ = state.db.set_setting("dsp_config", &json);
    }
    Ok(())
}

#[tauri::command]
pub fn get_eq_curve(state: State<'_, AppState>, config: DspConfig) -> Vec<FrequencyPoint> {
    let sr = state.engine.get_state().spec.output_sample_rate.max(44100) as f64;
    EqualizerStage::compute_curve(&config, sr)
}

#[tauri::command]
pub fn list_audio_devices() -> Vec<AudioDeviceInfo> {
    list_output_devices()
}

#[tauri::command]
pub fn list_dsp_presets(state: State<'_, AppState>) -> Result<Vec<DspPresetRecord>, String> {
    state.db.list_dsp_presets()
}

#[tauri::command]
pub fn save_dsp_preset(
    state: State<'_, AppState>,
    name: String,
    category: String,
    config: DspConfig,
) -> Result<DspPresetRecord, String> {
    state.db.save_dsp_preset(&name, &category, &config)
}

#[tauri::command]
pub fn delete_dsp_preset(state: State<'_, AppState>, name: String) -> Result<(), String> {
    state.db.delete_dsp_preset(&name)
}

// --- Library & Folder Commands ---

#[tauri::command]
pub async fn scan_folder(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    folder_path: String,
) -> Result<usize, String> {
    let _ = app
        .asset_protocol_scope()
        .allow_directory(Path::new(&folder_path), true);
    let db = state.db.clone();
    tokio::task::spawn_blocking(move || {
        db.add_watched_folder(&folder_path)?;
        scan_folder_into_db(Path::new(&folder_path), &db)
    })
    .await
    .map_err(|e| format!("Scan task failed: {e}"))?
}

#[tauri::command]
pub async fn import_files(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    paths: Vec<String>,
) -> Result<usize, String> {
    let db = state.db.clone();
    let app_handle = app.clone();
    tokio::task::spawn_blocking(move || {
        let asset_scope = app_handle.asset_protocol_scope();
        let mut count = 0usize;
        for p in paths {
            let path = Path::new(&p);
            if path.is_dir() {
                let _ = asset_scope.allow_directory(path, true);
                let _ = db.add_watched_folder(&p);
                count += scan_folder_into_db(path, &db).unwrap_or(0);
            } else if let Some(track) = scan_single_file(path, &db.artwork_dir) {
                if let Some(ref art) = track.artwork_path {
                    let art_path = Path::new(art);
                    if art_path.is_file() {
                        let _ = asset_scope.allow_file(art_path);
                    }
                }
                if db.upsert_track(&track).is_ok() {
                    count += 1;
                }
            }
        }
        Ok(count)
    })
    .await
    .map_err(|e| format!("Import task failed: {e}"))?
}

#[tauri::command]
pub async fn rescan_all_folders(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<usize, String> {
    let db = state.db.clone();
    let app_handle = app.clone();
    tokio::task::spawn_blocking(move || {
        db.remove_missing_files();
        let folders = db.list_watched_folders()?;
        let scope = app_handle.asset_protocol_scope();
        let mut total = 0usize;
        for folder in folders {
            let folder_path = Path::new(&folder);
            let _ = scope.allow_directory(folder_path, true);
            total += scan_folder_into_db(folder_path, &db).unwrap_or(0);
        }
        Ok(total)
    })
    .await
    .map_err(|e| format!("Rescan failed: {e}"))?
}

#[tauri::command]
pub fn list_watched_folders(state: State<'_, AppState>) -> Result<Vec<String>, String> {
    state.db.list_watched_folders()
}

#[tauri::command]
pub fn remove_watched_folder(state: State<'_, AppState>, folder_path: String) -> Result<(), String> {
    state.db.remove_watched_folder(&folder_path)
}

#[tauri::command]
pub fn list_tracks(state: State<'_, AppState>) -> Result<Vec<Track>, String> {
    state.db.list_tracks()
}

#[tauri::command]
pub fn toggle_favorite(state: State<'_, AppState>, track_id: String) -> Result<bool, String> {
    state.db.toggle_favorite(&track_id)
}

#[tauri::command]
pub fn list_favorite_tracks(state: State<'_, AppState>) -> Result<Vec<Track>, String> {
    state.db.list_favorite_tracks()
}

#[tauri::command]
pub fn list_most_played(state: State<'_, AppState>, limit: Option<usize>) -> Result<Vec<Track>, String> {
    state.db.list_most_played(limit.unwrap_or(24))
}

#[tauri::command]
pub fn list_recently_played(state: State<'_, AppState>, limit: Option<usize>) -> Result<Vec<Track>, String> {
    state.db.list_recently_played(limit.unwrap_or(50))
}

#[tauri::command]
pub fn clear_play_history(state: State<'_, AppState>) -> Result<(), String> {
    state.db.clear_play_history()
}

#[tauri::command]
pub fn delete_track(state: State<'_, AppState>, track_id: String) -> Result<(), String> {
    state.db.delete_track(&track_id)
}

#[tauri::command]
pub fn upsert_yt_track_metadata(
    state: State<'_, AppState>,
    video_id: String,
    title: String,
    artist: String,
    album: String,
    duration_secs: f64,
    thumbnail_url: String,
) -> Result<String, String> {
    let id = format!("yt:{video_id}");
    let t = Track {
        id: id.clone(),
        path: format!("ytmusic://{video_id}"),
        title,
        artist,
        album,
        album_artist: String::new(),
        genre: "YouTube Music".into(),
        year: None,
        track_number: None,
        disc_number: None,
        duration_secs,
        codec: "OPUS".into(),
        sample_rate: 48000,
        bit_depth: 16,
        bitrate_kbps: 138,
        channels: 2,
        is_lossless: false,
        is_hires: false,
        artwork_path: if thumbnail_url.is_empty() {
            None
        } else {
            Some(thumbnail_url)
        },
        replay_gain_track: None,
        replay_gain_album: None,
        is_favorite: false,
        play_count: 0,
        added_at: chrono::Utc::now().timestamp(),
        last_played_at: None,
    };
    state.db.upsert_track(&t)?;
    Ok(id)
}

#[tauri::command]
pub fn reveal_in_explorer(path: String) -> Result<(), String> {
    if path.starts_with("http") || path.starts_with("ytmusic://") {
        return Err("Only local files can be revealed in Explorer".to_string());
    }
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("explorer")
            .args(["/select,", &path])
            .spawn();
    }
    Ok(())
}

// --- Playlists ---

#[tauri::command]
pub fn list_playlists(state: State<'_, AppState>) -> Result<Vec<Playlist>, String> {
    state.db.list_playlists()
}

#[tauri::command]
pub fn create_playlist(
    state: State<'_, AppState>,
    name: String,
    description: String,
) -> Result<Playlist, String> {
    state.db.create_playlist(&name, &description)
}

#[tauri::command]
pub fn delete_playlist(state: State<'_, AppState>, playlist_id: String) -> Result<(), String> {
    state.db.delete_playlist(&playlist_id)
}

#[tauri::command]
pub fn rename_playlist(
    state: State<'_, AppState>,
    playlist_id: String,
    name: String,
    description: String,
) -> Result<(), String> {
    state.db.rename_playlist(&playlist_id, &name, &description)
}

#[tauri::command]
pub fn reorder_playlist_tracks(
    state: State<'_, AppState>,
    playlist_id: String,
    ordered_track_ids: Vec<String>,
) -> Result<(), String> {
    state.db.reorder_playlist_tracks(&playlist_id, &ordered_track_ids)
}

#[tauri::command]
pub fn add_track_to_playlist(
    state: State<'_, AppState>,
    playlist_id: String,
    track_id: String,
) -> Result<(), String> {
    state.db.add_track_to_playlist(&playlist_id, &track_id)
}

#[tauri::command]
pub fn remove_track_from_playlist(
    state: State<'_, AppState>,
    playlist_id: String,
    track_id: String,
) -> Result<(), String> {
    state.db.remove_track_from_playlist(&playlist_id, &track_id)
}

#[tauri::command]
pub fn get_playlist_tracks(state: State<'_, AppState>, playlist_id: String) -> Result<Vec<Track>, String> {
    state.db.get_playlist_tracks(&playlist_id)
}

#[tauri::command]
pub fn export_playlist_m3u(
    state: State<'_, AppState>,
    playlist_id: String,
    output_path: String,
) -> Result<usize, String> {
    let tracks = state.db.get_playlist_tracks(&playlist_id)?;
    let mut m3u = String::from("#EXTM3U\n");
    for t in &tracks {
        m3u.push_str(&format!(
            "#EXTINF:{},{} - {}\n{}\n",
            t.duration_secs.round() as i64,
            t.artist,
            t.title,
            t.path
        ));
    }
    std::fs::write(&output_path, m3u).map_err(|e| format!("Failed writing M3U8: {e}"))?;
    Ok(tracks.len())
}

// --- Hi-Res Radio, Lyrics, Analytics & Settings ---

#[tauri::command]
pub fn list_radio_stations() -> Vec<RadioStation> {
    default_hires_radio_stations()
}

#[tauri::command]
pub async fn get_lyrics(
    state: State<'_, AppState>,
    track_path: String,
    title: String,
    artist: String,
    album: String,
    duration_secs: f64,
) -> Result<LyricsResult, String> {
    Ok(resolve_lyrics(&state.db, &track_path, &title, &artist, &album, duration_secs).await)
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub async fn get_lyrics_candidates(
    state: State<'_, AppState>,
    track_path: String,
    video_id: Option<String>,
    title: String,
    artist: String,
    album: String,
    duration_secs: f64,
    force_refresh: bool,
    include_optional_providers: bool,
) -> Result<LyricsBundle, String> {
    Ok(resolve_lyrics_bundle(
        &state.db,
        &track_path,
        video_id.as_deref(),
        &title,
        &artist,
        &album,
        duration_secs,
        force_refresh,
        include_optional_providers,
    )
    .await)
}

#[tauri::command]
pub fn select_lyrics_source(
    state: State<'_, AppState>,
    track_key: String,
    source_id: String,
) -> Result<(), String> {
    state.db.set_lyrics_selected_source(&track_key, &source_id)
}

#[tauri::command]
pub fn set_lyrics_offset(
    state: State<'_, AppState>,
    track_key: String,
    offset_ms: i64,
) -> Result<(), String> {
    state.db.set_lyrics_offset(&track_key, offset_ms)
}

#[tauri::command]
pub fn import_manual_lyrics(
    state: State<'_, AppState>,
    track_key: String,
    raw_content: String,
    duration_secs: f64,
) -> Result<LyricsResult, String> {
    state.db.save_manual_lyrics(&track_key, &raw_content)?;
    state.db.set_lyrics_selected_source(&track_key, "manual")?;
    let offset_ms = state.db.get_lyrics_offset(&track_key);
    Ok(build_lyrics_result(
        "manual",
        "Manual Import",
        &raw_content,
        duration_secs,
        offset_ms,
    ))
}

#[tauri::command]
pub fn record_track_play(
    state: State<'_, AppState>,
    track_id: String,
    played_secs: f64,
) -> Result<(), String> {
    state.db.record_play(&track_id, played_secs)
}

#[tauri::command]
pub fn get_wrapped_stats(state: State<'_, AppState>, period: String) -> Result<WrappedStats, String> {
    state.db.get_wrapped_stats(&period)
}

fn is_allowed_ui_setting_key(key: &str) -> bool {
    matches!(
        key,
        "collab_theme_id" | "color_scheme_mode" | "custom_themes_json" | "app_settings_json"
    )
}

#[tauri::command]
pub fn get_setting(state: State<'_, AppState>, key: String) -> Option<String> {
    if !is_allowed_ui_setting_key(&key) {
        return None;
    }
    state.db.get_setting(&key)
}

pub fn allow_theme_wallpapers_in_scope(app: &tauri::AppHandle, themes_json: &str) {
    const IMAGE_EXTS: &[&str] = &["png", "jpg", "jpeg", "webp", "gif"];
    if let Ok(items) = serde_json::from_str::<Vec<serde_json::Value>>(themes_json) {
        let scope = app.asset_protocol_scope();
        for item in items {
            if let Some(url) = item.get("wallpaperUrl").and_then(|v| v.as_str()) {
                let trimmed = url.trim();
                if trimmed.starts_with("http://")
                    || trimmed.starts_with("https://")
                    || trimmed.starts_with("data:")
                {
                    continue;
                }
                let p = Path::new(trimmed);
                let is_img = p
                    .extension()
                    .and_then(|e| e.to_str())
                    .map(|e| IMAGE_EXTS.contains(&e.to_ascii_lowercase().as_str()))
                    .unwrap_or(false);
                if is_img && p.is_file() {
                    let _ = scope.allow_file(p);
                }
            }
        }
    }
}

#[tauri::command]
pub fn set_setting(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    key: String,
    value: String,
) -> Result<(), String> {
    if !is_allowed_ui_setting_key(&key) {
        return Err(format!("Disallowed UI setting key: {key}"));
    }
    if key == "custom_themes_json" {
        allow_theme_wallpapers_in_scope(&app, &value);
    }
    state.db.set_setting(&key, &value)
}

#[tauri::command]
pub fn clear_app_cache(state: State<'_, AppState>) -> Result<String, String> {
    let cleared = state.db.clear_lyrics_cache()?;
    Ok(format!("Cleared {cleared} cached lyrics entries"))
}

#[tauri::command]
pub fn start_window_drag(window: tauri::Window) -> Result<(), String> {
    window
        .start_dragging()
        .map_err(|e| format!("Failed starting window drag: {e}"))
}

#[tauri::command]
pub fn google_oauth_get_status(state: State<'_, AppState>) -> GoogleOAuthStatus {
    get_google_status(&state.db)
}

#[tauri::command]
pub async fn google_oauth_connect(
    state: State<'_, AppState>,
    client_id: String,
    client_secret: String,
) -> Result<GoogleOAuthStatus, String> {
    connect_google_oauth(&state.db, &client_id, &client_secret).await
}

#[tauri::command]
pub async fn google_oauth_sync(state: State<'_, AppState>) -> Result<GoogleSyncSummary, String> {
    sync_youtube_library(&state.db).await
}

#[tauri::command]
pub fn google_oauth_disconnect(state: State<'_, AppState>) -> Result<(), String> {
    disconnect_google(&state.db)
}

#[tauri::command]
pub fn google_oauth_clear_secret(state: State<'_, AppState>) -> Result<GoogleOAuthStatus, String> {
    clear_google_client_secret(&state.db)
}

// --- 1-Click Official YouTube Music Sign-In Window & Local Session Sync ---

#[tauri::command]
pub fn ytm_auth_get_status(state: State<'_, AppState>) -> YtmAuthStatus {
    get_ytm_auth_status(&state.db)
}

#[tauri::command]
pub async fn ytm_auth_open_login(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(existing) = app.get_webview_window("ytm-login") {
        let _ = existing.show();
        let _ = existing.unminimize();
        let _ = existing.set_focus();
        return Ok(());
    }
    let url: tauri::Url = "https://music.youtube.com/"
        .parse()
        .map_err(|e| format!("Invalid login URL: {e}"))?;

    let win = WebviewWindowBuilder::new(&app, "ytm-login", WebviewUrl::External(url))
        .title("YouTube Music — Sign In (Harmonic)")
        .inner_size(960.0, 720.0)
        .decorations(true)
        .resizable(true)
        .visible(true)
        .center()
        .build()
        .map_err(|e| format!("Failed opening login window: {e}"))?;
    let _ = win.set_focus();
    Ok(())
}

#[tauri::command]
pub async fn ytm_auth_complete_login(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<YtmAuthStatus, String> {
    let win = app
        .get_webview_window("ytm-login")
        .ok_or_else(|| "Login window is not open. Click 'Login YouTube Music' first.".to_string())?;

    let ytm_url: tauri::Url = "https://music.youtube.com/".parse().unwrap();
    let cookies = win
        .cookies_for_url(ytm_url)
        .map_err(|e| format!("Could not read YouTube Music session cookies: {e}"))?;

    let mut pairs = Vec::new();
    let mut sapisid = String::new();
    for c in &cookies {
        let name = c.name();
        let val = c.value();
        if name == "SAPISID" || (sapisid.is_empty() && name == "__Secure-3PAPISID") {
            sapisid = val.to_string();
        }
        pairs.push(format!("{name}={val}"));
    }

    if sapisid.is_empty() {
        return Err(
            "Sign-in not detected yet. Please finish signing into your Google account in the popup window until YouTube Music loads, then click 'Confirm & Sync'."
                .to_string(),
        );
    }

    let mut stored = load_ytm_session(&state.db);
    stored.cookie_header = pairs.join("; ");
    stored.sapisid = sapisid;
    if stored.account_name.is_empty() {
        stored.account_name = "YouTube Music Account".to_string();
    }
    stored.connected_at = chrono::Utc::now().timestamp();
    save_ytm_session(&state.db, &stored)?;

    let _ = win.close();
    Ok(get_ytm_auth_status(&state.db))
}

#[tauri::command]
pub async fn ytm_auth_sync(state: State<'_, AppState>) -> Result<YtmSyncSummary, String> {
    sync_ytm_account(&state.db).await
}

#[tauri::command]
pub fn ytm_auth_disconnect(state: State<'_, AppState>) -> Result<(), String> {
    disconnect_ytm_auth(&state.db)
}

/// 1-Click alternative: imports your existing YouTube Music session cookies directly from
/// Chrome / Edge / Firefox / Brave using the local yt-dlp helper (zero popup needed).
#[tauri::command]
pub async fn ytm_auth_import_from_browser(
    state: State<'_, AppState>,
    browser: String,
) -> Result<YtmAuthStatus, String> {
    let b = browser.trim().to_lowercase();
    if !matches!(b.as_str(), "edge" | "chrome" | "firefox" | "brave" | "opera" | "vivaldi") {
        return Err("Unsupported browser. Choose Edge, Chrome, Firefox, or Brave.".to_string());
    }
    let ytdlp = ensure_ytdlp().await?;
    let private_dir = state
        .db
        .artwork_dir
        .parent()
        .map(|p| p.to_path_buf())
        .unwrap_or_else(std::env::temp_dir);
    let tmp_cookies = private_dir.join(format!("vx_ytm_ck_{}.txt", uuid::Uuid::new_v4()));
    let tmp_clone = tmp_cookies.clone();
    let b_clone = b.clone();

    let raw_file = tokio::task::spawn_blocking(move || -> Result<String, String> {
        let mut cmd = std::process::Command::new(&ytdlp);
        cmd.args([
            "--cookies-from-browser",
            &b_clone,
            "--cookies",
            tmp_clone.to_str().unwrap_or("cookies.txt"),
            "--skip-download",
            "--no-warnings",
            "--playlist-items",
            "0",
            "https://music.youtube.com/",
        ]);
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x08000000);
        }
        let out_res = cmd.output();
        let content = std::fs::read_to_string(&tmp_clone).unwrap_or_default();
        let _ = std::fs::remove_file(&tmp_clone);
        let out = out_res.map_err(|e| format!("Failed launching yt-dlp cookie reader: {e}"))?;
        if content.trim().is_empty() {
            let err = String::from_utf8_lossy(&out.stderr);
            return Err(format!(
                "Could not read cookies from {b_clone}. Make sure you are signed into music.youtube.com in {b_clone} (close {b_clone} briefly if cookie DB is locked). {}",
                err.lines().last().unwrap_or("")
            ));
        }
        Ok(content)
    })
    .await
    .map_err(|e| format!("Cookie import thread error: {e}"))??;

    let mut pairs = Vec::new();
    let mut sapisid = String::new();
    for line in raw_file.lines() {
        let l = line.trim();
        if l.is_empty() || l.starts_with('#') {
            continue;
        }
        let cols: Vec<&str> = l.split('\t').collect();
        if cols.len() >= 7 {
            let domain = cols[0];
            if domain.contains("youtube.com") || domain.contains("google.com") {
                let name = cols[5];
                let val = cols[6];
                if name == "SAPISID" || (sapisid.is_empty() && name == "__Secure-3PAPISID") {
                    sapisid = val.to_string();
                }
                pairs.push(format!("{name}={val}"));
            }
        }
    }

    if sapisid.is_empty() {
        return Err(format!(
            "No active YouTube Music login found in {b}. Please sign into https://music.youtube.com in {b} first, then try again."
        ));
    }

    let mut stored = load_ytm_session(&state.db);
    stored.cookie_header = pairs.join("; ");
    stored.sapisid = sapisid;
    stored.account_name = format!("YouTube Music ({})", b.to_uppercase());
    stored.connected_at = chrono::Utc::now().timestamp();
    save_ytm_session(&state.db, &stored)?;

    Ok(get_ytm_auth_status(&state.db))
}
