use std::sync::Arc;
use std::time::{Duration, Instant};
use crossbeam_channel::{unbounded, Receiver, Sender};
use parking_lot::RwLock;
use ringbuf::traits::{Observer, Producer, Split};
use ringbuf::HeapRb;
use tauri::{AppHandle, Emitter};

use crate::audio::automix::AutomixBlender;
use crate::audio::decoder::{ResampledDeck, TrackDecoder};
use crate::audio::dsp::DspPipeline;
use crate::audio::ffmpeg_decoder::FfmpegStreamDecoder;
use crate::audio::fft::SpectrumAnalyzer;
use crate::audio::output::{open_output_stream, ActiveOutput};
use crate::audio::types::{
    AudioSpec, DspConfig, OutputMode, PlaybackStateEvent, ReplayGainMode, TelemetryEvent,
};

pub enum AudioCommand {
    Play {
        track_id: String,
        path: String,
        replay_gain_track: Option<f64>,
        replay_gain_album: Option<f64>,
    },
    PlayOnlineStream {
        track_id: String,
        stream_url: String,
        target_sr: u32,
        duration_secs: f64,
        spec: AudioSpec,
    },
    PreloadNext {
        track_id: String,
        path: String,
        replay_gain_track: Option<f64>,
        replay_gain_album: Option<f64>,
    },
    ClearPreload,
    Pause,
    Resume,
    Stop,
    Seek(f64),
    SetVolume(f32),
    SetMuted(bool),
    UpdateDsp(DspConfig),
    Shutdown,
}

#[derive(Clone)]
pub struct AudioEngineHandle {
    tx: Sender<AudioCommand>,
    pub dsp_config: Arc<RwLock<DspConfig>>,
    pub state: Arc<RwLock<PlaybackStateEvent>>,
}

impl AudioEngineHandle {
    pub fn spawn(app: AppHandle) -> Self {
        let (tx, rx) = unbounded::<AudioCommand>();
        let dsp_config = Arc::new(RwLock::new(DspConfig::default()));
        let state = Arc::new(RwLock::new(PlaybackStateEvent {
            is_playing: false,
            position_secs: 0.0,
            duration_secs: 0.0,
            volume: 0.85,
            muted: false,
            track_id: None,
            track_path: None,
            spec: AudioSpec::default(),
            automix_active: false,
            headroom_reduction_db: 0.0,
            limiter_gr_db: 0.0,
            notice: None,
        }));

        let dsp_clone = dsp_config.clone();
        let state_clone = state.clone();

        std::thread::Builder::new()
            .name("harmonic-audio-engine".to_string())
            .spawn(move || {
                run_engine_loop(rx, app, dsp_clone, state_clone);
            })
            .expect("Failed to spawn Harmonic audio engine thread");

        Self {
            tx,
            dsp_config,
            state,
        }
    }

    pub fn send(&self, cmd: AudioCommand) {
        let _ = self.tx.send(cmd);
    }

    pub fn get_dsp_config(&self) -> DspConfig {
        self.dsp_config.read().clone()
    }

    pub fn get_state(&self) -> PlaybackStateEvent {
        self.state.read().clone()
    }
}

enum PlaybackDeck {
    Local(ResampledDeck),
    Stream(FfmpegStreamDecoder),
}

impl PlaybackDeck {
    fn sample_rate(&self) -> u32 {
        match self {
            PlaybackDeck::Local(d) => d.decoder.sample_rate,
            PlaybackDeck::Stream(s) => s.sample_rate,
        }
    }

    fn duration_secs(&self) -> f64 {
        match self {
            PlaybackDeck::Local(d) => d.decoder.duration_secs,
            PlaybackDeck::Stream(s) => s.duration_secs,
        }
    }

    fn position_secs(&self) -> f64 {
        match self {
            PlaybackDeck::Local(d) => d.decoder.position_secs(),
            PlaybackDeck::Stream(s) => s.position_secs(),
        }
    }

    fn spec(&self) -> AudioSpec {
        match self {
            PlaybackDeck::Local(d) => d.decoder.spec.clone(),
            PlaybackDeck::Stream(s) => s.spec.clone(),
        }
    }

