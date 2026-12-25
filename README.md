# Voxtrona Music — Desktop Audiophile Studio (v2: YouTube Music + Lossless FLAC Edition)

A native Windows desktop audiophile music player & YouTube Music streaming studio inspired by **Voxtrona Music (Android)**, built with **Tauri v2**, a **64-bit floating-point Rust native lossless audio & DSP engine**, **YouTube Music InnerTube API**, **FFmpeg `libsoxr` 33-bit FLAC/PCM streaming pipeline**, and a redesigned **3-column React + TypeScript + Tailwind CSS** UI.

## Key Features

### YouTube Music Streaming + 3-Tier Lossless FLAC Engine
- **Direct YouTube Music Catalog (`InnerTube WEB_REMIX`):** Live YT Music Home feed, instant omnibox & dedicated Songs/Videos search, HD 544×544 artwork, and automatic 30-track **Watch-Next Endless YT Music Radio**.
- **3-Tier Smart Lossless Resolver:**
  - **Tier 1 — Local Lossless Vault Match:** Automatically plays local `FLAC / WAV / ALAC` matches (including previously cached offline FLAC tracks) bit-for-bit with zero latency.
  - **Tier 2 — Optional Lossless FLAC Bridge (BYOS):** Connect your **Navidrome / Subsonic** server or a **Custom JSON Lossless Bridge** to automatically upgrade YouTube Music tracks to native 16-bit/24-bit FLAC streams.
  - **Tier 3 — Live YouTube Music SoXR 24-bit/96kHz FLAC/PCM Pipeline:** Streams highest-bitrate YT Music audio (`yt-dlp` bestaudio `Opus 251 / AAC 141`) through **FFmpeg `libsoxr` 33-bit linear-phase mastering** (`24-bit/96kHz` or `24-bit/48kHz`) straight into Voxtrona's 64-bit IEEE float DSP chain with instant seeking.
- **One-Click Offline 24-Bit FLAC Download:** Master & save any YouTube Music track to `%USERPROFILE%\Music\Voxtrona FLAC\` as a properly tagged 24-bit `.flac` with embedded square cover art, automatically indexed into your Offline FLAC Vault.

### Native Audiophile DSP, Output & Experience
- **Bit-Perfect Direct Bypass & Windows WASAPI Exclusive Mode** (with automatic Shared fallback).
- **64-Bit Audio Tuning Studio:** 10-Band Graphic EQ, 5-Band Precision Parametric EQ (interactive draggable SVG curve), Pre-Amp, Clean Boost Auto-Headroom, True-Peak Brickwall Limiter (`-0.3 dBFS`), Sub-Bass Boost, Vacuum Tube Warmth, Punch & Ring-Out transient shaper, Add Air, Stereo Width, ReplayGain.
- **Spatial Audio & Head-Tracking:** Dolby Resonance, Virtual 7.1.2 Room, Dirac/BS2B Studio Crossfeed, Concert Hall, Cinema, interactive 3D Soundstage Pad, 8D Orbit auto-rotation, and opt-in local Webcam Head-Yaw Tracking.
- **Smart Automix & Gapless Playback:** Equal-power crossfade (`0–12s`) + DJ Bass-Swap transition.
- **Redesigned 3-Column UI:** Live **NowPlaying / Up Next / Synced Lyrics** right dock, Full-Screen Immersive Mode with 4 FFT visualizers, **Collab Hub** (6 one-tap visual + DSP themes), **Wrapped & Listening Profile**, **Hi-Res FLAC Radio**, Windows SMTC media keys & System Tray.

## Run & Build

```powershell
# Launch compiled native Windows executable directly:
"f:\AI Project\Voxtrona\src-tauri\target\release\voxtrona-desktop.exe"

# Run in development mode:
npm run tauri dev

# Run all 11 Rust unit + live YouTube Music FLAC stream tests:
cd src-tauri; cargo test --lib -- --nocapture

# Rebuild release executable:
npm run tauri build -- --no-bundle
```
