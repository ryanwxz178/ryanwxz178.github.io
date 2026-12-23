use super::*;
use little_workshop::arcade::{Game, HEIGHT, Key, Phase, WIDTH};
use std::{cell::Cell, rc::Rc, time::Instant};
pub(super) struct Play {
    pub lang: usize,
    pub muted: bool,
    entry: &'static Entry,
    handle: FocusHandle,
    game: Game,
    bounds: Rc<Cell<Bounds<Pixels>>>,
    last: Instant,
    image: Option<Arc<RenderImage>>,
    redraw: bool,
}
impl Play {
    pub fn new(entry: &'static Entry, lang: usize, muted: bool, cx: &mut Context<Self>) -> Self {
        cx.on_release(|v, cx| {
            if let Some(image) = v.image.take() {
                cx.drop_image(image, None)
            }
        })
        .detach();
        let game =
            Game::new(&entry.id, lang == 1, 0, rand::random()).expect("native game registration");
        Self {
            entry,
            lang,
            muted,
            game,
            handle: cx.focus_handle(),
            bounds: Rc::new(Cell::new(Bounds::default())),
            last: Instant::now(),
            image: None,
            redraw: true,
        }
    }
    fn t(&self, a: &'static str, b: &'static str) -> &'static str {
        tr(self.lang, a, b)
    }
    pub fn focus(&mut self, w: &mut Window, cx: &mut Context<Self>) {
        w.focus(&self.handle, cx);
    }
    pub fn pause(&mut self, cx: &mut Context<Self>) {
        self.game.pause();
        self.game.state.sounds.clear();
        sound::silence();
        cx.notify()
    }
    fn start(&mut self, w: &mut Window, cx: &mut Context<Self>) {
        self.focus(w, cx);
        self.last = Instant::now();
        self.game.start();
        self.redraw = true;
        cx.notify()
    }
    fn toggle(&mut self, w: &mut Window, cx: &mut Context<Self>) {
        if self.game.state.phase == Phase::Running {
            self.pause(cx)
        } else {
            self.start(w, cx)
        }
    }
    fn reset(&mut self, mode: usize, w: &mut Window, cx: &mut Context<Self>) {
        self.game.restart(mode);
        self.focus(w, cx);
        self.redraw = true;
        cx.notify();
    }
    fn key_down(&mut self, ev: &KeyDownEvent, w: &mut Window, cx: &mut Context<Self>) {
        let key = ev.keystroke.key.as_str();
        let mods = ev.keystroke.modifiers;
        if mods.platform || mods.control || mods.alt {
            return;
        }
        if ev.is_held {
            return;
        }
        match key {
            "p" => self.toggle(w, cx),
            "m" => w.dispatch_action(Box::new(ToggleSound), cx),
            "enter" => {
                if self.game.state.phase != Phase::Running {
                    self.start(w, cx)
                } else {
                    self.game.state.input.key(Key::Action, true);
                }
            }
            "r" => self.reset(self.game.mode(), w, cx),
            _ => {
                if let Some(k) = Key::parse(key) {
                    if self.game.state.phase == Phase::Ready {
                        self.start(w, cx)
                    }
                    if self.game.state.phase == Phase::Running {
                        self.game.state.input.key(k, true);
                    }
                } else {
                    return;
                }
            }
        }
        cx.stop_propagation()
    }
    fn key_up(&mut self, ev: &KeyUpEvent, _: &mut Window, _: &mut Context<Self>) {
        let key = &ev.keystroke.key;
        if let Some(k) = if key == "enter" {
            Some(Key::Action)
        } else {
            Key::parse(key)
        } {
            self.game.state.input.key(k, false);
        }
    }
    fn pointer(&mut self, p: Point<Pixels>) {
        let b = self.bounds.get();
        let width = f32::from(b.size.width);
        let height = f32::from(b.size.height);
        let scale = (width / WIDTH as f32)
            .min(height / HEIGHT as f32)
            .max(0.001);
        self.game.state.input.position(
            (f32::from(p.x - b.origin.x) - width * 0.5) / scale + WIDTH as f32 * 0.5,
            (f32::from(p.y - b.origin.y) - height * 0.5) / scale + HEIGHT as f32 * 0.5,
        );
    }
    /// Invoked only in --self-test, after GPUI has laid out a real game tab.
    pub(super) fn test_position(&mut self) -> Option<Point<Pixels>> {
        if self.game.state.phase != Phase::Ready {
            return None;
        }
        self.muted = true;
        let area = self.bounds.get();
        let scale = (f32::from(area.size.width) / WIDTH as f32)
            .min(f32::from(area.size.height) / HEIGHT as f32);
        Some(area.center() - point(px(163. * scale), px(0.)))
    }
    pub(super) fn exercise(&mut self, cx: &mut Context<Self>) -> anyhow::Result<()> {
        let area = self.bounds.get();
        anyhow::ensure!(
            self.image.is_some(),
            "No GPUI frame produced for {}",
            self.entry.id
        );
        anyhow::ensure!(
            area.size.width > px(300.) && area.size.height > px(120.),
            "collapsed play area {area:?}"
        );
        anyhow::ensure!(
            (f32::from(area.size.width) - f32::from(area.size.height) * 16. / 9.).abs() < 0.5,
            "incorrect aspect ratio"
        );

        let input = &mut self.game.state.input;
        anyhow::ensure!(
            input.inside
                && (input.cursor.0 - 317.).abs() < 0.6
                && (input.cursor.1 - 270.).abs() < 0.6,
            "stage coordinates"
        );
        anyhow::ensure!(
            self.game.state.phase == Phase::Running && input.tap && !input.down,
            "game did not receive a pointer click"
        );
        self.game.advance(0.103);
        anyhow::ensure!(self.game.state.elapsed >= 0.09, "simulation inactive");
        self.redraw = true;
        self.pause(cx);
        anyhow::ensure!(self.game.state.phase == Phase::Paused);
        Ok(())
    }
    fn draw(&mut self, w: &mut Window, cx: &mut Context<Self>) {
        let en = self.lang == 1;
        if self.game.state.en != en {
            self.game.state.en = en;
            self.redraw = true;
        }
        if self.game.state.phase == Phase::Running {
            if !w.is_window_active() || !self.handle.is_focused(w) {
                self.pause(cx)
            } else {
                let dt = self.last.elapsed().as_secs_f32();
                if dt >= 1. / 65. {
                    self.game.advance(dt);
                    for tone in self.game.state.sounds.drain(..) {
                        if !self.muted {
                            sound::play(tone);
                        }
                    }
                    self.redraw = true;
                    self.last = Instant::now();
                }
                w.request_animation_frame();
            }
        }
        if self.redraw || self.image.is_none() {
            let image = render_image(self.game.frame());
            if let Some(old) = self.image.replace(image) {
                cx.drop_image(old, Some(w));
            }
            self.redraw = false;
        }
    }
}
impl Render for Play {
    fn render(&mut self, w: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        self.draw(w, cx);
        let c = Skin::new(cx);
        let phase = self.game.state.phase;
        let label = match phase {
            Phase::Ready => self.t("开始", "Start"),
            Phase::Running => self.t("暂停", "Pause"),
            Phase::Paused => self.t("继续", "Resume"),
            _ => self.t("再玩一局", "Play again"),
        };
        let bounds = self.bounds.clone();
        let image = self.image.as_ref().unwrap().clone();
        let image_size = image.size(0);
        let mut stage = div()
            .id("stage")
            .relative()
            .flex_1()
            .min_h_0()
            .w_full()
            .rounded_lg()
            .overflow_hidden()
            .bg(hex(0x101e30))
            .child(
                // Match the pointer rectangle to the exact painted area. An intrinsic
                // image aspect ratio can otherwise grow a short flex container.
                canvas(
                    move |area, _, _| {
                        let rect = ObjectFit::Contain.get_bounds(area, image_size);
                        bounds.set(rect);
                        rect
                    },
                    move |area, rect, w, _| {
                        let _ = w.paint_image(area, rect, Default::default(), image, 0, false);
                    },
                )
                .absolute()
                .size_full()
                .top_0()
                .left_0(),
            )
            .on_mouse_move(cx.listener(|v, e: &MouseMoveEvent, _, _| v.pointer(e.position)))
            .on_mouse_down(
                MouseButton::Left,
                cx.listener(|v, e: &MouseDownEvent, w, cx| {
                    v.pointer(e.position);
                    if !v.game.state.input.inside {
                        return;
                    }
                    if v.game.state.phase == Phase::Ready {
                        v.start(w, cx)
                    }
                    if v.game.state.phase == Phase::Running {
                        v.focus(w, cx);
                        v.game.state.input.mouse(true);
                    }
                }),
            )
            .on_mouse_up(
                MouseButton::Left,
                cx.listener(|v, e: &MouseUpEvent, _, _| {
                    v.pointer(e.position);
                    v.game.state.input.mouse(false);
                }),
            )
            .on_mouse_up_out(
                MouseButton::Left,
                cx.listener(|v, e: &MouseUpEvent, _, _| {
                    if v.game.state.input.down {
                        v.pointer(e.position);
                        v.game.state.input.mouse(false);
                    }
                }),
            );
        if matches!(phase, Phase::Paused | Phase::Won | Phase::Lost) {
            let title = match phase {
                Phase::Paused => self.t("已暂停", "Paused"),
                Phase::Won => self.t("挑战成功", "Completed"),
                _ => self.t("本局结束", "Round over"),
            };
            stage = stage.child(
                v_flex()
                    .absolute()
                    .inset_0()
                    .items_center()
                    .justify_center()
                    .gap_3()
                    .bg(hex(0x0c172b).opacity(0.71))
                    .child(medium(28., hex(0xffffff)).child(title))
                    .when(phase != Phase::Paused, |el| {
                        el.child(
                            typeface(16., hex(0xf0f3ff))
                                .text_center()
                                .child(self.game.state.result.clone()),
                        )
                    })
                    .child(
                        h_flex()
                            .gap_2()
                            .when(self.game.can_continue(), |el| {
                                el.child(
                                    chip("keep", self.t("继续冲分", "Keep playing"), false, c)
                                        .on_click(cx.listener(|v, _, w, cx| {
                                            v.game.continue_round();
                                            v.start(w, cx)
                                        })),
                                )
                            })
                            .child(
                                action("again", label, c)
                                    .on_click(cx.listener(|v, _, w, cx| v.start(w, cx))),
                            ),
                    ),
            );
        }
        let mut head = h_flex()
            .gap_2()
            .w_full()
            .items_center()
            .flex_shrink_0()
            .child(
                medium(18., c.ink)
                    .flex_1()
                    .truncate()
                    .child(self.entry.name(self.lang).to_owned()),
            );
        for (i, &name) in Game::modes(&self.entry.id, self.lang == 1)
            .iter()
            .enumerate()
        {
            head = head.child(chip(("mode", i), name, self.game.mode() == i, c).on_click(
                cx.listener(move |v, _, w, cx| {
                    if v.game.mode() != i {
                        v.reset(i, w, cx)
                    }
                }),
            ));
        }
        head = head
            .child(
                chip(
                    "volume",
                    if self.muted {
                        self.t("静音", "Muted")
                    } else {
                        self.t("音效", "Sound")
                    },
                    !self.muted,
                    c,
                )
                .on_click(cx.listener(|v, _, w, cx| {
                    v.focus(w, cx);
                    w.dispatch_action(Box::new(ToggleSound), cx);
                })),
            )
            .child(
                chip("restart", self.t("重来", "Reset"), false, c)
                    .on_click(cx.listener(|v, _, w, cx| v.reset(v.game.mode(), w, cx))),
            )
            .child(
                chip(
                    "wide",
                    if w.is_fullscreen() {
                        self.t("退出全屏", "Window")
                    } else {
                        self.t("全屏", "Full screen")
                    },
                    false,
                    c,
                )
                .on_click(cx.listener(|v, _, w, cx| {
                    v.focus(w, cx);
                    w.toggle_fullscreen();
                })),
            )
            .child(
                action("start", label, c)
                    .h(px(31.))
                    .on_click(cx.listener(|v, _, w, cx| v.toggle(w, cx))),
            );
        v_flex()
            .id("arcade-room")
            .size_full()
            .track_focus(&self.handle)
            .p(px(17.))
            .gap(px(10.))
            .on_key_down(cx.listener(Self::key_down))
            .on_key_up(cx.listener(Self::key_up))
            .child(head)
            .child(
                typeface(13.5, c.sub)
                    .flex_shrink_0()
                    .child(self.entry.summary[self.lang].clone()),
            )
            .child(stage)
            .child(
                h_flex()
                    .flex_shrink_0()
                    .items_center()
                    .gap_3()
                    .child(
                        typeface(13., c.ink)
                            .flex_1()
                            .min_w_0()
                            .child(self.game.controls()),
                    )
                    .child(
                        typeface(12., c.weak).child(
                            self.t("P 暂停 / 继续    R 重来", "P Pause / Resume    R Reset"),
                        ),
                    ),
            )
    }
}
