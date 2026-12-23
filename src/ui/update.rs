use super::*;
use little_workshop::update as updater;
use little_workshop::update::Release;

#[derive(Default)]
pub(super) enum UpdateState {
    #[default]
    Idle,
    Checking,
    Current,
    Available(Release),
    Failed(String),
}

impl Workshop {
    pub(super) fn check_for_update(&mut self, manual: bool, cx: &mut Context<Self>) {
        if matches!(self.update, UpdateState::Checking) {
            return;
        }
        self.update = UpdateState::Checking;
        cx.notify();
        cx.spawn(async move |this, cx| {
            let result = cx
                .background_executor()
                .spawn(async move { updater::check(env!("CARGO_PKG_VERSION")) })
                .await;
            let _ = this.update(cx, |this, cx| {
                this.update = match result {
                    Ok(Some(release)) => UpdateState::Available(release),
                    Ok(None) => UpdateState::Current,
                    Err(reason) if manual => UpdateState::Failed(reason),
                    Err(_) => UpdateState::Idle,
                };
                cx.notify();
            });
        })
        .detach();
    }

    pub(super) fn download_available_update(&mut self, cx: &mut Context<Self>) {
        if let UpdateState::Available(release) = &self.update {
            let url = release
                .download_url()
                .unwrap_or(&release.release_url)
                .to_owned();
            self.update_link(url, cx);
        }
    }

    fn update_link(&mut self, url: String, cx: &mut Context<Self>) {
        if let Err(error) = open::that(&url) {
            self.notice = format!(
                "{}: {error}",
                self.t("无法打开下载页面", "Could not open the download page")
            );
            cx.notify();
        }
    }

    pub(super) fn update_banner(&self, c: Skin, cx: &Context<Self>) -> Option<AnyElement> {
        let UpdateState::Available(release) = &self.update else {
            return None;
        };
        let en = self.lang() == 1;
        Some(
            h_flex()
                .id("update-banner")
                .mx(px(22.))
                .mt(px(10.))
                .px(px(13.))
                .py(px(10.))
                .gap_3()
                .items_center()
                .rounded(px(9.))
                .border_1()
                .border_color(c.brand.opacity(0.4))
                .bg(c.wash)
                .child(
                    v_flex()
                        .flex_1()
                        .min_w_0()
                        .gap_1()
                        .child(
                            medium(13.5, c.ink).child(format!(
                                "{} v{}",
                                self.t("发现新版本", "Update available"),
                                release.version
                            )),
                        )
                        .child(typeface(12.5, c.sub).child(release.note(en).to_owned())),
                )
                .child(
                    chip(
                        "update-download",
                        self.t("下载新版本", "Download update"),
                        true,
                        c,
                    )
                    .on_click(cx.listener(|this, _, _, cx| this.download_available_update(cx))),
                )
                .child(
                    chip("update-notes", self.t("更新说明", "Release notes"), false, c).on_click(
                        cx.listener(|this, _, _, cx| {
                            if let UpdateState::Available(release) = &this.update {
                                let url = release.release_url.clone();
                                this.update_link(url, cx);
                            }
                        }),
                    ),
                )
                .into_any_element(),
        )
    }

    pub(super) fn update_detail(&self) -> String {
        match &self.update {
            UpdateState::Idle => self
                .t(
                    "启动时自动检查新版本，也可以立即检查。",
                    "Checks for a new version at launch, or check now.",
                )
                .into(),
            UpdateState::Checking => self.t("正在检查更新…", "Checking for updates…").into(),
            UpdateState::Current => format!(
                "{} v{}",
                self.t("已是最新版本", "Up to date"),
                env!("CARGO_PKG_VERSION")
            ),
            UpdateState::Available(release) => format!(
                "{} v{} · {}",
                self.t("发现新版本", "Update available"),
                release.version,
                release.note(self.lang() == 1)
            ),
            UpdateState::Failed(reason) => {
                format!("{}: {reason}", self.t("检查更新失败", "Update check failed"))
            }
        }
    }
}
