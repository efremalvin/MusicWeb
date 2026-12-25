use std::f64::consts::PI;
use crate::audio::dsp::biquad::Biquad;
use crate::audio::types::{DspConfig, FilterKind, SpatialProfile};

/// Simple damped comb filter for Schroeder/Freeverb spatial room simulation.
struct CombFilter {
    buffer: Vec<f64>,
    idx: usize,
    filter_store: f64,
    feedback: f64,
    damp1: f64,
    damp2: f64,
}

impl CombFilter {
    fn new(size: usize) -> Self {
        Self {
            buffer: vec![0.0; size.max(16)],
            idx: 0,
            filter_store: 0.0,
            feedback: 0.72,
            damp1: 0.35,
            damp2: 0.65,
        }
    }

    fn set_params(&mut self, feedback: f64, damp: f64) {
        self.feedback = feedback.clamp(0.1, 0.92);
        self.damp1 = damp.clamp(0.05, 0.85);
        self.damp2 = 1.0 - self.damp1;
    }

    #[inline(always)]
    fn process(&mut self, input: f64) -> f64 {
        let output = self.buffer[self.idx];
        self.filter_store = output * self.damp2 + self.filter_store * self.damp1;
        self.buffer[self.idx] = input + self.filter_store * self.feedback;
        self.idx += 1;
        if self.idx >= self.buffer.len() {
            self.idx = 0;
        }
        output
    }
}

struct AllPassFilter {
    buffer: Vec<f64>,
    idx: usize,
}

impl AllPassFilter {
    fn new(size: usize) -> Self {
        Self {
            buffer: vec![0.0; size.max(8)],
            idx: 0,
        }
    }

    #[inline(always)]
    fn process(&mut self, input: f64) -> f64 {
        let bufout = self.buffer[self.idx];
        let output = -input + bufout;
        self.buffer[self.idx] = input + bufout * 0.5;
        self.idx += 1;
        if self.idx >= self.buffer.len() {
            self.idx = 0;
        }
        output
    }
}

/// Spatial Audio, 3D Soundstage, Dolby Resonance / Virtual 7.1.2 Room,
/// Dirac/BS2B Headphone Crossfeed, 8D Orbit, and Head-Tracking Engine.
pub struct SpatialStage {
    sample_rate: f64,
    stereo_width: f64,
    profile: SpatialProfile,
    room_size: f64,
    depth: f64,
    orbit_enabled: bool,
    orbit_speed_hz: f64,
    orbit_phase: f64,
    pad_enabled: bool,
    listener_x: f64,
    listener_y: f64,
    head_tracking_enabled: bool,
    head_yaw_deg: f64,
    head_pitch_deg: f64,

    // Fractional ITD delay lines (up to 4ms)
    delay_l: Vec<f64>,
    delay_r: Vec<f64>,
    delay_idx: usize,

    // Head-shadow low-pass filters for far-ear cue
    shadow_l: Biquad,
    shadow_r: Biquad,

    // Crossfeed low-pass filters (700 Hz BS2B-inspired)
    xfeed_lp_l: Biquad,
    xfeed_lp_r: Biquad,

    // Multi-tap early reflection & Schroeder diffuse room reverb (L & R decorrelated)
    combs_l: Vec<CombFilter>,
    combs_r: Vec<CombFilter>,
    allpasses_l: Vec<AllPassFilter>,
    allpasses_r: Vec<AllPassFilter>,
    early_buf_l: Vec<f64>,
    early_buf_r: Vec<f64>,
    early_idx: usize,
}

impl SpatialStage {
    pub fn new(sample_rate: f64) -> Self {
        let mut s = Self {
            sample_rate,
            stereo_width: 1.0,
            profile: SpatialProfile::Off,
            room_size: 0.45,
            depth: 0.5,
            orbit_enabled: false,
            orbit_speed_hz: 0.18,
            orbit_phase: 0.0,
            pad_enabled: false,
            listener_x: 0.0,
            listener_y: 0.65,
            head_tracking_enabled: false,
            head_yaw_deg: 0.0,
            head_pitch_deg: 0.0,
            delay_l: vec![0.0; 256],
            delay_r: vec![0.0; 256],
            delay_idx: 0,
            shadow_l: Biquad::identity(),
            shadow_r: Biquad::identity(),
            xfeed_lp_l: Biquad::identity(),
            xfeed_lp_r: Biquad::identity(),
            combs_l: Vec::new(),
            combs_r: Vec::new(),
            allpasses_l: Vec::new(),
            allpasses_r: Vec::new(),
            early_buf_l: vec![0.0; 4096],
            early_buf_r: vec![0.0; 4096],
            early_idx: 0,
        };
        s.init_buffers(sample_rate);
        s
    }

