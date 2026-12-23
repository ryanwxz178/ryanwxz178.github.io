use super::*;
use chrono::{DateTime, Datelike, Local, NaiveDate, NaiveDateTime, TimeZone, Utc};
use serde::Deserialize;
use serde_json::{Value, json};
use std::collections::{BTreeSet, HashSet};
use std::sync::LazyLock;

type Row = Vec<String>;
fn parse_csv(text: &str, sep: u8) -> Result<Vec<Row>> {
    let mut reader = csv::ReaderBuilder::new()
        .has_headers(false)
        .delimiter(sep)
        .from_reader(text.as_bytes());
    let mut rows: Vec<Row> = Vec::new();
    let mut count = 0;
    for (i, row) in reader.records().enumerate() {
        let row =
            row.with_context(|| format!("{} · CSV 列数不一致 / Inconsistent columns", i + 1))?;
        count += row.len();
        ensure!(
            count <= 1_000_000 && row.len() <= 4096,
            "表格过大 / Table too large"
        );
        rows.push(row.iter().map(str::to_string).collect());
    }
    ensure!(
        !rows.is_empty() && !rows[0].is_empty(),
        "表格为空 / Empty table"
    );
    Ok(rows)
}
fn write_csv(rows: &[Row], sep: u8) -> Result<Vec<u8>> {
    let mut w = csv::WriterBuilder::new().delimiter(sep).from_writer(vec![]);
    for row in rows {
        w.write_record(row)?
    }
    Ok(w.into_inner()?)
}
fn check_header(cols: &[String]) -> Result<()> {
    let mut seen = HashSet::new();
    ensure!(
        cols.iter()
            .all(|s| !s.trim().is_empty() && seen.insert(s.trim())),
        "表头有空项或重名 / Missing or duplicate column names"
    );
    Ok(())
}
fn table_product(name: &str, rows: &[Row], sep: u8) -> Result<Product> {
    let bytes = write_csv(rows, sep)?;
    let text = std::str::from_utf8(&bytes)?
        .chars()
        .take(40000)
        .collect::<String>();
    Ok(Product::binary(
        name,
        bytes,
        format!("{} × {}", rows.len(), rows.first().map_or(0, Vec::len)),
    )
    .with_text(text))
}
fn as_text(v: &Value) -> String {
    if v.is_null() {
        String::new()
    } else if let Some(s) = v.as_str() {
        s.to_string()
    } else {
        v.to_string()
    }
}
fn csv_convert(j: &Job) -> Result<Product> {
    let sep = match j.get("delim") {
        "s" => b';',
        "t" => b'\t',
        _ => b',',
    };
    let source = j.required("data")?;
    if j.get("mode") == "toJson" {
        let rows = parse_csv(source, sep)?;
        let mut out = vec![];
        if j.flag("header") {
            check_header(&rows[0])?;
            for row in rows.iter().skip(1) {
                out.push(Value::Object(
                    rows[0]
                        .iter()
                        .cloned()
                        .zip(row.iter().cloned().map(Value::String))
                        .collect(),
                ));
            }
        } else {
            out = rows.into_iter().map(|r| json!(r)).collect();
        }
        return Ok(Product::text(
            "table.json",
            serde_json::to_string_pretty(&out)?,
        ));
    }
    let items = serde_json::from_str::<Vec<Value>>(source)?;
    ensure!(
        !items.is_empty(),
        "需要非空的 JSON 数组 / A nonempty JSON array is required"
    );
    let mut table = vec![];
    if items[0].is_array() {
        for item in &items {
            let list = item
                .as_array()
                .context("需要统一的二维数组 / Expected an array of arrays")?;
            table.push(list.iter().map(as_text).collect());
        }
    } else {
        let mut cols = vec![];
        let mut set = HashSet::new();
        for item in &items {
            for col in item
                .as_object()
                .context("需要对象数组 / An array of objects is required")?
                .keys()
            {
                if set.insert(col) {
                    cols.push(col.to_owned());
                }
            }
        }
        ensure!(
            !cols.is_empty() && cols.len() * items.len() <= 1_000_000,
            "不支持此表格尺寸 / Unsupported table size"
        );
        if j.flag("header") {
            table.push(cols.clone())
        }
        for item in &items {
            table.push(cols.iter().map(|k| as_text(&item[k])).collect());
        }
    }
    table_product(
        if sep == b'\t' {
            "table.tsv"
        } else {
            "table.csv"
        },
        &table,
        sep,
    )
}
fn csv_many(j: &Job) -> Result<Product> {
    ensure!(
        j.files.len() >= 2,
        "请至少选两份 CSV 文件 / Select at least two CSVs"
    );
    let mut tables = vec![];
    let mut columns = vec![];
    let mut seen = HashSet::new();
    for file in &j.files {
        let rows = parse_csv(file.text()?, b',')?;
        check_header(&rows[0])?;
        for name in &rows[0] {
            if seen.insert(name.clone()) {
                columns.push(name.clone())
            }
        }
        tables.push(rows);
    }
    let width = columns.len();
    ensure!(
        width * tables.iter().map(Vec::len).sum::<usize>() <= 1_000_000,
        "合并后表格过大 / Merged table too large"
    );
    let mut aligned = vec![];
    for table in &tables {
        let order = columns
            .iter()
            .map(|column| table[0].iter().position(|v| v == column))
            .collect::<Vec<_>>();
        let rows = table[1..]
            .iter()
            .map(|row| {
                order
                    .iter()
                    .map(|index| index.map(|n| row[n].clone()).unwrap_or_default())
                    .collect::<Row>()
            })
            .collect::<Vec<_>>();
        aligned.push(rows);
    }
    if j.id == "csv-merge" {
        let mut all = vec![columns];
        all.extend(aligned.into_iter().flatten());
        return table_product("merged.csv", &all, b',');
    }
    ensure!(
        tables.len() == 2,
        "只选两个版本 / Select exactly two versions"
    );
    let key = j.required("key")?.trim();
    let index = columns
        .iter()
        .position(|v| v == key)
        .context("找不到指定的键列 / Key column not found")?;
    let mut versions = vec![];
    for rows in &aligned {
        let mut values = BTreeMap::new();
        for row in rows {
            let id = row[index].trim();
            ensure!(
                !id.is_empty() && values.insert(id, row).is_none(),
                "键值为空或重复 / Missing or duplicate key"
            );
        }
        versions.push(values);
    }
    let mut report = vec![vec![
        "change".into(),
        key.into(),
        "field".into(),
        "before".into(),
        "after".into(),
    ]];
    let ids = versions
        .iter()
        .flat_map(|v| v.keys().copied())
        .collect::<BTreeSet<_>>();
    for id in ids {
        match (versions[0].get(id), versions[1].get(id)) {
            (Some(a), Some(b)) => {
                for i in 0..width {
                    if a[i] != b[i] {
                        report.push(vec![
                            "modified".into(),
                            id.into(),
                            columns[i].clone(),
                            a[i].clone(),
                            b[i].clone(),
                        ]);
                    }
                }
            }
            (Some(row), None) => report.push(vec![
                "removed".into(),
                id.into(),
                String::new(),
                serde_json::to_string(row)?,
                String::new(),
            ]),
            (None, Some(row)) => report.push(vec![
                "added".into(),
                id.into(),
                String::new(),
                String::new(),
                serde_json::to_string(row)?,
            ]),
            _ => {}
        }
    }
    table_product("changes.csv", &report, b',')
}
fn markdown(j: &Job) -> Result<Product> {
    let sep = match j.get("delimiter") {
        "comma" => b',',
        "semi" => b';',
        _ => b'\t',
    };
    let mut rows = parse_csv(j.required("source")?, sep)?;
    let width = rows[0].len();
    if !j.flag("headers") {
        rows.insert(
            0,
            (1..=width)
                .map(|i| format!("{} {i}", j.t("列", "Column")))
                .collect(),
        );
    }
    rows.insert(1, vec![j.get("align").to_string(); width]);
    let lines = rows
        .iter()
        .map(|row| {
            format!(
                "| {} |",
                row.iter()
                    .map(|s| html_escape::encode_text(s)
                        .replace('\\', "\\\\")
                        .replace('|', r"\|")
                        .replace("\r\n", "\n")
                        .replace(['\r', '\n'], "<br>"))
                    .collect::<Vec<_>>()
                    .join(" | ")
            )
        })
        .collect::<Vec<_>>();
    Ok(Product::text("table.md", lines.join("\n")))
}
pub fn valid_filename(s: &str) -> bool {
    !s.starts_with('.')
        && !s.is_empty()
        && s.len() < 175
        && !s.ends_with(['.', ' '])
        && !s.contains(['\\', '/', ':', '*', '?', '"', '<', '>', '|'])
        && !s.chars().any(char::is_control)
}
fn batch(j: &Job) -> Result<Product> {
    j.first()?;
    let first = j.int("start", 0, 9999999)?;
    let width = j.int("digits", 1, 10)?;
    let prefix = j.required("prefix")?;
    ensure!(
        valid_filename(prefix),
        "前缀不能包含路径或特殊字符 / Use a valid file name prefix"
    );
    let mut files = vec![];
    let mut list = vec![];
    for (n, f) in j.files.iter().enumerate() {
        let ext = std::path::Path::new(&f.name)
            .extension()
            .and_then(|x| x.to_str())
            .unwrap_or("");
        ensure!(
            !ext.contains(['\\', '/', ':']),
            "无效扩展名 / Invalid extension"
        );
        let new = format!(
            "{prefix}{:0width$}{}{ext}",
            n + first,
            if ext.is_empty() { "" } else { "." }
        );
        list.push(format!("{}  →  {new}", f.name));
        files.push(FileData {
            name: new,
            bytes: f.bytes.clone(),
        });
    }
    Ok(Product::binary(
        "renamed.zip",
        archive(files)?,
        j.t("原文件保持不变", "Original files unchanged"),
    )
    .with_text(list.join("\n")))
}

