use super::*;
use std::time::{Duration, Instant};
/// Keep at most one in-flight CPU render. Hidden tabs never queue another one.
pub(super) struct Viewer {
    pub lang: usize,
    model: Arc<tools::Avatar>,
    image: Option<Arc<RenderImage>>,
    yaw: f32,
    phase: f32,
    playing: bool,
    in_flight: bool,
    redraw: bool,
    time: Instant,
}
impl Viewer {
    pub fn new(model: Arc<tools::Avatar>, lang: usize, cx: &mut Context<Self>) -> Self {
        cx.on_release(|v, cx| {
            if let Some(frame) = v.image.take() {
                cx.drop_image(frame, None)
            }
        })
        .detach();
        Self {
            lang,
            model,
            image: None,
            yaw: 0.,
            phase: 0.,
            in_flight: false,
            redraw: true,
            playing: false,
            time: Instant::now(),
        }
    }
    pub fn stop(&mut self, cx: &mut Context<Self>) {
        self.playing = false;
        cx.notify()
    }
    fn turn(&mut self, amount: f32, cx: &mut Context<Self>) {
        if amount == 0. {
            self.yaw = 0.;
            self.phase = 0.;
            self.playing = false;
        } else {
            self.yaw += amount
        }
        self.redraw = true;
        cx.notify();
    }
    fn queue(&mut self, cx: &mut Context<Self>) {
        if self.in_flight || (!self.playing && !self.redraw) {
            return;
        }
        if self.playing {
            self.phase = (self.phase + self.time.elapsed().as_secs_f32() / 3.).fract();
            self.time = Instant::now();
        }
        self.redraw = false;
        self.in_flight = true;
        let (model, phase, yaw) = (self.model.clone(), self.phase, self.yaw);
        cx.spawn(async move |this, cx| {
            let start = Instant::now();
            let frame = cx
                .background_executor()
                .spawn(async move {
                    let rgba = model.render(phase, yaw, 512, false).into_rgba8();
                    render_image(rgba)
                })
                .await;
            let wait = Duration::from_millis(40).saturating_sub(start.elapsed());
            if !wait.is_zero() {
                cx.background_executor().timer(wait).await;
            }
            let _ = this.update(cx, |v, cx| {
                if let Some(last) = v.image.replace(frame) {
                    cx.drop_image(last, None);
                }
                v.in_flight = false;
                cx.notify();
            });
        })
        .detach();
    }
}
impl Render for Viewer {
    fn render(&mut self, w: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        self.queue(cx);
        let c = Skin::new(cx);
        let height = (f32::from(w.viewport_size().height) - 440.).clamp(200., 640.);
        let play = if self.playing {
            tr(self.lang, "暂停", "Pause")
        } else {
            tr(self.lang, "播放", "Play")
        };
        v_flex()
            .gap_2()
            .w_full()
            .child(
                div()
                    .w_full()
                    .h(px(height))
                    .rounded_md()
                    .bg(hex(0xf1f5f7))
                    .when_some(self.image.clone(), |p, frame| {
                        p.child(img(frame).size_full().object_fit(ObjectFit::Contain))
                    }),
            )
            .child(
                h_flex()
                    .flex_wrap()
                    .gap_2()
                    .justify_center()
                    .child(
                        action("play-avatar", play, c)
                            .h(px(31.))
                            .on_click(cx.listener(|v, _, _, cx| {
                                v.playing = !v.playing;
                                v.time = Instant::now();
                                cx.notify()
                            })),
                    )
                    .child(chip("view-left", "− 30°", false, c).on_click(
                        cx.listener(|v, _, _, cx| v.turn(-std::f32::consts::FRAC_PI_6, cx)),
                    ))
                    .child(
                        chip("view-center", tr(self.lang, "正面", "Front"), false, c)
                            .on_click(cx.listener(|v, _, _, cx| v.turn(0., cx))),
                    )
                    .child(chip("view-right", "+ 30°", false, c).on_click(
                        cx.listener(|v, _, _, cx| v.turn(std::f32::consts::FRAC_PI_6, cx)),
                    )),
            )
    }
}
