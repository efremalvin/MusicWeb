use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread::JoinHandle;
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use ringbuf::traits::{Consumer, Split};
use ringbuf::HeapCons;

use crate::audio::types::{AudioDeviceInfo, OutputMode};

pub fn list_output_devices() -> Vec<AudioDeviceInfo> {
    let host = cpal::default_host();
    let default_name = host
        .default_output_device()
        .and_then(|d| d.name().ok())
        .unwrap_or_default();

    let mut result = Vec::new();
    if let Ok(devices) = host.output_devices() {
        for dev in devices {
            if let Ok(name) = dev.name() {
                let default_cfg = dev.default_output_config().ok();
                let max_sr = dev
                    .supported_output_configs()
                    .ok()
                    .and_then(|cfgs| cfgs.map(|c| c.max_sample_rate().0).max())
                    .or_else(|| default_cfg.as_ref().map(|c| c.sample_rate().0))
                    .unwrap_or(48000);
                let channels = default_cfg.map(|c| c.channels()).unwrap_or(2);
                result.push(AudioDeviceInfo {
                    is_default: name == default_name,
                    name,
                    max_sample_rate: max_sr,
                    channels,
                });
            }
        }
    }
    result
}

pub enum ActiveOutput {
    Cpal {
        _stream: cpal::Stream,
        pub_sample_rate: u32,
        pub_mode_label: String,
    },
    #[cfg(target_os = "windows")]
    WasapiExclusive {
        stop_flag: Arc<AtomicBool>,
        handle: Option<JoinHandle<()>>,
        pub_sample_rate: u32,
        pub_mode_label: String,
    },
}

impl ActiveOutput {
    pub fn sample_rate(&self) -> u32 {
        match self {
            ActiveOutput::Cpal { pub_sample_rate, .. } => *pub_sample_rate,
            #[cfg(target_os = "windows")]
            ActiveOutput::WasapiExclusive { pub_sample_rate, .. } => *pub_sample_rate,
        }
    }

    pub fn mode_label(&self) -> &str {
        match self {
            ActiveOutput::Cpal { pub_mode_label, .. } => pub_mode_label,
            #[cfg(target_os = "windows")]
            ActiveOutput::WasapiExclusive { pub_mode_label, .. } => pub_mode_label,
        }
    }
}

impl Drop for ActiveOutput {
    fn drop(&mut self) {
        #[cfg(target_os = "windows")]
        if let ActiveOutput::WasapiExclusive {
            stop_flag, handle, ..
        } = self
        {
            stop_flag.store(true, Ordering::SeqCst);
            if let Some(h) = handle.take() {
                let _ = h.join();
            }
        }
    }
}

/// Starts either WASAPI Exclusive (bit-perfect Windows hardware bypass) or WASAPI Shared via `cpal`.
/// Returns `(ActiveOutput, Option<notice_message>)`.
pub fn open_output_stream(
    mode: OutputMode,
    device_name: Option<&str>,
    preferred_sr: u32,
    consumer: HeapCons<f32>,
) -> Result<(ActiveOutput, Option<String>), String> {
    #[cfg(target_os = "windows")]
    if mode == OutputMode::WasapiExclusive {
        match open_wasapi_exclusive(device_name, preferred_sr, consumer) {
            Ok(out) => return Ok((out, None)),
            Err((err_msg, recovered_consumer)) => {
                let cpal_out = open_cpal_shared(device_name, recovered_consumer)?;
                return Ok((
                    cpal_out,
                    Some(format!(
                        "WASAPI Exclusive unavailable ({err_msg}) — automatically fell back to WASAPI Shared"
                    )),
                ));
            }
        }
    }

    let cpal_out = open_cpal_shared(device_name, consumer)?;
    Ok((cpal_out, None))
}

