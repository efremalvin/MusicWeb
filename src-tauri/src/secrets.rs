use keyring::Entry;
use serde_json::Value;

use crate::library::db::LibraryDb;

const SERVICE_NAME: &str = "com.harmonic.desktop";
/// Windows Credential Manager caps a single UTF-16 credential blob at 2,560 bytes (~1,280 chars).
/// Chunking at 900 chars keeps every OS keyring entry safely below platform limits.
const CHUNK_CHAR_LIMIT: usize = 900;
const CHUNK_PREFIX: &str = "__vx_chunked__:";

pub const KEY_GOOGLE_CLIENT_SECRET: &str = "google_oauth_client_secret";
pub const KEY_GOOGLE_ACCESS_TOKEN: &str = "google_oauth_access_token";
pub const KEY_GOOGLE_REFRESH_TOKEN: &str = "google_oauth_refresh_token";
pub const KEY_LOSSLESS_BRIDGE_PASSWORD: &str = "lossless_bridge_password";
pub const KEY_YTM_COOKIE_HEADER: &str = "ytm_session_cookie_header";
pub const KEY_YTM_SAPISID: &str = "ytm_session_sapisid";

fn entry_for(key: &str) -> Result<Entry, String> {
    Entry::new(SERVICE_NAME, key).map_err(|e| format!("Keyring entry error ({key}): {e}"))
}

fn delete_single(key: &str) -> Result<(), String> {
    let entry = entry_for(key)?;
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!("Keyring delete error ({key}): {e}")),
    }
}

fn parse_chunk_header(raw: &str) -> Option<(usize, &str)> {
    let rest = raw.strip_prefix(CHUNK_PREFIX)?;
    let (count_str, first_chunk) = rest.split_once(':')?;
    let count = count_str.parse::<usize>().ok()?;
    Some((count, first_chunk))
}

pub fn set(key: &str, secret: &str) -> Result<(), String> {
    if secret.is_empty() {
        return delete(key);
    }

    // Remove any stale overflow chunks from a previous larger value before writing
    let _ = delete_overflow_chunks(key);

    let chars: Vec<char> = secret.chars().collect();
    if chars.len() <= CHUNK_CHAR_LIMIT {
        return entry_for(key)?
            .set_password(secret)
            .map_err(|e| format!("Keyring write error ({key}): {e}"));
    }

    let chunks: Vec<String> = chars
        .chunks(CHUNK_CHAR_LIMIT)
        .map(|c| c.iter().collect())
        .collect();
    let count = chunks.len();

    for (idx, chunk) in chunks.iter().enumerate().skip(1) {
        let chunk_key = format!("{key}#{idx}");
        entry_for(&chunk_key)?
            .set_password(chunk)
            .map_err(|e| format!("Keyring chunk write error ({chunk_key}): {e}"))?;
    }

    let head = format!("{CHUNK_PREFIX}{count}:{}", chunks[0]);
    entry_for(key)?
        .set_password(&head)
        .map_err(|e| format!("Keyring head write error ({key}): {e}"))
}

pub fn get(key: &str) -> Option<String> {
    let raw = match entry_for(key).ok()?.get_password() {
        Ok(v) if !v.is_empty() => v,
        _ => return None,
    };

    if let Some((count, first_chunk)) = parse_chunk_header(&raw) {
        let mut out = String::from(first_chunk);
        for idx in 1..count {
            let chunk_key = format!("{key}#{idx}");
            let part = entry_for(&chunk_key).ok()?.get_password().ok()?;
            out.push_str(&part);
        }
        Some(out)
    } else {
        Some(raw)
    }
}

pub fn has(key: &str) -> bool {
    get(key).map(|s| !s.is_empty()).unwrap_or(false)
}

fn delete_overflow_chunks(key: &str) -> Result<(), String> {
    if let Ok(entry) = entry_for(key) {
        if let Ok(raw) = entry.get_password() {
            if let Some((count, _)) = parse_chunk_header(&raw) {
                for idx in 1..count {
                    let _ = delete_single(&format!("{key}#{idx}"));
                }
            }
        }
    }
    Ok(())
}

pub fn delete(key: &str) -> Result<(), String> {
    let _ = delete_overflow_chunks(key);
    delete_single(key)
}

