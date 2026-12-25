use crate::audio::dsp::biquad::Biquad;
use crate::audio::types::{DspConfig, FilterKind, FrequencyPoint, EQ_FREQUENCIES};

/// 10-Band Studio Graphic Equalizer + 5-Band Precision Parametric Equalizer.
pub struct EqualizerStage {
    graphic_filters: [Biquad; 10],
    peq_filters: Vec<Biquad>,
    eq_enabled: bool,
    peq_enabled: bool,
    sample_rate: f64,
}

impl EqualizerStage {
    pub fn new(sample_rate: f64) -> Self {
        Self {
            graphic_filters: std::array::from_fn(|_| Biquad::identity()),
            peq_filters: (0..5).map(|_| Biquad::identity()).collect(),
            eq_enabled: true,
            peq_enabled: false,
            sample_rate,
        }
    }

    pub fn set_sample_rate(&mut self, sample_rate: f64, cfg: &DspConfig) {
        self.sample_rate = sample_rate;
        for f in &mut self.graphic_filters {
            f.reset();
        }
        for f in &mut self.peq_filters {
            f.reset();
        }
        self.update_config(cfg);
    }

    pub fn update_config(&mut self, cfg: &DspConfig) {
        self.eq_enabled = cfg.eq_enabled;
        self.peq_enabled = cfg.peq_enabled;

        // 10-band octave spacing (Q = 1.414 for smooth studio constant-Q feel)
        for (i, &freq) in EQ_FREQUENCIES.iter().enumerate() {
            let gain = cfg.eq_bands[i].clamp(-12.0, 12.0);
            let kind = if i == 0 {
                FilterKind::LowShelf
            } else if i == 9 {
                FilterKind::HighShelf
            } else {
                FilterKind::Peaking
            };
            let q = if i == 0 || i == 9 { 0.85 } else { 1.414 };
            self.graphic_filters[i].configure(kind, freq, gain, q, self.sample_rate);
        }

        // Precision 5-Band Parametric EQ
        if self.peq_filters.len() != cfg.peq_bands.len() {
            self.peq_filters
                .resize_with(cfg.peq_bands.len(), Biquad::identity);
        }
        for (i, band) in cfg.peq_bands.iter().enumerate() {
            if band.enabled {
                self.peq_filters[i].configure(
                    band.kind,
                    band.freq_hz.clamp(20.0, 20000.0),
                    band.gain_db.clamp(-12.0, 12.0),
                    band.q.clamp(0.3, 12.0),
                    self.sample_rate,
                );
            } else {
                self.peq_filters[i] = Biquad::identity();
            }
        }
    }

    #[inline(always)]
    pub fn process(&mut self, mut l: f64, mut r: f64) -> (f64, f64) {
        if self.eq_enabled {
            for f in &mut self.graphic_filters {
                (l, r) = f.process_stereo(l, r);
            }
        }
        if self.peq_enabled {
            for f in &mut self.peq_filters {
                (l, r) = f.process_stereo(l, r);
            }
        }
        (l, r)
    }

    /// Computes combined EQ + PEQ + Bass Boost + Add Air frequency response curve
    /// across 128 logarithmically spaced points from 20 Hz to 20 kHz.
    pub fn compute_curve(cfg: &DspConfig, sample_rate: f64) -> Vec<FrequencyPoint> {
        let mut stage = Self::new(sample_rate);
        stage.update_config(cfg);

        let mut bass_biquad = Biquad::identity();
        if cfg.bass_boost_db.abs() > 0.01 {
            bass_biquad.configure(FilterKind::LowShelf, 65.0, cfg.bass_boost_db, 0.78, sample_rate);
        }
        let mut air_biquad = Biquad::identity();
        if cfg.add_air > 0.005 {
            air_biquad.configure(FilterKind::HighShelf, 13500.0, cfg.add_air * 6.5, 0.72, sample_rate);
        }

        let n = 128;
        let min_log = 20.0_f64.log10();
        let max_log = 20000.0_f64.log10();
        let mut points = Vec::with_capacity(n);

        for i in 0..n {
            let t = i as f64 / (n - 1) as f64;
            let freq = 10.0_f64.powf(min_log + t * (max_log - min_log));
            let mut db = 0.0;
            if !cfg.bit_perfect {
                if cfg.eq_enabled {
                    for f in &stage.graphic_filters {
                        db += f.magnitude_db(freq, sample_rate);
                    }
                }
                if cfg.peq_enabled {
                    for f in &stage.peq_filters {
                        db += f.magnitude_db(freq, sample_rate);
                    }
                }
                db += bass_biquad.magnitude_db(freq, sample_rate);
                db += air_biquad.magnitude_db(freq, sample_rate);
            }
            points.push(FrequencyPoint {
                freq_hz: freq,
                gain_db: db,
            });
        }
        points
    }

    /// Returns the peak positive gain (dB) across the audible spectrum for Clean Boost headroom.
    pub fn peak_boost_db(cfg: &DspConfig, sample_rate: f64) -> f64 {
        let curve = Self::compute_curve(cfg, sample_rate);
        curve
            .iter()
            .map(|p| p.gain_db)
            .fold(0.0_f64, f64::max)
    }
}
