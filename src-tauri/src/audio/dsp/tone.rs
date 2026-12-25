use crate::audio::dsp::biquad::Biquad;
use crate::audio::types::{DspConfig, FilterKind};

/// Tone & Character Stage:
/// - Sub-Bass Boost (resonant 65 Hz shelf + subtle harmonic punch)
/// - Tube Warmth (asymmetric 2nd + 3rd order vacuum tube harmonic saturation)
/// - Punch & Ring-Out (dual-envelope transient shaper for attack & sustain)
/// - Add Air (silky 13.5 kHz high-shelf presence lift)
pub struct ToneStage {
    bass_shelf: Biquad,
    air_shelf: Biquad,
    dc_block_l: f64,
    dc_block_r: f64,
    prev_in_l: f64,
    prev_in_r: f64,
    // Dual envelope followers for transient shaping (Punch & Ring-Out)
    env_fast_l: f64,
    env_slow_l: f64,
    env_fast_r: f64,
    env_slow_r: f64,
    fast_atk: f64,
    fast_rel: f64,
    slow_atk: f64,
    slow_rel: f64,
    tube_warmth: f64,
    punch: f64,
    ring_out: f64,
    sample_rate: f64,
}

impl ToneStage {
    pub fn new(sample_rate: f64) -> Self {
        let mut s = Self {
            bass_shelf: Biquad::identity(),
            air_shelf: Biquad::identity(),
            dc_block_l: 0.0,
            dc_block_r: 0.0,
            prev_in_l: 0.0,
            prev_in_r: 0.0,
            env_fast_l: 0.0,
            env_slow_l: 0.0,
            env_fast_r: 0.0,
            env_slow_r: 0.0,
            fast_atk: 0.0,
            fast_rel: 0.0,
            slow_atk: 0.0,
            slow_rel: 0.0,
            tube_warmth: 0.0,
            punch: 0.0,
            ring_out: 0.0,
            sample_rate,
        };
        s.compute_envelope_coeffs(sample_rate);
        s
    }

    fn compute_envelope_coeffs(&mut self, sr: f64) {
        let sr = sr.max(8000.0);
        // Fast follower: 1.5 ms attack, 25 ms release
        self.fast_atk = (-1.0 / (0.0015 * sr)).exp();
        self.fast_rel = (-1.0 / (0.025 * sr)).exp();
        // Slow follower: 25 ms attack, 180 ms release
        self.slow_atk = (-1.0 / (0.025 * sr)).exp();
        self.slow_rel = (-1.0 / (0.180 * sr)).exp();
    }

    pub fn set_sample_rate(&mut self, sample_rate: f64, cfg: &DspConfig) {
        self.sample_rate = sample_rate;
        self.bass_shelf.reset();
        self.air_shelf.reset();
        self.compute_envelope_coeffs(sample_rate);
        self.update_config(cfg);
    }

    pub fn update_config(&mut self, cfg: &DspConfig) {
        let bass_db = cfg.bass_boost_db.clamp(0.0, 12.0);
        self.bass_shelf
            .configure(FilterKind::LowShelf, 65.0, bass_db, 0.78, self.sample_rate);

        let air_db = cfg.add_air.clamp(0.0, 1.0) * 6.5;
        self.air_shelf
            .configure(FilterKind::HighShelf, 13500.0, air_db, 0.72, self.sample_rate);

        self.tube_warmth = cfg.tube_warmth.clamp(0.0, 1.0);
        self.punch = cfg.punch.clamp(-1.0, 1.0);
        self.ring_out = cfg.ring_out.clamp(-1.0, 1.0);
    }

    #[inline(always)]
    fn tube_saturate(x: f64, amount: f64) -> f64 {
        // Asymmetric triode transfer curve: produces warm even (2nd) + gentle odd (3rd) harmonics
        let drive = 1.0 + amount * 2.4;
        let bias = 0.14 * amount;
        let driven = x * drive + bias;
        let shaped = driven.tanh() - bias.tanh();
        // Normalize fundamental level so warmth doesn't jump loudness dramatically
        let norm = shaped / (1.0 + amount * 1.15);
        x * (1.0 - amount * 0.75) + norm * (amount * 0.75)
    }

    #[inline(always)]
    pub fn process(&mut self, mut l: f64, mut r: f64) -> (f64, f64) {
        // 1. Sub-Bass shelf
        (l, r) = self.bass_shelf.process_stereo(l, r);

        // 2. Transient Shaper (Punch = attack, Ring-Out = sustain)
        if self.punch.abs() > 0.005 || self.ring_out.abs() > 0.005 {
            let abs_l = l.abs();
            let abs_r = r.abs();

            let c_fl = if abs_l > self.env_fast_l { self.fast_atk } else { self.fast_rel };
            let c_sl = if abs_l > self.env_slow_l { self.slow_atk } else { self.slow_rel };
            self.env_fast_l = c_fl * self.env_fast_l + (1.0 - c_fl) * abs_l;
            self.env_slow_l = c_sl * self.env_slow_l + (1.0 - c_sl) * abs_l;

            let c_fr = if abs_r > self.env_fast_r { self.fast_atk } else { self.fast_rel };
            let c_sr = if abs_r > self.env_slow_r { self.slow_atk } else { self.slow_rel };
            self.env_fast_r = c_fr * self.env_fast_r + (1.0 - c_fr) * abs_r;
            self.env_slow_r = c_sr * self.env_slow_r + (1.0 - c_sr) * abs_r;

            let trans_l = (self.env_fast_l - self.env_slow_l).clamp(-0.5, 0.5);
            let trans_r = (self.env_fast_r - self.env_slow_r).clamp(-0.5, 0.5);

            let gain_l = if trans_l > 0.0 {
                (1.0 + self.punch * trans_l * 2.8).clamp(0.35, 2.2)
            } else {
                (1.0 + self.ring_out * (-trans_l) * 2.4).clamp(0.35, 2.0)
            };
            let gain_r = if trans_r > 0.0 {
                (1.0 + self.punch * trans_r * 2.8).clamp(0.35, 2.2)
            } else {
                (1.0 + self.ring_out * (-trans_r) * 2.4).clamp(0.35, 2.0)
            };

            l *= gain_l;
            r *= gain_r;
        }

        // 3. Tube Warmth + DC Blocker
        if self.tube_warmth > 0.005 {
            let nl = Self::tube_saturate(l, self.tube_warmth);
            let nr = Self::tube_saturate(r, self.tube_warmth);

            // High-pass DC blocker (R = 0.9992) to remove any asymmetric bias DC offset
            let out_l = nl - self.prev_in_l + 0.9992 * self.dc_block_l;
            self.prev_in_l = nl;
            self.dc_block_l = out_l;

            let out_r = nr - self.prev_in_r + 0.9992 * self.dc_block_r;
            self.prev_in_r = nr;
            self.dc_block_r = out_r;

            l = out_l;
            r = out_r;
        }

        // 4. Add Air (13.5 kHz shimmer)
        (l, r) = self.air_shelf.process_stereo(l, r);

        (l, r)
    }
}
