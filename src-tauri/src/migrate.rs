//! One-time migration of data left behind by the old "Voxtrona" name.
use std::path::Path;

const OLD_SERVICE: &str = "com.voxtrona.desktop";
const NEW_SERVICE: &str = "com.harmonic.desktop";
const KEYS: &[&str] = &[
    "google_oauth_client_secret",
    "google_oauth_access_token",
    "google_oauth_refresh_token",
    "lossless_bridge_password",
    "ytm_session_cookie_header",
    "ytm_session_sapisid",
];

fn move_if_missing(from: &Path, to: &Path) {
    if from.exists() && !to.exists() {
        if let Some(parent) = to.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let _ = std::fs::rename(from, to);
    }
}

fn copy_secret(key: &str) -> Option<String> {
    let old = keyring::Entry::new(OLD_SERVICE, key).ok()?;
    let new = keyring::Entry::new(NEW_SERVICE, key).ok()?;
    if new.get_password().is_ok() {
        return None;
    }
    let raw = old.get_password().ok()?;
    new.set_password(&raw).ok()?;
    Some(raw)
}

/// Must run before the webview / database are opened.
pub fn run_legacy_migration() {
    // 1) App data (SQLite library, artwork, yt-dlp bin)
    if let Some(data) = dirs::data_dir() {
        let old_dir = data.join("VoxtronaDesktop");
        let new_dir = data.join("HarmonicDesktop");
        move_if_missing(&old_dir, &new_dir);
        for suffix in ["", "-wal", "-shm"] {
            move_if_missing(
                &new_dir.join(format!("voxtrona.db{suffix}")),
                &new_dir.join(format!("harmonic.db{suffix}")),
            );
        }
    }
    // 2) WebView data (localStorage: settings, favorites, history, sync config)
    if let Some(local) = dirs::data_local_dir() {
        move_if_missing(&local.join("com.voxtrona.desktop"), &local.join("com.harmonic.desktop"));
    }
    // 3) OS keyring secrets (incl. chunked overflow entries)
    for key in KEYS {
        if let Some(raw) = copy_secret(key) {
            if let Some(rest) = raw.strip_prefix("__vx_chunked__:") {
                if let Some((count, _)) = rest.split_once(':') {
                    if let Ok(n) = count.parse::<usize>() {
                        for i in 1..n {
                            copy_secret(&format!("{key}#{i}"));
                        }
                    }
                }
            }
        }
    }
}