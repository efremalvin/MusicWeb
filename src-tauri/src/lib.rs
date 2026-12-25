pub mod audio;
pub mod commands;
pub mod google_oauth;
pub mod library;
pub mod lyrics;
pub mod os;
pub mod ytmusic;

use std::sync::Arc;
use parking_lot::Mutex;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager};

use crate::audio::engine::{AudioCommand, AudioEngineHandle};
use crate::audio::types::DspConfig;
use crate::commands::AppState;
use crate::library::db::LibraryDb;
use crate::os::smtc::SmtcManager;
use crate::ytmusic::models::LosslessBridgeConfig;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            let db = Arc::new(LibraryDb::open_default().expect("Failed to open Voxtrona SQLite DB"));
            let engine = AudioEngineHandle::spawn(app.handle().clone());

            // Restore persisted DSP config if present
            if let Some(saved_json) = db.get_setting("dsp_config") {
                if let Ok(cfg) = serde_json::from_str::<DspConfig>(&saved_json) {
                    engine.send(AudioCommand::UpdateDsp(cfg));
                }
            }

            let smtc = Mutex::new(SmtcManager::new(app.handle().clone()));
            let bridge_cfg = db
                .get_setting("lossless_bridge_config")
                .and_then(|j| serde_json::from_str::<LosslessBridgeConfig>(&j).ok())
                .unwrap_or_default();

            app.manage(AppState {
                engine,
                db,
                smtc,
                bridge_cfg: Mutex::new(bridge_cfg),
            });

            // Build Windows System Tray menu
            let show_item = MenuItem::with_id(app, "show", "Show Voxtrona Music", true, None::<&str>)?;
            let toggle_item = MenuItem::with_id(app, "toggle", "Play / Pause", true, None::<&str>)?;
            let next_item = MenuItem::with_id(app, "next", "Next Track", true, None::<&str>)?;
            let prev_item = MenuItem::with_id(app, "prev", "Previous Track", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit Voxtrona", true, None::<&str>)?;

            let tray_menu = Menu::with_items(
                app,
                &[&show_item, &toggle_item, &next_item, &prev_item, &quit_item],
            )?;

            let mut tray_builder = TrayIconBuilder::with_id("voxtrona-tray")
                .menu(&tray_menu)
                .tooltip("Voxtrona Music — Audiophile Desktop Studio");

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            let _tray = tray_builder
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.unminimize();
                            let _ = win.set_focus();
                        }
                    }
                    "toggle" => {
                        let _ = app.emit("voxtrona:media-key", "toggle");
                    }
                    "next" => {
                        let _ = app.emit("voxtrona:media-key", "next");
                    }
                    "prev" => {
                        let _ = app.emit("voxtrona:media-key", "previous");
                    }
                    "quit" => {
                        if let Some(state) = app.try_state::<AppState>() {
                            state.engine.send(AudioCommand::Shutdown);
                        }
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.unminimize();
                            let _ = win.set_focus();
                        }
                    }
                })
                .build(app)?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::play_track,
            commands::play_stream,
            commands::yt_search,
            commands::yt_home,
            commands::yt_watch_next,
            commands::yt_related,
            commands::yt_explore_charts,
            commands::yt_recommended_playlists,
            commands::yt_playlist_tracks,
            commands::check_yt_quality,
            commands::invalidate_yt_cache,
            commands::play_yt_track,
            commands::download_yt_flac,
            commands::get_lossless_bridge_config,
            commands::set_lossless_bridge_config,
            commands::get_streaming_tools_status,
            commands::bootstrap_ytdlp,
            commands::preload_next_track,
            commands::pause_playback,
            commands::resume_playback,
            commands::stop_playback,
            commands::seek_playback,
            commands::set_volume,
            commands::set_muted,
            commands::get_playback_state,
            commands::get_dsp_config,
            commands::set_dsp_config,
            commands::get_eq_curve,
            commands::list_audio_devices,
            commands::list_dsp_presets,
            commands::save_dsp_preset,
            commands::delete_dsp_preset,
            commands::scan_folder,
            commands::import_files,
            commands::rescan_all_folders,
            commands::list_watched_folders,
            commands::remove_watched_folder,
            commands::list_tracks,
            commands::list_favorite_tracks,
            commands::list_most_played,
            commands::list_recently_played,
            commands::clear_play_history,
            commands::toggle_favorite,
            commands::delete_track,
            commands::upsert_yt_track_metadata,
            commands::reveal_in_explorer,
            commands::list_playlists,
            commands::create_playlist,
            commands::delete_playlist,
            commands::rename_playlist,
            commands::reorder_playlist_tracks,
            commands::add_track_to_playlist,
            commands::remove_track_from_playlist,
            commands::get_playlist_tracks,
            commands::export_playlist_m3u,
            commands::list_radio_stations,
            commands::get_lyrics,
            commands::get_lyrics_candidates,
            commands::select_lyrics_source,
            commands::set_lyrics_offset,
            commands::import_manual_lyrics,
            commands::record_track_play,
            commands::get_wrapped_stats,
            commands::get_setting,
            commands::set_setting,
            commands::clear_app_cache,
            commands::start_window_drag,
            commands::google_oauth_get_status,
            commands::google_oauth_connect,
            commands::google_oauth_sync,
            commands::google_oauth_disconnect,
            commands::ytm_auth_get_status,
            commands::ytm_auth_open_login,
            commands::ytm_auth_complete_login,
            commands::ytm_auth_sync,
            commands::ytm_auth_disconnect,
            commands::ytm_auth_import_from_browser,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Voxtrona Music Desktop");
}