    fn set_target_sr(&mut self, sr: u32) {
        if let PlaybackDeck::Local(d) = self {
            d.set_target_sr(sr);
        }
    }

    fn seek(&mut self, secs: f64) -> Result<(), String> {
        match self {
            PlaybackDeck::Local(d) => d.seek(secs),
            PlaybackDeck::Stream(s) => s.seek(secs),
        }
    }

    #[inline(always)]
    fn next_frame(&mut self) -> Option<(f64, f64)> {
        match self {
            PlaybackDeck::Local(d) => d.next_frame(),
            PlaybackDeck::Stream(s) => s.next_frame(),
        }
    }
}

struct DeckMeta {
    track_id: String,
    path: String,
    rg_track: Option<f64>,
    rg_album: Option<f64>,
    deck: PlaybackDeck,
}

fn active_rg(cfg: &DspConfig, rg_track: Option<f64>, rg_album: Option<f64>) -> Option<f64> {
    match cfg.replay_gain_mode {
        ReplayGainMode::Off => None,
        ReplayGainMode::Track => rg_track,
        ReplayGainMode::Album => rg_album.or(rg_track),
    }
}

fn run_engine_loop(
    rx: Receiver<AudioCommand>,
    app: AppHandle,
    shared_dsp: Arc<RwLock<DspConfig>>,
    shared_state: Arc<RwLock<PlaybackStateEvent>>,
) {
    let mut cfg = shared_dsp.read().clone();

    let rebuild_output = |mode: OutputMode,
                          device: Option<&str>,
                          preferred_sr: u32|
     -> (Option<ActiveOutput>, Option<ringbuf::HeapProd<f32>>, u32, String, Option<String>) {
        let cap = (preferred_sr.max(48000) as usize) * 2 / 4;
        let rb = HeapRb::<f32>::new(cap.max(24576));
        let (prod, cons) = rb.split();
        match open_output_stream(mode, device, preferred_sr, cons) {
            Ok((out, msg)) => {
                let sr = out.sample_rate();
                let label = out.mode_label().to_string();
                (Some(out), Some(prod), sr, label, msg)
            }
            Err(e) => (None, None, 48000, "No Output".to_string(), Some(e)),
        }
    };

    let (mut output, mut producer, mut output_sr, mut active_mode_label, mut notice) =
        rebuild_output(cfg.output_mode, cfg.device_name.as_deref(), 48000);

    let mut dsp = DspPipeline::new(output_sr as f64, &cfg);
    let mut automix = AutomixBlender::new(output_sr as f64);
    let mut analyzer = SpectrumAnalyzer::new();

    let mut deck_a: Option<DeckMeta> = None;
    let mut deck_b: Option<DeckMeta> = None;
    let mut is_playing = false;
    let mut volume: f32 = 0.85;
    let mut muted = false;
    let mut crossfading = false;
    let mut xfade_elapsed_frames: u64 = 0;
    let mut xfade_total_frames: u64 = 0;

    let mut last_state_emit = Instant::now();
    let mut last_telemetry_emit = Instant::now();

    loop {
        while let Ok(cmd) = rx.try_recv() {
            match cmd {
                AudioCommand::Shutdown => {
                    drop(deck_a);
                    drop(deck_b);
                    drop(output);
                    return;
                }
                AudioCommand::Play {
                    track_id,
                    path,
                    replay_gain_track,
                    replay_gain_album,
                } => {
                    match TrackDecoder::open_path(&path) {
                        Ok(dec) => {
                            let src_sr = dec.sample_rate;
                            let mut exclusive_notice = None;
                            if cfg.output_mode == OutputMode::WasapiExclusive && src_sr != output_sr {
                                drop(output.take());
                                let (o, p, sr, lbl, msg) = rebuild_output(
                                    cfg.output_mode,
                                    cfg.device_name.as_deref(),
                                    src_sr,
                                );
                                output = o;
                                producer = p;
                                output_sr = sr;
                                active_mode_label = lbl;
                                exclusive_notice = msg;
                                dsp.set_sample_rate(output_sr as f64, &cfg);
                                automix.set_sample_rate(output_sr as f64);
                            }
                            let deck = PlaybackDeck::Local(ResampledDeck::new(dec, output_sr));
                            dsp.set_replay_gain_db(active_rg(
                                &cfg,
                                replay_gain_track,
                                replay_gain_album,
                            ));
                            deck_a = Some(DeckMeta {
                                track_id,
                                path,
                                rg_track: replay_gain_track,
                                rg_album: replay_gain_album,
                                deck,
                            });
                            crossfading = false;
                            automix.reset();
                            is_playing = true;
                            notice = exclusive_notice;
                        }
                        Err(e) => {
                            notice = Some(e);
                            is_playing = false;
                        }
                    }
                }
                AudioCommand::PlayOnlineStream {
                    track_id,
                    stream_url,
                    target_sr,
                    duration_secs,
                    spec,
                } => {
                    // Kill previous stream immediately before opening the new one
                    deck_a = None;
                    deck_b = None;
                    crossfading = false;
                    let mut exclusive_notice = None;
                    if cfg.output_mode == OutputMode::WasapiExclusive && target_sr != output_sr {
                        drop(output.take());
                        let (o, p, sr, lbl, msg) = rebuild_output(
                            cfg.output_mode,
                            cfg.device_name.as_deref(),
                            target_sr,
                        );
                        output = o;
                        producer = p;
                        output_sr = sr;
                        active_mode_label = lbl;
                        exclusive_notice = msg;
                        dsp.set_sample_rate(output_sr as f64, &cfg);
                        automix.set_sample_rate(output_sr as f64);
                    }
                    // Decode stream directly at output_sr using FFmpeg 33-bit SoXR so pitch/timing are 100% exact
                    match FfmpegStreamDecoder::open(&stream_url, output_sr, duration_secs, spec, 0.0)
                    {
                        Ok(stream_dec) => {
                            dsp.set_replay_gain_db(None);
                            deck_a = Some(DeckMeta {
                                track_id,
                                path: stream_url,
                                rg_track: None,
                                rg_album: None,
                                deck: PlaybackDeck::Stream(stream_dec),
                            });
                            automix.reset();
                            is_playing = true;
                            notice = exclusive_notice;
                        }
                        Err(e) => {
                            notice = Some(e);
                            is_playing = false;
                        }
                    }
                }
                AudioCommand::PreloadNext {
                    track_id,
                    path,
                    replay_gain_track,
                    replay_gain_album,
                } => {
                    if let Ok(dec) = TrackDecoder::open_path(&path) {
                        let deck = PlaybackDeck::Local(ResampledDeck::new(dec, output_sr));
                        deck_b = Some(DeckMeta {
                            track_id,
                            path,
                            rg_track: replay_gain_track,
                            rg_album: replay_gain_album,
                            deck,
                        });
                    }
                }
                AudioCommand::ClearPreload => {
                    deck_b = None;
                    crossfading = false;
                }
                AudioCommand::Pause => {
                    is_playing = false;
                }
                AudioCommand::Resume => {
                    if deck_a.is_some() {
                        is_playing = true;
                    }
                }
                AudioCommand::Stop => {
                    is_playing = false;
                    deck_a = None;
                    deck_b = None;
                    crossfading = false;
                    analyzer.clear();
                }
                AudioCommand::Seek(mut secs) => {
                    // Coalesce rapid consecutive Seek commands so dragging the scrubber only spawns ONE seek!
                    while let Ok(next_cmd) = rx.try_recv() {
                        match next_cmd {
                            AudioCommand::Seek(newer) => secs = newer,
                            other => {
                                // Re-handle non-seek command immediately if needed (pause/volume/mute)
                                match other {
                                    AudioCommand::SetVolume(v) => volume = v.clamp(0.0, 1.0),
                                    AudioCommand::SetMuted(m) => muted = m,
                                    AudioCommand::Pause => is_playing = false,
                                    AudioCommand::Resume => {
                                        if deck_a.is_some() {
                                            is_playing = true;
                                        }
                                    }
                                    _ => break,
                                }
                            }
                        }
                    }
                    if let Some(ref mut a) = deck_a {
                        if let Err(e) = a.deck.seek(secs) {
                            notice = Some(format!("Seek failed: {e}"));
                        }
                        crossfading = false;
                    }
                }
                AudioCommand::SetVolume(v) => {
                    volume = v.clamp(0.0, 1.0);
                }
                AudioCommand::SetMuted(m) => {
                    muted = m;
                }
                AudioCommand::UpdateDsp(new_cfg) => {
                    let output_changed = new_cfg.output_mode != cfg.output_mode
                        || new_cfg.device_name != cfg.device_name;
                    cfg = new_cfg;
                    *shared_dsp.write() = cfg.clone();

                    if output_changed {
                        let pref_sr = deck_a
                            .as_ref()
                            .map(|a| a.deck.sample_rate())
                            .unwrap_or(48000);
                        drop(output.take());
                        let (o, p, sr, lbl, msg) = rebuild_output(
                            cfg.output_mode,
                            cfg.device_name.as_deref(),
                            pref_sr,
                        );
                        output = o;
                        producer = p;
                        output_sr = sr;
                        active_mode_label = lbl;
                        notice = msg;
                        if let Some(ref mut a) = deck_a {
                            a.deck.set_target_sr(output_sr);
                        }
                        if let Some(ref mut b) = deck_b {
                            b.deck.set_target_sr(output_sr);
                        }
                        dsp.set_sample_rate(output_sr as f64, &cfg);
                        automix.set_sample_rate(output_sr as f64);
                    } else {
                        dsp.update_config(&cfg);
                    }

                    if let Some(ref a) = deck_a {
                        dsp.set_replay_gain_db(active_rg(&cfg, a.rg_track, a.rg_album));
                    }
                }
            }
        }

        let mut produced_any = false;
        if is_playing {
            if let Some(ref mut prod) = producer {
                let vacant_frames = prod.vacant_len() / 2;
                let frames_to_gen = vacant_frames.min(1024);

                for _ in 0..frames_to_gen {
                    let Some(ref mut a) = deck_a else {
                        is_playing = false;
                        break;
                    };

                    let eff_xfade = if cfg.automix_enabled {
                        cfg.crossfade_secs.max(4.5)
                    } else {
                        cfg.crossfade_secs
                    };
                    if !crossfading
                        && eff_xfade > 0.2
                        && deck_b.is_some()
                        && a.deck.duration_secs() > eff_xfade + 2.0
                    {
                        let remaining = a.deck.duration_secs() - a.deck.position_secs();
                        if remaining <= eff_xfade {
                            crossfading = true;
                            xfade_elapsed_frames = 0;
                            xfade_total_frames = (eff_xfade * output_sr as f64) as u64;
                            automix.reset();
                        }
                    }

                    let frame_opt = if crossfading {
                        let fa = a.deck.next_frame();
                        let fb = deck_b.as_mut().and_then(|b| b.deck.next_frame());
                        match (fa, fb) {
                            (Some(oa), Some(ib)) => {
                                let t = (xfade_elapsed_frames as f64
                                    / xfade_total_frames.max(1) as f64)
                                    .clamp(0.0, 1.0);
                                xfade_elapsed_frames += 1;
                                let blended = automix.blend(
                                    oa,
                                    ib,
                                    t,
                                    cfg.automix_enabled && cfg.bass_swap_enabled,
                                );
                                if xfade_elapsed_frames >= xfade_total_frames {
                                    crossfading = false;
                                    if let Some(promoted) = deck_b.take() {
                                        let next_id = promoted.track_id.clone();
                                        dsp.set_replay_gain_db(active_rg(
                                            &cfg,
                                            promoted.rg_track,
                                            promoted.rg_album,
                                        ));
                                        deck_a = Some(promoted);
                                        let _ = app.emit("harmonic:track-promoted", next_id);
                                    }
                                }
                                Some(blended)
                            }
                            (None, Some(ib)) => {
                                crossfading = false;
                                if let Some(promoted) = deck_b.take() {
                                    let next_id = promoted.track_id.clone();
                                    dsp.set_replay_gain_db(active_rg(
                                        &cfg,
                                        promoted.rg_track,
                                        promoted.rg_album,
                                    ));
                                    deck_a = Some(promoted);
                                    let _ = app.emit("harmonic:track-promoted", next_id);
                                }
                                Some(ib)
                            }
                            (Some(oa), None) => Some(oa),
                            (None, None) => None,
                        }
                    } else {
                        a.deck.next_frame()
                    };

                    match frame_opt {
                        Some((in_l, in_r)) => {
                            let (dl, dr) = dsp.process_frame(in_l, in_r);
                            let vol = if muted {
                                0.0
                            } else if cfg.bit_perfect {
                                if volume >= 0.995 {
                                    1.0
                                } else {
                                    volume as f64
                                }
                            } else {
                                (volume as f64).powf(1.6)
                            };
                            let ol = (dl * vol) as f32;
                            let or = (dr * vol) as f32;
                            let _ = prod.try_push(ol);
                            let _ = prod.try_push(or);
                            analyzer.push_frame(ol, or);
                            produced_any = true;
                        }
                        None => {
                            if let Some(promoted) = deck_b.take() {
                                let next_id = promoted.track_id.clone();
                                dsp.set_replay_gain_db(active_rg(
                                    &cfg,
                                    promoted.rg_track,
                                    promoted.rg_album,
                                ));
                                deck_a = Some(promoted);
                                let _ = app.emit("harmonic:track-promoted", next_id);
                            } else {
                                let finished_id = deck_a.as_ref().map(|x| x.track_id.clone());
                                is_playing = false;
                                deck_a = None;
                                let _ = app.emit("harmonic:track-ended", finished_id);
                                break;
                            }
                        }
                    }
                }
            }
        }

        let now = Instant::now();

        if now.duration_since(last_telemetry_emit) >= Duration::from_millis(33) {
            last_telemetry_emit = now;
            let (spectrum, peak_l, peak_r, rms_l, rms_r, clipping) = if is_playing {
                analyzer.snapshot(output_sr)
            } else {
                (vec![0.0; 64], 0.0, 0.0, 0.0, 0.0, false)
            };
            let _ = app.emit(
                "harmonic:telemetry",
                TelemetryEvent {
                    spectrum,
                    peak_l,
                    peak_r,
                    rms_l,
                    rms_r,
                    clipping,
                    headroom_db: dsp.headroom_reduction_db(),
                    limiter_gr_db: dsp.limiter_gr_db(),
                },
            );
        }

        if now.duration_since(last_state_emit) >= Duration::from_millis(100) {
            last_state_emit = now;
            let mut spec = deck_a
                .as_ref()
                .map(|a| a.deck.spec())
                .unwrap_or_default();
            spec.output_mode_active = active_mode_label.clone();
            spec.output_sample_rate = output_sr;
            spec.dsp_active = !cfg.bit_perfect;

            let ev = PlaybackStateEvent {
                is_playing,
                position_secs: deck_a
                    .as_ref()
                    .map(|a| a.deck.position_secs())
                    .unwrap_or(0.0),
                duration_secs: deck_a
                    .as_ref()
                    .map(|a| a.deck.duration_secs())
                    .unwrap_or(0.0),
                volume,
                muted,
                track_id: deck_a.as_ref().map(|a| a.track_id.clone()),
                track_path: deck_a.as_ref().map(|a| a.path.clone()),
                spec,
                automix_active: crossfading,
                headroom_reduction_db: dsp.headroom_reduction_db(),
                limiter_gr_db: dsp.limiter_gr_db(),
                notice: notice.clone(),
            };
            *shared_state.write() = ev.clone();
            let _ = app.emit("harmonic:playback-state", ev);
        }

        if !produced_any {
            std::thread::sleep(Duration::from_millis(6));
        }
    }
}
