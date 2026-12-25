import { MobilePlayingTrack } from "../types";

export interface MobilePlayerState {
  track: MobilePlayingTrack | null;
  isPlaying: boolean;
  loading: boolean;
  position: number;
  duration: number;
  volume: number;
  error: string | null;
}

type Listener = (st: MobilePlayerState) => void;

class StandaloneMobilePlayer {
  private audio: HTMLAudioElement;
  private listeners = new Set<Listener>();
  private state: MobilePlayerState = {
    track: null,
    isPlaying: false,
    loading: false,
    position: 0,
    duration: 0,
    volume: 1,
    error: null,
  };

  constructor() {
    this.audio = new Audio();
    this.audio.preload = "auto";
    this.audio.crossOrigin = "anonymous";

    this.audio.addEventListener("playing", () => {
      this.emit({ isPlaying: true, loading: false, error: null });
    });
    this.audio.addEventListener("pause", () => {
      this.emit({ isPlaying: false });
    });
    this.audio.addEventListener("waiting", () => {
      this.emit({ loading: true });
    });
    this.audio.addEventListener("timeupdate", () => {
      this.emit({
        position: this.audio.currentTime || 0,
        duration: Number.isFinite(this.audio.duration) ? this.audio.duration : 0,
      });
    });
    this.audio.addEventListener("ended", () => {
      this.emit({ isPlaying: false });
    });
    this.audio.addEventListener("error", () => {
      this.emit({
        isPlaying: false,
        loading: false,
        error: "Audio stream could not be played on this device",
      });
    });
  }

  private emit(patch: Partial<MobilePlayerState>) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn(this.state);
  }

  public subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => this.listeners.delete(fn);
  }

  public getState(): MobilePlayerState {
    return this.state;
  }

  public async playTrack(track: MobilePlayingTrack) {
    this.emit({ track, loading: true, error: null, position: 0, duration: 0 });
    this.audio.src = track.stream_url;
    this.audio.volume = this.state.volume;
    try {
      await this.audio.play();
      this.updateMediaSession(track);
    } catch (err) {
      this.emit({
        loading: false,
        isPlaying: false,
        error: err instanceof Error ? err.message : "Tap play to start audio",
      });
    }
  }

  public async toggle() {
    if (!this.state.track) return;
    if (this.audio.paused) {
      await this.audio.play().catch(() => {});
    } else {
      this.audio.pause();
    }
  }

  public seek(secs: number) {
    if (!Number.isFinite(this.audio.duration) || this.audio.duration <= 0) return;
    this.audio.currentTime = Math.max(0, Math.min(this.audio.duration, secs));
    this.emit({ position: this.audio.currentTime });
  }

  public setVolume(vol: number) {
    const clamped = Math.max(0, Math.min(1, vol));
    this.audio.volume = clamped;
    this.emit({ volume: clamped });
  }

  public stop() {
    this.audio.pause();
    this.audio.src = "";
    this.emit({ track: null, isPlaying: false, loading: false, position: 0, duration: 0 });
  }

  private updateMediaSession(track: MobilePlayingTrack) {
    if (!("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album,
        artwork: track.artwork_url ? [{ src: track.artwork_url, sizes: "512x512" }] : [],
      });
      navigator.mediaSession.setActionHandler("play", () => this.audio.play().catch(() => {}));
      navigator.mediaSession.setActionHandler("pause", () => this.audio.pause());
    } catch {
      // ignore unsupported MediaSession handlers
    }
  }
}

export const mobilePlayer = new StandaloneMobilePlayer();
