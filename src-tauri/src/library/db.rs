use std::path::{Path, PathBuf};
use chrono::{Datelike, Local, TimeZone, Utc};
use parking_lot::Mutex;
use rusqlite::{params, Connection};
use uuid::Uuid;

use crate::audio::types::DspConfig;
use crate::library::models::{
    DspPresetRecord, FormatStat, Playlist, TopItem, Track, WrappedStats,
};

pub struct LibraryDb {
    conn: Mutex<Connection>,
    pub artwork_dir: PathBuf,
}

impl LibraryDb {
    pub fn open_default() -> Result<Self, String> {
        let base = dirs::data_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join("VoxtronaDesktop");
        std::fs::create_dir_all(&base).map_err(|e| format!("Failed creating data dir: {e}"))?;
        let artwork_dir = base.join("artwork");
        std::fs::create_dir_all(&artwork_dir)
            .map_err(|e| format!("Failed creating artwork dir: {e}"))?;
        let db_path = base.join("voxtrona.db");
        let conn = Connection::open(&db_path).map_err(|e| format!("SQLite open error: {e}"))?;
        let db = Self {
            conn: Mutex::new(conn),
            artwork_dir,
        };
        db.init_schema()?;
        Ok(db)
    }

    #[cfg(test)]
    pub fn open_in_memory() -> Result<Self, String> {
        let conn = Connection::open_in_memory().map_err(|e| format!("{e}"))?;
        let db = Self {
            conn: Mutex::new(conn),
            artwork_dir: std::env::temp_dir().join("voxtrona-test-art"),
        };
        db.init_schema()?;
        Ok(db)
    }

