use super::*;
use base64::{
    Engine as _,
    engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD},
};
use chrono::{DateTime, Utc};
use rand::{Rng as _, seq::SliceRandom};
use regex::Regex;
use serde::Serialize;
use serde_json::{Value, json};
use sha2::{Digest, Sha256, Sha384, Sha512};
use std::collections::{HashMap, HashSet};
use unicode_normalization::UnicodeNormalization;

pub fn run(j: &Job) -> Result<Product> {
    match j.id.as_str() {
        "json-format" => format_json(j),
        "jwt-decode" => jwt(j),
        "hash" => hash(j),
        "text-count" => count(j),
        "random-id" | "password" => generate(j),
        "base64" => codec64(j),
        "list-clean" => list(j),
        "url-codec" => url(j),
        "text-case" => change_case(j),
        "regex-test" => expressions(j),
        "mojibake" => repair(j),
        "text-diff" => diff(j),
        "html-entities" => {
            let text = j.required("text")?;
            let result = if j.get("mode") == "decode" {
                html_escape::decode_html_entities(text).into_owned()
            } else if j.flag("all") {
                text.chars()
                    .map(|c| format!("&#{};", c as u32))
                    .collect::<String>()
            } else {
                html_escape::encode_double_quoted_attribute(text).replace('\'', "&#39;")
            };
            Ok(Product::text("entities.txt", result))
        }
        "radix" => {
            let base = j.int("from", 2, 36)? as u32;
            let raw = j.required("number")?.trim().replace('_', "");
            ensure!(raw.len() <= 8192, "输入过长 / Number too long");
            let value = num_bigint::BigInt::parse_bytes(raw.as_bytes(), base)
                .context("该进制下的整数无效 / Invalid digits for this base")?;
            let lines = [2, 8, 10, 16, 36]
                .iter()
                .map(|b| format!("{b}  ·  {}", value.to_str_radix(*b).to_uppercase()))
                .collect::<Vec<_>>()
                .join("\n");
            Ok(Product::text("bases.txt", lines))
        }
        _ => bail!("Unknown processor {}", j.id),
    }
}

