//! An opt-in, offline exercise of the real window and native editing controls.
//! Only uses bundled fixtures and a separate preferences path.
use super::*;
use anyhow::{Context as _, ensure};
use std::time::Duration;
impl Workshop {
    pub(super) fn check(report: PathBuf, w: &mut Window, cx: &mut Context<Self>) {
        cx.spawn_in(w, async move |this, cx| {
            let mut step = 0;
            for _ in 0..800 {
                cx.background_executor()
                    .timer(Duration::from_millis(115))
                    .await;
                let result = cx.update(|w, cx| {
                    this.update(cx, |v, cx| v.check_step(&mut step, &report, w, cx))
                });
                match result.and_then(|r| r).and_then(|r| r) {
                    Ok(false) => {}
                    Ok(true) => {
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
                        track_recent: self.prefs.track_recent,
                        view: self.prefs.view.clone()
                    })
            );
        } else if *step == 2 * cases.len() + 2 {
            self.open(catalog::find("photocraft").unwrap(), w, cx);
        } else if *step == 2 * cases.len() + 3 {
            self.go(View::Arcade(0), w, cx);
        } else {
            let size = w.viewport_size();
            let data = serde_json::json!({"version":env!("CARGO_PKG_VERSION"),"engine":"gpui-kit",
                "viewport":[f32::from(size.width),f32::from(size.height)],"exercises":cases,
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
