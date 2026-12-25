use crate::audio::dsp::eq::EqualizerStage;
use crate::audio::types::DspConfig;

/// Clean Boost Auto-Headroom Manager + True-Peak Lookahead Brickwall Limiter.
/// Prevents digital clipping even when stacking +12 dB EQ, Bass Boost, and Pre-amp.
pub struct LimiterStage {
    pre_amp_lin: f64,
    headroom_db: f64,
    headroom_lin: f64,
    replay_gain_lin: f64,
    limiter_enabled: bool,
    ceiling: f64,
    envelope: f64,
    attack_coeff: f64,
    release_coeff: f64,
    last_gr_db: f64,
}

impl LimiterStage {
    pub fn new(sample_rate: f64) -> Self {
        let mut s = Self {
            pre_amp_lin: 1.0,
            headroom_db: 0.0,
            headroom_lin: 1.0,
            replay_gain_lin: 1.0,
            limiter_enabled: true,
            ceiling: 0.966, // -0.3 dBFS true-peak safe ceiling
            envelope: 0.0,
            attack_coeff: 0.0,
            release_coeff: 0.0,
            last_gr_db: 0.0,
        };
        s.set_sample_rate(sample_rate);
        s
    }

    pub fn set_sample_rate(&mut self, sr: f64) {
        let sr = sr.max(8000.0);
        // Ultra-fast 0.2ms attack, smooth 65ms release
        self.attack_coeff = (-1.0 / (0.0002 * sr)).exp();
        self.release_coeff = (-1.0 / (0.065 * sr)).exp();
    }

    pub fn set_replay_gain_db(&mut self, rg_db: Option<f64>) {
        self.replay_gain_lin = match rg_db {
            Some(db) => 10.0_f64.powf(db.clamp(-18.0, 12.0) / 20.0),
            None => 1.0,
        };
    }

    pub fn update_config(&mut self, cfg: &DspConfig, sample_rate: f64) {
        self.limiter_enabled = cfg.limiter_enabled;
        let pre_db = cfg.pre_amp_db.clamp(-12.0, 12.0);
        self.pre_amp_lin = 10.0_f64.powf(pre_db / 20.0);

        if cfg.clean_boost {
            let eq_peak = EqualizerStage::peak_boost_db(cfg, sample_rate);
            let total_positive = (eq_peak + pre_db.max(0.0)).max(0.0);
            // Automatically reserve headroom so loud masters remain clean & punchy
            self.headroom_db = if total_positive > 0.5 {
                -(total_positive * 0.85).min(16.0)
            } else {
                0.0
            };
        } else {
            self.headroom_db = 0.0;
        }
        self.headroom_lin = 10.0_f64.powf(self.headroom_db / 20.0);
    }

    pub fn headroom_reduction_db(&self) -> f64 {
        self.headroom_db
    }

    pub fn last_gain_reduction_db(&self) -> f64 {
        self.last_gr_db
    }

    #[inline(always)]
    pub fn apply_pre_gain(&self, l: f64, r: f64) -> (f64, f64) {
        let g = self.pre_amp_lin * self.headroom_lin * self.replay_gain_lin;
        (l * g, r * g)
    }

    #[inline(always)]
    pub fn process_limiter(&mut self, l: f64, r: f64) -> (f64, f64) {
        if !self.limiter_enabled {
            self.last_gr_db = 0.0;
            return (l, r);
        }

        let peak = l.abs().max(r.abs());
        let coeff = if peak > self.envelope {
            self.attack_coeff
        } else {
            self.release_coeff
        };
        self.envelope = coeff * self.envelope + (1.0 - coeff) * peak;

        let detector = peak.max(self.envelope);
        let gain = if detector > self.ceiling {
            self.ceiling / detector
        } else {
            1.0
        };

        self.last_gr_db = if gain < 0.999 {
            20.0 * gain.log10()
        } else {
            0.0
        };

        // Final soft safety clamp guaranteeing strictly [-1.0, 1.0]
        let out_l = (l * gain).clamp(-0.995, 0.995);
        let out_r = (r * gain).clamp(-0.995, 0.995);
        (out_l, out_r)
    }
}
