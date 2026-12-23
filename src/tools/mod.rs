//! Pure processors receive owned input and return a new result. They never modify source paths.
use crate::catalog::form;
use anyhow::{Context, Result, bail, ensure};
use std::{
    collections::BTreeMap,
    io::{Cursor, Write},
    path::PathBuf,
    sync::Arc,
};

pub mod data;
mod media;
mod pdf;
mod picture;
mod studio;
mod subtitles;
mod text;
pub use studio::{avatar::Avatar, learning};
pub mod ai;

pub const MAX_INPUT: usize = 256 * 1024 * 1024;
#[derive(Clone, Debug)]
pub struct FileData {
    pub name: String,
    pub bytes: Arc<Vec<u8>>,
}
impl FileData {
    pub fn new(name: impl Into<String>, bytes: impl Into<Vec<u8>>) -> Self {
        Self {
            name: name.into(),
            bytes: Arc::new(bytes.into()),
        }
    }
    pub fn text(&self) -> Result<&str> {
        ensure!(
            self.bytes.len() <= 16 * 1024 * 1024,
            "文本超过 16 MB / Text exceeds 16 MB"
        );
        Ok(std::str::from_utf8(&self.bytes)
            .context("需要 UTF-8 文本 / UTF-8 text required")?
            .trim_start_matches('\u{feff}'))
    }
}
pub fn read_files(paths: Vec<PathBuf>, available: usize) -> Result<Vec<FileData>> {
    use std::io::Read;
    ensure!(paths.len() <= 300, "一次最多 300 个文件 / Up to 300 files");
    let mut remaining = available.min(MAX_INPUT);
    let mut files = Vec::new();
    for path in paths {
        let meta = path.metadata()?;
        ensure!(
            meta.is_file() && meta.len() <= remaining as u64,
            "仅支持普通文件，合计不超过 256 MB / Regular files up to 256 MB total"
        );
        let name = path
            .file_name()
            .context("文件名无效 / Invalid file name")?
            .to_string_lossy()
            .into_owned();
        let mut buffer = Vec::with_capacity(meta.len() as usize);
        std::fs::File::open(&path)?
            .take(remaining as u64 + 1)
            .read_to_end(&mut buffer)?;
        remaining = remaining
            .checked_sub(buffer.len())
            .context("文件过大 / File too large")?;
        files.push(FileData::new(name, buffer));
    }
    Ok(files)
}