/// One-time startup migration: moves any legacy plaintext secrets from SQLite `settings` JSON
/// into the OS keyring, then scrubs the plaintext fields from SQLite.
pub fn migrate_plaintext_secrets(db: &LibraryDb) {
    // 1. Lossless Bridge password (`lossless_bridge_config`)
    if let Some(raw) = db.get_setting("lossless_bridge_config") {
        if let Ok(mut val) = serde_json::from_str::<Value>(&raw) {
            let legacy_pw = val
                .get("password")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if !legacy_pw.is_empty() {
                if set(KEY_LOSSLESS_BRIDGE_PASSWORD, &legacy_pw).is_ok() {
                    if let Some(obj) = val.as_object_mut() {
                        obj.insert("password".to_string(), Value::String(String::new()));
                        obj.insert("has_password".to_string(), Value::Bool(true));
                    }
                    if let Ok(cleaned) = serde_json::to_string(&val) {
                        let _ = db.set_setting("lossless_bridge_config", &cleaned);
                    }
                }
            }
        }
    }

    // 2. Google OAuth client_secret, access_token & refresh_token (`google_oauth_state_v1`)
    if let Some(raw) = db.get_setting("google_oauth_state_v1") {
        if let Ok(mut val) = serde_json::from_str::<Value>(&raw) {
            let cs = val
                .get("client_secret")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let at = val
                .get("access_token")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let rt = val
                .get("refresh_token")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();

            if !cs.is_empty() || !at.is_empty() || !rt.is_empty() {
                let ok_cs = cs.is_empty() || set(KEY_GOOGLE_CLIENT_SECRET, &cs).is_ok();
                let ok_at = at.is_empty() || set(KEY_GOOGLE_ACCESS_TOKEN, &at).is_ok();
                let ok_rt = rt.is_empty() || set(KEY_GOOGLE_REFRESH_TOKEN, &rt).is_ok();

                if ok_cs && ok_at && ok_rt {
                    if let Some(obj) = val.as_object_mut() {
                        obj.remove("client_secret");
                        obj.remove("access_token");
                        obj.remove("refresh_token");
                    }
                    if let Ok(cleaned) = serde_json::to_string(&val) {
                        let _ = db.set_setting("google_oauth_state_v1", &cleaned);
                    }
                }
            }
        }
    }

    // 3. YouTube Music session cookies & SAPISID (`ytm_session_v1`)
    if let Some(raw) = db.get_setting("ytm_session_v1") {
        if let Ok(mut val) = serde_json::from_str::<Value>(&raw) {
            let ch = val
                .get("cookie_header")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let sap = val
                .get("sapisid")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();

            if !ch.is_empty() || !sap.is_empty() {
                let ok_ch = ch.is_empty() || set(KEY_YTM_COOKIE_HEADER, &ch).is_ok();
                let ok_sap = sap.is_empty() || set(KEY_YTM_SAPISID, &sap).is_ok();

                if ok_ch && ok_sap {
                    if let Some(obj) = val.as_object_mut() {
                        obj.remove("cookie_header");
                        obj.remove("sapisid");
                    }
                    if let Ok(cleaned) = serde_json::to_string(&val) {
                        let _ = db.set_setting("ytm_session_v1", &cleaned);
                    }
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::google_oauth::GoogleOAuthStored;
    use crate::ytmusic::auth::YtmSessionStored;
    use crate::ytmusic::models::LosslessBridgeConfig;

    #[test]
    fn keyring_short_and_chunked_roundtrip() {
        let short_key = "__test_vx_short_secret__";
        let chunk_key = "__test_vx_chunked_secret__";

        set(short_key, "GOCSPX-test-secret-123").expect("short write failed");
        assert_eq!(get(short_key).as_deref(), Some("GOCSPX-test-secret-123"));
        delete(short_key).expect("short delete failed");
        assert_eq!(get(short_key), None);

        let large_cookie = "SAPISID=abc123xyz; ".repeat(140); // > 2,500 chars (> Windows 2,560-byte blob limit)
        set(chunk_key, &large_cookie).expect("chunked write failed");
        assert_eq!(get(chunk_key).as_deref(), Some(large_cookie.as_str()));
        delete(chunk_key).expect("chunked delete failed");
        assert_eq!(get(chunk_key), None);
    }

    #[test]
    fn serialized_configs_never_leak_plaintext_secrets() {
        let oauth = GoogleOAuthStored {
            client_id: "cid.apps.googleusercontent.com".into(),
            client_secret: "SUPER_SECRET_GOCSPX".into(),
            access_token: "ya29.SUPER_SECRET_ACCESS".into(),
            refresh_token: "1//SUPER_SECRET_REFRESH".into(),
            ..Default::default()
        };
        let oauth_json = serde_json::to_string(&oauth).unwrap();
        assert!(!oauth_json.contains("SUPER_SECRET"));

        let ytm = YtmSessionStored {
            cookie_header: "SID=SUPER_SECRET_COOKIE".into(),
            sapisid: "SUPER_SECRET_SAPISID".into(),
            account_name: "Audiophile".into(),
            ..Default::default()
        };
        let ytm_json = serde_json::to_string(&ytm).unwrap();
        assert!(!ytm_json.contains("SUPER_SECRET"));

        let mut bridge = LosslessBridgeConfig::default();
        bridge.password = "SUPER_SECRET_SUBSONIC_PW".into();
        let sanitized = bridge.sanitized();
        assert!(sanitized.has_password);
        assert!(sanitized.password.is_empty());
        let bridge_json = serde_json::to_string(&sanitized).unwrap();
        assert!(!bridge_json.contains("SUPER_SECRET"));
    }
}
