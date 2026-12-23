//! An opt-in, offline exercise of the real window and native editing controls.
//! Only uses bundled fixtures and a separate preferences path.
use super::*;
use anyhow::{Context as _, ensure};
use std::time::Duration;
impl Workshop {
    pub(super) fn check(report: PathBuf, w: &mut Window, cx: &mut Context<Self>) {
        cx.spawn_in(w, async move |this, cx| {
            let mut step = 0;
            let mut last_draw = None;
            #[cfg(feature = "visual-tests")]
            let mut before_assets = None;
            for _ in 0..800 {
                cx.background_executor()
                    .timer(Duration::from_millis(115))
                    .await;
                let result = cx.update(|w, cx| {
                    // An occluded or virtual display can skip frame callbacks. Do a
                    // GPUI layout and paint pass before inspecting the new tab.
                    #[cfg(feature = "visual-tests")]
                    if before_assets != Some(step) {
                        // Let asynchronous image decoding finish before sampling.
                        w.draw(cx).clear(cx);
                        before_assets = Some(step);
                        return Ok(Ok(false));
                    }
                    if last_draw != Some(step) {
                        w.draw(cx).clear(cx);
                        #[cfg(feature = "visual-tests")]
                        if matches!(
                            step,
                            0 | 1 | 3 | 7 | 15 | 17 | 19 | 20 | 21 | 22 | 23 | 24 | 25 | 26
                        ) {
                            capture(w, &report, step);
                        }
                        let mouse = this
                            .update(cx, |v, cx| {
                                if let Some(n) = v.current
                                    && let Workspace::Arcade(play) = &v.tabs[n].body
                                {
                                    return play.update(cx, |g, _| g.test_position());
                                }
                                None
                            })
                            .ok()
                            .flatten();
                        if let Some(position) = mouse {
                            let button = MouseButton::Left;
                            w.dispatch_event(
                                PlatformInput::MouseDown(MouseDownEvent {
                                    button,
                                    position,
                                    modifiers: Default::default(),
                                    click_count: 1,
                                    first_mouse: false,
                                }),
                                cx,
                            );
                            w.dispatch_event(
                                PlatformInput::MouseUp(MouseUpEvent {
                                    button,
                                    position,
                                    modifiers: Default::default(),
                                    click_count: 1,
                                }),
                                cx,
                            );
                        }
                        last_draw = Some(step);
                    }
                    this.update(cx, |v, cx| v.check_step(&mut step, &report, w, cx))
                });
                match result.and_then(|r| r).and_then(|r| r) {
                    Ok(false) => {}
                    Ok(true) => {
                        // Exercise the standalone dialogs with no job or network access.
                        for (idx, (request, lang, keys, expected)) in [
                            (consent::Request::Repository, 0, &["escape"][..], false),
                            (consent::Request::Fitting, 1, &["enter"][..], false),
                            (
                                consent::Request::Fitting,
                                0,
                                &["right", "escape"][..],
                                false,
                            ),
                            (consent::Request::Repository, 1, &["tab", "enter"][..], true),
                            (consent::Request::Repository, 0, &["click"][..], false),
                            (consent::Request::Repository, 0, &["click"][..], true),
                        ]
                        .into_iter()
                        .enumerate()
                        {
                            let reply = cx
                                .update(|w, cx| request.show(lang, w, cx))
                                .expect("Open prompt");
                            cx.background_executor()
                                .timer(Duration::from_millis(60))
                                .await;
                            for key in keys {
                                cx.update(|w, cx| {
                                    w.draw(cx).clear(cx);
                                    #[cfg(feature = "visual-tests")]
                                    if *key == keys[0] && idx < 4 {
                                        capture(w, &report, 27 + idx);
                                    }
                                    if *key == "click" {
                                        // Both controls have a fixed height in logical pixels.
                                        let size = w.viewport_size();
                                        let position = point(
                                            size.width / 2. + px(if expected { 144. } else { 42. }),
                                            size.height / 2. + px(46.),
                                        );
                                        let button = MouseButton::Left;
                                        w.dispatch_event(
                                            PlatformInput::MouseDown(MouseDownEvent {
                                                button,
                                                position,
                                                modifiers: Default::default(),
                                                click_count: 1,
                                                first_mouse: false,
                                            }),
                                            cx,
                                        );
                                        w.dispatch_event(
                                            PlatformInput::MouseUp(MouseUpEvent {
                                                button,
                                                position,
                                                modifiers: Default::default(),
                                                click_count: 1,
                                            }),
                                            cx,
                                        );
                                        return;
                                    }
                                    w.dispatch_event(
                                        PlatformInput::KeyDown(KeyDownEvent {
                                            keystroke: Keystroke::parse(key).expect("test key"),
                                            is_held: false,
                                            prefer_character_input: false,
                                        }),
                                        cx,
                                    );
                                })
                                .expect("Send prompt key");
                            }
                            if cx.update(|w, _| w.has_active_prompt()).unwrap_or(true)
                                || reply.await != expected
                            {
                                eprintln!("Prompt {idx} did not handle {keys:?} correctly");
                                std::process::exit(7);
                            }
                        }
                        let _ = cx.update(|_, cx| cx.quit());
                        return;
                    }
                    Err(e) => {
                        eprintln!("UI self-test step {step}: {e:#}");
                        std::process::exit(5)
                    }
                }
            }
            eprintln!("UI self-test timed out in step {step}");
            std::process::exit(6)
        })
        .detach()
    }
    fn check_step(
        &mut self,
        step: &mut usize,
        report: &Path,
        w: &mut Window,
        cx: &mut Context<Self>,
    ) -> Result<bool> {
        let cases = [
            "json-format",
            "image-resize",
            "pdf-merge",
            "qr-read",
            "subtitle-shift",
            "csv-diff",
            "architecture",
            "game-anything",
            "avatar",
        ];
        let games = ["gomoku", "corsair"];
        let start = 2 * cases.len() + 4;
        if *step == 0 {
            ensure!(f32::from(w.viewport_size().width) > 500.);
            self.favorite("image-resize", cx);
            self.search
                .update(cx, |input, cx| input.set_value("json", w, cx));
            self.query = self.search.read(cx).value().to_string();
            ensure!(
                catalog::search(&self.query, 0)
                    .iter()
                    .any(|e| e.id == "json-format")
            );
        } else if *step <= 2 * cases.len() {
            let id = cases[(*step - 1) / 2];
            if *step % 2 == 1 {
                self.open(catalog::find(id).unwrap(), w, cx);
                self.current_editor()
                    .context("Missing editor")?
                    .update(cx, |v, cx| v.process(true, w, cx));
            } else {
                let work = self.current_editor().context("Missing result pane")?;
                let editor = work.read(cx);
                if editor.busy {
                    return Ok(false);
                }
                ensure!(editor.error.is_empty(), "{id}: {}", editor.error);
                let p = editor.output.as_ref().context("No output")?;
                ensure!(!p.output.bytes.is_empty());
                if id == "json-format" {
                    ensure!(serde_json::from_str::<serde_json::Value>(&p.text)?["b"] == 1);
                    let path =
                        state::save_copy(&report.with_extension("sample.json"), &p.output.bytes)?;
                    ensure!(std::fs::read_to_string(&path)? == p.text);
                    std::fs::remove_file(path)?;
                }
            }
        } else if *step == 2 * cases.len() + 1 {
            self.toggle_language(w, cx);
            self.go(View::Favorites, w, cx);
            ensure!(self.starred("image-resize"));
            ensure!(
                Preferences::read(self.path.as_ref().unwrap())
                    == Some(Preferences {
                        language: self.prefs.language,
                        favorites: self.prefs.favorites.clone(),
                        recent: self.prefs.recent.clone(),
                        compact: self.prefs.compact,
                        muted: self.prefs.muted,
                        track_recent: self.prefs.track_recent,
                        view: self.prefs.view.clone()
                    })
            );
        } else if *step == 2 * cases.len() + 2 {
            self.open(catalog::find("photocraft").unwrap(), w, cx);
        } else if *step == 2 * cases.len() + 3 {
            self.go(View::Arcade(0), w, cx);
        } else if *step < start + games.len() * 2 {
            let id = games[(*step - start) / 2];
            if (*step - start) % 2 == 0 {
                self.open(catalog::find(id).unwrap(), w, cx);
            } else {
                let tab = &self.tabs[self.current.context("Game did not open")?];
                ensure!(tab.entry.id == id, "Game tab mismatch");
                let Workspace::Arcade(entity) = &tab.body else {
                    anyhow::bail!("Missing game view")
                };
                entity.update(cx, |play, cx| play.exercise(cx))?;
            }
        } else {
            let size = w.viewport_size();
            let data = serde_json::json!({"version":env!("CARGO_PKG_VERSION"),"engine":"gpui-kit",
                "viewport":[f32::from(size.width),f32::from(size.height)],"exercises":cases,"games":games,
                "tabs":self.tabs.len(),"catalog":CATALOG.entries.len(),
                "companion":companion::location().is_ok(),"notices":companion::notices().is_some()});
            let mut out = std::fs::File::create_new(report)?;
            serde_json::to_writer_pretty(&mut out, &data)?;
            out.sync_all()?;
            return Ok(true);
        }
        *step += 1;
        cx.notify();
        Ok(false)
    }
}

#[cfg(feature = "visual-tests")]
fn capture(w: &mut Window, report: &Path, step: usize) {
    // Test-only render of the Workshop's own GPUI scene.
    // All input is deterministic and comes from bundled samples.
    let frame = w.render_to_image().expect("GPUI capture");
    let dest = report.with_extension(format!("{step:02}.png"));
    let mut out = std::io::BufWriter::new(std::fs::File::create_new(dest).unwrap());
    use ::image::ImageEncoder;
    ::image::codecs::png::PngEncoder::new(&mut out)
        .write_image(
            frame.as_raw(),
            frame.width(),
            frame.height(),
            ::image::ExtendedColorType::Rgba8,
        )
        .unwrap();
}
