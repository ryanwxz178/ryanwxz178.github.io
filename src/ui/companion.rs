//! Launch only the signed or package-managed editor beside this executable.
use super::*;
use anyhow::{Context as _, ensure};
use std::process::{Command, Stdio};

pub(super) fn notices() -> Option<PathBuf> {
    let here = std::env::current_exe().ok()?.parent()?.to_path_buf();
    [
        here.join("../Resources/native-licenses.txt"),
        here.join("native-licenses.txt"),
        here.join("../lib/little-workshop/native-licenses.txt"),
        here.join("../../out/native-licenses.txt"),
    ]
    .into_iter()
    .find(|p| p.is_file())
}
pub(super) fn location() -> Result<PathBuf> {
    let exe = std::env::current_exe()?;
    let home = exe.parent().context("Installation path unavailable")?;
    #[cfg(target_os = "macos")]
    let p = home.join("../Helpers/PhotoCraft.app");
    #[cfg(target_os = "windows")]
    let p = home.join("PhotoCraft/photocraft.exe");
    #[cfg(target_os = "linux")]
    let p = home.join("../lib/little-workshop/photocraft/bin/photocraft");
    #[cfg(all(debug_assertions, target_os = "macos"))]
    let p = if p.exists() {
        p
    } else {
        home.join("../../out/mac-test/PhotoCraft.app")
    };
    let p=p.canonicalize().context("未找到随附的 PhotoCraft，请重新安装完整应用 / Reinstall the full package to restore PhotoCraft")?;
    #[cfg(target_os = "macos")]
    ensure!(
        p.join("Contents/MacOS/PhotoCraft").is_file(),
        "PhotoCraft is incomplete"
    );
    #[cfg(not(target_os = "macos"))]
    ensure!(p.is_file(), "PhotoCraft is incomplete");
    Ok(p)
}
fn launch(file: Option<PathBuf>) -> Result<()> {
    let program = location()?;
    #[cfg(target_os = "macos")]
    let mut command = {
        let mut c = Command::new("/usr/bin/open");
        c.arg("-a").arg(program);
        c
    };
    #[cfg(not(target_os = "macos"))]
    let mut command = Command::new(&program);
    if let Some(p) = file {
        ensure!(
            p.is_file() && p.is_absolute(),
            "请选择本机图片文件 / Choose an image file"
        );
        command.arg(p);
    }
    command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(target_os = "macos")]
    ensure!(
        command.status()?.success(),
        "无法启动 PhotoCraft / Could not open PhotoCraft"
    );
    #[cfg(not(target_os = "macos"))]
    {
        let mut child = command.spawn()?;
        std::thread::spawn(move || {
            let _ = child.wait();
        });
    }
    Ok(())
}
pub(super) struct Photo {
    pub lang: usize,
    art: Arc<RenderImage>,
    status: String,
    failed: bool,
    busy: bool,
}
impl Photo {
    pub fn new(lang: usize, _: &mut Context<Self>) -> Self {
        static PHOTO_ART: std::sync::LazyLock<Arc<RenderImage>> = std::sync::LazyLock::new(|| {
            let svg = include_bytes!("../../assets/photo-layers.svg");
            let tree = resvg::usvg::Tree::from_data(svg, &resvg::usvg::Options::default())
                .expect("bundled PhotoCraft illustration");
            let (width, height) = (960, 576);
            let mut layer = tiny_skia::Pixmap::new(width, height).unwrap();
            let scale = width as f32 / tree.size().width();
            resvg::render(
                &tree,
                tiny_skia::Transform::from_scale(scale, scale),
                &mut layer.as_mut(),
            );
            render_image(::image::RgbaImage::from_fn(width, height, |x, y| {
                let p = layer.pixel(x, y).unwrap().demultiply();
                ::image::Rgba([p.red(), p.green(), p.blue(), p.alpha()])
            }))
        });
        Self {
            lang,
            art: PHOTO_ART.clone(),
            status: String::new(),
            failed: false,
            busy: false,
        }
    }
    fn open(&mut self, file: Option<PathBuf>, cx: &mut Context<Self>) {
        if self.busy {
            return;
        }
        self.busy = true;
        self.failed = false;
        self.status = tr(self.lang, "正在启动…", "Launching…").into();
        cx.notify();
        cx.spawn(async move |this, cx| {
            let res = cx
                .background_executor()
                .spawn(async move { launch(file) })
                .await;
            let _ = this.update(cx, |v, cx| {
                v.busy = false;
                v.failed = res.is_err();
                v.status = match res {
                    Ok(()) => tr(
                        v.lang,
                        "已在独立窗口打开 PhotoCraft。",
                        "Opened PhotoCraft in a separate window.",
                    )
                    .to_string(),
                    Err(e) => format!("{e:#}"),
                };
                cx.notify();
            });
        })
        .detach()
    }
    fn choose(&mut self, cx: &mut Context<Self>) {
        let reply = cx.prompt_for_paths(PathPromptOptions {
            files: true,
            directories: false,
            multiple: false,
            prompt: Some(tr(self.lang, "在 PhotoCraft 中打开", "Open with PhotoCraft").into()),
        });
        cx.spawn(async move |this, cx| {
            if let Ok(res) = reply.await {
                let _ = this.update(cx, |v, cx| match res {
                    Ok(Some(mut paths)) if !paths.is_empty() => v.open(paths.pop(), cx),
                    Err(e) => {
                        v.failed = true;
                        v.status = e.to_string();
                        cx.notify()
                    }
                    _ => {}
                });
            }
        })
        .detach();
    }
}
impl Render for Photo {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let c = Skin::new(cx);
        let l = self.lang;
        let h = (f32::from(window.viewport_size().height) - 460.).clamp(124., 292.);
        div()
            .size_full()
            .child(
                v_flex()
                    .id("open-photo")
                    .items_center()
                    .justify_center()
                    .min_h_full()
                    .gap_3()
                    .p_6()
                    .on_drop(cx.listener(|this, paths: &ExternalPaths, _, cx| {
                        if let Some(p) = paths.0.first() {
                            this.open(Some(p.clone()), cx)
                        }
                    }))
                    .child(
                        img(self.art.clone())
                            .w(px(h * 1.66))
                            .h(px(h))
                            .object_fit(ObjectFit::Contain),
                    )
                    .child(medium(28., c.ink).child("PhotoCraft"))
                    .child(typeface(15., c.sub).max_w(px(520.)).text_center().child(tr(
                        l,
                        "用画笔、图层和蒙版编辑照片，打开或保存 PSD 文件。",
                        "Edit photos with brushes, layers and masks. Open and save PSD files.",
                    )))
                    .child(
                        h_flex()
                            .gap_3()
                            .py_3()
                            .child(
                                action("editor", tr(l, "打开编辑器", "Open editor"), c)
                                    .on_click(cx.listener(|this, _, _, cx| this.open(None, cx))),
                            )
                            .child(
                                chip(
                                    "open-picture",
                                    tr(l, "选择图片…", "Choose image…"),
                                    false,
                                    c,
                                )
                                .h(px(36.))
                                .on_click(cx.listener(|this, _, _, cx| this.choose(cx))),
                            ),
                    )
                    .child(
                        typeface(13., if self.failed { c.error } else { c.sub })
                            .max_w(px(560.))
                            .child(if self.status.is_empty() {
                                tr(
                                    l,
                                    "也可以把文件拖到这里。编辑器会在独立窗口打开。",
                                    "Or drop a file here. The editor opens in a separate window.",
                                )
                                .to_string()
                            } else {
                                self.status.clone()
                            }),
                    )
                    .child(typeface(12., c.weak).mt_4().child(tr(
                        l,
                        "随附本机版本 0.24.6   ·   由 ArtCraft 团队及贡献者开发",
                        "Bundled native v0.24.6   ·   ArtCraft Team and contributors",
                    ))),
            )
            .overflow_y_scrollbar()
    }
}
