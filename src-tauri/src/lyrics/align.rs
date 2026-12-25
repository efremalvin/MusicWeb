use crate::library::models::{LyricLine, LyricWord};

/// Fills missing line `end_secs`, word `end_secs`, and generates syllable-weighted
/// word-level timings when a synced line has no native word-level tags.
pub fn enrich_timings(lines: &mut [LyricLine], duration_secs: f64) {
    let len = lines.len();
    for i in 0..len {
        if lines[i].time_secs < 0.0 {
            continue;
        }
        let start = lines[i].time_secs;
        let next_start = if i + 1 < len && lines[i + 1].time_secs > start {
            lines[i + 1].time_secs
        } else if duration_secs > start {
            (start + 5.5).min(duration_secs)
        } else {
            start + 4.5
        };

        // Estimate natural vocal singing duration from syllable count so short phrases
        // finish on time instead of stretching across long instrumental pauses
        if lines[i].end_secs <= start {
            let line_weight: f64 = lines[i]
                .text
                .split_whitespace()
                .map(word_weight)
                .sum::<f64>()
                .max(1.5);
            let natural_max = (line_weight * 0.36 + 0.85).clamp(1.2, 6.2);
            lines[i].end_secs = next_start.min(start + natural_max);
        }

        let line_end = lines[i].end_secs.max(start + 0.4);

        if lines[i].words.is_empty() {
            lines[i].words = estimate_word_timings(&lines[i].text, start, line_end);
        } else {
            let wlen = lines[i].words.len();
            for wi in 0..wlen {
                let ws = lines[i].words[wi].time_secs;
                if lines[i].words[wi].end_secs <= ws {
                    let we = if wi + 1 < wlen && lines[i].words[wi + 1].time_secs > ws {
                        lines[i].words[wi + 1].time_secs
                    } else {
                        line_end
                    };
                    lines[i].words[wi].end_secs = we.max(ws + 0.12);
                }
            }
        }
    }
}

/// Estimates word start/end times across `[start_secs, end_secs]` weighted by syllable count
/// (vowel clusters + punctuation pause weight).
pub fn estimate_word_timings(text: &str, start_secs: f64, end_secs: f64) -> Vec<LyricWord> {
    let tokens: Vec<&str> = text.split_whitespace().collect();
    if tokens.is_empty() {
        return Vec::new();
    }
    let total_dur = (end_secs - start_secs).max(0.4);
    // Reserve a tiny tail margin so the last word finishes cleanly before the next line
    let active_dur = (total_dur * 0.94).max(0.35);

    let weights: Vec<f64> = tokens.iter().map(|t| word_weight(t)).collect();
    let total_weight: f64 = weights.iter().sum::<f64>().max(1.0);

    let mut cursor = start_secs;
    let mut out = Vec::with_capacity(tokens.len());
    for (idx, token) in tokens.iter().enumerate() {
        let dur = active_dur * (weights[idx] / total_weight);
        let w_end = cursor + dur;
        let suffix = if idx + 1 < tokens.len() { " " } else { "" };
        out.push(LyricWord {
            time_secs: cursor,
            end_secs: w_end,
            text: format!("{token}{suffix}"),
            estimated: true,
        });
        cursor = w_end;
    }
    out
}

fn word_weight(word: &str) -> f64 {
    let mut syllables = 0u32;
    let mut prev_vowel = false;
    let mut cjk_chars = 0u32;

    for ch in word.chars() {
        if is_cjk(ch) {
            cjk_chars += 1;
            prev_vowel = false;
            continue;
        }
        let lower = ch.to_ascii_lowercase();
        let vowel = matches!(lower, 'a' | 'e' | 'i' | 'o' | 'u' | 'y');
        if vowel && !prev_vowel {
            syllables += 1;
        }
        prev_vowel = vowel;
    }

    let base = (syllables + cjk_chars).max(1) as f64;
    let pause_bonus = if word.ends_with(',') || word.ends_with(';') {
        0.35
    } else if word.ends_with('.') || word.ends_with('!') || word.ends_with('?') {
        0.55
    } else {
        0.0
    };
    base + pause_bonus
}

fn is_cjk(ch: char) -> bool {
    let code = ch as u32;
    (0x4E00..=0x9FFF).contains(&code)
        || (0x3040..=0x30FF).contains(&code)
        || (0xAC00..=0xD7AF).contains(&code)
}
