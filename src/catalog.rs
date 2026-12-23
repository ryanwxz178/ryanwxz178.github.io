//! Descriptive data only. A tool ID selects a compiled Rust implementation.
use serde::Deserialize;
use std::{collections::BTreeMap, sync::LazyLock};
use unicode_normalization::UnicodeNormalization;

pub type CopyPair = [String; 2];

#[derive(Deserialize, Debug)]
pub struct Group {
    pub id: i32,
    pub label: CopyPair,
    pub icon: String,
}
#[derive(Deserialize, Debug)]
pub struct Entry {
    pub id: String,
    pub label: [Option<String>; 2],
    pub group: i32,
    pub summary: CopyPair,
    pub icon: String,
    pub search: String,
    pub kind: String,
    #[serde(default)]
    pub dimension: u8,
}
impl Entry {
    pub fn name(&self, lang: usize) -> &str {
        self.label[lang]
            .as_deref()
            .or(self.label[0].as_deref())
            .unwrap_or(&self.id)
    }
    pub fn game(&self) -> bool {
        self.kind == "game"
    }
    pub fn available(&self, lang: usize) -> bool {
        self.label[lang].is_some()
    }
}
#[derive(Deserialize)]
pub struct Catalog {
    pub groups: Vec<Group>,
    pub entries: Vec<Entry>,
    pub picks: Vec<String>,
    pub icons: BTreeMap<String, String>,
}
#[derive(Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Text,
    Secret,
    Area,
    Pick,
    Switch,
}
#[derive(Deserialize, Debug, Clone)]
pub struct Choice {
    pub label: CopyPair,
    pub value: String,
}
#[derive(Deserialize, Debug)]
pub struct Field {
    pub key: String,
    pub label: CopyPair,
    pub kind: Kind,
    pub value: CopyPair,
    pub demo: CopyPair,
    pub options: Vec<Choice>,
}
#[derive(Deserialize, Debug)]
pub struct Form {
    pub action: CopyPair,
    pub fields: Vec<Field>,
    /// 0 for paste only, 1 for one file, 2 for ordered file collections.
    pub files: u8,
}
pub static CATALOG: LazyLock<Catalog> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../assets/catalog.json")).expect("catalog")
});
pub static FORMS: LazyLock<BTreeMap<String, Form>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../assets/forms.json")).expect("form schema")
});

pub fn find(id: &str) -> Option<&'static Entry> {
    CATALOG.entries.iter().find(|entry| entry.id == id)
}
pub fn form(id: &str) -> &'static Form {
    &FORMS[id]
}

fn normalize(value: &str) -> String {
    value.nfkc().collect::<String>().to_lowercase()
}
static INDEX: LazyLock<Vec<String>> = LazyLock::new(|| {
    CATALOG
        .entries
        .iter()
        .map(|e| {
            normalize(&format!(
                "{} {} {} {} {}",
                e.id,
                e.name(0),
                e.name(1),
                e.search,
                e.summary.join(" ")
            ))
        })
        .collect()
});
pub fn search(query: &str, lang: usize) -> Vec<&'static Entry> {
    let needle = normalize(query.trim());
    let mut hits = Vec::new();
    if needle.is_empty() {
        return hits;
    }
    for (e, text) in CATALOG.entries.iter().zip(INDEX.iter()) {
        if e.available(lang) && needle.split_whitespace().all(|w| text.contains(w)) {
            hits.push(e)
        }
    }
    hits.sort_by_key(|e| {
        let name = normalize(e.name(lang));
        if name == needle {
            0
        } else if name.starts_with(&needle) {
            1
        } else if name.contains(&needle) {
            2
        } else if e.game() {
            4
        } else {
            3
        }
    });
    hits
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn complete_and_unique() {
        let ids: std::collections::HashSet<_> = CATALOG.entries.iter().map(|e| &e.id).collect();
        assert_eq!(ids.len(), 132);
        assert_eq!(FORMS.len(), 76);
        assert_eq!(CATALOG.entries.iter().filter(|e| e.game()).count(), 56);
        assert_eq!(
            CATALOG
                .entries
                .iter()
                .filter(|e| !e.game() && e.available(1))
                .count(),
            74
        );
        for e in &CATALOG.entries {
            if !e.game() {
                let _ = form(&e.id);
            }
            assert!(
                e.id.bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
            );
        }
        for (key, f) in FORMS.iter() {
            let mut seen = std::collections::HashSet::new();
            for field in &f.fields {
                assert!(seen.insert(&field.key), "{key} {}", field.key);
            }
        }
    }
    #[test]
    fn normalized_search() {
        assert_eq!(search(" JSON 格式化 ", 0)[0].id, "json-format");
        assert!(
            search("ＭＥＲＧＥ pdf", 1)
                .iter()
                .any(|e| e.id == "pdf-merge")
        );
        assert_eq!(search("五子棋", 0)[0].id, "gomoku");
        assert_eq!(search("photocraft", 0)[0].id, "photocraft");
    }
}
