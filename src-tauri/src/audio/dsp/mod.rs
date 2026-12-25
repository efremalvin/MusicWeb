pub mod biquad;
pub mod eq;
pub mod limiter;
pub mod spatial;
pub mod tone;

use crate::audio::dsp::eq::EqualizerStage;
use crate::audio::dsp::limiter::LimiterStage;
use crate::audio::dsp::spatial::SpatialStage;
use crate::audio::dsp::tone::ToneStage;
use crate::audio::types::DspConfig;

/// Master 64-bit Floating-Point Audiophile DSP Chain.
/// Order: PreAmp/CleanBoost/ReplayGain -> 10-Band EQ + 5-Band PEQ -> Tone/Tube/Transient/Air -> Spatial/3D/Orbit -> True-Peak Limiter.
/// When `bit_perfect == true`, every stage is completely bypassed bit-for-bit.
pub struct DspPipeline {
    sample_rate: f64,
    bit_perfect: bool,
    eq: EqualizerStage,
    tone: ToneStage,
    spatial: SpatialStage,
    limiter: LimiterStage,
}

impl DspPipeline {
    pub fn new(sample_rate: f64, cfg: &DspConfig) -> Self {
        let mut p = Self {
            sample_rate,
            bit_perfect: cfg.bit_perfect,
            eq: EqualizerStage::new(sample_rate),
            tone: ToneStage::new(sample_rate),
            spatial: SpatialStage::new(sample_rate),
            limiter: LimiterStage::new(sample_rate),
        };
        p.update_config(cfg);
        p
    }

    pub fn set_sample_rate(&mut self, sample_rate: f64, cfg: &DspConfig) {
        if (self.sample_rate - sample_rate).abs() < 1.0 {
            return;
        }
        self.sample_rate = sample_rate;
        self.eq.set_sample_rate(sample_rate, cfg);
        self.tone.set_sample_rate(sample_rate, cfg);
        self.spatial.set_sample_rate(sample_rate, cfg);
        self.limiter.set_sample_rate(sample_rate);
        self.limiter.update_config(cfg, sample_rate);
    }

    pub fn update_config(&mut self, cfg: &DspConfig) {
        self.bit_perfect = cfg.bit_perfect;
        self.eq.update_config(cfg);
        self.tone.update_config(cfg);
        self.spatial.update_config(cfg);
        self.limiter.update_config(cfg, self.sample_rate);
    }

    pub fn set_replay_gain_db(&mut self, rg_db: Option<f64>) {
        self.limiter.set_replay_gain_db(rg_db);
    }

    pub fn headroom_reduction_db(&self) -> f64 {
        if self.bit_perfect {
            0.0
        } else {
            self.limiter.headroom_reduction_db()
        }
    }

    pub fn limiter_gr_db(&self) -> f64 {
        if self.bit_perfect {
            0.0
        } else {
            self.limiter.last_gain_reduction_db()
        }
    }

    #[inline(always)]
    pub fn process_frame(&mut self, l: f64, r: f64) -> (f64, f64) {
        if self.bit_perfect {
            return (l, r);
        }
        let (l, r) = self.limiter.apply_pre_gain(l, r);
        let (l, r) = self.eq.process(l, r);
        let (l, r) = self.tone.process(l, r);
        let (l, r) = self.spatial.process(l, r);
        self.limiter.process_limiter(l, r)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::f64::consts::PI;
    use crate::audio::types::SpatialProfile;

    #[test]
    fn bit_perfect_bypass_is_exact() {
        let mut cfg = DspConfig::default();
        cfg.bit_perfect = true;
        cfg.eq_bands[5] = 12.0; // Should be ignored
        cfg.tube_warmth = 1.0;
        let mut dsp = DspPipeline::new(48000.0, &cfg);
        for i in 0..512 {
            let s = (i as f64 * 0.07).sin() * 0.75;
            let (ol, or) = dsp.process_frame(s, -s);
            assert_eq!(ol, s);
            assert_eq!(or, -s);
        }
    }

    #[test]
    fn graphic_eq_1khz_boost_accuracy() {
        let sr = 48000.0;
        let mut cfg = DspConfig::default();
        cfg.clean_boost = false;
        cfg.limiter_enabled = false;
        cfg.eq_enabled = true;
        cfg.eq_bands[5] = 6.0; // 1000 Hz +6 dB
        let mut dsp = DspPipeline::new(sr, &cfg);

        let mut in_sq = 0.0;
        let mut out_sq = 0.0;
        let n = 4800;
        for i in 0..n {
            let s = 0.1 * (2.0 * PI * 1000.0 * i as f64 / sr).sin();
            let (ol, _) = dsp.process_frame(s, s);
            if i > 1200 {
                in_sq += s * s;
                out_sq += ol * ol;
            }
        }
        let gain_db = 10.0 * (out_sq / in_sq).log10();
        assert!(
            (gain_db - 6.0).abs() < 0.25,
            "Expected ~+6.0 dB at 1 kHz, got {:.3} dB",
            gain_db
        );
    }

    #[test]
    fn clean_boost_and_limiter_prevent_clipping() {
        let sr = 48000.0;
        let mut cfg = DspConfig::default();
        cfg.clean_boost = true;
        cfg.limiter_enabled = true;
        cfg.pre_amp_db = 12.0;
        cfg.bass_boost_db = 12.0;
        cfg.eq_bands = [12.0; 10];
        let mut dsp = DspPipeline::new(sr, &cfg);

        assert!(dsp.headroom_reduction_db() < -8.0);
        for i in 0..4096 {
            let s = 0.95 * (2.0 * PI * 80.0 * i as f64 / sr).sin();
            let (ol, or) = dsp.process_frame(s, s);
            assert!(ol.is_finite() && or.is_finite());
            assert!(ol.abs() <= 1.0 && or.abs() <= 1.0, "Clipped: {}, {}", ol, or);
        }
    }

    #[test]
    fn tube_warmth_adds_smooth_harmonics() {
        let sr = 48000.0;
        let mut cfg = DspConfig::default();
        cfg.tube_warmth = 0.85;
        cfg.clean_boost = false;
        let mut dsp = DspPipeline::new(sr, &cfg);

        let mut diff_energy = 0.0;
        for i in 0..2400 {
            let s = 0.5 * (2.0 * PI * 440.0 * i as f64 / sr).sin();
            let (ol, _) = dsp.process_frame(s, s);
            assert!(ol.is_finite());
            if i > 400 {
                diff_energy += (ol - s).powi(2);
            }
        }
        assert!(diff_energy > 0.5, "Expected measurable tube harmonic shaping");
    }

    #[test]
    fn spatial_3d_panning_creates_left_dominance() {
        let sr = 48000.0;
        let mut cfg = DspConfig::default();
        cfg.spatial_profile = SpatialProfile::DolbyResonance;
        cfg.spatial_pad_enabled = true;
        cfg.listener_x = -0.9; // Strong Left
        cfg.listener_y = 0.2;
        let mut dsp = DspPipeline::new(sr, &cfg);

        let mut l_rms = 0.0;
        let mut r_rms = 0.0;
        for i in 0..4800 {
            let s = 0.3 * (2.0 * PI * 500.0 * i as f64 / sr).sin();
            let (ol, or) = dsp.process_frame(s, s);
            if i > 1000 {
                l_rms += ol * ol;
                r_rms += or * or;
            }
        }
        assert!(
            l_rms > r_rms * 1.3,
            "Expected left-panned 3D source to be louder in L ({}) than R ({})",
            l_rms,
            r_rms
        );
    }
}
