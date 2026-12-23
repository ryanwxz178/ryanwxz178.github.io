//! Stored state contains display choices and public page identifiers only.
use anyhow::{Result, ensure};
use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
};
use uuid::Uuid;

#[derive(Serialize, Deserialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Preferences {
    pub language: u8,
    pub favorites: Vec<String>,
    pub recent: Vec<String>,
    pub track_recent: bool,
    pub view: String,
    pub compact: bool,
    #[serde(default)]
    pub muted: bool,
}

impl Default for Preferences {
    fn default() -> Self {
        Self {
            language: 0,
            favorites: vec![],
            recent: vec![],
            track_recent: true,
            view: "grid".into(),
            compact: false,
            muted: false,
        }
    }
}

impl Preferences {
    fn valid(&self) -> bool {
        self.language <= 1
            && matches!(self.view.as_str(), "grid" | "list")
            && self.favorites.len() <= 256
            && self.recent.len() <= 20
            && (self.track_recent || self.recent.is_empty())
            && self.favorites.iter().chain(&self.recent).all(|id| {
                id.len() <= 64
                    && !id.is_empty()
                    && id
                        .bytes()
                        .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-')
                    && crate::catalog::find(id).is_some()
            })
    }

    pub fn read(path: &Path) -> Option<Self> {
        let meta = path.symlink_metadata().ok()?;
        if !meta.is_file() || meta.len() > 16384 {
            return None;
        }
        serde_json::from_slice::<Self>(&fs::read(path).ok()?)
            .ok()
            .filter(Self::valid)
    }

    pub fn save(&self, path: &Path) -> Result<()> {
        ensure!(self.valid(), "invalid preferences");
        let folder = path
            .parent()
            .ok_or_else(|| anyhow::anyhow!("missing data folder"))?;
        fs::create_dir_all(folder)?;
        let tmp = folder.join(format!("{}.tmp", Uuid::new_v4()));
        let mut options = fs::OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        let mut file = options.open(&tmp)?;
        let result = (|| -> Result<()> {
            file.write_all(&serde_json::to_vec(self)?)?;
            file.sync_all()?;
            drop(file);
            fs::rename(&tmp, path)?;
            Ok(())
        })();
        if result.is_err() {
            let _ = fs::remove_file(tmp);
        }
        result
    }
}

pub fn app_data() -> Result<PathBuf> {
    dirs::data_local_dir()
        .map(|dir| dir.join("LittleWorkshop"))
        .ok_or_else(|| anyhow::anyhow!("user data directory unavailable"))
}

pub fn downloads() -> Option<PathBuf> {
    dirs::download_dir().or_else(|| dirs::home_dir().map(|dir| dir.join("Downloads")))
}

// A processor can propose a filename, never a directory. Never open downloaded files automatically.
pub fn destination(folder: &Path, suggested: &Path) -> Option<PathBuf> {
    let name = suggested.file_name()?.to_str()?;
    if !folder.is_absolute()
        || name.starts_with('.')
        || name.len() > 240
        || name.is_empty()
        || name.contains(['/', '\\', ':', '\0'])
        || name.contains(['<', '>', '"', '|', '?', '*'])
        || name.chars().any(|ch| {
            ch.is_control() || matches!(ch, '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}')
        })
        || name.ends_with(['.', ' '])
    {
        return None;
    }
    // Windows device names remain reserved with an extension, even on NTFS.
    let base = name.split('.').next()?.trim_end().to_ascii_uppercase();
    if matches!(
        base.as_str(),
        "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$"
    ) || base
        .strip_prefix("COM")
        .or_else(|| base.strip_prefix("LPT"))
        .is_some_and(|d| d.chars().count() == 1 && "0123456789¹²³".contains(d))
    {
        return None;
    }
    let proposed = folder.join(name);
    let stem = proposed.file_stem()?.to_str()?;
    let extension = proposed.extension()?.to_str()?;
    match extension.to_ascii_lowercase().as_str() {
        "apk" | "app" | "bat" | "cmd" | "com" | "cpl" | "dll" | "dmg" | "exe" | "hta" | "jar"
        | "lnk" | "msi" | "pkg" | "ps1" | "reg" | "scr" | "sh" | "url" | "vbs" | "desktop"
        | "scf" | "command" | "js" | "jse" | "wsf" => return None,
        _ => {}
    }
    if !proposed.try_exists().ok()? && !proposed.is_symlink() {
        return Some(proposed);
    }
    for i in 1..=10000 {
        let path = folder.join(format!("{stem} ({i}).{extension}"));
        if !path.try_exists().ok()? && !path.is_symlink() {
            return Some(path);
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn state_only_keeps_catalog_ids_and_preferences() {
        let path = std::env::temp_dir().join(Uuid::new_v4().to_string());
        let mut p = Preferences {
            language: 0,
            favorites: vec!["pdf-merge".into()],
            recent: vec![],
            track_recent: false,
            view: "grid".into(),
            compact: false,
            muted: false,
        };
        p.save(&path).unwrap();
        p.language = 1;
        p.save(&path).unwrap();
        assert_eq!(Preferences::read(&path).unwrap(), p);
        p.favorites.push("../secrets".into());
        assert!(p.save(&path).is_err());
        p.favorites = vec!["private-data".into()];
        assert!(p.save(&path).is_err());
        fs::remove_file(path).unwrap();
    }

    #[test]
    fn exports_stay_in_downloads_and_do_not_replace_files() {
        let folder = std::env::temp_dir().join(Uuid::new_v4().to_string());
        fs::create_dir(&folder).unwrap();
        fs::write(folder.join("report.json"), "one").unwrap();
        assert_eq!(
            destination(&folder, Path::new("../report.json")).unwrap(),
            folder.join("report (1).json")
        );
        assert!(destination(&folder, Path::new(".secret")).is_none());
        assert!(destination(&folder, Path::new("photo.png.exe")).is_none());
        assert!(destination(&folder, Path::new("abc:other.txt")).is_none());
        for name in [
            "Nul.png",
            "con .txt",
            "COM3.log",
            "lpt².png",
            "photo\u{202e}txt.png",
            "a?b.jpg",
        ] {
            assert!(destination(&folder, Path::new(name)).is_none());
        }
        assert!(destination(&folder, Path::new("复杂 文件名.png")).is_some());
        fs::remove_dir_all(folder).unwrap();
    }
}

pub fn save_copy(path: &Path, bytes: &[u8]) -> Result<PathBuf> {
    let folder = path
        .parent()
        .ok_or_else(|| anyhow::anyhow!("Invalid destination"))?;
    let actual = destination(folder, path)
        .ok_or_else(|| anyhow::anyhow!("无法使用此文件名 / Invalid output name"))?;
    let mut o = fs::OpenOptions::new();
    o.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        o.mode(0o600);
    }
    let mut output = o.open(&actual)?;
    let written = output.write_all(bytes).and_then(|()| output.sync_all());
    drop(output);
    if let Err(e) = written {
        let _ = fs::remove_file(&actual);
        return Err(e.into());
    }
    Ok(actual)
}