    fn init_buffers(&mut self, sr: f64) {
        let scale = sr / 44100.0;
        let delay_len = ((0.005 * sr) as usize).clamp(128, 2048);
        self.delay_l = vec![0.0; delay_len];
        self.delay_r = vec![0.0; delay_len];
        self.delay_idx = 0;

        let early_len = ((0.065 * sr) as usize).clamp(1024, 16384);
        self.early_buf_l = vec![0.0; early_len];
        self.early_buf_r = vec![0.0; early_len];
        self.early_idx = 0;

        // Freeverb prime-tuned comb lengths (stereo spread +23 samples)
        let comb_tunings = [1116, 1188, 1277, 1356];
        let ap_tunings = [556, 441];
        self.combs_l = comb_tunings
            .iter()
            .map(|&n| CombFilter::new((n as f64 * scale) as usize))
            .collect();
        self.combs_r = comb_tunings
            .iter()
            .map(|&n| CombFilter::new(((n + 23) as f64 * scale) as usize))
            .collect();
        self.allpasses_l = ap_tunings
            .iter()
            .map(|&n| AllPassFilter::new((n as f64 * scale) as usize))
            .collect();
        self.allpasses_r = ap_tunings
            .iter()
            .map(|&n| AllPassFilter::new(((n + 23) as f64 * scale) as usize))
            .collect();

        self.xfeed_lp_l
            .configure(FilterKind::LowPass, 700.0, 0.0, 0.707, sr);
        self.xfeed_lp_r
            .configure(FilterKind::LowPass, 700.0, 0.0, 0.707, sr);
        self.shadow_l = Biquad::identity();
        self.shadow_r = Biquad::identity();
    }

    pub fn set_sample_rate(&mut self, sample_rate: f64, cfg: &DspConfig) {
        self.sample_rate = sample_rate;
        self.init_buffers(sample_rate);
        self.update_config(cfg);
    }

    pub fn update_config(&mut self, cfg: &DspConfig) {
        self.stereo_width = cfg.stereo_width.clamp(0.0, 2.0);
        self.profile = cfg.spatial_profile;
        self.room_size = cfg.spatial_room_size.clamp(0.0, 1.0);
        self.depth = cfg.spatial_depth.clamp(0.0, 1.0);
        self.orbit_enabled = cfg.orbit_enabled;
        self.orbit_speed_hz = cfg.orbit_speed_hz.clamp(0.02, 1.5);
        self.pad_enabled = cfg.spatial_pad_enabled;
        self.listener_x = cfg.listener_x.clamp(-1.0, 1.0);
        self.listener_y = cfg.listener_y.clamp(-1.0, 1.0);
        self.head_tracking_enabled = cfg.head_tracking_enabled;
        self.head_yaw_deg = cfg.head_yaw_deg.clamp(-90.0, 90.0);
        self.head_pitch_deg = cfg.head_pitch_deg.clamp(-45.0, 45.0);

        let (fb, damp) = match self.profile {
            SpatialProfile::DolbyResonance => (0.64 + self.room_size * 0.22, 0.24),
            SpatialProfile::Virtual712 => (0.70 + self.room_size * 0.20, 0.26),
            SpatialProfile::ConcertHall => (0.78 + self.room_size * 0.13, 0.36),
            SpatialProfile::Cinema => (0.72 + self.room_size * 0.17, 0.46),
            _ => (0.45, 0.4),
        };
        for c in &mut self.combs_l {
            c.set_params(fb, damp);
        }
        for c in &mut self.combs_r {
            c.set_params(fb, damp);
        }
    }

    #[inline(always)]
    fn read_frac(buf: &[f64], write_idx: usize, delay_samples: f64) -> f64 {
        let len = buf.len();
        let d = delay_samples.clamp(0.0, (len - 2) as f64);
        let int_d = d.floor() as usize;
        let frac = d - int_d as f64;
        let i0 = (write_idx + len - int_d) % len;
        let i1 = (write_idx + len - int_d - 1) % len;
        buf[i0] * (1.0 - frac) + buf[i1] * frac
    }

