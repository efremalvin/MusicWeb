use crate::library::models::{LyricLine, LyricWord};

/// Auto-detects format (TTML XML, LRC/Enhanced LRC, or plain text) and parses into lines.
/// Returns `(lines, is_synced, has_native_word_timing)`.
pub fn parse_auto(raw: &str) -> (Vec<LyricLine>, bool, bool) {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return (Vec::new(), false, false);
    }
    if trimmed.contains("<tt") || trimmed.contains("<p begin=") || trimmed.contains("<p ") && trimmed.contains("begin=") {
        let lines = parse_ttml(trimmed);
        if !lines.is_empty() {
            let has_words = lines.iter().any(|l| !l.words.is_empty());
            return (lines, true, has_words);
        }
    }
    let lrc_lines = parse_lrc(trimmed);
    if !lrc_lines.is_empty() {
        let has_words = lrc_lines.iter().any(|l| !l.words.is_empty());
        return (lrc_lines, true, has_words);
    }
    let plain: Vec<LyricLine> = trimmed
        .lines()
        .map(|l| LyricLine {
            time_secs: -1.0,
            end_secs: -1.0,
            text: l.trim().to_string(),
            words: Vec::new(),
            voice: None,
            is_bg: false,
            translation: None,
        })
        .collect();
    (plain, false, false)
}

/// Parses standard `[mm:ss.xx]` LRC, multi-timestamp lines, enhanced `<mm:ss.xx>` word tags,
/// duet speaker prefixes (`v1:`, `v2:`), background vocals `(...)`, and same-timestamp translations.
pub fn parse_lrc(raw: &str) -> Vec<LyricLine> {
    let mut lines: Vec<LyricLine> = Vec::new();
    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let mut rest = trimmed;
        let mut timestamps = Vec::new();

        while rest.starts_with('[') {
            if let Some(end) = rest.find(']') {
                let tag = &rest[1..end];
                if let Some(sec) = parse_timestamp(tag) {
                    timestamps.push(sec);
                }
                rest = &rest[end + 1..];
            } else {
                break;
            }
        }

        if timestamps.is_empty() {
            continue;
        }

        let (voice, rest_after_voice) = extract_voice_prefix(rest.trim());
        let (clean_text, words) = parse_word_tags(rest_after_voice);
        let is_bg = is_background_line(&clean_text);

        for t in timestamps {
            lines.push(LyricLine {
                time_secs: t,
                end_secs: t,
                text: clean_text.clone(),
                words: words.clone(),
                voice: voice.clone(),
                is_bg,
                translation: None,
            });
        }
    }

    lines.sort_by(|a, b| {
        a.time_secs
            .partial_cmp(&b.time_secs)
            .unwrap_or(std::cmp::Ordering::Equal)
    });

    // Merge duplicate-timestamp second lines as translation/romanization
    let mut merged: Vec<LyricLine> = Vec::with_capacity(lines.len());
    for line in lines {
        if let Some(prev) = merged.last_mut() {
            if (line.time_secs - prev.time_secs).abs() <= 0.05
                && !prev.text.is_empty()
                && !line.text.is_empty()
                && prev.translation.is_none()
                && line.text != prev.text
            {
                prev.translation = Some(line.text);
                continue;
            }
        }
        merged.push(line);
    }

    merged
}