fn open_cpal_shared(
    device_name: Option<&str>,
    mut consumer: HeapCons<f32>,
) -> Result<ActiveOutput, String> {
    let host = cpal::default_host();
    let device = if let Some(target) = device_name {
        host.output_devices()
            .ok()
            .and_then(|mut devs| devs.find(|d| d.name().ok().as_deref() == Some(target)))
            .or_else(|| host.default_output_device())
    } else {
        host.default_output_device()
    }
    .ok_or_else(|| "No audio output device found".to_string())?;

    let default_cfg = device
        .default_output_config()
        .map_err(|e| format!("Failed to query output device config: {e}"))?;

    let sample_rate = default_cfg.sample_rate().0;
    let channels = default_cfg.channels() as usize;
    let stream_cfg: cpal::StreamConfig = default_cfg.clone().into();

    let err_fn = |err| {
        eprintln!("[Voxtrona Audio] Output stream error: {err}");
    };

    let stream = match default_cfg.sample_format() {
        cpal::SampleFormat::F32 => device.build_output_stream(
            &stream_cfg,
            move |data: &mut [f32], _| {
                fill_interleaved_f32(data, channels, &mut consumer);
            },
            err_fn,
            None,
        ),
        cpal::SampleFormat::I16 => device.build_output_stream(
            &stream_cfg,
            move |data: &mut [i16], _| {
                for frame in data.chunks_mut(channels) {
                    let l = consumer.try_pop().unwrap_or(0.0);
                    let r = consumer.try_pop().unwrap_or(l);
                    let il = (l.clamp(-1.0, 1.0) * 32767.0) as i16;
                    let ir = (r.clamp(-1.0, 1.0) * 32767.0) as i16;
                    if !frame.is_empty() {
                        frame[0] = il;
                    }
                    if frame.len() > 1 {
                        frame[1] = ir;
                    }
                    for ch in frame.iter_mut().skip(2) {
                        *ch = 0;
                    }
                }
            },
            err_fn,
            None,
        ),
        cpal::SampleFormat::U16 => device.build_output_stream(
            &stream_cfg,
            move |data: &mut [u16], _| {
                for frame in data.chunks_mut(channels) {
                    let l = consumer.try_pop().unwrap_or(0.0);
                    let r = consumer.try_pop().unwrap_or(l);
                    let ul = ((l.clamp(-1.0, 1.0) * 0.5 + 0.5) * 65535.0) as u16;
                    let ur = ((r.clamp(-1.0, 1.0) * 0.5 + 0.5) * 65535.0) as u16;
                    if !frame.is_empty() {
                        frame[0] = ul;
                    }
                    if frame.len() > 1 {
                        frame[1] = ur;
                    }
                    for ch in frame.iter_mut().skip(2) {
                        *ch = 32768;
                    }
                }
            },
            err_fn,
            None,
        ),
        other => return Err(format!("Unsupported output sample format: {other:?}")),
    }
    .map_err(|e| format!("Failed to build CPAL output stream: {e}"))?;

    stream
        .play()
        .map_err(|e| format!("Failed to start output stream: {e}"))?;

    Ok(ActiveOutput::Cpal {
        _stream: stream,
        pub_sample_rate: sample_rate,
        pub_mode_label: "WASAPI Shared".to_string(),
    })
}

fn fill_interleaved_f32(data: &mut [f32], channels: usize, consumer: &mut HeapCons<f32>) {
    for frame in data.chunks_mut(channels) {
        let l = consumer.try_pop().unwrap_or(0.0);
        let r = consumer.try_pop().unwrap_or(l);
        if !frame.is_empty() {
            frame[0] = l;
        }
        if frame.len() > 1 {
            frame[1] = r;
        }
        for ch in frame.iter_mut().skip(2) {
            *ch = 0.0;
        }
    }
}