fn dates(j: &Job) -> Result<Product> {
    let date = |k| -> Result<NaiveDate> {
        Ok(NaiveDate::parse_from_str(j.required(k)?.trim(), "%Y-%m-%d")
            .context("请使用 YYYY-MM-DD / Use YYYY-MM-DD")?)
    };
    let first = date("startDate")?;
    let last = date("endDate")?;
    let days = (last - first).num_days() + if j.flag("inclusive") { 1 } else { 0 };
    ensure!(
        last >= first,
        "结束日期不能早于开始日期 / End date precedes start date"
    );
    let start = first.weekday().num_days_from_monday() as i64;
    let work = (days / 7) * 5 + (0..days % 7).filter(|n| (n + start) % 7 < 5).count() as i64;
    let mut out = String::new();
    for (zh, en, n) in [
        ("总天数", "Days", days),
        ("平日", "Weekdays", work),
        ("周末", "Weekend days", days - work),
        ("小时", "Hours", days * 24),
    ] {
        out.push_str(&format!("{}\t{n}\n", j.t(zh, en)));
    }
    Ok(Product::text("dates.tsv", out))
}

fn timestamp(j: &Job) -> Result<Product> {
    let zone = j.get("zone");
    let tz = if zone == "local" {
        None
    } else {
        Some(
            zone.parse::<chrono_tz::Tz>()
                .context("时区无效 / Invalid timezone")?,
        )
    };
    let mut rows = vec![];
    for raw in j
        .required("text")?
        .lines()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        ensure!(rows.len() < 1000, "一次最多 1000 行 / Up to 1000 lines");
        let stamp = if j.get("mode") == "toDate" {
            let n = raw.parse::<i64>()?;
            if raw.trim_start_matches('-').len() > 10 {
                DateTime::<Utc>::from_timestamp_millis(n)
            } else {
                DateTime::<Utc>::from_timestamp(n, 0)
            }
            .context("时间戳超出范围 / Timestamp out of range")?
        } else if let Ok(dt) = DateTime::parse_from_rfc3339(raw) {
            dt.with_timezone(&Utc)
        } else {
            let clean = raw.replace('T', " ");
            let dt = [
                "%Y-%m-%d %H:%M:%S%.f",
                "%Y-%m-%d %H:%M",
                "%Y/%m/%d %H:%M:%S",
            ]
            .iter()
            .find_map(|f| NaiveDateTime::parse_from_str(&clean, f).ok())
            .or_else(|| {
                NaiveDate::parse_from_str(&clean, "%Y-%m-%d")
                    .ok()?
                    .and_hms_opt(0, 0, 0)
            })
            .context("例如 2026-04-01 14:30:00 / Use a date, local time or RFC 3339")?;
            if let Some(zone)=tz{zone.from_local_datetime(&dt).single().map(|t|t.with_timezone(&Utc))}else{Local.from_local_datetime(&dt).single().map(|t|t.with_timezone(&Utc))}.context("夏令时导致时间不存在或不唯一，请指定偏移量 / Ambiguous or missing time, specify an offset")?
        };
        let local = stamp.with_timezone(&Local).to_rfc3339();
        let selected = tz
            .map(|tz| stamp.with_timezone(&tz).to_rfc3339())
            .unwrap_or_else(|| local.clone());
        rows.push(json!({"input":raw,"timestamp":if j.get("unit")=="ms"{stamp.timestamp_millis()}else{stamp.timestamp()},"unit":j.get("unit"),"local":local,"selected":selected,"zone":zone}));
    }
    Ok(Product::text(
        "times.json",
        serde_json::to_string_pretty(&rows)?,
    ))
}

