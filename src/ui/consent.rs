//! The two outbound operations use a single-use, keyboard-accessible GPUI prompt.
//! Text wraps inside the panel even on platforms with no system prompt renderer.
use super::*;

#[derive(Clone, Copy)]
pub(super) enum Request {
    Fitting,
    Repository,
}

impl Request {
    pub(super) fn show(
        self,
        lang: usize,
        window: &mut Window,
        cx: &mut App,
    ) -> impl Future<Output = bool> + use<> {
        let (title, detail) = match self {
            Self::Fitting => (
                tr(
                    lang,
                    "本次试衣需要上传图片",
                    "Upload images for this fitting?",
                ),
                tr(
                    lang,
                    "人物和服装图片将发送至 Hugging Face 上的 FASHN 试衣服务。请仅使用获授权的图片。内置搭配可离线预览。",
                    "The selected photos of the person and garment will go to the FASHN service on Hugging Face. Use only images you have permission to share. Built-in outfits work offline.",
                ),
            ),
            Self::Repository => (
                tr(lang, "读取 GitHub 公开仓库", "Read a public repository?"),
                tr(
                    lang,
                    "仅向 GitHub 发送仓库名称，读取公开目录。本机文件不会发送。",
                    "Only the repository name goes to GitHub to read the public file tree. Local files stay on this device.",
                ),
            ),
        };
        let reply = window.prompt(
            PromptLevel::Warning,
            title,
            Some(detail),
            &[
                PromptButton::cancel(tr(lang, "取消", "Cancel")),
                PromptButton::ok(tr(lang, "同意本次请求", "Allow once")),
            ],
            cx,
        );
        async move { reply.await.ok() == Some(1) }
    }
}

actions!(little_workshop, [MoveConsentFocus]);
pub(super) fn init(cx: &mut App) {
    cx.bind_keys([
        KeyBinding::new("tab", MoveConsentFocus, Some("WorkshopConsent")),
        KeyBinding::new("shift-tab", MoveConsentFocus, Some("WorkshopConsent")),
    ]);
    cx.set_prompt_builder(|level, title, detail, actions, handle, window, cx| {
        let [PromptButton::Cancel(no), PromptButton::Ok(yes)] = actions else {
            return fallback_prompt_renderer(level, title, detail, actions, handle, window, cx);
        };
        let prompt = cx.new(|cx| Consent {
            focus: cx.focus_handle(),
            title: title.to_owned(),
            detail: detail.unwrap_or_default().to_owned(),
            no: no.clone(),
            yes: yes.clone(),
            on_allow: false,
        });
        handle.with_view(prompt, window, cx)
    });
}

struct Consent {
    focus: FocusHandle,
    title: String,
    detail: String,
    no: SharedString,
    yes: SharedString,
    on_allow: bool,
}

impl Focusable for Consent {
    fn focus_handle(&self, _: &App) -> FocusHandle {
        self.focus.clone()
    }
}
impl EventEmitter<PromptResponse> for Consent {}

impl Consent {
    fn key(&mut self, event: &KeyDownEvent, _: &mut Window, cx: &mut Context<Self>) {
        cx.stop_propagation();
        if event.is_held {
            return;
        }
        let key = &event.keystroke;
        match key.key.as_str() {
            "escape" => cx.emit(PromptResponse(0)),
            "tab" | "left" | "right" => {
                self.on_allow = !self.on_allow;
                cx.notify();
            }
            "enter" | "space" if !key.modifiers.modified() => {
                cx.emit(PromptResponse(usize::from(self.on_allow)))
            }
            _ => {}
        }
    }
}

impl Render for Consent {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let c = Skin::new(cx);
        let ring = |on: bool| {
            div()
                .p(px(2.))
                .rounded(px(11.))
                .border_2()
                .border_color(if on { c.brand.opacity(0.65) } else { c.base })
        };
        h_flex()
            .size_full()
            .occlude()
            .justify_center()
            .items_center()
            .cursor_default()
            .bg(rgba(0x10141c70))
            .track_focus(&self.focus)
            .key_context("WorkshopConsent")
            .on_action(cx.listener(|this, _: &MoveConsentFocus, _, cx| {
                this.on_allow = !this.on_allow;
                cx.stop_propagation();
                cx.notify();
            }))
            .on_key_down(cx.listener(Self::key))
            .on_mouse_down(MouseButton::Left, |_, window, cx| {
                window.prevent_default();
                cx.stop_propagation()
            })
            .child(
                v_flex()
                    .w(px(456.))
                    .flex_shrink_0()
                    .p(px(24.))
                    .gap(px(14.))
                    .bg(c.base)
                    .shadow_lg()
                    .border_1()
                    .border_color(c.line)
                    .rounded(px(16.))
                    .child(
                        h_flex()
                            .gap_3()
                            .items_center()
                            .child(icon("globe", 21., c.action))
                            .child(medium(18., c.ink).child(self.title.clone())),
                    )
                    .child(
                        typeface(14., c.sub)
                            .w_full()
                            .line_height(px(23.))
                            .child(self.detail.clone()),
                    )
                    .child(
                        h_flex()
                            .mt_1()
                            .gap_2()
                            .items_center()
                            .justify_end()
                            .child(
                                ring(!self.on_allow).child(
                                    chip("cancel", self.no.clone(), false, c)
                                        .h(px(36.))
                                        .px_4()
                                        .on_click(
                                            cx.listener(|_, _, _, cx| cx.emit(PromptResponse(0))),
                                        ),
                                ),
                            )
                            .child(ring(self.on_allow).child(
                                action("allow-once", self.yes.clone(), c).on_click(
                                    cx.listener(|_, _, _, cx| cx.emit(PromptResponse(1))),
                                ),
                            )),
                    ),
            )
    }
}
