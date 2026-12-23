use super::*;
use catalog::{Field, Kind};
use std::collections::BTreeMap;

enum Control {
    Line(Entity<InputState>),
    Area(Entity<TextareaState>),
}
pub(super) struct Editor {
    entry: &'static Entry,
    pub(super) lang: usize,
    job: Job,
    controls: BTreeMap<String, Control>,
    expanded: String,
    pub(super) output: Option<Product>,
    preview: Option<Arc<Image>>,
    input_preview: Option<Arc<Image>>,
    display: Option<Entity<TextareaState>>,
    pub(super) error: String,
    pub(super) busy: bool,
    message: String,
    saved: Option<PathBuf>,
    dirty: bool,
    revision: u64,
    sampled: bool,
    avatar: Option<Entity<avatar::Viewer>>,
}
impl Editor {
    pub fn new(entry: &'static Entry, lang: usize, w: &mut Window, cx: &mut Context<Self>) -> Self {
        let job = Job::new(&entry.id, lang, false);
        let controls = Self::controls(&job, w, cx);
        Self {
            entry,
            lang,
            job,
            controls,
            expanded: String::new(),
            output: None,
            preview: None,
            input_preview: None,
            display: None,
            error: String::new(),
            busy: false,
            message: String::new(),
            saved: None,
            dirty: false,
            revision: 0,
            sampled: false,
            avatar: None,
        }
    }
    pub fn pause(&mut self, cx: &mut Context<Self>) {
        if let Some(avatar) = &self.avatar {
            avatar.update(cx, |v, cx| v.stop(cx));
        }
    }
    pub fn locale(&mut self, l: usize, cx: &mut Context<Self>) {
        self.lang = l;
        if let Some(avatar) = &self.avatar {
            avatar.update(cx, |v, cx| {
                v.lang = l;
                cx.notify()
            });
        }
        if let Some(g) = self.output.as_mut().and_then(|p| p.game.as_mut()) {
            g.en = l == 1;
            g.note.clear();
        }
        cx.notify()
    }
    fn t(&self, a: &'static str, b: &'static str) -> &'static str {
        tr(self.lang, a, b)
    }
    fn controls(job: &Job, w: &mut Window, cx: &mut Context<Self>) -> BTreeMap<String, Control> {
        let mut out = BTreeMap::new();
        for f in &catalog::form(&job.id).fields {
            if job.id == "unit-convert" && (f.key == "from" || f.key == "to") {
                continue;
            }
            let value = job.get(&f.key).to_owned();
            let ctrl = match f.kind {
                Kind::Area => {
                    let input = cx.new(|cx| TextareaState::new(w, cx).rows(5).default_value(value));
                    cx.subscribe(&input, |this, _, event: &InputEvent, cx| {
                        if matches!(event, InputEvent::Change) {
                            this.changed(cx)
                        }
                    })
                    .detach();
                    Control::Area(input)
                }
                Kind::Text | Kind::Secret => {
                    let secret = f.kind == Kind::Secret;
                    let input =
                        cx.new(|cx| InputState::new(w, cx).masked(secret).default_value(value));
                    cx.subscribe(&input, |this, _, event: &InputEvent, cx| {
                        if matches!(event, InputEvent::Change) {
                            this.changed(cx)
                        }
                    })
                    .detach();
                    Control::Line(input)
                }
                _ => continue,
            };
            out.insert(f.key.clone(), ctrl);
        }
        out
    }
    fn changed(&mut self, cx: &mut Context<Self>) {
        self.error.clear();
        self.message.clear();
        self.saved = None;
        self.revision = self.revision.wrapping_add(1);
        self.dirty = self.output.is_some();
        cx.notify();
    }
    fn update_value(&mut self, key: &str, val: &str, cx: &mut Context<Self>) {
        self.expanded.clear();
        self.job.set(key, val);
        if self.job.id == "try-on"
            && self.job.files.is_empty()
            && matches!(key, "person" | "look" | "compare")
        {
            self.output = None;
            self.preview = None;
            self.display = None;
        }
        if self.job.id == "unit-convert"
            && key == "kind"
            && let Some(group) = tools::data::UNITS.get(val)
        {
            for (idx, k) in ["from", "to"].into_iter().enumerate() {
                if let Some(id) = group.units.get(idx).and_then(|row| row[0].as_str()) {
                    self.job.set(k, id)
                }
            }
        }
        if self.job.id == "prompt-library"
            && key == "genre"
            && val != "all"
            && let Ok(idx) = val.parse::<usize>()
        {
            let options = &catalog::form("prompt-library").fields[1].options;
            if let Some(recipe) = options.get(idx * 6) {
                self.job.set("recipe", recipe.value.clone())
            }
        }
        self.changed(cx)
    }
    fn snapshot(&self, cx: &App) -> Job {
        let mut j = self.job.clone();
        j.lang = self.lang;
        for (k, ctrl) in &self.controls {
            let value = match ctrl {
                Control::Line(x) => x.read(cx).value(),
                Control::Area(x) => x.read(cx).value(),
            };
            j.set(k, value.to_string())
        }
        j
    }
    fn reset(&mut self, w: &mut Window, cx: &mut Context<Self>) {
        if self.busy {
            return;
        }
        *self = Self::new(self.entry, self.lang, w, cx);
        cx.notify()
    }
    fn choose(&mut self, w: &mut Window, cx: &mut Context<Self>) {
        if self.busy {
            return;
        }
        let multiple = catalog::form(&self.entry.id).files > 1;
        let reply = cx.prompt_for_paths(PathPromptOptions {
            files: true,
            directories: false,
            multiple,
            prompt: Some(self.t("添加文件", "Add files").into()),
        });
        cx.spawn_in(w, async move |this, cx| {
            let Ok(res) = reply.await else { return };
            let _ = cx.update(|w, cx| {
                this.update(cx, |v, cx| match res {
                    Ok(Some(paths)) => v.import(paths, w, cx),
                    Err(e) => v.fail(e, cx),
                    _ => {}
                })
            });
        })
        .detach()
    }
    fn fail(&mut self, e: anyhow::Error, cx: &mut Context<Self>) {
        self.error = format!("{e:#}");
        self.message.clear();
        self.busy = false;
        cx.notify();
    }
    pub(super) fn import(&mut self, paths: Vec<PathBuf>, w: &mut Window, cx: &mut Context<Self>) {
        if paths.is_empty() || self.busy {
            return;
        }
        let files = catalog::form(&self.entry.id).files;
        if files == 0 {
            return;
        }
        let add = files > 1 && !self.sampled;
        if (files == 1 && paths.len() > 1) || (add && paths.len() + self.job.files.len() > 300) {
            self.fail(
                anyhow::anyhow!(self.t("请检查文件数量", "Check the number of files")),
                cx,
            );
            return;
        }
        let current = if add {
            self.job.files.iter().map(|f| f.bytes.len()).sum()
        } else {
            0
        };
        self.busy = true;
        self.message = self.t("正在读取…", "Reading files…").into();
        self.error.clear();
        cx.notify();
        let preview = self.show_source_image() && current == 0;
        let project = self.job.id == "game-anything";
        let lang = self.lang;
        cx.spawn_in(w, async move |this, cx| {
            let outcome = cx
                .background_executor()
                .spawn(async move {
                    let files = tools::read_files(
                        paths,
                        if project {
                            4_000_000
                        } else {
                            tools::MAX_INPUT.saturating_sub(current)
                        },
                    )?;
                    let restored = if project {
                        Some(tools::learning::reopen(&files[0], lang)?)
                    } else {
                        None
                    };
                    let thumb = if preview {
                        files.first().and_then(tools::thumbnail)
                    } else {
                        None
                    };
                    Ok::<_, anyhow::Error>((files, thumb, restored))
                })
                .await;
            let _ = cx.update(|w, cx| {
                this.update(cx, |v, cx| match outcome {
                    Ok((_, _, Some(j))) => {
                        v.controls = Self::controls(&j, w, cx);
                        v.job = j;
                        v.output = None;
                        v.sampled = false;
                        v.busy = false;
                        v.changed(cx);
                        v.process(false, w, cx);
                    }
                    Ok((files, thumb, None)) => {
                        if !add {
                            v.job.files.clear();
                            v.input_preview = None;
                        }
                        if let Some(bytes) = thumb {
                            v.input_preview = picture(&bytes)
                        }
                        v.job.files.extend(files);
                        v.sampled = false;
                        v.busy = false;
                        v.changed(cx);
                    }
                    Err(e) => v.fail(e, cx),
                })
            });
        })
        .detach()
    }
    fn show_source_image(&self) -> bool {
        self.entry.id.starts_with("image-")
            || matches!(
                self.entry.id.as_str(),
                "avatar" | "try-on" | "qr-read" | "frame-check"
            )
    }
    fn file_list_changed(&mut self, cx: &mut Context<Self>) {
        self.input_preview = None;
        self.changed(cx);
        self.sampled = false;
        if self.show_source_image()
            && let Some(file) = self.job.files.first().cloned()
        {
            cx.spawn(async move |this, cx| {
                let source = file.clone();
                let bytes = cx
                    .background_executor()
                    .spawn(async move { tools::thumbnail(&source) })
                    .await;
                let _ = this.update(cx, |v, cx| {
                    if v.job
                        .files
                        .first()
                        .is_some_and(|f| Arc::ptr_eq(&f.bytes, &file.bytes))
                    {
                        v.input_preview = bytes.as_deref().and_then(picture);
                        cx.notify()
                    }
                });
            })
            .detach()
        }
    }
    fn set_product(&mut self, p: Product, changed: bool, w: &mut Window, cx: &mut Context<Self>) {
        self.avatar = p
            .avatar
            .as_ref()
            .filter(|_| {
                matches!(
                    p.output.name.as_str(),
                    "avatar.glb" | "avatar.mp4" | "animation.gif"
                )
            })
            .map(|model| {
                cx.new(|cx| {
                    avatar::Viewer::new(
                        model.clone(),
                        p.preview.as_deref().map(Vec::as_slice),
                        self.lang,
                        cx,
                    )
                })
            });
        self.preview = if self.avatar.is_some() {
            None
        } else {
            p.preview.as_ref().and_then(|b| picture(b))
        };
        self.display = if p.text.is_empty() {
            None
        } else {
            let mut text = p.text.chars().take(50_000).collect::<String>();
            if text.len() < p.text.len() {
                text.push_str(self.t(
                    "\n… 预览已截短，复制或另存可获取完整结果。",
                    "\n… Preview shortened. Copy or save for the full output.",
                ))
            }
            Some(cx.new(|cx| TextareaState::new(w, cx).rows(10).default_value(text)))
        };
        self.dirty = changed;
        self.saved = None;
        self.output = Some(p);
        self.message.clear();
        self.error.clear();
        self.busy = false;
        cx.notify();
    }
    pub(super) fn process(&mut self, sample: bool, w: &mut Window, cx: &mut Context<Self>) {
        if self.busy {
            return;
        }
        let mut job = self.snapshot(cx);
        let needs_try_on = job.id == "try-on" && !job.files.is_empty();
        let needs_repo = job.id == "architecture"
            && job.files.is_empty()
            && job.flag("repo")
            && job
                .get("source")
                .trim()
                .to_lowercase()
                .contains("github.com/");
        let prompt = if !sample && (needs_try_on || needs_repo) {
            let (a, b) = if needs_try_on {
                (self.t("本次试衣需要上传图片","Upload images for this fitting?"),
                self.t("人物和服装图片将发送至 Hugging Face 上的 FASHN 试衣服务。请仅使用获授权的图片。内置搭配可离线预览。",
                    "Person and garment images will go to the FASHN service on Hugging Face. Use only images you have permission to share. Built-in outfits work offline."))
            } else {
                (
                    self.t("读取 GitHub 公开仓库", "Read a public repository?"),
                    self.t(
                        "仅向 GitHub 发送仓库名称，读取公开目录。本机文件不会发送。",
                        "Only the repository name goes to GitHub. Local files stay on your device.",
                    ),
                )
            };
            Some(w.prompt(
                PromptLevel::Warning,
                a,
                Some(b),
                &[
                    self.t("取消", "Cancel"),
                    self.t("同意本次请求", "Allow once"),
                ],
                cx,
            ))
        } else {
            None
        };
        self.busy = true;
        self.error.clear();
        self.saved = None;
        self.expanded.clear();
        self.message = self.t("正在处理…", "Processing…").into();
        cx.notify();
        let rev = self.revision;
        cx.spawn_in(w, async move |this, cx| {
            if let Some(answer) = prompt {
                if answer.await.ok() != Some(1) {
                    let _ = this.update(cx, |v, cx| {
                        v.busy = false;
                        v.message.clear();
                        cx.notify()
                    });
                    return;
                }
                job.confirmed = true;
            }
            let result = cx
                .background_executor()
                .spawn(async move {
                    let guarded = std::panic::catch_unwind(|| -> Result<_> {
                        let mut j = if sample {
                            Job::sample(&job.id, job.lang)?
                        } else {
                            job
                        };
                        let p = tools::run(&j)?;
                        j.confirmed = false;
                        let thumb = if sample
                            && j.files
                                .first()
                                .is_some_and(|f| ::image::guess_format(&f.bytes).is_ok())
                        {
                            j.files.first().and_then(tools::thumbnail)
                        } else {
                            None
                        };
                        Ok((j, p, thumb))
                    });
                    guarded.unwrap_or_else(|_| {
                        Err(anyhow::anyhow!(
                            "文件内容不受支持 / Unable to process this input"
                        ))
                    })
                })
                .await;
            let _ = cx.update(|w, cx| {
                this.update(cx, |v, cx| match result {
                    Ok((j, p, thumb)) => {
                        if sample && rev == v.revision {
                            v.controls = Self::controls(&j, w, cx);
                            v.job = j;
                            v.sampled = true;
                            v.input_preview = thumb.as_deref().and_then(picture);
                        }
                        v.set_product(p, rev != v.revision, w, cx)
                    }
                    Err(e) => v.fail(e, cx),
                })
            });
        })
        .detach()
    }
    pub(super) fn save(&mut self, w: &mut Window, cx: &mut Context<Self>) {
        if self.busy {
            return;
        }
        let Some(p) = self.output.as_ref() else {
            return;
        };
        let file = p.output.clone();
        let Some(dir) = state::downloads() else {
            self.fail(anyhow::anyhow!("Downloads folder unavailable"), cx);
            return;
        };
        let response = cx.prompt_for_new_path(&dir, Some(&file.name));
        cx.spawn_in(w, async move |this, cx| {
            let Ok(response) = response.await else { return };
            match response {
                Ok(Some(mut path)) => {
                    let ext = Path::new(&file.name).extension();
                    if let Some(ext) = ext
                        && path.extension() != Some(ext)
                    {
                        path.set_extension(ext);
                    }
                    let bytes = file.bytes.clone();
                    let result = cx
                        .background_executor()
                        .spawn(async move { state::save_copy(&path, &bytes) })
                        .await;
                    let _ = this.update(cx, |v, cx| match result {
                        Ok(actual) => {
                            if v.output
                                .as_ref()
                                .is_some_and(|p| Arc::ptr_eq(&p.output.bytes, &file.bytes))
                            {
                                v.saved = Some(actual);
                                v.message.clear();
                                v.error.clear();
                                cx.notify()
                            }
                        }
                        Err(e) => v.fail(e, cx),
                    });
                }
                Err(e) => {
                    let _ = this.update(cx, |v, cx| v.fail(e, cx));
                }
                _ => {}
            }
        })
        .detach();
    }
    fn copy(&mut self, cx: &mut Context<Self>) {
        if let Some(p) = &self.output
            && !p.text.is_empty()
        {
            cx.write_to_clipboard(ClipboardItem::new_string(p.text.clone()));
            self.message = self.t("已复制", "Copied").into();
            cx.notify();
        }
    }

    fn visible(&self, f: &Field) -> bool {
        let j = &self.job;
        match (j.id.as_str(), f.key.as_str()) {
            ("pdf-split", "step") => j.get("mode") == "every",
            ("pdf-split", "pages") => matches!(j.get("mode"), "pages" | "at"),
            ("videolingo", "sourceLanguage" | "targetLanguage" | "dubbing") => {
                j.get("operation") == "job"
            }
            ("videolingo", "original" | "translation" | "order" | "format") => {
                j.get("operation") == "merge"
            }
            ("game-anything", "gaPairs") => j.get("gaMode") == "match-pairs",
            ("image-resize", "percent") => j.get("mode") == "percent",
            ("image-resize", "width" | "height") => j.get("mode") == "fit",
            ("image-resize", "quality") => j.get("format") == "jpg",
            ("image-redact", "pixel") => j.get("cover") == "mosaic",
            ("random-id", "length") => j.get("kind") != "uuid",
            ("try-on", "person") => j.files.is_empty(),
            ("try-on", "look") => j.files.len() < 2,
            ("try-on", "kind") => !j.files.is_empty(),
            ("try-on", "compare") => j.files.is_empty(),
            ("mcp-config", "path") => {
                matches!(j.get("server"), "filesystem" | "workshop" | "custom")
            }
            ("skill-library", "skill") => j.get("scope") != "all",
            ("image-unwatermark" | "video-unwatermark", "side" | "strength") => {
                j.get("method") == "restore"
            }
            ("json-format", "indent") => matches!(j.get("mode"), "format" | "sort"),
            _ => true,
        }
    }
    fn choices(&self, f: &Field) -> Vec<(String, String)> {
        let l = self.lang;
        if self.job.id == "unit-convert" && (f.key == "from" || f.key == "to") {
            return tools::data::UNITS
                .get(self.job.get("kind"))
                .map(|u| {
                    u.units
                        .iter()
                        .map(|row| {
                            (
                                row[0].as_str().unwrap().to_string(),
                                row[l + 1].as_str().unwrap().to_string(),
                            )
                        })
                        .collect()
                })
                .unwrap_or_default();
        }
        let genre = self.job.get("genre").parse::<usize>().ok();
        f.options
            .iter()
            .enumerate()
            .filter(|(i, _)| f.key != "recipe" || genre.is_none_or(|g| g == i / 6))
            .map(|(_, a)| (a.value.clone(), a.label[l].clone()))
            .collect()
    }
    fn field(&self, f: &'static Field, c: Skin, cx: &Context<Self>) -> Div {
        let key = f.key.as_str();
        let value = self.job.get(key);
        let label = f.label[self.lang].clone();
        let header = typeface(13.5, c.sub)
            .font_weight(FontWeight::MEDIUM)
            .child(label);
        if f.kind == Kind::Switch {
            let checked = self.job.flag(key);
            return h_flex()
                .flex_shrink_0()
                .gap_3()
                .items_center()
                .child(header.flex_1())
                .child(
                    gpui_kit::component::switch::Switch::new(format!("switch-{key}"))
                        .checked(checked)
                        .on_change(cx.listener(move |v, on: &bool, _, cx| {
                            v.update_value(key, if *on { "true" } else { "false" }, cx)
                        })),
                );
        }
        let mut block = v_flex().w_full().flex_shrink_0().gap(px(7.)).child(header);
        if let Some(ctrl) = self.controls.get(key) {
            return match ctrl {
                Control::Area(input) => {
                    let rows = catalog::form(&self.job.id)
                        .fields
                        .iter()
                        .filter(|f| f.kind == Kind::Area)
                        .count();
                    let h = if rows == 1 { 185. } else { 120. };
                    block.child(Textarea::new(input).h(px(h)))
                }
                Control::Line(input) => block.child(
                    Input::new(input)
                        .h(px(34.))
                        .cleanable(f.kind != Kind::Secret),
                ),
            };
        }
        let choices = self.choices(f);
        if self.entry.id == "try-on" && matches!(key, "person" | "look") {
            return block.child(self.gallery(key, choices, c, cx));
        }
        let folded = choices.len() > 7
            || choices
                .iter()
                .map(|(_, label)| label.chars().count())
                .sum::<usize>()
                > 80;
        let expanded = self.expanded == key;
        if folded {
            let title = choices
                .iter()
                .find(|p| p.0 == value)
                .map_or_else(|| value.to_string(), |p| p.1.clone());
            block = block.child(
                h_flex()
                    .id(format!("picker-{key}"))
                    .cursor_pointer()
                    .items_center()
                    .gap_2()
                    .px_3()
                    .py_2()
                    .border_1()
                    .border_color(if expanded { c.brand } else { c.line })
                    .rounded(px(7.))
                    .hover(move |d| d.border_color(c.brand))
                    .child(typeface(14., c.ink).flex_1().truncate().child(title))
                    .child(icon(
                        if expanded {
                            "chevron-up"
                        } else {
                            "chevron-down"
                        },
                        15.,
                        c.sub,
                    ))
                    .on_click(cx.listener(move |v, _, _, cx| {
                        v.expanded = if expanded {
                            String::new()
                        } else {
                            key.to_string()
                        };
                        cx.notify()
                    })),
            );
            if !expanded {
                return block;
            }
        }
        let options = h_flex().flex_wrap().gap(px(6.)).w_full().children(
            choices.into_iter().enumerate().map(|(index, (id, label))| {
                let on = id == value;
                chip(format!("{key}-{index}"), label, on, c)
                    .on_click(cx.listener(move |v, _, _, cx| v.update_value(key, &id, cx)))
            }),
        );
        block.child(options)
    }
    fn gallery(
        &self,
        key: &'static str,
        items: Vec<(String, String)>,
        c: Skin,
        cx: &Context<Self>,
    ) -> Div {
        use std::sync::LazyLock;
        use tools::ai::fitting::{GARMENTS, PEOPLE};
        static ALBUM: LazyLock<Vec<Arc<Image>>> = LazyLock::new(|| {
            PEOPLE
                .iter()
                .chain(&GARMENTS)
                .map(|b| picture(b).unwrap())
                .collect()
        });
        let model = key == "person";
        let selected = self.job.get(key);
        let mut gallery = v_flex().w_full().gap(px(7.)).flex_shrink_0();
        for (row, group) in items.chunks(3).enumerate() {
            let mut line = h_flex().w_full().gap(px(7.)).flex_shrink_0();
            for (i, (id, label)) in group.iter().enumerate() {
                let number = 3 * row + i;
                let photo = ALBUM[number + if model { 0 } else { PEOPLE.len() }].clone();
                let selected = selected == id;
                let id = id.clone();
                line = line.child(
                    v_flex()
                        .id(format!("{key}-thumb-{number}"))
                        .flex_1()
                        .min_w_0()
                        .items_center()
                        .rounded(px(8.))
                        .bg(if selected { c.wash } else { c.rail })
                        .border_1()
                        .border_color(if selected { c.brand } else { c.line })
                        .overflow_hidden()
                        .gap_1()
                        .p(px(5.))
                        .cursor_pointer()
                        .hover(move |s| s.border_color(c.brand))
                        .child(
                            img(photo)
                                .w_full()
                                .h(px(if model { 99. } else { 73. }))
                                .object_fit(ObjectFit::Contain)
                                .rounded(px(6.)),
                        )
                        .child(
                            typeface(11.5, if selected { c.action } else { c.sub })
                                .w_full()
                                .text_center()
                                .truncate()
                                .child(label.clone()),
                        )
                        .on_click(cx.listener(move |v, _, _, cx| v.update_value(key, &id, cx))),
                );
            }
            gallery = gallery.child(line);
        }
        gallery
    }
    fn inputs(&self, c: Skin, cx: &Context<Self>) -> Div {
        let form = catalog::form(&self.entry.id);
        let mut fields = v_flex().w_full().gap(px(16.)).p(px(19.)).flex_shrink_0();
        if form.files > 0 && !(self.entry.id == "videolingo" && self.job.get("operation") == "job")
        {
            let caption = match self.job.id.as_str() {
                "try-on" => self.t(
                    "可选，先添加人物照片，再添加服装。内置搭配可离线使用。",
                    "Optional. Add a person, then a garment. Built-in outfits work offline.",
                ),
                "videolingo" => self.t(
                    "按原文、译文的顺序，或在下方粘贴文字。",
                    "Source first, translation second. Or paste below.",
                ),
                "game-anything" => self.t(
                    "可选，打开工坊导出的游戏 ZIP 继续编辑。",
                    "Optional. Reopen an exported game ZIP.",
                ),
                "architecture" => self.t(
                    "可选，选择项目文件、ZIP 包或填写下方描述。",
                    "Optional. Add project files or a ZIP, or describe it below.",
                ),
                "csv-diff" => self.t(
                    "先选原表，再选对比表。",
                    "Add the original table, then its revision.",
                ),
                "video-frame" | "video-gif" | "video-unwatermark" => {
                    self.t("H.264 编码的 MP4 文件", "MP4 with H.264 video")
                }
                "pdf-merge" => self.t(
                    "可调整顺序，合并后保留原文档。",
                    "Adjust the order below. Originals stay untouched.",
                ),
                _ if self.job.id.starts_with("pdf-") => {
                    self.t("选择或拖入 PDF", "Select or drop a PDF")
                }
                _ if form.fields.iter().any(|f| f.kind == Kind::Area) => self.t(
                    "也可以在下方粘贴文字。文件优先。",
                    "Or paste below. A file takes priority.",
                ),
                _ if form.files > 1 => self.t(
                    "可拖入多个文件，合计不超过 256 MB。",
                    "Drop multiple files, up to 256 MB total.",
                ),
                _ => self.t(
                    "或拖动文件至此处，最大 256 MB。",
                    "Or drop a file here, up to 256 MB.",
                ),
            };
            let title = if self.job.files.is_empty() || self.sampled {
                self.t("选择文件", "Choose files")
            } else if form.files > 1 {
                self.t("继续添加", "Add files")
            } else {
                self.t("替换文件", "Replace file")
            };
            fields = fields.child(
                v_flex()
                    .id("chooser")
                    .w_full()
                    .flex_shrink_0()
                    .cursor_pointer()
                    .items_center()
                    .gap_2()
                    .p_4()
                    .bg(c.rail)
                    .rounded(px(10.))
                    .border_1()
                    .border_color(c.line)
                    .hover(move |d| d.border_color(c.brand).bg(c.wash.opacity(0.36)))
                    .child(
                        h_flex()
                            .gap_2()
                            .child(icon("folder-open", 19., c.action))
                            .child(medium(14., c.action).child(title)),
                    )
                    .child(typeface(12., c.sub).text_center().child(caption))
                    .on_click(cx.listener(|v, _, w, cx| v.choose(w, cx))),
            );
            if !self.job.files.is_empty() {
                let count = self.job.files.len();
                let mut files = v_flex().gap(px(3.)).flex_shrink_0();
                for (i, f) in self.job.files.iter().enumerate() {
                    files = files.child(
                        h_flex()
                            .h(px(32.))
                            .gap(px(5.))
                            .items_center()
                            .child(typeface(12., c.weak).child((i + 1).to_string()))
                            .child(
                                typeface(13., c.ink)
                                    .flex_1()
                                    .min_w_0()
                                    .truncate()
                                    .child(f.name.clone()),
                            )
                            .child(typeface(11.5, c.weak).child(weight(f.bytes.len())))
                            .when(i > 0, |d| {
                                d.child(small_icon(("up", i), "arrow-up", c).on_click(cx.listener(
                                    move |v, _, _, cx| {
                                        if !v.busy && i < v.job.files.len() {
                                            v.job.files.swap(i - 1, i);
                                            v.file_list_changed(cx)
                                        }
                                    },
                                )))
                            })
                            .when(i + 1 < count, |d| {
                                d.child(small_icon(("down", i), "arrow-down", c).on_click(
                                    cx.listener(move |v, _, _, cx| {
                                        if !v.busy && i + 1 < v.job.files.len() {
                                            v.job.files.swap(i + 1, i);
                                            v.file_list_changed(cx)
                                        }
                                    }),
                                ))
                            })
                            .child(small_icon(("remove", i), "close", c).on_click(cx.listener(
                                move |v, _, _, cx| {
                                    if !v.busy && i < v.job.files.len() {
                                        v.job.files.remove(i);
                                        v.file_list_changed(cx)
                                    }
                                },
                            ))),
                    );
                }
                fields = fields.child(files);
            }
        }
        for field in &form.fields {
            if self.visible(field) {
                fields = fields.child(self.field(field, c, cx))
            }
        }
        fields
    }
    fn game_move(&mut self, index: Option<usize>, cx: &mut Context<Self>) {
        if let Some(game) = self.output.as_mut().and_then(|p| p.game.as_mut()) {
            match index {
                Some(100) => game.undo(),
                Some(n) => game.press(n),
                None => game.restart(),
            }
            cx.notify()
        }
    }
    fn game_board(&self, game: &tools::learning::Game, c: Skin, cx: &Context<Self>) -> Div {
        use tools::learning::Style;
        let mut header = h_flex().gap_2().items_center().child(
            medium(17., c.ink)
                .flex_1()
                .truncate()
                .child(game.title.clone()),
        );
        if game.mode == "star-route" {
            header = header.child(
                chip("step-back", self.t("撤销", "Undo"), false, c)
                    .on_click(cx.listener(|v, _, _, cx| v.game_move(Some(100), cx))),
            );
        }
        header = header.child(
            chip("replay", self.t("重来", "Restart"), false, c)
                .on_click(cx.listener(|v, _, _, cx| v.game_move(None, cx))),
        );
        let mut grid = v_flex()
            .p_3()
            .rounded_lg()
            .bg(c.rail)
            .gap_2()
            .child(header)
            .child(typeface(13., c.sub).child(game.goal()))
            .child(
                medium(
                    15.,
                    if game.won {
                        c.good
                    } else if game.left == 0 {
                        c.error
                    } else {
                        c.action
                    },
                )
                .child(game.status()),
            );
        let terms = game.mode == "match-pairs";
        let height = if game.mode == "binary-signal" {
            74.
        } else if terms {
            50.
        } else {
            39.
        };
        for (y, row) in game.tiles().chunks(game.cols()).enumerate() {
            let mut line = h_flex().w_full().gap(px(5.)).items_stretch();
            for (x, tile) in row.iter().enumerate() {
                let idx = y * game.cols() + x;
                let (bg, fg) = match tile.style {
                    Style::Active => (c.action, hex(0xffffff)),
                    Style::Start => (hex(0x326ac0), hex(0xffffff)),
                    Style::Done => (c.good.opacity(0.14), c.good),
                    Style::Goal => (c.wash, c.action),
                    Style::Blocked => (c.line, c.weak),
                    Style::Plain => (c.base, c.ink),
                };
                line = line.child(
                    div()
                        .id(("learn", idx))
                        .flex_1()
                        .min_w_0()
                        .flex()
                        .items_center()
                        .justify_center()
                        .bg(bg)
                        .rounded_md()
                        .cursor_pointer()
                        .border_1()
                        .border_color(c.line)
                        .hover(move |s| s.border_color(c.action))
                        .min_h(px(height))
                        .px_1()
                        .py(px(2.))
                        .child(
                            medium(if terms { 13. } else { 20. }, fg)
                                .text_center()
                                .child(tile.text.clone()),
                        )
                        .on_click(cx.listener(move |v, _, _, cx| v.game_move(Some(idx), cx))),
                );
            }
            grid = grid.child(line);
        }
        if !game.note.is_empty() {
            grid = grid.child(typeface(13., c.sub).child(game.note.clone()));
        }
        grid
    }
    fn results(&self, c: Skin, h: f32, cx: &Context<Self>) -> Div {
        let mut pane = v_flex().w_full().h_full().min_h_0().gap_3().p(px(19.));
        let has = self.output.is_some();
        let mut header = h_flex().gap_2().items_center().flex_shrink_0().child(
            medium(15., c.ink)
                .flex_1()
                .child(if !has && self.input_preview.is_some() {
                    self.t("原图", "Original")
                } else {
                    self.t("处理结果", "Result")
                }),
        );
        if let Some(result) = &self.output {
            if !result.text.is_empty() {
                header = header.child(
                    chip("copy", self.t("复制", "Copy"), false, c)
                        .on_click(cx.listener(|v, _, _, cx| v.copy(cx))),
                );
            }
            header = header.child(
                action("save", self.t("另存为…", "Save as…"), c)
                    .h(px(31.))
                    .on_click(cx.listener(|v, _, w, cx| v.save(w, cx))),
            );
        }
        pane = pane.child(header);
        let mut content = v_flex().flex_shrink_0().w_full().gap_3();
        if !self.error.is_empty() {
            content = content.child(
                typeface(13., c.error)
                    .p_3()
                    .bg(c.error.opacity(0.08))
                    .rounded_md()
                    .child(self.error.clone()),
            );
        }
        if !self.message.is_empty() {
            content = content.child(
                typeface(13., if self.busy { c.action } else { c.good })
                    .child(self.message.clone()),
            )
        }
        if self.dirty {
            content = content.child(typeface(13., c.action).child(self.t(
                "参数已变化。以下为上次的结果。",
                "Inputs changed. Showing the previous result.",
            )))
        }
        if let Some(path) = &self.saved {
            let path = path.clone();
            content = content.child(
                h_flex()
                    .id("reveal")
                    .cursor_pointer()
                    .gap_2()
                    .child(icon("folder-open", 16., c.good))
                    .child(typeface(13., c.good).flex_1().truncate().child(format!(
                        "{}  {}",
                        self.t("已保存，查看文件", "Saved · Show in folder"),
                        path.file_name().unwrap_or_default().to_string_lossy()
                    )))
                    .on_click(move |_, _, cx| cx.reveal_path(&path)),
            );
        }
        if let Some(p) = &self.output {
            content = content.child(
                h_flex()
                    .gap_2()
                    .child(icon("circle-check", 17., c.good))
                    .child(
                        typeface(14., c.ink)
                            .flex_1()
                            .min_w_0()
                            .truncate()
                            .child(p.output.name.clone()),
                    )
                    .child(typeface(12., c.sub).child(weight(p.output.bytes.len()))),
            );
            if !p.summary.is_empty() {
                content = content.child(typeface(14., c.sub).child(p.summary.clone()))
            }
        }
        if let Some(game) = self.output.as_ref().and_then(|p| p.game.as_ref()) {
            content = content.child(self.game_board(game, c, cx));
        }
        if let Some(viewer) = &self.avatar {
            content = content.child(viewer.clone());
        } else if let Some(preview) = if self.job.flag("original") && self.input_preview.is_some() {
            self.input_preview.as_ref()
        } else {
            self.preview.as_ref().or_else(|| {
                if !has || self.dirty {
                    self.input_preview.as_ref()
                } else {
                    None
                }
            })
        } {
            let height = if self.display.is_some() {
                (h * 0.32).clamp(145., 300.)
            } else {
                (h - 158.).clamp(180., 600.)
            };
            content = content.child(
                div()
                    .w_full()
                    .h(px(height))
                    .rounded_md()
                    .bg(c.rail)
                    .p_2()
                    .child(
                        img(preview.clone())
                            .size_full()
                            .object_fit(ObjectFit::Contain),
                    ),
            );
        }
        if let Some(display) = &self.display {
            let height = if self.preview.is_some() {
                h * 0.5
            } else {
                h - 154.
            };
            content = content.child(
                Textarea::new(display)
                    .readonly(true)
                    .h(px(height.clamp(150., 790.))),
            );
        }
        if self.entry.id == "try-on" && self.job.files.is_empty() && (!has || self.dirty) {
            use tools::ai::fitting::sample;
            let model = self.job.get("person").parse().unwrap_or_default();
            let garment = self.job.get("look").parse().unwrap_or_default();
            if let Some(image) = sample(model, garment).and_then(picture) {
                content = content
                    .child(
                        img(image)
                            .w_full()
                            .h(px((h - 140.).clamp(168., 630.)))
                            .object_fit(ObjectFit::Contain),
                    )
                    .child(typeface(12., c.sub).text_center().child(self.t(
                        "内置样片 · 选择服装可立即切换",
                        "Built-in sample · Pick another outfit for an instant preview",
                    )));
            }
        } else if !has && self.input_preview.is_none() && self.error.is_empty() && !self.busy {
            content = content.child(
                v_flex()
                    .items_center()
                    .gap_3()
                    .mt(px((h * 0.2).max(32.)))
                    .child(cat_icon(self.entry, 56., c))
                    .child(
                        medium(16., c.ink)
                            .text_center()
                            .child(self.entry.name(self.lang).to_string()),
                    )
                    .child(
                        typeface(13., c.sub)
                            .text_center()
                            .max_w(px(320.))
                            .child(self.entry.summary[self.lang].clone()),
                    )
                    .child(
                        chip("try", self.t("试用示例", "Try an example"), false, c)
                            .mt_1()
                            .on_click(cx.listener(|v, _, w, cx| v.process(true, w, cx))),
                    ),
            );
        }
        pane.child(
            div()
                .min_h_0()
                .flex_1()
                .child(content)
                .overflow_y_scrollbar()
                .id(format!("res-{}", self.entry.id)),
        )
    }
}
impl Render for Editor {
    fn render(&mut self, w: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let c = Skin::new(cx);
        let form = catalog::form(&self.entry.id);
        let l = self.lang;
        let h = f32::from(w.viewport_size().height) - 206.;
        let caption = if self.busy {
            self.t("处理中…", "Working…").to_string()
        } else {
            form.action[l].clone()
        };
        v_flex()
            .id("editor")
            .size_full()
            .p(px(18.))
            .gap(px(14.))
            .drag_over::<ExternalPaths>(move |s, _, _, _| s.bg(c.wash))
            .on_drop(cx.listener(|v, paths: &ExternalPaths, w, cx| {
                v.import(paths.paths().to_vec(), w, cx)
            }))
            .child(
                h_flex()
                    .flex_shrink_0()
                    .gap(px(12.))
                    .child(cat_icon(self.entry, 38., c))
                    .child(
                        v_flex()
                            .flex_1()
                            .min_w_0()
                            .child(
                                medium(18., c.ink)
                                    .truncate()
                                    .child(self.entry.name(l).to_string()),
                            )
                            .child(
                                typeface(12.5, c.sub)
                                    .truncate()
                                    .child(self.entry.summary[l].clone()),
                            ),
                    )
                    .child(
                        chip("example", self.t("载入示例", "Example"), false, c)
                            .on_click(cx.listener(|v, _, w, cx| v.process(true, w, cx))),
                    )
                    .child(
                        chip("clear", self.t("重置", "Reset"), false, c)
                            .on_click(cx.listener(|v, _, w, cx| v.reset(w, cx))),
                    ),
            )
            .child(
                h_flex()
                    .w_full()
                    .min_h_0()
                    .flex_1()
                    .gap(px(14.))
                    .items_stretch()
                    .child(
                        v_flex()
                            .w(relative(0.47))
                            .min_w_0()
                            .h_full()
                            .border_1()
                            .border_color(c.line)
                            .rounded(px(11.))
                            .overflow_hidden()
                            .child(
                                div()
                                    .flex_1()
                                    .min_h_0()
                                    .child(self.inputs(c, cx))
                                    .overflow_y_scrollbar()
                                    .id(format!("input-{}", self.entry.id)),
                            )
                            .child(
                                h_flex()
                                    .flex_shrink_0()
                                    .px(px(18.))
                                    .py(px(13.))
                                    .border_t_1()
                                    .border_color(c.line)
                                    .child(
                                        action("process", caption, c)
                                            .w_full()
                                            .when(self.busy, |d| d.opacity(0.55))
                                            .on_click(
                                                cx.listener(|v, _, w, cx| v.process(false, w, cx)),
                                            ),
                                    ),
                            ),
                    )
                    .child(
                        div()
                            .min_w_0()
                            .flex_1()
                            .h_full()
                            .border_1()
                            .border_color(c.line)
                            .rounded(px(11.))
                            .overflow_hidden()
                            .child(self.results(c, h, cx)),
                    ),
            )
    }
}