#[derive(Deserialize)]
pub struct UnitKind {
    pub units: Vec<Vec<Value>>,
}
pub static UNITS: LazyLock<BTreeMap<String, UnitKind>> =
    LazyLock::new(|| serde_json::from_str(include_str!("../../assets/units.json")).unwrap());
fn units(j: &Job) -> Result<Product> {
    let kind = j.get("kind");
    let group = UNITS.get(kind).context("Unknown unit category")?;
    let val = j.num("value", -1e100, 1e100)?;
    let from = j.get("from");
    let to = j.get("to");
    let id = |r: &Vec<Value>| r[0].as_str().unwrap_or_default().to_string();
    let u = group
        .units
        .iter()
        .find(|r| id(r) == from)
        .context("请在当前分类中选择单位 / Pick units in this category")?;
    let base = if kind == "temperature" {
        match from {
            "f" => (val - 32.) * 5. / 9.,
            "k" => val - 273.15,
            _ => val,
        }
    } else {
        val * u[3].as_f64().unwrap()
    };
    ensure!(
        kind != "temperature" || base >= -273.1500000001,
        "温度低于绝对零度 / Temperature below absolute zero"
    );
    let mut rows = vec![];
    let mut summary = String::new();
    for unit in &group.units {
        let code = id(unit);
        let value = if kind == "temperature" {
            match code.as_str() {
                "f" => base * 1.8 + 32.,
                "k" => base + 273.15,
                _ => base,
            }
        } else {
            base / unit[3].as_f64().unwrap()
        };
        let display = if value.abs() > 1e12 || (value != 0. && value.abs() < 1e-9) {
            format!("{value:.7e}")
        } else {
            format!("{value:.10}")
                .trim_end_matches('0')
                .trim_end_matches('.')
                .to_string()
        };
        let label = unit[1 + j.lang].as_str().unwrap();
        if code == to {
            summary = format!(
                "{val} {}  =  {display} {label}",
                u[1 + j.lang].as_str().unwrap()
            );
        }
        rows.push(format!("{label}\t{display}"));
    }
    Ok(Product::text("units.tsv", rows.join("\n")).with_summary(summary))
}