#[derive(Clone, Debug)]
pub struct Job {
    pub id: String,
    pub lang: usize,
    pub values: BTreeMap<String, String>,
    pub files: Vec<FileData>,
    /// Transient permission for this particular operation, never a persisted default.
    pub confirmed: bool,
}
impl Job {
    pub fn new(id: &str, lang: usize, sample: bool) -> Self {
        let values = form(id)
            .fields
            .iter()
            .map(|f| {
                (
                    f.key.clone(),
                    if sample {
                        f.demo[lang].clone()
                    } else {
                        f.value[lang].clone()
                    },
                )
            })
            .collect();
        Self {
            id: id.to_string(),
            lang,
            values,
            files: vec![],
            confirmed: false,
        }
    }
    pub fn get(&self, key: &str) -> &str {
        self.values.get(key).map(String::as_str).unwrap_or("")
    }
    pub fn flag(&self, key: &str) -> bool {
        self.get(key) == "true"
    }
    pub fn set(&mut self, key: &str, value: impl Into<String>) {
        self.values.insert(key.into(), value.into());
    }
    pub fn t<'a>(&self, zh: &'a str, en: &'a str) -> &'a str {
        if self.lang == 1 { en } else { zh }
    }
    pub fn required(&self, key: &str) -> Result<&str> {
        let s = self.get(key);
        let name = form(&self.id)
            .fields
            .iter()
            .find(|f| f.key == key)
            .map_or(key, |f| f.label[self.lang].as_str());
        ensure!(!s.trim().is_empty(), "{} {name}", self.t("请填写", "Enter"));
        Ok(s)
    }
    pub fn num(&self, key: &str, lo: f64, hi: f64) -> Result<f64> {
        let n = self
            .required(key)?
            .trim()
            .parse::<f64>()
            .unwrap_or(f64::NAN);
        ensure!(
            n.is_finite() && (lo..=hi).contains(&n),
            "{key} {} {lo} – {hi}",
            self.t("有效范围", "valid range")
        );
        Ok(n)
    }
    pub fn int(&self, key: &str, lo: usize, hi: usize) -> Result<usize> {
        let n = self.num(key, lo as f64, hi as f64)?;
        ensure!(
            n.fract() == 0.0,
            "{key} {}",
            self.t("需要填写整数", "must be an integer")
        );
        Ok(n as usize)
    }
    pub fn first(&self) -> Result<&FileData> {
        self.files
            .first()
            .context(self.t("请先选择文件", "Choose a file first"))
    }
    pub fn source(&self, field: &str) -> Result<&str> {
        if let Some(f) = self.files.first() {
            f.text()
        } else {
            self.required(field)
        }
    }
    pub fn sample(id: &str, lang: usize) -> Result<Self> {
        let mut j = Self::new(id, lang, true);
        j.files = match id {
            "csv-diff" | "csv-merge" => vec![
                FileData::new("before.csv", "id,item,qty\n1,Lime,3\n2,Apple,6\n"),
                FileData::new("after.csv", "item,id,qty\nLime,1,8\nPear,3,5\n"),
            ],
            "batch-rename" | "context-pack" => vec![
                FileData::new(
                    "notes.md",
                    "# Catalogue\nShow an empty state for an empty list.",
                ),
                FileData::new("inventory.json", r#"{"items":[]}"#),
            ],
            "audio-extract" | "video-frame" | "video-gif" | "video-unwatermark" => {
                media::examples(id)?
            }
            "qr-read" => vec![run(&Self::new("qr-generate", lang, true))?.output],
            "avatar" => vec![FileData::new(
                "portrait.jpg",
                include_bytes!("../../assets/face/portrait.jpg").as_slice(),
            )],
            name if name.starts_with("pdf-") => pdf::examples(id)?,
            "image-pdf" | "image-gif" | "image-stitch" | "frame-check" => picture::examples(3)?,
            name if name.starts_with("image-") => picture::examples(1)?,
            _ => vec![],
        };
        Ok(j)
    }
}
#[derive(Clone, Debug)]
pub struct Product {
    pub output: FileData,
    pub summary: String,
    pub text: String,
    pub preview: Option<Arc<Vec<u8>>>,
    pub avatar: Option<Arc<Avatar>>,
    pub game: Option<learning::Game>,
}
impl Product {
    pub fn binary(
        name: impl Into<String>,
        bytes: impl Into<Vec<u8>>,
        summary: impl Into<String>,
    ) -> Self {
        Self {
            output: FileData::new(name, bytes),
            summary: summary.into(),
            text: String::new(),
            preview: None,
            avatar: None,
            game: None,
        }
    }
    pub fn text(name: impl Into<String>, text: impl Into<String>) -> Self {
        let s = text.into();
        let mut p = Self::binary(name, s.as_bytes(), "");
        p.text = s;
        p
    }
    pub fn image(name: impl Into<String>, bytes: Vec<u8>, summary: impl Into<String>) -> Self {
        let mut p = Self::binary(name, bytes, summary);
        p.preview = Some(Arc::clone(&p.output.bytes));
        p
    }
    pub fn with_text(mut self, info: impl Into<String>) -> Self {
        self.text = info.into();
        self
    }
    pub fn with_summary(mut self, info: impl Into<String>) -> Self {
        self.summary = info.into();
        self
    }
    pub fn with_preview(mut self, png: Vec<u8>) -> Self {
        self.preview = Some(Arc::new(png));
        self
    }
}
pub fn archive(files: Vec<FileData>) -> Result<Vec<u8>> {
    ensure!(!files.is_empty(), "没有可导出的文件 / No files to export");
    let mut w = zip::ZipWriter::new(Cursor::new(Vec::new()));
    let opts = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated);
    let mut seen = std::collections::BTreeSet::new();
    let mut size = 0usize;
    for f in files {
        ensure!(
            f.name
                .split('/')
                .all(|s| !s.is_empty() && s != "." && s != ".." && !s.contains(['\\', ':', '\0']))
                && seen.insert(f.name.clone()),
            "压缩包条目无效或重名 / Invalid or duplicate ZIP entry"
        );
        size += f.bytes.len();
        ensure!(size <= MAX_INPUT * 2, "导出文件过大 / Output too large");
        w.start_file(f.name, opts)?;
        w.write_all(&f.bytes)?;
    }
    Ok(w.finish()?.into_inner())
}

pub fn run(j: &Job) -> Result<Product> {
    ensure!(
        j.files.len() <= 300 && j.files.iter().map(|f| f.bytes.len()).sum::<usize>() <= MAX_INPUT,
        "文件过多或过大 / File limits exceeded"
    );
    ensure!(
        j.values.values().map(String::len).sum::<usize>() <= 16 * 1024 * 1024,
        "文本过长 / Text too long"
    );
    let id = j.id.as_str();
    match id {
        "photocraft" => bail!("PhotoCraft is a native companion application"),
        "image-pdf" => pdf::run(j),
        "image-gif" | "image-unwatermark" | "qr-read" | "qr-generate" | "frame-check" => {
            picture::run(j)
        }
        "video-frame" | "video-gif" | "video-unwatermark" | "audio-extract" => media::run(j),
        "subtitle-clean" | "subtitle-shift" | "srt-vtt" | "videolingo" => subtitles::run(j),
        "architecture" | "avatar" | "game-anything" => studio::run(j),
        "csv-diff" | "batch-rename" | "csv-merge" | "json-csv" | "table-markdown" | "date-calc"
        | "timestamp" | "unit-convert" | "court" | "rmb-upper" | "color-convert"
        | "color-contrast" => data::run(j),
        k if k.starts_with("pdf-") => pdf::run(j),
        k if k.starts_with("image-") => picture::run(j),
        k if form_group(k) == 14 => ai::run(j),
        _ => text::run(j),
    }
}
fn form_group(id: &str) -> i32 {
    crate::catalog::find(id).map_or(-9, |e| e.group)
}

pub fn thumbnail(file: &FileData) -> Option<Vec<u8>> {
    let image = picture::load(&file.bytes).ok()?;
    picture::png(&picture::small(&image, 800)).ok()
}
