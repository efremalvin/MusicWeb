use tauri::{AppHandle, Emitter};

#[cfg(target_os = "windows")]
use souvlaki::{MediaControlEvent, MediaControls, MediaMetadata, MediaPlayback, PlatformConfig};
use crate::os::taskbar::TaskbarThumbControls;

pub struct SmtcManager {
    #[cfg(target_os = "windows")]
    controls: Option<MediaControls>,
    taskbar: TaskbarThumbControls,
}

impl SmtcManager {
    pub fn new(app: AppHandle) -> Self {
        #[cfg(target_os = "windows")]
        {
            use raw_window_handle::{HasWindowHandle, RawWindowHandle};
            use tauri::Manager;

            let hwnd = app.get_webview_window("main").and_then(|w| {
                w.window_handle().ok().and_then(|h| match h.as_raw() {
                    RawWindowHandle::Win32(win32) => Some(win32.hwnd.get() as *mut std::ffi::c_void),
                    _ => None,
                })
            });

            let taskbar = TaskbarThumbControls::new(app.clone(), hwnd);

            let config = PlatformConfig {
                dbus_name: "voxtrona_desktop",
                display_name: "Voxtrona Music",
                hwnd,
            };

            let mut controls = MediaControls::new(config).ok();
            if let Some(ref mut ctrl) = controls {
                let app_clone = app.clone();
                let _ = ctrl.attach(move |event: MediaControlEvent| {
                    let action = match event {
                        MediaControlEvent::Play => Some("play"),
                        MediaControlEvent::Pause => Some("pause"),
                        MediaControlEvent::Toggle => Some("toggle"),
                        MediaControlEvent::Next => Some("next"),
                        MediaControlEvent::Previous => Some("previous"),
                        MediaControlEvent::Stop => Some("stop"),
                        _ => None,
                    };
                    if let Some(act) = action {
                        let _ = app_clone.emit("voxtrona:media-key", act);
                    }
                });
            }
            return Self { controls, taskbar };
        }
        #[cfg(not(target_os = "windows"))]
        {
            let taskbar = TaskbarThumbControls::new(app, None);
            Self { taskbar }
        }
    }

    pub fn update_metadata(&mut self, title: &str, artist: &str, album: &str, duration_secs: f64) {
        #[cfg(target_os = "windows")]
        if let Some(ref mut ctrl) = self.controls {
            let _ = ctrl.set_metadata(MediaMetadata {
                title: Some(title),
                artist: Some(artist),
                album: Some(album),
                duration: if duration_secs > 0.1 {
                    Some(std::time::Duration::from_secs_f64(duration_secs))
                } else {
                    None
                },
                cover_url: None,
            });
        }
        #[cfg(not(target_os = "windows"))]
        let _ = (title, artist, album, duration_secs);
    }

    pub fn update_playback(&mut self, playing: bool) {
        self.taskbar.set_playing(playing);
        #[cfg(target_os = "windows")]
        if let Some(ref mut ctrl) = self.controls {
            let state = if playing {
                MediaPlayback::Playing { progress: None }
            } else {
                MediaPlayback::Paused { progress: None }
            };
            let _ = ctrl.set_playback(state);
        }
        #[cfg(not(target_os = "windows"))]
        let _ = playing;
    }
}