/// Parses Apple Music / TTML XML (`<p begin="..." end="..." ttm:agent="v2">`) with optional
/// word-level `<span begin="..." end="...">word</span>` and `ttm:role="x-bg"` / `x-translation`.
pub fn parse_ttml(raw: &str) -> Vec<LyricLine> {
    let mut lines = Vec::new();
    let mut cursor = raw;

    while let Some(p_start) = cursor.find("<p") {
        cursor = &cursor[p_start + 2..];
        // Ensure `<p ` or `<p>`
        if !cursor.starts_with(' ') && !cursor.starts_with('>') && !cursor.starts_with('\t') {
            continue;
        }
        let Some(tag_end) = cursor.find('>') else {
            break;
        };
        let attrs = &cursor[..tag_end];
        cursor = &cursor[tag_end + 1..];

        let Some(close_p) = cursor.find("</p>") else {
            break;
        };
        let inner = &cursor[..close_p];
        cursor = &cursor[close_p + 4..];

        let Some(begin_str) = extract_xml_attr(attrs, "begin") else {
            continue;
        };
        let Some(start_secs) = parse_timestamp(&begin_str) else {
            continue;
        };
        let end_secs = extract_xml_attr(attrs, "end")
            .and_then(|s| parse_timestamp(&s))
            .unwrap_or(start_secs);
        let voice = extract_xml_attr(attrs, "ttm:agent")
            .or_else(|| extract_xml_attr(attrs, "agent"))
            .map(|v| v.to_lowercase());
        let role = extract_xml_attr(attrs, "ttm:role").unwrap_or_default();
        let is_bg_p = role.eq_ignore_ascii_case("x-bg");

        let (text, words, translation) = parse_ttml_inner(inner);
        let clean = decode_xml_entities(&text).trim().to_string();
        if clean.is_empty() && words.is_empty() {
            continue;
        }

        let is_bg = is_bg_p || is_background_line(&clean);
        lines.push(LyricLine {
            time_secs: start_secs,
            end_secs,
            text: clean,
            words,
            voice,
            is_bg,
            translation,
        });
    }

    lines.sort_by(|a, b| {
        a.time_secs
            .partial_cmp(&b.time_secs)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    lines
}

fn parse_ttml_inner(inner: &str) -> (String, Vec<LyricWord>, Option<String>) {
    if !inner.contains("<span") {
        return (strip_xml_tags(inner), Vec::new(), None);
    }

    let mut words = Vec::new();
    let mut full_text = String::new();
    let mut translation: Option<String> = None;
    let mut cursor = inner;

    while let Some(span_start) = cursor.find("<span") {
        let before = &cursor[..span_start];
        if !before.is_empty() {
            full_text.push_str(&strip_xml_tags(before));
        }
        cursor = &cursor[span_start + 5..];
        let Some(tag_end) = cursor.find('>') else {
            break;
        };
        let attrs = &cursor[..tag_end];
        cursor = &cursor[tag_end + 1..];
        let Some(close_span) = cursor.find("</span>") else {
            break;
        };
        let span_inner = &cursor[..close_span];
        cursor = &cursor[close_span + 7..];

        let span_text = decode_xml_entities(&strip_xml_tags(span_inner));
        let role = extract_xml_attr(attrs, "ttm:role").unwrap_or_default();
        if role.eq_ignore_ascii_case("x-translation") || role.eq_ignore_ascii_case("x-roman") {
            let tr = span_text.trim().to_string();
            if !tr.is_empty() {
                translation = Some(tr);
            }
            continue;
        }

        if let Some(b_str) = extract_xml_attr(attrs, "begin") {
            if let Some(b_sec) = parse_timestamp(&b_str) {
                let e_sec = extract_xml_attr(attrs, "end")
                    .and_then(|s| parse_timestamp(&s))
                    .unwrap_or(b_sec);
                if !span_text.is_empty() {
                    if !full_text.is_empty() && !full_text.ends_with(' ') && !span_text.starts_with(' ') {
                        full_text.push(' ');
                    }
                    full_text.push_str(&span_text);
                    words.push(LyricWord {
                        time_secs: b_sec,
                        end_secs: e_sec,
                        text: format!("{} ", span_text.trim()),
                        estimated: false,
                    });
                }
                continue;
            }
        }

        if !span_text.is_empty() {
            full_text.push_str(&span_text);
        }
    }

    if !cursor.is_empty() {
        full_text.push_str(&strip_xml_tags(cursor));
    }

    (full_text, words, translation)
}

fn extract_xml_attr(attrs: &str, name: &str) -> Option<String> {
    let needle = format!("{name}=\"");
    if let Some(pos) = attrs.find(&needle) {
        let rest = &attrs[pos + needle.len()..];
        if let Some(end) = rest.find('"') {
            return Some(rest[..end].to_string());
        }
    }
    let needle_sq = format!("{name}='");
    if let Some(pos) = attrs.find(&needle_sq) {
        let rest = &attrs[pos + needle_sq.len()..];
        if let Some(end) = rest.find('\'') {
            return Some(rest[..end].to_string());
        }
    }
    None
}

fn strip_xml_tags(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut in_tag = false;
    for ch in s.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    out
}

fn decode_xml_entities(s: &str) -> String {
    s.replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&apos;", "'")
        .replace("&#39;", "'")
}

fn extract_voice_prefix(input: &str) -> (Option<String>, &str) {
    let lower = input.to_ascii_lowercase();
    for (prefix, norm) in [
        ("v1:", "v1"),
        ("v2:", "v2"),
        ("v3:", "v3"),
        ("m:", "v1"),
        ("f:", "v2"),
    ] {
        if lower.starts_with(prefix) {
            return (Some(norm.to_string()), input[prefix.len()..].trim_start());
        }
    }
    (None, input)
}

fn is_background_line(text: &str) -> bool {
    let t = text.trim();
    t.len() >= 3 && ((t.starts_with('(') && t.ends_with(')')) || (t.starts_with('（') && t.ends_with('）')))
}

pub fn parse_timestamp(tag: &str) -> Option<f64> {
    let clean = tag.trim().trim_end_matches('s');
    if !clean.contains(':') {
        let secs: f64 = clean.parse().ok()?;
        return if secs >= 0.0 { Some(secs) } else { None };
    }
    let parts: Vec<&str> = clean.split(':').collect();
    match parts.as_slice() {
        [m_str, s_str] => {
            let mins: f64 = m_str.trim().parse().ok()?;
            let secs: f64 = s_str.trim().parse().ok()?;
            if mins >= 0.0 && secs >= 0.0 {
                Some(mins * 60.0 + secs)
            } else {
                None
            }
        }
        [h_str, m_str, s_str] => {
            let hrs: f64 = h_str.trim().parse().ok()?;
            let mins: f64 = m_str.trim().parse().ok()?;
            let secs: f64 = s_str.trim().parse().ok()?;
            if hrs >= 0.0 && mins >= 0.0 && secs >= 0.0 {
                Some(hrs * 3600.0 + mins * 60.0 + secs)
            } else {
                None
            }
        }
        _ => None,
    }
}

fn parse_word_tags(input: &str) -> (String, Vec<LyricWord>) {
    if !input.contains('<') {
        return (input.to_string(), Vec::new());
    }
    let mut words = Vec::new();
    let mut clean = String::new();
    let mut cursor = input;
    while let Some(open) = cursor.find('<') {
        let before = &cursor[..open];
        if !before.trim().is_empty() {
            clean.push_str(before);
        }
        cursor = &cursor[open + 1..];
        let Some(close) = cursor.find('>') else {
            break;
        };
        let ts_str = &cursor[..close];
        cursor = &cursor[close + 1..];
        let next_open = cursor.find('<').unwrap_or(cursor.len());
        let word_text = &cursor[..next_open];
        cursor = &cursor[next_open..];

        if let Some(t) = parse_timestamp(ts_str) {
            if !word_text.is_empty() {
                clean.push_str(word_text);
                words.push(LyricWord {
                    time_secs: t,
                    end_secs: t,
                    text: word_text.to_string(),
                    estimated: false,
                });
            }
        }
    }
    if !cursor.is_empty() {
        clean.push_str(cursor);
    }
    (clean.trim().to_string(), words)
}
