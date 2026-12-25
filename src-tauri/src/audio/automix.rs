use std::f64::consts::FRAC_PI_2;
use crate::audio::dsp::biquad::Biquad;
use crate::audio::types::FilterKind;

/// Smart Automix & Equal-Power Crossfade Engine.
/// Supports smooth cosine/sine constant-power transitions AND DJ-style Bass Swap
/// (fading out outgoing sub-bass cleanly while bringing in incoming bass so beats never clash).
pub struct AutomixBlender {
    out_bass_cut: Biquad,
    in_bass_cut: Biquad,
    sample_rate: f64,
}

impl AutomixBlender {
    pub fn new(sample_rate: f64) -> Self {
        Self {
            out_bass_cut: Biquad::identity(),
            in_bass_cut: Biquad::identity(),
            sample_rate,
        }
    }

    pub fn set_sample_rate(&mut self, sr: f64) {
        self.sample_rate = sr;
        self.out_bass_cut.reset();
        self.in_bass_cut.reset();
    }

    pub fn reset(&mut self) {
        self.out_bass_cut.reset();
        self.in_bass_cut.reset();
    }

    /// Computes equal-power crossfade gains `(out_gain, in_gain)` for progress `t in [0.0, 1.0]`.
    #[inline(always)]
    pub fn equal_power_gains(t: f64) -> (f64, f64) {
        let t = t.clamp(0.0, 1.0);
        let angle = t * FRAC_PI_2;
        (angle.cos(), angle.sin())
    }

    /// Blends outgoing frame `(ol, or)` with incoming frame `(il, ir)` at normalized progress `t in [0..1]`.
    pub fn blend(
        &mut self,
        outgoing: (f64, f64),
        incoming: (f64, f64),
        t: f64,
        bass_swap: bool,
    ) -> (f64, f64) {
        let (g_out, g_in) = Self::equal_power_gains(t);

        if !bass_swap {
            return (
                outgoing.0 * g_out + incoming.0 * g_in,
                outgoing.1 * g_out + incoming.1 * g_in,
            );
        }

        // DJ Bass-Swap transition:
        // First half (t < 0.5): incoming track has low-end dipped (-10 dB) so outgoing bass dominates cleanly.
        // At midpoint (t = 0.5): bass hands off cleanly; second half cuts outgoing bass (-12 dB) while incoming bass is full.
        let out_bass_db = if t > 0.45 {
            -((t - 0.45) / 0.55) * 14.0
        } else {
            0.0
        };
        let in_bass_db = if t < 0.55 {
            -((0.55 - t) / 0.55) * 14.0
        } else {
            0.0
        };

        self.out_bass_cut
            .configure(FilterKind::LowShelf, 140.0, out_bass_db, 0.707, self.sample_rate);
        self.in_bass_cut
            .configure(FilterKind::LowShelf, 140.0, in_bass_db, 0.707, self.sample_rate);

        let (ol, or) = self.out_bass_cut.process_stereo(outgoing.0, outgoing.1);
        let (il, ir) = self.in_bass_cut.process_stereo(incoming.0, incoming.1);

        (ol * g_out + il * g_in, or * g_out + ir * g_in)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn equal_power_energy_is_conserved() {
        for step in 0..=20 {
            let t = step as f64 / 20.0;
            let (go, gi) = AutomixBlender::equal_power_gains(t);
            let power = go * go + gi * gi;
            assert!((power - 1.0).abs() < 1e-12, "Power mismatch at t={}: {}", t, power);
        }
    }
}
