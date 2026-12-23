//! Local dependency and repository maps. No user file names or descriptions
//! are included in a network request. Only a confirmed owner/repository is sent.
use super::*;
use regex::Regex;
use serde::Deserialize;
use std::{
    collections::{BTreeSet, VecDeque},
    time::Duration,
};
const LIMIT: usize = 36;
#[derive(Default, Debug)]
struct Graph {
    labels: Vec<String>,
    edges: BTreeSet<(usize, usize)>,
    caption: String,
}
fn clean(label: &str) -> String {
    label
        .trim_matches(|c: char| c.is_whitespace() || "·-:*#，。、；。".contains(c))
        .chars()
        .filter(|c| !c.is_control())
        .take(72)
        .collect()
}
impl Graph {
    fn node(&mut self, label: &str) -> Result<usize> {
        let s = clean(label);
        ensure!(!s.is_empty(), "节点名称为空 / Empty label");
        if let Some(k) = self.labels.iter().position(|l| l.eq_ignore_ascii_case(&s)) {
            return Ok(k);
        }
        ensure!(
            self.labels.len() < LIMIT,
            "请将节点数控制在 36 以内 / Up to 36 nodes"
        );
        self.labels.push(s);
        Ok(self.labels.len() - 1)
    }
    fn link(&mut self, a: &str, b: &str) -> Result<()> {
        let from = self.node(a)?;
        let to = self.node(b)?;
        if from != to {
            self.edges.insert((from, to));
        }
        ensure!(self.edges.len() <= 84, "关系过多 / Up to 84 links");
        Ok(())
    }
    fn layers(&self) -> Vec<Vec<usize>> {
        let n = self.labels.len();
        let mut depth = vec![0; n];
        let mut incoming = vec![0; n];
        for &(_, b) in &self.edges {
            incoming[b] += 1;
        }
        let mut queue = (0..n)
            .filter(|&i| incoming[i] == 0)
            .collect::<VecDeque<_>>();
        let mut done = vec![false; n];
        for _ in 0..n {
            let i = queue
                .pop_front()
                .or_else(|| (0..n).find(|&k| !done[k]))
                .unwrap();
            if done[i] {
                continue;
            }
            done[i] = true;
            for &(a, b) in &self.edges {
                if a == i && !done[b] {
                    depth[b] = depth[b].max(depth[i] + 1);
                    incoming[b] -= 1;
                    if incoming[b] == 0 {
                        queue.push_back(b);
                    }
                }
            }
        }
        let mut layers = vec![vec![]; depth.iter().max().copied().unwrap_or(0) + 1];
        for (i, d) in depth.into_iter().enumerate() {
            layers[d].push(i)
        }
        layers
    }
    fn mermaid(&self, vertical: bool) -> String {
        let mut out = format!(
            "```mermaid\nflowchart {}\n",
            if vertical { "TB" } else { "LR" }
        );
        for (i, s) in self.labels.iter().enumerate() {
            let mut label = String::new();
            for ch in s.chars() {
                if ch.is_alphanumeric() || " ._-".contains(ch) {
                    label.push(ch)
                } else {
                    label.push_str(&format!("#{};", ch as u32));
                }
            }
            out.push_str(&format!("    n{i}[\"{label}\"]\n"))
        }
        for &(a, b) in &self.edges {
            out.push_str(&format!("    n{a} --> n{b}\n"));
        }
        out.push_str("```\n");
        out
    }
}
fn describe(source: &str) -> Result<Graph> {
    ensure!(source.len() <= 32_768, "描述过长 / Shorten the description");
    let and = Regex::new(r"(?i)(?:\s+(?:and|&|plus)\s+|与|和|及|、|\s*\+\s*)")?;
    let verb = Regex::new(
        r"(?i)\s*(?:--?>|=>|→|⟶|⇒|调用|访问|连接到?|查询|写入|写到|存储到?|读取|发送给?|转发给?|依赖|通知|推送给?|通过|交给|请求|消费|保存到|返回给?|同步到?|\b(?:calls?|checks?|uses?|queries|query|writes?(?: to)?|reads?(?: from)?|stores?(?: in)?|connects? to|sends? to|notifies|depends? on|accesses?|updates?|to)\b)\s*",
    )?;
    let cut = Regex::new(
        r"(?i)(?:[,，。；;\r\n]+|[.]\s+|\s+and\s+(?:then\s+)?(?:\b(?:writes?|reads?|notifies|sends?|checks?|calls?|updates?)\b))",
    )?;
    let mut g = Graph::default();
    let mut subject: Vec<String> = vec![];
    let mut items = vec![];
    let chunks = source.trim_end_matches('.').trim();
    let mut last = 0;
    for m in cut.find_iter(chunks) {
        items.push(&chunks[last..m.start()]);
        last = m.end();
        if m.as_str().trim().starts_with("and ") {
            last = m.start() + m.as_str().find("and ").unwrap() + 4;
        }
    }
    items.push(&chunks[last..]);
    for item in items {
        let item = item
            .trim()
            .trim_start_matches("并且")
            .trim_start_matches('并')
            .trim_start_matches("and ")
            .trim_start_matches("then ")
            .trim();
        if item.is_empty() {
            continue;
        }
        let mut commands = vec![];
        for part in item.split('、') {
            if verb.is_match(part) || commands.is_empty() {
                commands.push(part.to_owned())
            } else if let Some(s) = commands.last_mut() {
                s.push('、');
                s.push_str(part);
            }
        }
        for cmd in commands {
            let sections = verb.split(&cmd).collect::<Vec<_>>();
            let labels = |s: &str| {
                and.split(s)
                    .map(clean)
                    .filter(|s| !s.is_empty())
                    .collect::<Vec<_>>()
            };
            let first = labels(sections[0]);
            if sections.len() == 1 {
                for n in &first {
                    g.node(n)?;
                }
                subject = first;
                continue;
            }
            if !first.is_empty() {
                subject = first
            }
            let mut from = subject.clone();
            for section in &sections[1..] {
                let to = labels(section);
                if to.is_empty() {
                    continue;
                }
                for a in &from {
                    for b in &to {
                        g.link(a, b)?;
                    }
                }
                from = to;
            }
        }
    }
    ensure!(
        !g.labels.is_empty(),
        "请按 A → B 描述连接 / Describe a link, such as A → B"
    );
    if g.edges.is_empty() && g.labels.len() > 1 {
        for i in 1..g.labels.len() {
            g.edges.insert((i - 1, i));
        }
    }
    Ok(g)
}
#[derive(Deserialize)]
struct Tree {
    tree: Vec<Leaf>,
    truncated: bool,
}
#[derive(Deserialize)]
struct Leaf {
    path: String,
    #[serde(rename = "type")]
    kind: String,
}
fn github(j: &Job, source: &str) -> Result<(String, Vec<String>)> {
    ensure!(
        j.flag("repo") && j.confirmed,
        "请允许本次读取公开仓库 / Allow this request to read a public repository"
    );
    let re = Regex::new(
        r"(?i)^(?:https://)?(?:www\.)?github\.com/([a-z0-9][a-z0-9-]{0,38})/([a-z0-9_.-]{1,104})/?$",
    )?;
    let caps = re
        .captures(source)
        .context("链接格式应为 https://github.com/owner/repo / Enter a repository URL")?;
    let (owner, repo) = (&caps[1], caps[2].trim_end_matches(".git"));
    ensure!(
        !matches!(repo, "" | "." | ".."),
        "仓库名无效 / Invalid repository"
    );
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(25)))
        .max_redirects(0)
        .max_redirects_will_error(true)
        .user_agent("LittleWorkshop/1.0")
        .build()
        .into();
    let mut res = agent
        .get(format!(
            "https://api.github.com/repos/{owner}/{repo}/git/trees/HEAD?recursive=1"
        ))
        .header("Accept", "application/vnd.github+json")
        .call()?;
    let bytes = res
        .body_mut()
        .with_config()
        .limit(12_000_000)
        .read_to_vec()?;
    let tree: Tree = serde_json::from_slice(&bytes)?;
    ensure!(
        !tree.truncated,
        "仓库太大，请提供子项目 ZIP / Repository too large, select a smaller ZIP"
    );
    Ok((
        repo.to_owned(),
        tree.tree
            .into_iter()
            .filter(|v| v.kind == "blob")
            .map(|v| v.path)
            .collect(),
    ))
}
fn tree(j: &Job) -> Result<Graph> {
    let (mut name, mut paths) = if j.files.is_empty() {
        github(j, j.required("source")?.trim())?
    } else {
        let mut paths = vec![];
        let mut name = j.t("项目文件", "Project files").to_owned();
        for f in &j.files {
            if f.name.to_lowercase().ends_with(".zip") {
                let mut z = zip::ZipArchive::new(Cursor::new(f.bytes.as_slice()))?;
                ensure!(z.len() <= 50_000, "ZIP 文件条目过多 / Too many ZIP entries");
                if j.files.len() == 1 {
                    name = f.name[..f.name.len() - 4].to_owned();
                }
                for i in 0..z.len() {
                    let entry = z.by_index_raw(i)?;
                    if !entry.is_dir()
                        && entry.enclosed_name().is_some()
                        && entry.name().len() <= 1024
                    {
                        paths.push(entry.name().to_owned());
                    }
                }
            } else {
                paths.push(f.name.clone());
            }
        }
        (name, paths)
    };
    paths.retain(|p| {
        !p.split('/').any(|s| {
            matches!(
                s,
                ".git"
                    | ".DS_Store"
                    | "node_modules"
                    | "__MACOSX"
                    | "dist"
                    | "target"
                    | "__pycache__"
                    | ".venv"
                    | "coverage"
                    | ".next"
            ) || s.starts_with(".env")
        })
    });
    ensure!(!paths.is_empty(), "没有可分析的文件 / No project entries");
    if let Some((folder, _)) = paths[0].split_once('/') {
        let prefix = format!("{folder}/");
        if paths.iter().all(|s| s.starts_with(&prefix)) {
            name = folder.to_owned();
            for p in &mut paths {
                p.drain(..prefix.len());
            }
        }
    }
    let mut branches = BTreeMap::<String, BTreeMap<String, usize>>::new();
    let mut roots = Vec::new();
    for path in &paths {
        let bits = path.split('/').collect::<Vec<_>>();
        if bits.len() == 1 {
            roots.push(path.clone());
            continue;
        }
        let child = if bits.len() > 2 {
            bits[1].to_owned()
        } else {
            format!("*.{}", bits[1].rsplit('.').next().unwrap_or(""))
        };
        *branches
            .entry(bits[0].into())
            .or_default()
            .entry(child)
            .or_default() += 1;
    }
    let mut g = Graph {
        caption: format!(
            "{} · {} {}",
            clean(&name),
            paths.len(),
            j.t("个文件", "files")
        ),
        ..Default::default()
    };
    let root = if clean(&name).is_empty() {
        "Project"
    } else {
        &name
    };
    g.node(root)?;
    let mut branches = branches.into_iter().collect::<Vec<_>>();
    branches.sort_by_key(|(_, v)| std::cmp::Reverse(v.values().sum::<usize>()));
    let max = if branches.is_empty() { 16 } else { 4 };
    for r in roots.iter().take(max) {
        g.link(root, r)?;
    }
    for (dir, items) in branches.iter().take(9) {
        let label = format!("{dir}/");
        g.link(root, &label)?;
        let mut sub = items.iter().collect::<Vec<_>>();
        sub.sort_by_key(|(_, count)| std::cmp::Reverse(**count));
        for (item, n) in sub.into_iter().take(2) {
            let note = format!("{dir}/{item} · {n}");
            g.link(&label, &note)?;
        }
    }
    if roots.len() > max || branches.len() > 9 {
        g.link(root, j.t("其他文件…", "Other entries…"))?;
    }
    Ok(g)
}