    fn init_schema(&self) -> Result<(), String> {
        let conn = self.conn.lock();
        conn.execute_batch(
            "
            PRAGMA journal_mode = WAL;
            PRAGMA foreign_keys = ON;

            CREATE TABLE IF NOT EXISTS tracks (
                id TEXT PRIMARY KEY,
                path TEXT UNIQUE NOT NULL,
                title TEXT NOT NULL,
                artist TEXT NOT NULL,
                album TEXT NOT NULL,
                album_artist TEXT NOT NULL,
                genre TEXT NOT NULL,
                year INTEGER,
                track_number INTEGER,
                disc_number INTEGER,
                duration_secs REAL NOT NULL,
                codec TEXT NOT NULL,
                sample_rate INTEGER NOT NULL,
                bit_depth INTEGER NOT NULL,
                bitrate_kbps INTEGER NOT NULL,
                channels INTEGER NOT NULL,
                is_lossless INTEGER NOT NULL,
                is_hires INTEGER NOT NULL,
                artwork_path TEXT,
                replay_gain_track REAL,
                replay_gain_album REAL,
                is_favorite INTEGER NOT NULL DEFAULT 0,
                play_count INTEGER NOT NULL DEFAULT 0,
                added_at INTEGER NOT NULL,
                last_played_at INTEGER
            );

            CREATE TABLE IF NOT EXISTS watched_folders (
                path TEXT PRIMARY KEY,
                added_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS playlists (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                created_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS playlist_tracks (
                playlist_id TEXT NOT NULL,
                track_id TEXT NOT NULL,
                position INTEGER NOT NULL,
                PRIMARY KEY (playlist_id, track_id),
                FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
                FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS play_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                track_id TEXT NOT NULL,
                title TEXT NOT NULL,
                artist TEXT NOT NULL,
                album TEXT NOT NULL,
                codec TEXT NOT NULL,
                is_lossless INTEGER NOT NULL,
                is_hires INTEGER NOT NULL,
                played_secs REAL NOT NULL,
                played_at INTEGER NOT NULL,
                hour_of_day INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS lyrics_cache (
                cache_key TEXT PRIMARY KEY,
                source TEXT NOT NULL,
                synced INTEGER NOT NULL,
                raw_text TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS dsp_presets (
                id TEXT PRIMARY KEY,
                name TEXT UNIQUE NOT NULL,
                category TEXT NOT NULL,
                config_json TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist);
            CREATE INDEX IF NOT EXISTS idx_tracks_album ON tracks(album);
            CREATE INDEX IF NOT EXISTS idx_history_played_at ON play_history(played_at);
            ",
        )
        .map_err(|e| format!("Schema init error: {e}"))
    }

    pub fn upsert_track(&self, t: &Track) -> Result<(), String> {
        let conn = self.conn.lock();
        conn.execute(
            "INSERT INTO tracks (
                id, path, title, artist, album, album_artist, genre, year,
                track_number, disc_number, duration_secs, codec, sample_rate,
                bit_depth, bitrate_kbps, channels, is_lossless, is_hires,
                artwork_path, replay_gain_track, replay_gain_album,
                is_favorite, play_count, added_at, last_played_at
            ) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24,?25)
            ON CONFLICT(path) DO UPDATE SET
                title=excluded.title,
                artist=excluded.artist,
                album=excluded.album,
                album_artist=excluded.album_artist,
                genre=excluded.genre,
                year=excluded.year,
                track_number=excluded.track_number,
                disc_number=excluded.disc_number,
                duration_secs=excluded.duration_secs,
                codec=excluded.codec,
                sample_rate=excluded.sample_rate,
                bit_depth=excluded.bit_depth,
                bitrate_kbps=excluded.bitrate_kbps,
                channels=excluded.channels,
                is_lossless=excluded.is_lossless,
                is_hires=excluded.is_hires,
                artwork_path=COALESCE(excluded.artwork_path, tracks.artwork_path),
                replay_gain_track=excluded.replay_gain_track,
                replay_gain_album=excluded.replay_gain_album",
            params![
                t.id,
                t.path,
                t.title,
                t.artist,
                t.album,
                t.album_artist,
                t.genre,
                t.year,
                t.track_number,
                t.disc_number,
                t.duration_secs,
                t.codec,
                t.sample_rate,
                t.bit_depth,
                t.bitrate_kbps,
                t.channels,
                t.is_lossless as i32,
                t.is_hires as i32,
                t.artwork_path,
                t.replay_gain_track,
                t.replay_gain_album,
                t.is_favorite as i32,
                t.play_count,
                t.added_at,
                t.last_played_at,
            ],
        )
        .map_err(|e| format!("Upsert track error: {e}"))?;
        Ok(())
    }

    fn map_track(row: &rusqlite::Row<'_>) -> rusqlite::Result<Track> {
        Ok(Track {
            id: row.get(0)?,
            path: row.get(1)?,
            title: row.get(2)?,
            artist: row.get(3)?,
            album: row.get(4)?,
            album_artist: row.get(5)?,
            genre: row.get(6)?,
            year: row.get(7)?,
            track_number: row.get(8)?,
            disc_number: row.get(9)?,
            duration_secs: row.get(10)?,
            codec: row.get(11)?,
            sample_rate: row.get(12)?,
            bit_depth: row.get(13)?,
            bitrate_kbps: row.get(14)?,
            channels: row.get(15)?,
            is_lossless: row.get::<_, i32>(16)? != 0,
            is_hires: row.get::<_, i32>(17)? != 0,
            artwork_path: row.get(18)?,
            replay_gain_track: row.get(19)?,
            replay_gain_album: row.get(20)?,
            is_favorite: row.get::<_, i32>(21)? != 0,
            play_count: row.get(22)?,
            added_at: row.get(23)?,
            last_played_at: row.get(24)?,
        })
    }

    pub fn list_tracks(&self) -> Result<Vec<Track>, String> {
        let conn = self.conn.lock();
        let mut stmt = conn
            .prepare(
                "SELECT id, path, title, artist, album, album_artist, genre, year,
                        track_number, disc_number, duration_secs, codec, sample_rate,
                        bit_depth, bitrate_kbps, channels, is_lossless, is_hires,
                        artwork_path, replay_gain_track, replay_gain_album,
                        is_favorite, play_count, added_at, last_played_at
                 FROM tracks
                 WHERE path NOT LIKE 'ytmusic://%'
                 ORDER BY artist COLLATE NOCASE, album COLLATE NOCASE, COALESCE(disc_number, 1), COALESCE(track_number, 999), title COLLATE NOCASE",
            )
            .map_err(|e| format!("{e}"))?;
        let rows = stmt
            .query_map([], Self::map_track)
            .map_err(|e| format!("{e}"))?;
        let mut out = Vec::new();
        for r in rows {
            if let Ok(t) = r {
                out.push(t);
            }
        }
        Ok(out)
    }

    pub fn list_favorite_tracks(&self) -> Result<Vec<Track>, String> {
        let conn = self.conn.lock();
        let mut stmt = conn
            .prepare(
                "SELECT id, path, title, artist, album, album_artist, genre, year,
                        track_number, disc_number, duration_secs, codec, sample_rate,
                        bit_depth, bitrate_kbps, channels, is_lossless, is_hires,
                        artwork_path, replay_gain_track, replay_gain_album,
                        is_favorite, play_count, added_at, last_played_at
                 FROM tracks
                 WHERE is_favorite = 1
                 ORDER BY added_at DESC",
            )
            .map_err(|e| format!("{e}"))?;
        let rows = stmt
            .query_map([], Self::map_track)
            .map_err(|e| format!("{e}"))?;
        Ok(rows.filter_map(|r| r.ok()).collect())
    }

    pub fn delete_track(&self, track_id: &str) -> Result<(), String> {
        let conn = self.conn.lock();
        conn.execute("DELETE FROM tracks WHERE id = ?1", params![track_id])
            .map_err(|e| format!("{e}"))?;
        Ok(())
    }

    pub fn list_most_played(&self, limit: usize) -> Result<Vec<Track>, String> {
        let conn = self.conn.lock();
        let mut stmt = conn
            .prepare(
                "SELECT id, path, title, artist, album, album_artist, genre, year, track_number, disc_number,
                        duration_secs, codec, sample_rate, bit_depth, bitrate_kbps, channels, is_lossless, is_hires,
                        artwork_path, replay_gain_track, replay_gain_album, is_favorite, play_count, added_at, last_played_at
                 FROM tracks
                 WHERE play_count > 0
                 ORDER BY play_count DESC, COALESCE(last_played_at, 0) DESC
                 LIMIT ?1",
            )
            .map_err(|e| format!("{e}"))?;
        let rows = stmt
            .query_map(params![limit as i64], Self::map_track)
            .map_err(|e| format!("{e}"))?;
        Ok(rows.filter_map(|r| r.ok()).collect())
    }

    pub fn list_recently_played(&self, limit: usize) -> Result<Vec<Track>, String> {
        let conn = self.conn.lock();
        let mut stmt = conn
            .prepare(
                "SELECT id, path, title, artist, album, album_artist, genre, year, track_number, disc_number,
                        duration_secs, codec, sample_rate, bit_depth, bitrate_kbps, channels, is_lossless, is_hires,
                        artwork_path, replay_gain_track, replay_gain_album, is_favorite, play_count, added_at, last_played_at
                 FROM tracks
                 WHERE last_played_at IS NOT NULL
                 ORDER BY last_played_at DESC
                 LIMIT ?1",
            )
            .map_err(|e| format!("{e}"))?;
        let rows = stmt
            .query_map(params![limit as i64], Self::map_track)
            .map_err(|e| format!("{e}"))?;
        Ok(rows.filter_map(|r| r.ok()).collect())
    }

    pub fn clear_play_history(&self) -> Result<(), String> {
        let conn = self.conn.lock();
        conn.execute("DELETE FROM play_history", [])
            .map_err(|e| format!("{e}"))?;
        conn.execute("UPDATE tracks SET play_count = 0, last_played_at = NULL", [])
            .map_err(|e| format!("{e}"))?;
        Ok(())
    }

    pub fn get_track_by_id(&self, id: &str) -> Result<Option<Track>, String> {
        let conn = self.conn.lock();
        let mut stmt = conn
            .prepare(
                "SELECT id, path, title, artist, album, album_artist, genre, year,
                        track_number, disc_number, duration_secs, codec, sample_rate,
                        bit_depth, bitrate_kbps, channels, is_lossless, is_hires,
                        artwork_path, replay_gain_track, replay_gain_album,
                        is_favorite, play_count, added_at, last_played_at
                 FROM tracks WHERE id = ?1",
            )
            .map_err(|e| format!("{e}"))?;
        let mut rows = stmt
            .query_map(params![id], Self::map_track)
            .map_err(|e| format!("{e}"))?;
        Ok(rows.next().and_then(|r| r.ok()))
    }

    pub fn toggle_favorite(&self, track_id: &str) -> Result<bool, String> {
        let conn = self.conn.lock();
        conn.execute(
            "UPDATE tracks SET is_favorite = CASE WHEN is_favorite = 1 THEN 0 ELSE 1 END WHERE id = ?1",
            params![track_id],
        )
        .map_err(|e| format!("{e}"))?;
        let fav: i32 = conn
            .query_row(
                "SELECT is_favorite FROM tracks WHERE id = ?1",
                params![track_id],
                |r| r.get(0),
            )
            .unwrap_or(0);
        Ok(fav != 0)
    }

    pub fn add_watched_folder(&self, path: &str) -> Result<(), String> {
        let conn = self.conn.lock();
        conn.execute(
            "INSERT OR IGNORE INTO watched_folders (path, added_at) VALUES (?1, ?2)",
            params![path, Utc::now().timestamp()],
        )
        .map_err(|e| format!("{e}"))?;
        Ok(())
    }

    pub fn remove_watched_folder(&self, path: &str) -> Result<(), String> {
        let conn = self.conn.lock();
        conn.execute("DELETE FROM watched_folders WHERE path = ?1", params![path])
            .map_err(|e| format!("{e}"))?;
        let prefix = format!("{}%", path);
        conn.execute("DELETE FROM tracks WHERE path LIKE ?1", params![prefix])
            .map_err(|e| format!("{e}"))?;
        Ok(())
    }

    pub fn list_watched_folders(&self) -> Result<Vec<String>, String> {
        let conn = self.conn.lock();
        let mut stmt = conn
            .prepare("SELECT path FROM watched_folders ORDER BY added_at DESC")
            .map_err(|e| format!("{e}"))?;
        let rows = stmt
            .query_map([], |r| r.get::<_, String>(0))
            .map_err(|e| format!("{e}"))?;
        Ok(rows.filter_map(|r| r.ok()).collect())
    }

    pub fn remove_missing_files(&self) -> usize {
        let paths: Vec<(String, String)> = {
            let conn = self.conn.lock();
            let mut stmt = match conn.prepare("SELECT id, path FROM tracks") {
                Ok(s) => s,
                Err(_) => return 0,
            };
            stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
                .map(|rows| rows.filter_map(|r| r.ok()).collect())
                .unwrap_or_default()
        };
        let mut removed = 0;
        let conn = self.conn.lock();
        for (id, p) in paths {
            if !p.starts_with("http") && !Path::new(&p).exists() {
                if conn.execute("DELETE FROM tracks WHERE id = ?1", params![id]).is_ok() {
                    removed += 1;
                }
            }
        }
        removed
    }

    // --- Playlists ---
    pub fn list_playlists(&self) -> Result<Vec<Playlist>, String> {
        let conn = self.conn.lock();
        let mut stmt = conn
            .prepare(
                "SELECT p.id, p.name, p.description, p.created_at, COUNT(pt.track_id)
                 FROM playlists p
                 LEFT JOIN playlist_tracks pt ON p.id = pt.playlist_id
                 GROUP BY p.id
                 ORDER BY p.created_at DESC",
            )
            .map_err(|e| format!("{e}"))?;
        let rows = stmt
            .query_map([], |r| {
                Ok(Playlist {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    description: r.get(2)?,
                    created_at: r.get(3)?,
                    track_count: r.get(4)?,
                })
            })
            .map_err(|e| format!("{e}"))?;
        Ok(rows.filter_map(|r| r.ok()).collect())
    }

    pub fn create_playlist(&self, name: &str, description: &str) -> Result<Playlist, String> {
        let id = Uuid::new_v4().to_string();
        let now = Utc::now().timestamp();
        let conn = self.conn.lock();
        conn.execute(
            "INSERT INTO playlists (id, name, description, created_at) VALUES (?1, ?2, ?3, ?4)",
            params![id, name, description, now],
        )
        .map_err(|e| format!("{e}"))?;
        Ok(Playlist {
            id,
            name: name.to_string(),
            description: description.to_string(),
            track_count: 0,
            created_at: now,
        })
    }

    pub fn delete_playlist(&self, playlist_id: &str) -> Result<(), String> {
        let conn = self.conn.lock();
        conn.execute("DELETE FROM playlists WHERE id = ?1", params![playlist_id])
            .map_err(|e| format!("{e}"))?;
        Ok(())
    }

    pub fn rename_playlist(
        &self,
        playlist_id: &str,
        name: &str,
        description: &str,
    ) -> Result<(), String> {
        let conn = self.conn.lock();
        conn.execute(
            "UPDATE playlists SET name = ?2, description = ?3 WHERE id = ?1",
            params![playlist_id, name, description],
        )
        .map_err(|e| format!("{e}"))?;
        Ok(())
    }

    pub fn reorder_playlist_tracks(
        &self,
        playlist_id: &str,
        ordered_track_ids: &[String],
    ) -> Result<(), String> {
        let conn = self.conn.lock();
        for (idx, tid) in ordered_track_ids.iter().enumerate() {
            conn.execute(
                "UPDATE playlist_tracks SET position = ?3 WHERE playlist_id = ?1 AND track_id = ?2",
                params![playlist_id, tid, idx as i64],
            )
            .map_err(|e| format!("{e}"))?;
        }
        Ok(())
    }

    pub fn add_track_to_playlist(&self, playlist_id: &str, track_id: &str) -> Result<(), String> {
        let conn = self.conn.lock();
        let max_pos: i64 = conn
            .query_row(
                "SELECT COALESCE(MAX(position), -1) FROM playlist_tracks WHERE playlist_id = ?1",
                params![playlist_id],
                |r| r.get(0),
            )
            .unwrap_or(-1);
        conn.execute(
            "INSERT OR IGNORE INTO playlist_tracks (playlist_id, track_id, position) VALUES (?1, ?2, ?3)",
            params![playlist_id, track_id, max_pos + 1],
        )
        .map_err(|e| format!("{e}"))?;
        Ok(())
    }

    pub fn remove_track_from_playlist(
        &self,
        playlist_id: &str,
        track_id: &str,
    ) -> Result<(), String> {
        let conn = self.conn.lock();
        conn.execute(
            "DELETE FROM playlist_tracks WHERE playlist_id = ?1 AND track_id = ?2",
            params![playlist_id, track_id],
        )
        .map_err(|e| format!("{e}"))?;
        Ok(())
    }

    pub fn get_playlist_tracks(&self, playlist_id: &str) -> Result<Vec<Track>, String> {
        let conn = self.conn.lock();
        let mut stmt = conn
            .prepare(
                "SELECT t.id, t.path, t.title, t.artist, t.album, t.album_artist, t.genre, t.year,
                        t.track_number, t.disc_number, t.duration_secs, t.codec, t.sample_rate,
                        t.bit_depth, t.bitrate_kbps, t.channels, t.is_lossless, t.is_hires,
                        t.artwork_path, t.replay_gain_track, t.replay_gain_album,
                        t.is_favorite, t.play_count, t.added_at, t.last_played_at
                 FROM tracks t
                 INNER JOIN playlist_tracks pt ON t.id = pt.track_id
                 WHERE pt.playlist_id = ?1
                 ORDER BY pt.position ASC",
            )
            .map_err(|e| format!("{e}"))?;
        let rows = stmt
            .query_map(params![playlist_id], Self::map_track)
            .map_err(|e| format!("{e}"))?;
        Ok(rows.filter_map(|r| r.ok()).collect())
    }

    // --- Play History & Wrapped Analytics ---
    pub fn record_play(&self, track_id: &str, played_secs: f64) -> Result<(), String> {
        let now_ts = Utc::now().timestamp();
        let hour = Local::now().format("%H").to_string().parse::<i32>().unwrap_or(12);
        let conn = self.conn.lock();

        let track_meta: Option<(String, String, String, String, i32, i32)> = conn
            .query_row(
                "SELECT title, artist, album, codec, is_lossless, is_hires FROM tracks WHERE id = ?1",
                params![track_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?)),
            )
            .ok();

        if let Some((title, artist, album, codec, is_lossless, is_hires)) = track_meta {
            conn.execute(
                "UPDATE tracks SET play_count = play_count + 1, last_played_at = ?2 WHERE id = ?1",
                params![track_id, now_ts],
            )
            .map_err(|e| format!("{e}"))?;
            conn.execute(
                "INSERT INTO play_history (track_id, title, artist, album, codec, is_lossless, is_hires, played_secs, played_at, hour_of_day)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                params![
                    track_id,
                    title,
                    artist,
                    album,
                    codec,
                    is_lossless,
                    is_hires,
                    played_secs.max(1.0),
                    now_ts,
                    hour
                ],
            )
            .map_err(|e| format!("{e}"))?;
        }
        Ok(())
    }

