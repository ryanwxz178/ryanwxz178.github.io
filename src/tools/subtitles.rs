use super::*;
use regex::Regex;

#[derive(Debug, Clone)]
struct Cue {
    start: i64,
    end: i64,
    line: String,
}
fn read(text: &str) -> Result<Vec<Cue>> {
    let split = Regex::new(r"\n[ \t]*\n+")?;
    let timing = Regex::new(
        r"(?x)^\s*(?:(\d{1,4}):)?(\d{1,2}):(\d{2})[.,](\d{1,3})\s*-->\s*(?:(\d{1,4}):)?(\d{1,2}):(\d{2})[.,](\d{1,3})(?:\s.*)?$",
    )?;
    let normalized = text
        .trim_start_matches('\u{feff}')
        .replace("\r\n", "\n")
        .replace('\r', "\n");
    let mut out = vec![];
    for block in split.split(normalized.trim()) {
        if block.starts_with("WEBVTT") || block.starts_with("NOTE ") {
            continue;
        }
        let mut lines = block.trim().lines();
        let first = lines.next().unwrap_or("");
        let t = if first.contains("-->") {
            first
        } else {
            lines.next().unwrap_or("")
        };
        let cap = timing.captures(t).with_context(|| {
            format!(
                "无法解析第 {} 段时间轴 / Invalid cue {}",
                out.len() + 1,
                out.len() + 1
            )
        })?;
        let time = |i: usize| -> Result<i64> {
            let h = cap.get(i).map_or("0", |v| v.as_str()).parse::<i64>()?;
            let m = cap[i + 1].parse::<i64>()?;
            let s = cap[i + 2].parse::<i64>()?;
            ensure!(
                m < 60 && s < 60,
                "时间轴超出范围 / Invalid minutes or seconds"
            );
            let ms = format!("{:0<3}", &cap[i + 3]).parse::<i64>()?;
            Ok(((h * 60 + m) * 60 + s) * 1000 + ms)
        };
        let start = time(1)?;
        let end = time(5)?;
        ensure!(
            end > start,
            "结束时间必须晚于开始时间 / End must follow start"
        );
        let line = lines.collect::<Vec<_>>().join("\n");
        if !line.is_empty() {
            out.push(Cue { start, end, line });
        }
    }
    ensure!(!out.is_empty(), "未发现有效字幕 / No valid cues");
    Ok(out)
}
fn stamp(t: i64, vtt: bool) -> String {
    format!(
        "{:02}:{:02}:{:02}{}{:03}",
        t / 3600000,
        t / 60000 % 60,
        t / 1000 % 60,
        if vtt { '.' } else { ',' },
        t % 1000
    )
}
fn write(cues: &[Cue], vtt: bool) -> String {
    let mut s = if vtt {
        "WEBVTT\n\n".to_string()
    } else {
        String::new()
    };
    for (i, cue) in cues.iter().enumerate() {
        if !vtt {
            s.push_str(&format!("{}\n", i + 1));
        }
        s.push_str(&format!(
            "{} --> {}\n{}\n\n",
            stamp(cue.start, vtt),
            stamp(cue.end, vtt),
            cue.line
        ));
    }
    s
}
fn clean(j: &Job, cues: Vec<Cue>) -> Result<Vec<Cue>> {
    let effect = Regex::new(r"\[[^\]]*\]|\([^)]*\)|【[^】]*】|（[^）]*）")?;
    let speaker = Regex::new(r"^\s*[-—]?\s*[\p{L}\p{N} _.-]{1,24}\s*[:：]\s*")?;
    let tags = Regex::new(r"<[^>]*>|\{\\[^}]*\}")?;
    let mut cleaned: Vec<Cue> = vec![];
    let max = j.int("maxChars", 0, 300)?;
    for mut cue in cues {
        let mut lines = vec![];
        for s in cue.line.lines() {
            if j.flag("music") && s.contains(['♪', '♫', '♬']) {
                continue;
            }
            let mut s = s.to_string();
            if j.flag("tags") {
                s = tags.replace_all(&s, "").into_owned();
            }
            if j.flag("brackets") {
                s = effect.replace_all(&s, "").into_owned();
            }
            if j.flag("speaker") {
                s = speaker.replace(&s, "").into_owned();
            }
            if !s.trim().is_empty() {
                lines.push(s.trim().to_string());
            }
        }
        if lines.is_empty() {
            continue;
        }
        cue.line = lines.join(if j.flag("merge") { " " } else { "\n" });
        if max > 0 {
            use unicode_segmentation::UnicodeSegmentation;
            cue.line = cue
                .line
                .lines()
                .flat_map(|s| {
                    s.graphemes(true)
                        .collect::<Vec<_>>()
                        .chunks(max)
                        .map(|words| words.concat())
                        .collect::<Vec<_>>()
                })
                .collect::<Vec<_>>()
                .join("\n");
        }
        if j.flag("dedupe")
            && let Some(prev) = cleaned.last_mut()
            && prev.line == cue.line
        {
            prev.end = prev.end.max(cue.end);
        } else {
            cleaned.push(cue)
        }
    }
    Ok(cleaned)
}
fn task(j: &Job) -> Result<Product> {
    ensure!(
        j.get("sourceLanguage") != j.get("targetLanguage"),
        "请选择不同的原声和目标语言 / Choose different languages"
    );
    let params = serde_json::json!({"source_language":j.get("sourceLanguage"),"target_language":j.get("targetLanguage"),"dubbing":j.flag("dubbing")});
    let guide=j.t("在本机配置 VideoLingo 的语音和翻译服务，先备份并移走 output 中的旧结果。服务商可能收到音频和文本并收费。\n\n在 VideoLingo 目录启动接口\nuv run start.py --api\n\n解压任务包，在解压目录运行\nuv run --no-project run.py\n\n选择视频，完成后在 VideoLingo 的 output 目录查看结果。任务只连接 127.0.0.1:8000。",
    "Configure VideoLingo voices and translation. Back up and move prior output first. Providers may receive text or audio and charge fees.\n\nRun in the VideoLingo directory\nuv run start.py --api\n\nUnzip this job. In the extracted directory, run\nuv run --no-project run.py\n\nPick a video. Find results in the VideoLingo output directory. The launcher only connects to 127.0.0.1:8000.");
    let bytes = archive(vec![
        FileData::new(
            "run.py",
            include_str!("../../assets/templates/videolingo-run.txt"),
        ),
        FileData::new("task.json", serde_json::to_vec_pretty(&params)?),
        FileData::new("README.txt", guide),
    ])?;
    Ok(Product::binary(
        "videolingo-task.zip",
        bytes,
        j.t(
            "任务包已生成，需本机 VideoLingo 服务",
            "Task prepared for local VideoLingo",
        ),
    )
    .with_text(guide))
}
pub fn run(j: &Job) -> Result<Product> {
    if j.id == "videolingo" && j.get("operation") == "job" {
        return task(j);
    }
    let mut cues = read(j.source(if j.id == "videolingo" {
        "original"
    } else {
        "subtitle"
    })?)?;
    let mut vtt = false;
    match j.id.as_str() {
        "subtitle-shift" => {
            let offset = j.int("offset", 0, 86400000)? as i64
                * if j.get("direction") == "-1" { -1 } else { 1 };
            for c in &mut cues {
                c.start = (c.start + offset).max(0);
                c.end += offset;
            }
            cues.retain(|c| c.end > 0)
        }
        "subtitle-clean" => cues = clean(j, cues)?,
        "srt-vtt" => vtt = true,
        "videolingo" => {
            ensure!(
                j.files.len() <= 2,
                "请按顺序选择原文和译文 / Choose source and translated subtitles"
            );
            let source = if let Some(f) = j.files.get(1) {
                f.text()?
            } else {
                j.required("translation")?
            };
            let translated = read(source)?;
            ensure!(
                cues.len() == translated.len(),
                "两份字幕的段数不同 / Cue counts differ"
            );
            for (cue, other) in cues.iter_mut().zip(translated) {
                cue.line = if j.get("order") == "source" {
                    format!("{}\n{}", cue.line, other.line)
                } else {
                    format!("{}\n{}", other.line, cue.line)
                };
            }
            vtt = j.get("format") == "vtt";
        }
        _ => bail!("Unknown subtitle processor"),
    }
    ensure!(!cues.is_empty(), "处理后没有剩余字幕 / No cues remain");
    Ok(Product::text(
        if vtt {
            "subtitles.vtt"
        } else {
            "subtitles.srt"
        },
        write(&cues, vtt),
    )
    .with_summary(format!("{} {}", cues.len(), j.t("段字幕", "cues"))))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn conversions() {
        let j = Job::new("subtitle-shift", 0, true);
        assert!(run(&j).unwrap().text.contains("00:00:00,250"));
        let v = run(&Job::new("srt-vtt", 0, true)).unwrap().text;
        assert!(v.starts_with("WEBVTT") && v.contains("00:00:00.500"));
        assert_eq!(read(&v).unwrap().len(), 2);
        let c = run(&Job::new("subtitle-clean", 1, true)).unwrap();
        assert!(!c.text.contains("[Music]") && !c.text.contains("<i>"));
        let mut d = Job::new("videolingo", 0, true);
        assert!(run(&d).is_ok());
        d.set("operation", "job");
        assert!(run(&d).unwrap().output.bytes.starts_with(b"PK"));
    }
}