fn wrap(text: &str) -> Vec<String> {
    let mut lines = vec![];
    let mut units = 0;
    let mut line = String::new();
    for c in text.chars() {
        units += if c.is_ascii() { 1 } else { 2 };
        if units > 20 {
            if lines.len() == 2 {
                line.push('…');
                break;
            }
            lines.push(std::mem::take(&mut line));
            units = if c.is_ascii() { 1 } else { 2 };
        }
        line.push(c);
    }
    if !line.is_empty() {
        lines.push(line);
    }
    lines
}
fn drawing(g: &Graph, vertical: bool, title: &str) -> String {
    let layers = g.layers();
    let breadth = layers.iter().map(Vec::len).max().unwrap();
    let (bw, bh, gap, drop) = (
        218,
        88,
        if vertical { 32 } else { 98 },
        if vertical { 76 } else { 28 },
    );
    let (cw, ch) = (bw + gap, bh + drop);
    let (cols, rows) = if vertical {
        (breadth, layers.len())
    } else {
        (layers.len(), breadth)
    };
    let width = (100 + cols as i32 * cw - gap).max(600);
    let height = 155 + rows as i32 * ch - drop;
    let mut pos = vec![(0, 0); g.labels.len()];
    let mut levels = vec![0; g.labels.len()];
    for (level, nodes) in layers.iter().enumerate() {
        for (i, &id) in nodes.iter().enumerate() {
            levels[id] = level;
            let (ix, iy, nx, ny) = if vertical {
                (i, level, nodes.len(), rows)
            } else {
                (level, i, cols, nodes.len())
            };
            pos[id] = (
                width / 2 + (2 * ix as i32 + 1 - nx as i32) * cw / 2,
                40 + height / 2 + (2 * iy as i32 + 1 - ny as i32) * ch / 2,
            );
        }
    }
    let caption = html_escape::encode_text(title);
    let mut out = format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}" font-family="PingFang SC,Microsoft YaHei,Noto Sans CJK SC,WenQuanYi Zen Hei,Arial,DejaVu Sans,sans-serif">