pub fn rgb(input: &str) -> Result<[u8; 3]> {
    let raw = input.trim().trim_start_matches('#');
    ensure!(
        matches!(raw.len(), 3 | 6) && raw.bytes().all(|b| b.is_ascii_hexdigit()),
        "请输入十六进制色值 / Expected hex color"
    );
    let full = if raw.len() == 3 {
        raw.chars().flat_map(|c| [c, c]).collect::<String>()
    } else {
        raw.to_string()
    };
    let n = u32::from_str_radix(&full, 16)?;
    Ok([(n >> 16) as u8, (n >> 8) as u8, n as u8])
}
fn colors(j: &Job) -> Result<Product> {
    if j.id == "color-contrast" {
        let luminance = |cs: [u8; 3]| {
            let linear = cs.map(|c| {
                let s = c as f64 / 255.;
                if s <= 0.04045 {
                    s / 12.92
                } else {
                    ((s + 0.055) / 1.055).powf(2.4)
                }
            });
            linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722
        };
        let a = luminance(rgb(j.required("fg")?)?);
        let b = luminance(rgb(j.required("bg")?)?);
        let ratio = (a.max(b) + 0.05) / (a.min(b) + 0.05);
        let status = |min| {
            if ratio >= min {
                j.t("通过", "Pass")
            } else {
                j.t("未通过", "Fail")
            }
        };
        let text = format!(
            "{ratio:.3} : 1\n\n{} AA   {}\n{} AAA   {}\n{} AA   {}\n{} AAA   {}\n{}   {}",
            j.t("正文", "Body"),
            status(4.5),
            j.t("正文", "Body"),
            status(7.),
            j.t("大字", "Large"),
            status(3.),
            j.t("大字", "Large"),
            status(4.5),
            j.t("图形和控件", "Controls and graphics"),
            status(3.)
        );
        return Ok(
            Product::text("contrast.txt", text).with_summary(format!("WCAG   ·   {ratio:.2} : 1"))
        );
    }
    let color = rgb(j.required("hex")?)?;
    let [r, g, b] = color.map(|c| c as f64 / 255.);
    let hi = r.max(g).max(b);
    let lo = r.min(g).min(b);
    let delta = hi - lo;
    let hue = if delta == 0. {
        0.
    } else if hi == r {
        (g - b) / delta
    } else if hi == g {
        2. + (b - r) / delta
    } else {
        4. + (r - g) / delta
    };
    let l = (hi + lo) / 2.;
    let s = if delta == 0. {
        0.
    } else {
        delta / (1. - (2. * l - 1.).abs())
    };
    let hex = |c: [u8; 3]| format!("#{:02X}{:02X}{:02X}", c[0], c[1], c[2]);
    let mut lines = vec![
        hex(color),
        format!("rgb({}, {}, {})", color[0], color[1], color[2]),
        format!(
            "hsl({:.1}, {:.1}%, {:.1}%)",
            (hue * 60.).rem_euclid(360.),
            s * 100.,
            l * 100.
        ),
        String::new(),
    ];
    for i in [-3i32, -2, -1, 0, 1, 2, 3] {
        let mixed = color.map(|c| {
            (c as f64
                + ((if i < 0 { 0. } else { 255. }) - c as f64) * i.unsigned_abs() as f64 * 0.22)
                .round() as u8
        });
        lines.push(format!("--shade-{}: {};", (i + 4) * 100, hex(mixed)));
    }
    Ok(Product::text("colors.txt", lines.join("\n")))
}

