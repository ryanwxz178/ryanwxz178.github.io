//! Small, read-only update manifest check. The manifest is served from the public
//! Little Workshop site and points at the official GitHub release assets.
use serde::Deserialize;
use std::collections::BTreeMap;
use std::time::Duration;

pub const MANIFEST_URL: &str = "https://ryanwxz178.github.io/desktop-update.json";
const RELEASE_PAGE: &str = "https://github.com/ryanwxz178/ryanwxz178.github.io/releases/tag/";
const DOWNLOAD_PAGE: &str = "https://github.com/ryanwxz178/ryanwxz178.github.io/releases/download/";

#[derive(Clone, Debug, Deserialize, PartialEq, Eq)]
pub struct Notes {
    pub zh: String,
    pub en: String,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq)]
pub struct Release {
    pub version: String,
    pub tag: String,
    pub release_url: String,
    pub notes: Notes,
    pub assets: BTreeMap<String, String>,
}

impl Release {
    pub fn note(&self, en: bool) -> &str {
        if en { &self.notes.en } else { &self.notes.zh }
    }

    /// Pick the installer for this build and operating system. Unknown Linux
    /// distributions fall back to the Ubuntu package; users can use the release page.
    pub fn download_url(&self) -> Option<&str> {
        let key = if cfg!(target_os = "windows") {
            "windows-x64"
        } else if cfg!(target_os = "macos") {
            "macos-universal"
        } else if std::fs::read_to_string("/etc/os-release")
            .is_ok_and(|s| s.to_ascii_lowercase().contains("id=fedora"))
        {
            "linux-x86_64"
        } else {
            "linux-amd64"
        };
        self.assets.get(key).map(String::as_str)
    }
}

fn parts(value: &str) -> Option<[u64; 3]> {
    let mut out = [0; 3];
    let mut count = 0;
    for piece in value.split('.') {
        if count == 3 || piece.is_empty() || !piece.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        out[count] = piece.parse().ok()?;
        count += 1;
    }
    (count == 3).then_some(out)
}

/// Versions are plain numeric triples in the release manifest.
pub fn is_newer(current: &str, available: &str) -> bool {
    match (parts(current), parts(available)) {
        (Some(now), Some(next)) => next > now,
        _ => false,
    }
}

/// Validate the public manifest and return a release only when it is newer.
pub fn parse_manifest(bytes: &[u8], current: &str) -> Result<Option<Release>, String> {
    let release: Release = serde_json::from_slice(bytes).map_err(|_| "invalid update manifest".to_owned())?;
    if parts(&release.version).is_none() || release.tag != format!("workshop-v{}", release.version) {
        return Err("invalid update version".into());
    }
    if !release.release_url.starts_with(RELEASE_PAGE) || release.release_url.len() > 300 {
        return Err("invalid release page".into());
    }
    if release.notes.zh.len() > 2_000 || release.notes.en.len() > 2_000 {
        return Err("update notes too long".into());
    }
    if release.assets.is_empty() || release.assets.len() > 8 {
        return Err("invalid update assets".into());
    }
    for (key, url) in &release.assets {
        let safe_key = ["windows-x64", "macos-universal", "linux-amd64", "linux-x86_64"]
            .contains(&key.as_str());
        let safe_name = url.rsplit('/').next().is_some_and(|name| {
            name.starts_with("LittleWorkshop-") && name.chars().all(|c| c.is_ascii_alphanumeric() || ".-_".contains(c))
        });
        if !safe_key || !url.starts_with(DOWNLOAD_PAGE) || !safe_name || url.len() > 500 {
            return Err("invalid update download".into());
        }
    }
    Ok(is_newer(current, &release.version).then_some(release))
}

/// Fetch the manifest without sending any user data. The caller runs this off
/// the UI thread. Network failures are ordinary "no update found" for auto checks.
pub fn check(current: &str) -> Result<Option<Release>, String> {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(12)))
        .max_redirects(0)
        .max_redirects_will_error(true)
        .user_agent(concat!("LittleWorkshop/", env!("CARGO_PKG_VERSION")))
        .build()
        .into();
    let mut response = agent.get(MANIFEST_URL).call().map_err(|e| e.to_string())?;
    if response.status() != 200 {
        return Err(format!("HTTP {}", response.status()));
    }
    let bytes = response
        .body_mut()
        .with_config()
        .limit(64_000)
        .read_to_vec()
        .map_err(|_| "update manifest too large".to_owned())?;
    parse_manifest(&bytes, current)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn manifest(version: &str) -> Vec<u8> {
        format!(r#"{{
          "version":"{version}","tag":"workshop-v{version}",
          "release_url":"https://github.com/ryanwxz178/ryanwxz178.github.io/releases/tag/workshop-v{version}",
          "notes":{{"zh":"新增游戏与更新提醒","en":"New games and update notices"}},
          "assets":{{
            "windows-x64":"https://github.com/ryanwxz178/ryanwxz178.github.io/releases/download/workshop-v{version}/LittleWorkshop-{version}-windows-x64-setup.exe",
            "macos-universal":"https://github.com/ryanwxz178/ryanwxz178.github.io/releases/download/workshop-v{version}/LittleWorkshop-{version}-macos-universal.dmg",
            "linux-amd64":"https://github.com/ryanwxz178/ryanwxz178.github.io/releases/download/workshop-v{version}/LittleWorkshop-{version}-linux-amd64.deb",
            "linux-x86_64":"https://github.com/ryanwxz178/ryanwxz178.github.io/releases/download/workshop-v{version}/LittleWorkshop-{version}-linux-x86_64.rpm"
          }}
        }}"#).into_bytes()
    }

    #[test]
    fn newer_versions_are_numeric_triples() {
        assert!(is_newer("1.0.0", "1.1.0"));
        assert!(is_newer("1.0.9", "1.0.10"));
        assert!(!is_newer("1.1.0", "1.1.0"));
        assert!(!is_newer("1.2.0", "1.1.0"));
        assert!(!is_newer("1.1", "1.1.0"));
        assert!(!is_newer("beta", "1.1.0"));
    }

    #[test]
    fn manifest_returns_only_a_newer_release() {
        assert!(parse_manifest(&manifest("1.0.0"), "1.0.0").unwrap().is_none());
        let update = parse_manifest(&manifest("1.1.0"), "1.0.0").unwrap().unwrap();
        assert_eq!(update.version, "1.1.0");
        assert!(update.download_url().is_some_and(|u| u.ends_with(".dmg")
            || u.ends_with("-setup.exe") || u.ends_with(".deb") || u.ends_with(".rpm")));
    }

    #[test]
    fn foreign_or_unsafe_links_are_rejected() {
        let mut value: serde_json::Value = serde_json::from_slice(&manifest("1.1.0")).unwrap();
        value["assets"]["windows-x64"] = "https://example.invalid/update.exe".into();
        let bad = serde_json::to_vec(&value).unwrap();
        assert!(parse_manifest(&bad, "1.0.0").is_err());
        value = serde_json::from_slice(&manifest("1.1.0")).unwrap();
        value["tag"] = "workshop-v9.9.9".into();
        let bad = serde_json::to_vec(&value).unwrap();
        assert!(parse_manifest(&bad, "1.0.0").is_err());
    }
}