#[cfg(target_os = "windows")]
fn open_wasapi_exclusive(
    device_name: Option<&str>,
    preferred_sr: u32,
    mut consumer: HeapCons<f32>,
) -> Result<ActiveOutput, (String, HeapCons<f32>)> {
    use wasapi::{
        DeviceCollection, Direction, SampleType, ShareMode, WaveFormat,
    };

    let init_res = (|| -> Result<(u32, u16, SampleType), String> {
        let _ = wasapi::initialize_mta();
        let dev = if let Some(target) = device_name {
            let col = DeviceCollection::new(&Direction::Render)
                .map_err(|e| format!("{e:?}"))?;
            let mut found = None;
            if let Ok(cnt) = col.get_nbr_devices() {
                for i in 0..cnt {
                    if let Ok(d) = col.get_device_at_index(i) {
                        if d.get_friendlyname().ok().as_deref() == Some(target) {
                            found = Some(d);
                            break;
                        }
                    }
                }
            }
            match found {
                Some(d) => d,
                None => wasapi::get_default_device(&Direction::Render)
                    .map_err(|e| format!("{e:?}"))?,
            }
        } else {
            wasapi::get_default_device(&Direction::Render).map_err(|e| format!("{e:?}"))?
        };

        let client = dev.get_iaudioclient().map_err(|e| format!("{e:?}"))?;
        let try_formats = [
            (preferred_sr, 32usize, 32usize, SampleType::Float),
            (preferred_sr, 24, 32, SampleType::Int),
            (preferred_sr, 16, 16, SampleType::Int),
            (48000, 32, 32, SampleType::Float),
            (48000, 16, 16, SampleType::Int),
            (44100, 16, 16, SampleType::Int),
        ];

        for &(sr, valid_bits, store_bits, st) in &try_formats {
            let wf = WaveFormat::new(store_bits, valid_bits, &st, sr as usize, 2, None);
            if client.is_supported_exclusive_with_quirks(&wf).is_ok() {
                return Ok((sr, store_bits as u16, st));
            }
        }
        Err("Device rejected exclusive PCM format".to_string())
    })();

    let (chosen_sr, store_bits, sample_type) = match init_res {
        Ok(v) => v,
        Err(e) => return Err((e, consumer)),
    };

    let stop_flag = Arc::new(AtomicBool::new(false));
    let stop_clone = stop_flag.clone();
    let target_name = device_name.map(|s| s.to_string());
    let (ready_tx, ready_rx) = std::sync::mpsc::channel::<Result<(), String>>();

    let handle = std::thread::Builder::new()
        .name("voxtrona-wasapi-exclusive".to_string())
        .spawn(move || {
            let _ = wasapi::initialize_mta();
            let setup = (|| -> Result<_, String> {
                let dev = if let Some(ref target) = target_name {
                    let col = DeviceCollection::new(&Direction::Render)
                        .map_err(|e| format!("{e:?}"))?;
                    let mut found = None;
                    if let Ok(cnt) = col.get_nbr_devices() {
                        for i in 0..cnt {
                            if let Ok(d) = col.get_device_at_index(i) {
                                if d.get_friendlyname().ok().as_deref() == Some(target.as_str()) {
                                    found = Some(d);
                                    break;
                                }
                            }
                        }
                    }
                    match found {
                        Some(d) => d,
                        None => wasapi::get_default_device(&Direction::Render)
                            .map_err(|e| format!("{e:?}"))?,
                    }
                } else {
                    wasapi::get_default_device(&Direction::Render)
                        .map_err(|e| format!("{e:?}"))?
                };

                let mut client = dev.get_iaudioclient().map_err(|e| format!("{e:?}"))?;
                let valid_bits = if store_bits == 32 && matches!(sample_type, SampleType::Int) {
                    24
                } else {
                    store_bits as usize
                };
                let wf = WaveFormat::new(
                    store_bits as usize,
                    valid_bits,
                    &sample_type,
                    chosen_sr as usize,
                    2,
                    None,
                );
                let (def_period, min_period) = client.get_periods().map_err(|e| format!("{e:?}"))?;
                let period = def_period.max(min_period);
                client
                    .initialize_client(&wf, period, &Direction::Render, &ShareMode::Exclusive, true)
                    .map_err(|e| format!("{e:?}"))?;
                let h_event = client.set_get_eventhandle().map_err(|e| format!("{e:?}"))?;
                let render = client.get_audiorenderclient().map_err(|e| format!("{e:?}"))?;
                let buf_frames = client.get_bufferframecount().map_err(|e| format!("{e:?}"))? as usize;
                client.start_stream().map_err(|e| format!("{e:?}"))?;
                Ok((client, render, h_event, buf_frames))
            })();

            let (client, render, h_event, buf_frames) = match setup {
                Ok(v) => {
                    let _ = ready_tx.send(Ok(()));
                    v
                }
                Err(e) => {
                    let _ = ready_tx.send(Err(e));
                    return;
                }
            };

            let bytes_per_sample = (store_bits / 8) as usize;
            let frame_bytes = bytes_per_sample * 2;
            let mut raw = vec![0u8; buf_frames * frame_bytes];

            while !stop_clone.load(Ordering::Relaxed) {
                let _ = h_event.wait_for_event(100);
                if stop_clone.load(Ordering::Relaxed) {
                    break;
                }
                let frames_needed = buf_frames;
                raw.resize(frames_needed * frame_bytes, 0);
                for f in 0..frames_needed {
                    let l = consumer.try_pop().unwrap_or(0.0).clamp(-1.0, 1.0);
                    let r = consumer.try_pop().unwrap_or(l).clamp(-1.0, 1.0);
                    let off = f * frame_bytes;
                    match (store_bits, &sample_type) {
                        (32, SampleType::Float) => {
                            raw[off..off + 4].copy_from_slice(&l.to_le_bytes());
                            raw[off + 4..off + 8].copy_from_slice(&r.to_le_bytes());
                        }
                        (32, SampleType::Int) => {
                            let il = (l * 2147483647.0) as i32;
                            let ir = (r * 2147483647.0) as i32;
                            raw[off..off + 4].copy_from_slice(&il.to_le_bytes());
                            raw[off + 4..off + 8].copy_from_slice(&ir.to_le_bytes());
                        }
                        _ => {
                            let il = (l * 32767.0) as i16;
                            let ir = (r * 32767.0) as i16;
                            raw[off..off + 2].copy_from_slice(&il.to_le_bytes());
                            raw[off + 2..off + 4].copy_from_slice(&ir.to_le_bytes());
                        }
                    }
                }
                let _ = render.write_to_device(frames_needed, &raw, None);
            }
            let _ = client.stop_stream();
        });

    match handle {
        Ok(h) => match ready_rx.recv() {
            Ok(Ok(())) => Ok(ActiveOutput::WasapiExclusive {
                stop_flag,
                handle: Some(h),
                pub_sample_rate: chosen_sr,
                pub_mode_label: format!("WASAPI Exclusive ({}-bit)", store_bits),
            }),
            Ok(Err(e)) => {
                let _ = h.join();
                // Recreate empty consumer since ownership moved into failed thread
                let (_p, c) = ringbuf::HeapRb::<f32>::new(48000 * 2).split();
                Err((e, c))
            }
            Err(_) => {
                let (_p, c) = ringbuf::HeapRb::<f32>::new(48000 * 2).split();
                Err(("WASAPI Exclusive thread terminated unexpectedly".into(), c))
            }
        },
        Err(e) => {
            let (_p, c) = ringbuf::HeapRb::<f32>::new(48000 * 2).split();
            Err((format!("Thread spawn error: {e}"), c))
        }
    }
}