<rect width="100%" height="100%" fill="#f6f8fb"/>
<rect x="44" y="29" width="7" height="23" rx="3.5" fill="#ee652e"/>
<text x="65" y="48" font-size="20" font-weight="600" fill="#202838">{caption}</text>
"##
    );
    for &(a, b) in &g.edges {
        let (x, y) = pos[a];
        let (u, v) = pos[b];
        let direct = levels[b] == levels[a] + 1;
        let (path, tip) = if vertical {
            let (start, end) = (y + bh / 2, v - bh / 2 - 9);
            let middle = (start + end) / 2;
            if direct {
                (
                    format!("M{x} {start} C{x} {middle} {u} {middle} {u} {end}"),
                    format!("M{} {end} h12 l-6 10Z", u - 6),
                )
            } else {
                let r = width - 23 - (a % 4) as i32 * 4;
                (
                    format!(
                        "M{x} {start} Q{x} {} {r} {} V{} Q{r} {end} {u} {end} v1",
                        start + 25,
                        start + 25,
                        end - 15
                    ),
                    format!("M{} {end} h12 l-6 10Z", u - 6),
                )
            }
        } else {
            let (start, end) = (x + bw / 2, u - bw / 2 - 9);
            let middle = (start + end) / 2;
            if direct {
                (
                    format!("M{start} {y} C{middle} {y} {middle} {v} {end} {v}"),
                    format!("M{end} {} v12 l10 -6Z", v - 6),
                )
            } else {
                let r = height - 20 - (a % 4) as i32 * 5;
                (
                    format!("M{start} {y} h22 V{r} H{} V{v} H{end}", end - 16),
                    format!("M{end} {} v12 l10 -6Z", v - 6),
                )
            }
        };
        out.push_str(&format!(r##"<path d="{path}" stroke="#7d90a9" fill="none" stroke-linejoin="round" stroke-width="2"/><path d="{tip}" fill="#7d90a9"/>"##));
    }
    for (id, label) in g.labels.iter().enumerate() {
        let (x, y) = pos[id];
        let ink = ["#2469c9", "#087f78", "#8150c1", "#b2581c"][levels[id] % 4];
        let lines = wrap(label);
        out.push_str(&format!(r##"<g transform="translate({x} {y})"><rect x="-109" y="-41" width="218" height="88" rx="13" fill="#e8edf3"/><rect x="-109" y="-44" width="218" height="88" rx="13" fill="white" stroke="#d6dfea"/><rect x="-109" y="-21" width="5" height="42" rx="2.5" fill="{ink}"/>"##));
        for (i, line) in lines.iter().enumerate() {
            let y = (2 * i as i32 + 1 - lines.len() as i32) * 11 + 6;
            let text = html_escape::encode_text(line);
            out.push_str(&format!(r##"<text x="0" y="{y}" font-size="16" font-weight="500" fill="#253448" text-anchor="middle">{text}</text>"##));
        }
        out.push_str("</g>\n");
    }
    out.push_str("</svg>");
    out
}
pub(super) fn create(j: &Job) -> Result<Product> {
    let input = j.get("source").trim();
    let repo = Regex::new(r"(?i)^(?:https?://|www\.|github\.com/)")?.is_match(input);
    let graph = if !j.files.is_empty() || repo {
        tree(j)?
    } else {
        describe(j.required("source")?)?
    };
    let top = j.get("direction") == "col";
    let md = graph.mermaid(top);
    let title = if graph.caption.is_empty() {
        j.t("系统架构", "System architecture")
    } else {
        &graph.caption
    };
    let svg = drawing(&graph, top, title);
    let png = picture::png(&picture::raster(&svg)?)?;
    let summary = format!(
        "{} {} · {} {}",
        graph.labels.len(),
        j.t("个节点", "nodes"),
        graph.edges.len(),
        j.t("条连接", "links")
    );
    Ok(match j.get("format") {
        "png" => Product::image("architecture.png", png, summary),
        "md" => Product::text("architecture.md", md)
            .with_summary(summary)
            .with_preview(png),
        _ => Product::binary("architecture.svg", svg, summary).with_preview(png),
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn flows() -> Result<()> {
        for l in 0..2 {
            let j = Job::sample("architecture", l)?;
            let g = describe(j.get("source"))?;
            assert_eq!(g.labels.len(), 6, "{g:?}");
            assert_eq!(g.edges.len(), 5, "{g:?}");
            assert_eq!(
                g.layers().iter().map(Vec::len).collect::<Vec<_>>(),
                [2, 1, 3]
            );
            assert!(g.labels.iter().any(|v| v == "PostgreSQL"));
        }
        let g = describe("A -> B -> C\nC → A\n<svg/onload=5> → A")?;
        assert_eq!(g.layers().iter().map(Vec::len).sum::<usize>(), 4);
        assert!(!drawing(&g, true, "caption").contains("<svg/onload"));
        assert!(!g.mermaid(true).contains("<svg"));
        Ok(())
    }
    #[test]
    fn local_or_explicit() -> Result<()> {
        let mut j = Job::new("architecture", 0, false);
        j.set("source", "https://github.com/test/repo");
        assert!(create(&j).is_err());
        j.set("repo", "true");
        assert!(create(&j).is_err());
        j.confirmed = true;
        j.set("source", "https://github.com/example/../private");
        assert!(create(&j).is_err());
        j.files.push(FileData::new(
            "project.zip",
            archive(vec![
                FileData::new("app/api/list.rs", ""),
                FileData::new("app/docs/read.md", ""),
                FileData::new("app/.env", ""),
            ])?,
        ));
        let graph = tree(&j)?;
        assert!(graph.labels.iter().any(|s| s == "api/"));
        assert!(!graph.labels.iter().any(|s| s.contains(".env")));
        Ok(())
    }
}
