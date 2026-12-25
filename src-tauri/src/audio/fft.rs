use rustfft::{num_complex::Complex, FftPlanner};
use std::f32::consts::PI;

const FFT_SIZE: usize = 2048;
const NUM_BANDS: usize = 64;

/// Real-time 64-band logarithmic FFT spectrum & True-Peak / RMS meter analyzer.
pub struct SpectrumAnalyzer {
    fft: std::sync::Arc<dyn rustfft::Fft<f32>>,
    window: Vec<f32>,
    ring: Vec<f32>,
    write_idx: usize,
    smoothed: [f32; NUM_BANDS],
    peak_l: f32,
    peak_r: f32,
    rms_sum_l: f64,
    rms_sum_r: f64,
    rms_count: usize,
    clipping: bool,
}

impl SpectrumAnalyzer {
    pub fn new() -> Self {
        let mut planner = FftPlanner::<f32>::new();
        let fft = planner.plan_fft_forward(FFT_SIZE);
        let window = (0..FFT_SIZE)
            .map(|i| 0.5 * (1.0 - (2.0 * PI * i as f32 / (FFT_SIZE - 1) as f32).cos()))
            .collect();
        Self {
            fft,
            window,
            ring: vec![0.0; FFT_SIZE],
            write_idx: 0,
            smoothed: [0.0; NUM_BANDS],
            peak_l: 0.0,
            peak_r: 0.0,
            rms_sum_l: 0.0,
            rms_sum_r: 0.0,
            rms_count: 0,
            clipping: false,
        }
    }

    pub fn clear(&mut self) {
        self.ring.fill(0.0);
        self.smoothed.fill(0.0);
        self.peak_l = 0.0;
        self.peak_r = 0.0;
        self.rms_sum_l = 0.0;
        self.rms_sum_r = 0.0;
        self.rms_count = 0;
        self.clipping = false;
    }

    #[inline(always)]
    pub fn push_frame(&mut self, l: f32, r: f32) {
        let mono = (l + r) * 0.5;
        self.ring[self.write_idx] = mono;
        self.write_idx = (self.write_idx + 1) % FFT_SIZE;

        let al = l.abs();
        let ar = r.abs();
        if al > self.peak_l {
            self.peak_l = al;
        }
        if ar > self.peak_r {
            self.peak_r = ar;
        }
        if al >= 0.999 || ar >= 0.999 {
            self.clipping = true;
        }
        self.rms_sum_l += (l as f64) * (l as f64);
        self.rms_sum_r += (r as f64) * (r as f64);
        self.rms_count += 1;
    }

    /// Computes 64-band log spectrum + L/R peak & RMS, and resets meter accumulators.
    pub fn snapshot(&mut self, sample_rate: u32) -> (Vec<f32>, f32, f32, f32, f32, bool) {
        let mut buf = vec![Complex::new(0.0f32, 0.0f32); FFT_SIZE];
        for i in 0..FFT_SIZE {
            let idx = (self.write_idx + i) % FFT_SIZE;
            buf[i].re = self.ring[idx] * self.window[i];
        }
        self.fft.process(&mut buf);

        let sr = sample_rate.max(8000) as f32;
        let bin_hz = sr / FFT_SIZE as f32;
        let min_log = 24.0_f32.log10();
        let max_log = (sr * 0.46).min(18500.0).log10();
        let max_bin = FFT_SIZE / 2 - 1;

        for b in 0..NUM_BANDS {
            let f0 = 10.0_f32.powf(min_log + (b as f32 / NUM_BANDS as f32) * (max_log - min_log));
            let f1 =
                10.0_f32.powf(min_log + ((b + 1) as f32 / NUM_BANDS as f32) * (max_log - min_log));
            let i0 = ((f0 / bin_hz).floor() as usize).clamp(1, max_bin);
            let i1 = ((f1 / bin_hz).ceil() as usize).clamp(i0, max_bin);

            let mut mag_max = 0.0_f32;
            for i in i0..=i1 {
                let m = buf[i].norm() / (FFT_SIZE as f32 * 0.35);
                if m > mag_max {
                    mag_max = m;
                }
            }
            let db = 20.0 * mag_max.max(1e-5).log10();
            let norm = ((db + 64.0) / 62.0).clamp(0.0, 1.0);
            // Smooth rise, gentle musical fall
            if norm > self.smoothed[b] {
                self.smoothed[b] = self.smoothed[b] * 0.35 + norm * 0.65;
            } else {
                self.smoothed[b] = self.smoothed[b] * 0.80 + norm * 0.20;
            }
        }

        let rms_l = if self.rms_count > 0 {
            (self.rms_sum_l / self.rms_count as f64).sqrt() as f32
        } else {
            0.0
        };
        let rms_r = if self.rms_count > 0 {
            (self.rms_sum_r / self.rms_count as f64).sqrt() as f32
        } else {
            0.0
        };

        let out = (
            self.smoothed.to_vec(),
            self.peak_l.min(1.0),
            self.peak_r.min(1.0),
            rms_l.min(1.0),
            rms_r.min(1.0),
            self.clipping,
        );

        self.peak_l *= 0.72;
        self.peak_r *= 0.72;
        self.rms_sum_l = 0.0;
        self.rms_sum_r = 0.0;
        self.rms_count = 0;
        self.clipping = false;

        out
    }
}