fn format_json(j: &Job) -> Result<Product> {
    let mode = j.get("mode");
    let source = j.required("json")?;
    let mut data = if mode == "quote" {
        Value::String(source.to_string())
    } else {
        serde_json::from_str::<Value>(source)?
    };
    if mode == "unquote" {
        data = serde_json::from_str(
            data.as_str()
                .context("需要 JSON 字符串 / Expected a quoted JSON string")?,
        )?;
    }
    if mode == "sort" {
        data.sort_all_objects();
    }
    let pad = match j.get("indent") {
        "4" => "    ",
        "t" => "\t",
        _ => "  ",
    };
    let out = if mode == "minify" || mode == "quote" {
        serde_json::to_string(&data)?
    } else {
        let mut buf = Vec::new();
        let mut ser = serde_json::Serializer::with_formatter(
            &mut buf,
            serde_json::ser::PrettyFormatter::with_indent(pad.as_bytes()),
        );
        data.serialize(&mut ser)?;
        String::from_utf8(buf)?
    };
    Ok(Product::text("formatted.json", out))
}
fn decode64(s: &str) -> Result<Vec<u8>> {
    let text: String = s.chars().filter(|c| !c.is_whitespace()).collect();
    let code = text.replace('+', "-").replace('/', "_");
    Ok(URL_SAFE_NO_PAD.decode(code.trim_end_matches('='))?)
}
fn codec64(j: &Job) -> Result<Product> {
    let mode = j.get("mode");
    if matches!(mode, "decode" | "restore") {
        let raw = j.required("text")?.trim();
        let decoded = decode64(if raw.starts_with("data:") {
            raw.split_once(',').context("Invalid data URL")?.1
        } else {
            raw
        })?;
        return Ok(if mode == "restore" {
            Product::binary("decoded.bin", decoded, j.t("二进制文件", "Binary file"))
        } else {
            Product::text(
                "decoded.txt",
                String::from_utf8(decoded)
                    .context("内容并非 UTF-8，请选择还原文件 / Not UTF-8, select restore file")?,
            )
        });
    }
    let data = if mode == "file" {
        j.first()?.bytes.as_slice()
    } else {
        j.required("text")?.as_bytes()
    };
    ensure!(data.len() <= 32 * 1024 * 1024, "最多 32 MB / 32 MB limit");
    let mut text = if j.flag("safe") {
        URL_SAFE_NO_PAD.encode(data)
    } else {
        STANDARD.encode(data)
    };
    if j.flag("wrap") {
        text = text
            .as_bytes()
            .chunks(76)
            .map(|s| std::str::from_utf8(s).unwrap())
            .collect::<Vec<_>>()
            .join("\n");
    }
    Ok(Product::text("base64.txt", text))
}
fn jwt(j: &Job) -> Result<Product> {
    let input = j.required("token")?.trim().trim_start_matches("Bearer ");
    let parts = input.split('.').collect::<Vec<_>>();
    ensure!(
        parts.len() == 3,
        "需要三段 JWT / Expected three JWT segments"
    );
    let decode = |s: &str| -> Result<Value> { Ok(serde_json::from_slice(&decode64(s)?)?) };
    let payload = decode(parts[1])?;
    let mut report =
        json!({"header":decode(parts[0])?,"payload":payload,"signatureVerified":false});
    if j.flag("times") {
        for key in ["iat", "exp", "nbf"] {
            if let Some(t) = payload
                .get(key)
                .and_then(Value::as_i64)
                .and_then(|s| DateTime::<Utc>::from_timestamp(s, 0))
            {
                report["utc"][key] = json!(t.to_rfc3339());
            }
        }
    }
    Ok(
        Product::text("token.json", serde_json::to_string_pretty(&report)?).with_summary(j.t(
            "仅读取字段，未验证签名",
            "Decoded only. Signature unverified.",
        )),
    )
}
fn hash(j: &Job) -> Result<Product> {
    let bytes = if let Some(file) = j.files.first() {
        file.bytes.as_slice()
    } else {
        j.get("text").as_bytes()
    };
    let mut lines = Vec::new();
    macro_rules! row {
        ($k:literal,$type:ty) => {
            if j.flag($k) {
                lines.push(format!(
                    "{}  {:x}",
                    $k.to_ascii_uppercase(),
                    <$type>::digest(bytes)
                ))
            }
        };
    }
    row!("md5", md5::Md5);
    row!("sha1", sha1::Sha1);
    row!("sha256", Sha256);
    row!("sha384", Sha384);
    row!("sha512", Sha512);
    if j.flag("crc32") {
        lines.push(format!("CRC32  {:08x}", crc32fast::hash(bytes)));
    }
    ensure!(!lines.is_empty(), "请选择摘要算法 / Select a checksum");
    Ok(Product::text("checksums.txt", lines.join("\n"))
        .with_summary(format!("{} bytes", bytes.len())))
}
fn count(j: &Job) -> Result<Product> {
    let text = j.source("text")?;
    let cjk = Regex::new(r"\p{Han}")?.find_iter(text).count();
    let words = Regex::new(r"[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*")?;
    let han = Regex::new(r"^\p{Han}+$")?;
    let mut n = 0;
    let mut numbers = 0;
    for word in words.find_iter(text).filter(|w| !han.is_match(w.as_str())) {
        n += 1;
        if word.as_str().chars().all(char::is_numeric) {
            numbers += 1;
        }
    }
    let chars = text.chars().count();
    let tight = text.chars().filter(|c| !c.is_whitespace()).count();
    let paragraphs = Regex::new(r"\n\s*\n")?
        .split(text)
        .filter(|s| !s.trim().is_empty())
        .count();
    let sentences = text
        .split(['.', '!', '?', '。', '！', '？'])
        .filter(|s| !s.trim().is_empty())
        .count();
    let lines = if text.is_empty() {
        0
    } else {
        text.replace("\r\n", "\n").split(['\r', '\n']).count()
    };
    let rows = [
        ("字符（不含空白）", "Characters, no spaces", tight),
        ("字符（含空白）", "Characters", chars),
        ("汉字", "Chinese characters", cjk),
        ("单词", "Words", n),
        ("数字", "Numbers", numbers),
        ("行数", "Lines", lines),
        ("段落", "Paragraphs", paragraphs),
        ("句子", "Sentences", sentences),
        (
            "阅读时间（分钟）",
            "Reading time (min)",
            (cjk + 2 * n).div_ceil(400),
        ),
    ];
    let mut out = serde_json::Map::new();
    for (zh, en, value) in rows {
        out.insert(j.t(zh, en).to_string(), json!(value));
    }
    let summary = if j.lang == 0 {
        format!("{tight} 个非空白字符 · {cjk} 个汉字 · {n} 个单词")
    } else {
        format!("{n} words · {chars} characters")
    };
    Ok(Product::text("counts.json", serde_json::to_string_pretty(&out)?).with_summary(summary))
}
fn generate(j: &Job) -> Result<Product> {
    let many = j.int("many", 1, 1000)?;
    let password = j.id == "password";
    let mut rng = rand::rng();
    if !password && j.get("kind") == "uuid" {
        let mut lines = Vec::with_capacity(many);
        for _ in 0..many {
            let id = uuid::Uuid::new_v4();
            let mut s = if j.flag("plain") {
                id.simple().to_string()
            } else {
                id.to_string()
            };
            if j.flag("upper") {
                s.make_ascii_uppercase()
            }
            lines.push(s);
        }
        return Ok(Product::text("uuids.txt", lines.join("\n")));
    }
    let mut lines = Vec::with_capacity(many);
    let len = j.int("length", if password { 4 } else { 1 }, 256)?;
    let sets = if password {
        [
            ("lower", "abcdefghijklmnopqrstuvwxyz"),
            ("upper", "ABCDEFGHIJKLMNOPQRSTUVWXYZ"),
            ("digits", "0123456789"),
            ("symbols", "!@#$%^&*()-_=+[]{}:,.?~"),
        ]
        .into_iter()
        .filter(|(k, _)| j.flag(k))
        .map(|(_, s)| {
            s.bytes()
                .filter(|c| !j.flag("alike") || !b"0O1lI".contains(c))
                .collect::<Vec<u8>>()
        })
        .collect::<Vec<_>>()
    } else {
        let letters = if j.get("kind") == "hex" {
            "0123456789abcdef"
        } else {
            "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_"
        };
        vec![if j.flag("upper") {
            letters
                .to_ascii_uppercase()
                .bytes()
                .collect::<HashSet<_>>()
                .into_iter()
                .collect()
        } else {
            letters.as_bytes().to_vec()
        }]
    };
    ensure!(
        !sets.is_empty() && sets.len() <= len,
        "请选择字符集并设置足够的长度 / Select character groups and a sufficient length"
    );
    let pool = sets.concat();
    let mut choose = |pool: &[u8]| pool[rng.random_range(0..pool.len())];
    for _ in 0..many {
        let mut bytes = sets.iter().map(|s| choose(s)).collect::<Vec<_>>();
        while bytes.len() < len {
            bytes.push(choose(&pool));
        }
        lines.push(bytes);
    }
    let out = lines
        .into_iter()
        .map(|mut line| {
            line.shuffle(&mut rng);
            String::from_utf8(line).unwrap()
        })
        .collect::<Vec<_>>()
        .join("\n");
    let bits = sets.iter().map(|v| (v.len() as f64).log2()).sum::<f64>()
        + (len - sets.len()) as f64 * (pool.len() as f64).log2();
    Ok(
        Product::text(if password { "passwords.txt" } else { "ids.txt" }, out)
            .with_summary(format!("{many} × {len}   ·   ≥ {} bits", bits.floor())),
    )
}
fn diff(j: &Job) -> Result<Product> {
    let normalize = |s: &str| {
        s.lines()
            .map(|s| if j.flag("trail") { s.trim_end() } else { s })
            .filter(|s| !j.flag("blank") || !s.trim().is_empty())
            .collect::<Vec<_>>()
            .join("\n")
    };
    let a = normalize(j.get("before"));
    let b = normalize(j.get("after"));
    ensure!(a.len() + b.len() < 2_000_000, "文本过长 / Input too long");
    let delta = similar::TextDiff::configure()
        .timeout(std::time::Duration::from_secs(3))
        .diff_lines(&a, &b);
    let mut added = 0;
    let mut removed = 0;
    let mut result = String::new();
    for line in delta.iter_all_changes() {
        let sign = match line.tag() {
            similar::ChangeTag::Insert => {
                added += 1;
                "+"
            }
            similar::ChangeTag::Delete => {
                removed += 1;
                "-"
            }
            _ => " ",
        };
        result.push_str(&format!("{sign} {}\n", line.value().trim_end_matches('\n')));
    }
    Ok(Product::text("changes.diff", result).with_summary(format!("+{added}   −{removed}")))
}
fn expressions(j: &Job) -> Result<Product> {
    let pattern = j.required("pattern")?;
    let input = j.required("text")?;
    ensure!(
        pattern.len() <= 4096 && input.len() <= 2_000_000,
        "表达式或文本过长 / Pattern or text too long"
    );
    let re = regex::RegexBuilder::new(pattern)
        .case_insensitive(j.flag("flagI"))
        .multi_line(j.flag("flagM"))
        .dot_matches_new_line(j.flag("flagS"))
        .size_limit(2 << 20)
        .build()?;
    let mut rows = Vec::new();
    let mut replaced = String::new();
    let mut pos = 0;
    let mut chars = 0;
    for cap in re.captures_iter(input) {
        ensure!(
            rows.len() < 20000 && replaced.len() < 8 << 20,
            "匹配结果过多 / Too many matches"
        );
        let m = cap.get(0).unwrap();
        chars += input[pos..m.start()].chars().count();
        let end = chars + m.as_str().chars().count();
        rows.push(json!({"start":chars,"end":end,"matches":cap.iter().map(|f|f.map(|v|v.as_str())).collect::<Vec<_>>() }));
        if !j.get("replace").is_empty() {
            replaced.push_str(&input[pos..m.start()]);
            cap.expand(j.get("replace"), &mut replaced);
        }
        chars = end;
        pos = m.end();
        if !j.flag("flagG") {
            break;
        }
    }
    let mut result = json!({"matches":rows});
    if !j.get("replace").is_empty() {
        replaced.push_str(&input[pos..]);
        result["replacement"] = json!(replaced);
    }
    Ok(
        Product::text("matches.json", serde_json::to_string_pretty(&result)?)
            .with_summary(format!("{} {}", rows.len(), j.t("个匹配", "matches"))),
    )
}
fn repair(j: &Job) -> Result<Product> {
    let text = j.required("text")?;
    let mut candidates = vec![];
    for (key, enc) in [
        ("gbk", encoding_rs::GBK),
        ("big5", encoding_rs::BIG5),
        ("windows-1252", encoding_rs::WINDOWS_1252),
    ] {
        if !matches!(j.get("mode"), "" | "auto") && j.get("mode") != key {
            continue;
        }
        let (buffer, _, err) = enc.encode(text);
        if !err
            && let Ok(s) = std::str::from_utf8(&buffer)
            && s != text
        {
            candidates.push((key, s.to_string()));
        }
    }
    let (key, out) = candidates
        .into_iter()
        .next()
        .context("未找到可逆的编码错误 / No reversible encoding error detected")?;
    Ok(Product::text("recovered.txt", out).with_summary(format!("{key} → UTF-8")))
}
fn change_case(j: &Job) -> Result<Product> {
    fn cap(s: &str) -> String {
        let mut chars = s.chars();
        chars
            .next()
            .map(|f| f.to_uppercase().collect::<String>() + chars.as_str())
            .unwrap_or_default()
    }
    let mut text = j.required("text")?.to_string();
    if j.flag("half") {
        text = text.nfkc().collect();
    }
    if j.flag("punct") {
        for (a, b) in "，。！？、：；（）“”‘’"
            .chars()
            .zip(",.!?,:;()\"\"''".chars())
        {
            text = text.replace(a, &b.to_string());
        }
    }
    let camel = Regex::new(r"([a-z0-9])([A-Z])")?;
    let separators = Regex::new(r"[^\p{L}\p{N}]+")?;
    let mut result = vec![];
    for line in text.split('\n') {
        let line = if j.flag("tidy") {
            line.split_whitespace().collect::<Vec<_>>().join(" ")
        } else {
            line.to_string()
        };
        let mode = j.get("mode");
        let mut output = match mode {
            "upper" => line.to_uppercase(),
            "lower" => line.to_lowercase(),
            "sentence" => cap(&line.to_lowercase()),
            "title" => line
                .split(' ')
                .map(|word| cap(&word.to_lowercase()))
                .collect::<Vec<_>>()
                .join(" "),
            _ => {
                let s = camel.replace_all(&line, "$1 $2").to_lowercase();
                let words = separators
                    .split(&s)
                    .filter(|s| !s.is_empty())
                    .collect::<Vec<_>>();
                match mode {
                    "kebab" => words.join("-"),
                    "constant" => words.join("_").to_uppercase(),
                    "camel" | "pascal" => words
                        .iter()
                        .enumerate()
                        .map(|(i, w)| {
                            if i == 0 && mode == "camel" {
                                w.to_string()
                            } else {
                                cap(w)
                            }
                        })
                        .collect(),
                    _ => words.join("_"),
                }
            }
        };
        if j.flag("full") {
            output = output
                .chars()
                .map(|c| match c {
                    ' ' => '\u{3000}',
                    '!'..='~' => char::from_u32(c as u32 + 0xfee0).unwrap(),
                    _ => c,
                })
                .collect();
        }
        result.push(output);
    }
    Ok(Product::text("converted.txt", result.join("\n")))
}
fn list(j: &Job) -> Result<Product> {
    let mut rows = Vec::new();
    let mut counts = HashMap::new();
    for s in j.required("source")?.lines() {
        let line = if j.flag("trim") { s.trim() } else { s };
        if line.trim().is_empty() {
            continue;
        }
        let key = if j.flag("fold") {
            line.to_lowercase()
        } else {
            line.to_owned()
        };
        let n = counts.entry(key.clone()).or_insert(0);
        *n += 1;
        if *n == 1 {
            rows.push((key, line));
        }
    }
    rows.retain(|(key, _)| match j.get("mode") {
        "repeats" => counts[key] > 1,
        "singles" => counts[key] == 1,
        _ => true,
    });
    if j.get("order") != "keep" {
        let digits = Regex::new(r"[0-9]+")?;
        rows.sort_by_cached_key(|(key, _)| {
            digits
                .replace_all(key, |cap: &regex::Captures<'_>| {
                    format!(
                        "{:08}{}",
                        cap[0].trim_start_matches('0').len(),
                        cap[0].trim_start_matches('0')
                    )
                })
                .into_owned()
        });
        if j.get("order") == "desc" {
            rows.reverse();
        }
    }
    Ok(Product::text(
        "list.txt",
        rows.iter().map(|(_, v)| *v).collect::<Vec<_>>().join("\n"),
    )
    .with_summary(format!("{} {}", rows.len(), j.t("项", "items"))))
}
fn url(j: &Job) -> Result<Product> {
    let text = j.required("text")?;
    let res = match j.get("mode") {
        "parse" => {
            let with_scheme = if text.contains("://") {
                text.trim().to_string()
            } else {
                format!("https://{}", text.trim())
            };
            let url = url::Url::parse(&with_scheme)?;
            let query = url
                .query_pairs()
                .map(|(k, v)| json!([k, v]))
                .collect::<Vec<_>>();
            return Ok(Product::text(
                "url.json",
                serde_json::to_string_pretty(
                    &json!({"protocol":url.scheme(),"host":url.host_str(),"port":url.port(),"path":url.path(),"query":query,"fragment":url.fragment()}),
                )?,
            ));
        }
        "decode" => percent_encoding::percent_decode_str(text)
            .decode_utf8()?
            .into_owned(),
        mode => {
            let mut out = String::new();
            let allowed = if mode == "uri" {
                b";,/?:@&=+$#".as_slice()
            } else {
                b"".as_slice()
            };
            for byte in text.bytes() {
                if byte.is_ascii_alphanumeric()
                    || b"-_.!~*'()".contains(&byte)
                    || allowed.contains(&byte)
                {
                    out.push(byte as char)
                } else {
                    out.push_str(&format!("%{byte:02X}"))
                }
            }
            out
        }
    };
    Ok(Product::text("url.txt", res))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cases() {
        let sample = |id: &str| run(&Job::new(id, 0, true)).unwrap().text;
        assert!(sample("json-format").contains("\"b\": 1"));
        assert!(sample("mojibake").contains("你好"));
        assert!(sample("radix").contains("16  ·  FF"));
        assert!(sample("regex-test").contains("example"));
        assert_eq!(sample("random-id").lines().count(), 5);
        assert!(sample("password").lines().all(|s| s.len() == 20));
        assert!(sample("list-clean").find("A-2") < sample("list-clean").find("A-10"));
        assert_eq!(decode64(&sample("base64")).unwrap(), "小件工坊".as_bytes());
    }
}
