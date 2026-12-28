# Smart Queue Auto-Replenishment & Data-Saver Cold-Start Rule

When implementing or modifying playback, queue, or streaming logic in Harmonic Desktop, ALWAYS preserve these rules:

1. **Automatic Relevant Queue Replenishment**
   - Whenever the active YouTube Music track has `<= 2` upcoming tracks remaining in `queue` (and shuffle is off), automatically fetch relevant continuation tracks via `api.ytWatchNext(currentVideoId)` and append only deduplicated tracks.
   - Never let the queue silently run dry during continuous playback.

2. **Lightweight Metadata-Only Cold-Start Pre-Resolve (Zero Audio Bytes)**
   - Before the current track finishes, run a lightweight **cold-start probe** (`api.ytColdStartProbe` → Rust `cold_start_probe_yt_track`) on the immediate next YouTube Music track to:
     1. Confirm the next track is playable (not geo-blocked, private, or removed).
     2. Warm `STREAM_CACHE` with its resolved stream URL (~5–15 KB metadata only; **NEVER download audio bytes** during pre-resolve).
   - **Data Saver Awareness:**
     - In `data_saver` quality mode, delay the cold-start probe until `<= 12s` before the current track ends so early user skips consume zero extra data.
     - In standard/high/lossless modes, trigger at `<= 25s` before the track ends.

3. **Automatic Dead-Track Pruning**
   - If `ytColdStartProbe` fails for the upcoming track, automatically remove that unplayable entry from `queue` and immediately allow probing the next valid candidate so playback transitions seamlessly without dead skips.