    pub fn get_wrapped_stats(&self, period: &str) -> Result<WrappedStats, String> {
        let now = Local::now();
        let since_ts: i64 = match period {
            "month" => {
                let first_day = Local
                    .with_ymd_and_hms(now.year(), now.month(), 1, 0, 0, 0)
                    .single()
                    .map(|d| d.timestamp())
                    .unwrap_or(0);
                first_day
            }
            "year" => {
                let first_day = Local
                    .with_ymd_and_hms(now.year(), 1, 1, 0, 0, 0)
                    .single()
                    .map(|d| d.timestamp())
                    .unwrap_or(0);
                first_day
            }
            _ => 0,
        };

        let conn = self.conn.lock();
        let (total_seconds, total_plays, lossless_plays, hires_plays): (f64, i64, i64, i64) = conn
            .query_row(
                "SELECT COALESCE(SUM(played_secs), 0), COUNT(*),
                        COALESCE(SUM(CASE WHEN is_lossless = 1 THEN 1 ELSE 0 END), 0),
                        COALESCE(SUM(CASE WHEN is_hires = 1 THEN 1 ELSE 0 END), 0)
                 FROM play_history WHERE played_at >= ?1",
                params![since_ts],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .unwrap_or((0.0, 0, 0, 0));

        let unique_tracks: i64 = conn
            .query_row(
                "SELECT COUNT(DISTINCT track_id) FROM play_history WHERE played_at >= ?1",
                params![since_ts],
                |r| r.get(0),
            )
            .unwrap_or(0);
        let unique_artists: i64 = conn
            .query_row(
                "SELECT COUNT(DISTINCT artist) FROM play_history WHERE played_at >= ?1",
                params![since_ts],
                |r| r.get(0),
            )
            .unwrap_or(0);

        let mut hourly = vec![0u32; 24];
        {
            let mut stmt = conn
                .prepare("SELECT hour_of_day, COUNT(*) FROM play_history WHERE played_at >= ?1 GROUP BY hour_of_day")
                .map_err(|e| format!("{e}"))?;
            let rows = stmt
                .query_map(params![since_ts], |r| {
                    Ok((r.get::<_, i32>(0)?, r.get::<_, u32>(1)?))
                })
                .map_err(|e| format!("{e}"))?;
            for r in rows.flatten() {
                if (0..24).contains(&r.0) {
                    hourly[r.0 as usize] = r.1;
                }
            }
        }
        let peak_hour = hourly
            .iter()
            .enumerate()
            .max_by_key(|&(_, &v)| v)
            .map(|(h, _)| h as u8)
            .unwrap_or(21);

        let top_tracks: Vec<TopItem> = {
            let mut stmt = conn
                .prepare(
                    "SELECT h.title, h.artist, COUNT(*) as cnt, SUM(h.played_secs), MAX(t.artwork_path)
                     FROM play_history h
                     LEFT JOIN tracks t ON t.id = h.track_id
                     WHERE h.played_at >= ?1
                     GROUP BY h.track_id
                     ORDER BY cnt DESC, SUM(h.played_secs) DESC
                     LIMIT 6",
                )
                .map_err(|e| format!("{e}"))?;
            let items = stmt.query_map(params![since_ts], |r| {
                Ok(TopItem {
                    name: r.get(0)?,
                    subtitle: r.get(1)?,
                    play_count: r.get(2)?,
                    total_secs: r.get(3)?,
                    artwork_path: r.get(4)?,
                })
            })
            .map_err(|e| format!("{e}"))?
            .filter_map(|r| r.ok())
            .collect();
            items
        };

        let top_artists: Vec<TopItem> = {
            let mut stmt = conn
                .prepare(
                    "SELECT h.artist, COUNT(DISTINCT h.album) || ' albums', COUNT(*) as cnt, SUM(h.played_secs), MAX(t.artwork_path)
                     FROM play_history h
                     LEFT JOIN tracks t ON t.id = h.track_id
                     WHERE h.played_at >= ?1
                     GROUP BY h.artist
                     ORDER BY cnt DESC
                     LIMIT 6",
                )
                .map_err(|e| format!("{e}"))?;
            let items = stmt.query_map(params![since_ts], |r| {
                Ok(TopItem {
                    name: r.get(0)?,
                    subtitle: r.get(1)?,
                    play_count: r.get(2)?,
                    total_secs: r.get(3)?,
                    artwork_path: r.get(4)?,
                })
            })
            .map_err(|e| format!("{e}"))?
            .filter_map(|r| r.ok())
            .collect();
            items
        };

        let top_albums: Vec<TopItem> = {
            let mut stmt = conn
                .prepare(
                    "SELECT h.album, h.artist, COUNT(*) as cnt, SUM(h.played_secs), MAX(t.artwork_path)
                     FROM play_history h
                     LEFT JOIN tracks t ON t.id = h.track_id
                     WHERE h.played_at >= ?1
                     GROUP BY h.album, h.artist
                     ORDER BY cnt DESC
                     LIMIT 6",
                )
                .map_err(|e| format!("{e}"))?;
            let items = stmt.query_map(params![since_ts], |r| {
                Ok(TopItem {
                    name: r.get(0)?,
                    subtitle: r.get(1)?,
                    play_count: r.get(2)?,
                    total_secs: r.get(3)?,
                    artwork_path: r.get(4)?,
                })
            })
            .map_err(|e| format!("{e}"))?
            .filter_map(|r| r.ok())
            .collect();
            items
        };

        let format_breakdown: Vec<FormatStat> = {
            let mut stmt = conn
                .prepare(
                    "SELECT codec, COUNT(*), MAX(is_lossless) FROM tracks GROUP BY codec ORDER BY COUNT(*) DESC",
                )
                .map_err(|e| format!("{e}"))?;
            let items = stmt.query_map([], |r| {
                Ok(FormatStat {
                    codec: r.get(0)?,
                    count: r.get(1)?,
                    is_lossless: r.get::<_, i32>(2)? != 0,
                })
            })
            .map_err(|e| format!("{e}"))?
            .filter_map(|r| r.ok())
            .collect();
            items
        };

        let lossless_pct = if total_plays > 0 {
            (lossless_plays as f64 / total_plays as f64) * 100.0
        } else {
            let (all_t, ll_t): (i64, i64) = conn
                .query_row(
                    "SELECT COUNT(*), COALESCE(SUM(is_lossless), 0) FROM tracks",
                    [],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )
                .unwrap_or((0, 0));
            if all_t > 0 {
                (ll_t as f64 / all_t as f64) * 100.0
            } else {
                0.0
            }
        };
        let hires_pct = if total_plays > 0 {
            (hires_plays as f64 / total_plays as f64) * 100.0
        } else {
            0.0
        };

        let (archetype_title, archetype_subtitle, archetype_badge) = if hires_pct >= 45.0 {
            (
                "Studio Master Purist".into(),
                "You live for 24-bit/96kHz air, micro-dynamics, and uncolored mastering detail.".into(),
                "HI-RES ELITE".into(),
            )
        } else if lossless_pct >= 65.0 {
            (
                "Lossless Archivist".into(),
                "Compressed MP3s have no place in your rig — bit-accurate FLAC & WAV rule your sessions.".into(),
                "LOSSLESS".into(),
            )
        } else if peak_hour >= 22 || peak_hour <= 4 {
            (
                "Midnight Soundstage Drifter".into(),
                "Your deepest listening happens after dark with warm acoustics and immersive space.".into(),
                "NIGHT OWL".into(),
            )
        } else if unique_artists >= 15 {
            (
                "Sonic Explorer".into(),
                "You constantly traverse genres, artists, and fresh textures across your library.".into(),
                "VOYAGER".into(),
            )
        } else {
            (
                "Audiophile Devotee".into(),
                "Curated albums, tuned EQ curves, and deliberate listening sessions define your taste.".into(),
                "CURATOR".into(),
            )
        };

        Ok(WrappedStats {
            period: period.to_string(),
            total_seconds,
            total_plays,
            unique_tracks,
            unique_artists,
            lossless_pct,
            hires_pct,
            archetype_title,
            archetype_subtitle,
            archetype_badge,
            peak_hour,
            hourly_distribution: hourly,
            top_tracks,
            top_artists,
            top_albums,
            format_breakdown,
        })
    }

    // --- Lyrics Cache ---
    pub fn get_cached_lyrics(&self, key: &str) -> Option<(String, bool, String)> {
        let conn = self.conn.lock();
        conn.query_row(
            "SELECT source, synced, raw_text FROM lyrics_cache WHERE cache_key = ?1",
            params![key],
            |r| Ok((r.get(0)?, r.get::<_, i32>(1)? != 0, r.get(2)?)),
        )
        .ok()
    }

    pub fn save_cached_lyrics(&self, key: &str, source: &str, synced: bool, raw_text: &str) {
        let conn = self.conn.lock();
        let _ = conn.execute(
            "INSERT OR REPLACE INTO lyrics_cache (cache_key, source, synced, raw_text, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![key, source, synced as i32, raw_text, Utc::now().timestamp()],
        );
    }

    pub fn clear_lyrics_cache(&self) -> Result<usize, String> {
        let conn = self.conn.lock();
        conn.execute("DELETE FROM lyrics_cache", [])
            .map_err(|e| format!("{e}"))
    }

    pub fn get_lyrics_offset(&self, track_key: &str) -> i64 {
        self.get_setting(&format!("lyrics_offset::{track_key}"))
            .and_then(|v| v.parse::<i64>().ok())
            .unwrap_or(0)
    }

    pub fn set_lyrics_offset(&self, track_key: &str, offset_ms: i64) -> Result<(), String> {
        self.set_setting(&format!("lyrics_offset::{track_key}"), &offset_ms.to_string())
    }

    pub fn get_lyrics_selected_source(&self, track_key: &str) -> Option<String> {
        self.get_setting(&format!("lyrics_source::{track_key}"))
    }

    pub fn set_lyrics_selected_source(&self, track_key: &str, source_id: &str) -> Result<(), String> {
        self.set_setting(&format!("lyrics_source::{track_key}"), source_id)
    }

    pub fn save_manual_lyrics(&self, track_key: &str, raw_text: &str) -> Result<(), String> {
        self.set_setting(&format!("lyrics_manual::{track_key}"), raw_text)
    }

    pub fn get_manual_lyrics(&self, track_key: &str) -> Option<String> {
        self.get_setting(&format!("lyrics_manual::{track_key}"))
    }

    // --- Custom DSP Presets & Settings ---
    pub fn list_dsp_presets(&self) -> Result<Vec<DspPresetRecord>, String> {
        let conn = self.conn.lock();
        let mut stmt = conn
            .prepare("SELECT id, name, category, config_json FROM dsp_presets ORDER BY name COLLATE NOCASE")
            .map_err(|e| format!("{e}"))?;
        let rows = stmt
            .query_map([], |r| {
                let id: String = r.get(0)?;
                let name: String = r.get(1)?;
                let category: String = r.get(2)?;
                let json: String = r.get(3)?;
                Ok((id, name, category, json))
            })
            .map_err(|e| format!("{e}"))?;
        let mut out = Vec::new();
        for row in rows.flatten() {
            if let Ok(cfg) = serde_json::from_str::<DspConfig>(&row.3) {
                out.push(DspPresetRecord {
                    id: row.0,
                    name: row.1,
                    category: row.2,
                    config: cfg,
                });
            }
        }
        Ok(out)
    }

    pub fn save_dsp_preset(&self, name: &str, category: &str, config: &DspConfig) -> Result<DspPresetRecord, String> {
        let id = Uuid::new_v4().to_string();
        let json = serde_json::to_string(config).map_err(|e| format!("{e}"))?;
        let conn = self.conn.lock();
        conn.execute(
            "INSERT INTO dsp_presets (id, name, category, config_json) VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(name) DO UPDATE SET category=excluded.category, config_json=excluded.config_json",
            params![id, name, category, json],
        )
        .map_err(|e| format!("{e}"))?;
        Ok(DspPresetRecord {
            id,
            name: name.to_string(),
            category: category.to_string(),
            config: config.clone(),
        })
    }

    pub fn delete_dsp_preset(&self, name: &str) -> Result<(), String> {
        let conn = self.conn.lock();
        conn.execute("DELETE FROM dsp_presets WHERE name = ?1", params![name])
            .map_err(|e| format!("{e}"))?;
        Ok(())
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<(), String> {
        let conn = self.conn.lock();
        conn.execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES (?1, ?2)",
            params![key, value],
        )
        .map_err(|e| format!("{e}"))?;
        Ok(())
    }

    pub fn get_setting(&self, key: &str) -> Option<String> {
        let conn = self.conn.lock();
        conn.query_row("SELECT value FROM settings WHERE key = ?1", params![key], |r| r.get(0))
            .ok()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn library_crud_and_wrapped_stats() {
        let db = LibraryDb::open_in_memory().unwrap();
        let t = Track {
            id: "t1".into(),
            path: "C:/Music/test.flac".into(),
            title: "Midnight Resonance".into(),
            artist: "Voxtrona Collective".into(),
            album: "24-Bit Sessions".into(),
            album_artist: "Voxtrona Collective".into(),
            genre: "Electronic".into(),
            year: Some(2026),
            track_number: Some(1),
            disc_number: Some(1),
            duration_secs: 245.0,
            codec: "FLAC".into(),
            sample_rate: 96000,
            bit_depth: 24,
            bitrate_kbps: 2940,
            channels: 2,
            is_lossless: true,
            is_hires: true,
            artwork_path: None,
            replay_gain_track: Some(-6.2),
            replay_gain_album: Some(-5.8),
            is_favorite: false,
            play_count: 0,
            added_at: 1700000000,
            last_played_at: None,
        };
        db.upsert_track(&t).unwrap();
        assert_eq!(db.list_tracks().unwrap().len(), 1);
        assert!(db.toggle_favorite("t1").unwrap());

        db.record_play("t1", 240.0).unwrap();
        db.record_play("t1", 245.0).unwrap();

        let wrapped = db.get_wrapped_stats("all").unwrap();
        assert_eq!(wrapped.total_plays, 2);
        assert_eq!(wrapped.unique_artists, 1);
        assert!(wrapped.hires_pct > 99.0);
        assert_eq!(wrapped.archetype_badge, "HI-RES ELITE");
    }
}