    #[inline(always)]
    pub fn process(&mut self, mut l: f64, mut r: f64) -> (f64, f64) {
        // 1. Mid/Side Stereo Width (distinct, clearly audible stage width per Spatial Profile)
        let profile_width_boost = match self.profile {
            SpatialProfile::DolbyResonance => 1.48,
            SpatialProfile::Virtual712 => 1.65,
            SpatialProfile::Cinema => 1.40,
            SpatialProfile::ConcertHall => 1.30,
            SpatialProfile::DiracStudio => 0.78,
            SpatialProfile::Off => 1.0,
        };
        let eff_width = (self.stereo_width * profile_width_boost).clamp(0.0, 2.4);
        if (eff_width - 1.0).abs() > 0.005 {
            let mid = 0.5 * (l + r);
            let side = 0.5 * (l - r) * eff_width;
            l = mid + side;
            r = mid - side;
        }

        // 2. Spatial Profiles (Crossfeed / Early Reflections / Virtual 7.1.2 Room)
        let depth_eff = 0.35 + self.depth * 0.65;
        match self.profile {
            SpatialProfile::Off => {}
            SpatialProfile::DiracStudio => {
                // Realistic BS2B headphone speaker-in-room crossfeed:
                // 300 us ITD contralateral delay + 700 Hz head-shadow low-pass
                let elen = self.early_buf_l.len();
                self.early_buf_l[self.early_idx] = l;
                self.early_buf_r[self.early_idx] = r;
                let itd_tap = ((0.00032 * self.sample_rate) as usize).clamp(1, elen - 1);
                let del_l = self.early_buf_l[(self.early_idx + elen - itd_tap) % elen];
                let del_r = self.early_buf_r[(self.early_idx + elen - itd_tap) % elen];
                self.early_idx = (self.early_idx + 1) % elen;

                let x_amt = 0.28 + self.depth * 0.26;
                let (lp_l, lp_r) = self.xfeed_lp_l.process_stereo(del_l, del_r);
                let nl = l * (1.0 - x_amt * 0.28) + lp_r * x_amt;
                let nr = r * (1.0 - x_amt * 0.28) + lp_l * x_amt;
                l = nl;
                r = nr;
            }
            SpatialProfile::DolbyResonance
            | SpatialProfile::Virtual712
            | SpatialProfile::ConcertHall
            | SpatialProfile::Cinema => {
                // Write into early reflection buffer
                let elen = self.early_buf_l.len();
                self.early_buf_l[self.early_idx] = l;
                self.early_buf_r[self.early_idx] = r;

                // Profile-specific early reflection tap times (in seconds)
                let (t1, t2, t3, t4) = match self.profile {
                    SpatialProfile::DolbyResonance => (0.005, 0.011, 0.017, 0.023),
                    SpatialProfile::Virtual712 => (0.009, 0.017, 0.027, 0.041),
                    SpatialProfile::ConcertHall => (0.014, 0.024, 0.038, 0.054),
                    SpatialProfile::Cinema => (0.008, 0.019, 0.031, 0.047),
                    _ => (0.007, 0.013, 0.021, 0.031),
                };

                let tap1 = ((t1 * self.sample_rate) as usize).clamp(1, elen - 1);
                let tap2 = ((t2 * self.sample_rate) as usize).clamp(1, elen - 1);
                let tap3 = ((t3 * self.sample_rate) as usize).clamp(1, elen - 1);
                let tap4 = ((t4 * self.sample_rate) as usize).clamp(1, elen - 1);

                let er_l = self.early_buf_l[(self.early_idx + elen - tap1) % elen] * 0.36
                    + self.early_buf_r[(self.early_idx + elen - tap2) % elen] * 0.30
                    + self.early_buf_l[(self.early_idx + elen - tap3) % elen] * 0.22
                    + self.early_buf_r[(self.early_idx + elen - tap4) % elen] * 0.16;
                let er_r = self.early_buf_r[(self.early_idx + elen - tap1) % elen] * 0.36
                    + self.early_buf_l[(self.early_idx + elen - tap2) % elen] * 0.30
                    + self.early_buf_r[(self.early_idx + elen - tap3) % elen] * 0.22
                    + self.early_buf_l[(self.early_idx + elen - tap4) % elen] * 0.16;

                self.early_idx = (self.early_idx + 1) % elen;

                // Diffuse tail through parallel combs + series allpasses (properly gain-staged!)
                let mono_in = (l + r) * 0.32;
                let mut rev_l = 0.0;
                let mut rev_r = 0.0;
                for c in &mut self.combs_l {
                    rev_l += c.process(mono_in + er_l * 0.35);
                }
                for c in &mut self.combs_r {
                    rev_r += c.process(mono_in + er_r * 0.35);
                }
                for ap in &mut self.allpasses_l {
                    rev_l = ap.process(rev_l);
                }
                for ap in &mut self.allpasses_r {
                    rev_r = ap.process(rev_r);
                }
                rev_l *= 0.38;
                rev_r *= 0.38;

                // Warm low-end room body for Cinema Theater
                if self.profile == SpatialProfile::Cinema {
                    let (warm_l, warm_r) = self.xfeed_lp_l.process_stereo(rev_l, rev_r);
                    rev_l = rev_l * 0.55 + warm_l * 0.65;
                    rev_r = rev_r * 0.55 + warm_r * 0.65;
                }

                let (er_mix, rev_mix) = match self.profile {
                    SpatialProfile::DolbyResonance => (0.28 * depth_eff, 0.24 * depth_eff),
                    SpatialProfile::Virtual712 => (0.38 * depth_eff, 0.36 * depth_eff),
                    SpatialProfile::ConcertHall => (0.30 * depth_eff, 0.54 * depth_eff),
                    SpatialProfile::Cinema => (0.36 * depth_eff, 0.42 * depth_eff),
                    _ => (0.0, 0.0),
                };

                let dry = 1.0 - (rev_mix * 0.32);
                l = l * dry + er_l * er_mix + rev_l * rev_mix;
                r = r * dry + er_r * er_mix + rev_r * rev_mix;
            }
        }

        // 3. 3D Soundstage Positioning / 8D Orbit / Webcam Head-Tracking (ITD + ILD)
        if self.orbit_enabled || self.pad_enabled || self.head_tracking_enabled {
            let mut azimuth_rad = 0.0_f64;
            let mut dist = 1.0_f64;

            if self.orbit_enabled {
                self.orbit_phase += 2.0 * PI * self.orbit_speed_hz / self.sample_rate;
                if self.orbit_phase > 2.0 * PI {
                    self.orbit_phase -= 2.0 * PI;
                }
                azimuth_rad += self.orbit_phase.sin() * (PI * 0.48);
                // Slight front/back depth feel while orbiting
                dist = 0.92 + 0.18 * (1.0 - self.orbit_phase.cos()) * 0.5;
            } else if self.pad_enabled {
                azimuth_rad += self.listener_x.atan2(self.listener_y.max(0.15));
                dist = (self.listener_x * self.listener_x + self.listener_y * self.listener_y)
                    .sqrt()
                    .clamp(0.45, 1.6);
            }

            if self.head_tracking_enabled {
                // Turning head right moves virtual soundstage to the left (counter-rotation)
                azimuth_rad -= self.head_yaw_deg.to_radians();
            }

            let pan = azimuth_rad.sin().clamp(-1.0, 1.0); // -1 = Left, +1 = Right

            // Store into ITD fractional delay buffers
            self.delay_l[self.delay_idx] = l;
            self.delay_r[self.delay_idx] = r;

            // Woodworth ITD model: max ~0.65 ms interaural delay
            let max_itd_samples = 0.00065 * self.sample_rate;
            let delay_samples_l = if pan > 0.0 { pan * max_itd_samples } else { 0.0 };
            let delay_samples_r = if pan < 0.0 { (-pan) * max_itd_samples } else { 0.0 };

            let dl = Self::read_frac(&self.delay_l, self.delay_idx, delay_samples_l);
            let dr = Self::read_frac(&self.delay_r, self.delay_idx, delay_samples_r);
            self.delay_idx = (self.delay_idx + 1) % self.delay_l.len();

            // Interaural Level Difference (ILD) + subtle distance attenuation
            let atten = (1.0 / dist.powf(0.45)).clamp(0.65, 1.15);
            let gain_l = (1.0 - pan * 0.42).clamp(0.35, 1.25) * atten;
            let gain_r = (1.0 + pan * 0.42).clamp(0.35, 1.25) * atten;

            l = dl * gain_l;
            r = dr * gain_r;
        }

        (l, r)
    }
}