fn rmb(j: &Job) -> Result<Product> {
    let raw = j
        .required("amount")?
        .trim()
        .replace([',', '，', '¥', '￥'], "");
    let minus = raw.starts_with('-');
    let input = raw.strip_prefix('-').unwrap_or(&raw);
    let (part, fraction) = input.split_once('.').unwrap_or((input, ""));
    ensure!(
        !part.is_empty()
            && part.len() <= 16
            && fraction.len() <= 2
            && part
                .bytes()
                .chain(fraction.bytes())
                .all(|b| b.is_ascii_digit()),
        "请填写有效金额，最多 16 位整数、2 位小数"
    );
    let amount = part.parse::<u64>()?;
    let cents = format!("{fraction:0<2}").parse::<usize>()?;
    let num = ["零", "壹", "贰", "叁", "肆", "伍", "陆", "柒", "捌", "玖"];
    let mut value = String::new();
    let mut zero = false;
    for i in (0..4).rev() {
        let group = (amount / 10000u64.pow(i) % 10000) as usize;
        if group == 0 {
            zero = !value.is_empty();
            continue;
        }
        if !value.is_empty() && (zero || group < 1000) {
            value.push('零')
        }
        let mut inside = false;
        let mut pending = false;
        for place in (0..4).rev() {
            let digit = group / 10usize.pow(place) % 10;
            if digit != 0 {
                if pending {
                    value.push('零');
                }
                value.push_str(num[digit]);
                value.push_str(["", "拾", "佰", "仟"][place as usize]);
                inside = true;
                pending = false;
            } else if inside {
                pending = true;
            }
        }
        value.push_str(["", "万", "亿", "兆"][i as usize]);
        zero = false;
    }
    if amount == 0 {
        value.push('零')
    }
    value.push('元');
    if cents / 10 > 0 {
        value.push_str(num[cents / 10]);
        value.push('角');
    } else if cents > 0 && amount != 0 {
        value.push('零')
    }
    if cents % 10 > 0 {
        value.push_str(num[cents % 10]);
        value.push('分');
    } else {
        value.push(if j.flag("zheng") { '正' } else { '整' });
    }
    if minus && (amount > 0 || cents > 0) {
        value.insert(0, '负')
    }
    if j.flag("prefix") {
        value.insert_str(0, "人民币")
    }
    Ok(Product::text("amount.txt", value))
}
fn court(j: &Job) -> Result<Product> {
    let names = j
        .required("players")?
        .split(['\n', ',', '，', '、'])
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>();
    let courts = j.int("courts", 1, 12)?;
    let rounds = j.int("count", 1, 200)?;
    ensure!(
        (4 * courts..=96).contains(&names.len())
            && names.iter().collect::<HashSet<_>>().len() == names.len(),
        "每片场地需要 4 位球友，请填写不同的姓名，最多 96 人"
    );
    let minutes = j.int("minutes", 1, 300)?;
    let cost = (j.num("hourly", 0., 99999.)? * (minutes * courts * rounds) as f64 / 60.
        + j.num("used", 0., 1e4)? * j.num("unit", 0., 1e4)?
        + j.num("extra", 0., 1e7)?)
        * 100.;
    let cents = cost.round() as u64;
    let n = names.len();
    let mut games = vec![0usize; n];
    let mut teams = vec![vec![0usize; n]; n];
    let mut text = vec!["轮次\t场地\t甲组\t乙组".to_string()];
    for round in 0..rounds {
        let mut order = (0..n).collect::<Vec<_>>();
        order.sort_by_key(|&i| (games[i], (i + round) % n));
        order.truncate(courts * 4);
        for field in 0..courts {
            let mut pair = || {
                let a = order.remove(0);
                let pos = (0..order.len())
                    .min_by_key(|&p| teams[a][order[p]])
                    .unwrap();
                let b = order.remove(pos);
                teams[a][b] += 1;
                teams[b][a] += 1;
                games[a] += 1;
                games[b] += 1;
                format!("{} / {}", names[a], names[b])
            };
            text.push(format!(
                "{}\t{}\t{}\t{}",
                round + 1,
                field + 1,
                pair(),
                pair()
            ));
        }
    }
    let total = (rounds * courts * 4) as u64;
    let mut paid = 0;
    let mut accumulated = 0;
    text.push("\n球友\t轮数\t分钟\t应付（元）".into());
    for (name, played) in names.iter().zip(games) {
        accumulated += played as u64;
        let share = (cents * accumulated + total / 2) / total - paid;
        paid += share;
        text.push(format!(
            "{name}\t{played}\t{}\t{:.2}",
            played * minutes,
            share as f64 / 100.
        ));
    }
    Ok(
        Product::text("court.tsv", text.join("\n")).with_summary(format!(
            "{rounds} 轮 · {n} 人 · 合计 ¥{:.2}",
            cents as f64 / 100.
        )),
    )
}
pub fn run(j: &Job) -> Result<Product> {
    match j.id.as_str() {
        "table-markdown" => markdown(j),
        "json-csv" => csv_convert(j),
        "csv-merge" | "csv-diff" => csv_many(j),
        "batch-rename" => batch(j),
        "date-calc" => dates(j),
        "timestamp" => timestamp(j),
        "unit-convert" => units(j),
        "rmb-upper" => rmb(j),
        "court" => court(j),
        "color-convert" | "color-contrast" => colors(j),
        _ => bail!("Unknown table tool"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn values() {
        let mut r = Job::new("rmb-upper", 0, true);
        for (k, v) in [
            ("0", "零元整"),
            ("100010001.02", "壹亿零壹万零壹元零贰分"),
            ("1234.56", "壹仟贰佰叁拾肆元伍角陆分"),
        ] {
            r.set("amount", k);
            assert_eq!(run(&r).unwrap().text, v);
        }
        let mut t = Job::new("table-markdown", 0, true);
        t.set("delimiter", "comma");
        t.set("source", "A,B\n\"a,b\",\"<i>|*\"\nend,okay");
        let out = run(&t).unwrap();
        assert!(out.text.contains(r"a,b | &lt;i&gt;\|*"));
        let mut d = Job::new("date-calc", 0, true);
        d.set("endDate", "2024-02-29");
        d.set("inclusive", "true");
        assert!(run(&d).unwrap().text.contains("总天数\t2"));
        let mut u = Job::new("unit-convert", 0, true);
        u.set("value", "1");
        u.set("from", "kg");
        u.set("to", "g");
        assert!(run(&u).unwrap().summary.contains("1000"));
    }
}
