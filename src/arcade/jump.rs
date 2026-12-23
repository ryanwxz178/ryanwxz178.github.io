use super::*;
pub(super) fn make(id: &str, s: &mut State) -> Option<Box<dyn Scene>> {
    Some(match id {
        "span" => Box::new(Bridges::new(s)),
        "ginger" | "keyrun" => Box::new(Courier::new(id == "keyrun")),
        _ => return None,
    })
}
struct Bridges {
    span: f32,
    gap: f32,
    width: f32,
    last_width: f32,
    motion: f32,
    stage: usize,
    growing: bool,
    walk: f32,
    fails: i32,
}
impl Bridges {
    fn new(s: &mut State) -> Self {
        Self {
            span: 0.,
            gap: s.rng.range(128., 247.),
            width: 106.,
            last_width: 119.,
            motion: 0.,
            stage: 0,
            growing: false,
            walk: 0.,
            fails: 0,
        }
    }
    fn reaches(&self) -> bool {
        self.span >= self.gap && self.span <= self.gap + self.width
    }
}
impl Scene for Bridges {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "按住空格或鼠标伸长桥面，松开落桥 · 桥头落在对面高台上即可通过",
            "Hold Space or mouse to extend · Release to lower the bridge onto the next tower",
        )
    }
    fn step(&mut self, s: &mut State) {
        if s.elapsed >= 105. {
            s.finish(false, "架桥时间已到", "Time is up");
            return;
        }
        let i = &s.input;
        if self.motion == 0. {
            if i.hit(Action) || i.tap {
                self.growing = true;
            }
            if self.growing {
                self.span = (self.span + 176. * DT).min(352.);
                if i.up(Action) || i.release || self.span >= 352. {
                    self.growing = false;
                    self.motion = DT;
                }
            }
        } else {
            self.motion += DT;
            if self.motion > 0.48 {
                self.walk = (self.walk + DT * 490.).min(self.span + 11.);
                if self.walk >= self.span + 10. {
                    if self.reaches() {
                        self.stage += 1;
                        self.last_width = self.width;
                        self.width = s.rng.range(74., 116.) - self.stage as f32 * 1.6;
                        self.gap = s.rng.range(64., 269.);
                        s.sound(69, 0.25, 0., 0);
                        if self.stage == 12 {
                            s.finish(true, "跨过十二座高台", "All twelve towers crossed");
                        }
                    } else {
                        self.fails += 1;
                        s.note(
                            "桥头未对准，留在原地再试",
                            "Missed. Try again on this tower.",
                        );
                    }
                    self.walk = 0.;
                    self.motion = 0.;
                    self.span = 0.;
                }
            }
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        d.gradient(0x7184c4, 0xffdbb5);
        d.dot(P(702., 125.), 66., 0xffe2b0);
        for i in 0..14 {
            let p = P(73. * i as f32, 462.);
            let h = (i * 53 % 180) as f32 + 96.;
            d.poly(
                &[
                    p - P(127., 0.),
                    p - P(33., h - 27.),
                    p - P(4., h),
                    p + P(38., -h + 49.),
                    p + P(136., 0.),
                ],
                if i % 2 == 0 { 0x797caa } else { 0x828ab8 },
            );
        }
        for i in 0..19 {
            let x = (i as f32 * 91. + s.elapsed * 4.).rem_euclid(1360.) - 180.;
            d.oval(
                P(x, 348. + (i * 23 % 167) as f32),
                139.,
                46.,
                alpha(0xf3e3e8, 140),
            );
        }
        let start = P(304., 406.);
        let tower = |d: &mut Board, x: f32, width: f32| {
            d.rect(x, 406., width, 136., 0x364567);
            d.rect(x + width - 19., 406., 19., 136., 0x293757);
            d.rect(x - 3., 407., width + 6., 12., 0xc56c51);
            d.rect(x - 3., 401., width + 6., 7., 0xffce83);
            for j in 0..5 {
                d.rect(x + 12., 432. + j as f32 * 23., width - 36., 4., 0x617498);
            }
        };
        tower(d, start.0 - self.last_width, self.last_width);
        let right = start.0 + self.gap;
        tower(d, right, self.width);
        tower(d, right + self.width + 178., 119.);
        d.line(
            P(right + self.width * 0.65, 401.),
            P(right + self.width * 0.65, 350.),
            3.,
            INK,
        );
        d.poly(
            &[
                P(right + self.width * 0.65, 350.),
                P(right + self.width * 0.65 + 35., 360.),
                P(right + self.width * 0.65, 369.),
            ],
            0xe54d37,
        );
        let a = (self.motion / 0.48).min(1.);
        let v = P::polar((a * a - 1.) * PI * 0.5, self.span);
        let end = start + v;
        if self.span > 0. {
            d.line(start, end, 10., 0x482841);
            d.line(start, end, 5., 0xbb6a38);
            for i in 1..(self.span / 19.) as usize {
                let p = start + v.unit() * 19. * i as f32;
                d.dot(p, 2.1, 0xf5bd56);
            }
        }
        let p = start + P(-17. + self.walk, -28.);
        for i in [-1., 1.] {
            d.line(
                p,
                p + P(5. * i + 6. * (self.walk * 0.14).sin() * i, 22.),
                6.,
                INK,
            );
        }
        d.round(p.0 - 8., p.1 - 13., 16., 26., 5., INK);
        d.dot(p - P(0., 20.), 11., 0xf4b77e);
        d.oval(p - P(2., 25.), 17., 4., 0x4c3541);
        d.poly(
            &[p - P(15., 25.), p - P(0., 36.), p + P(13., -25.)],
            0x82473c,
        );
        d.curve(
            p - P(0., 9.),
            p - P(18., 8.),
            p - P(31., 13. + 7. * (s.elapsed * 3.).sin()),
            5.,
            0xed4f37,
        );
        d.hud(
            &format!("{}  {} / 12", s.t("高台", "Towers"), self.stage),
            &format!("{:.0} s", (105. - s.elapsed).ceil()),
        );
        if self.motion == 0. {
            d.round(682., 286., 227., 64., 16., alpha(0x1d324d, 211));
            d.text(
                P(796., 318.),
                if self.growing {
                    s.t("松开落桥", "Release to lower")
                } else {
                    s.t("按住伸长桥面", "Hold to extend")
                },
                19.,
                WHITE,
            );
        }
    }
}
struct Courier {
    board: bool,
    p: V,
    v: V,
    standing: Option<usize>,
    safe: usize,
    got: u32,
    tries: i32,
    coyote: f32,
    buffer: f32,
}
impl Courier {
    fn new(board: bool) -> Self {
        Self {
            board,
            p: O,
            v: O,
            standing: Some(0),
            safe: 0,
            got: 0,
            tries: 5,
            coyote: 0.11,
            buffer: 0.,
        }
    }
    fn finish(&self) -> usize {
        if self.board { 9 } else { 12 }
    }
    fn width(&self, i: usize) -> f32 {
        if i == 0 || i == self.finish() {
            3.6
        } else if self.board {
            2.78
        } else {
            2.62
        }
    }
    fn item(&self, i: usize) -> bool {
        if self.board {
            [2, 5, 8].contains(&i)
        } else {
            i % 2 == 1
        }
    }
    fn target(&self) -> u32 {
        if self.board { 3 } else { 6 }
    }
    fn center(&self, i: usize) -> V {
        if self.board {
            let z = [0., -1.2, -2.2, -0.7, 0.6, 1.61, 0.34, -1.03, -1.72, 0.];
            V(
                i as f32 * 3.61,
                [0., 0.34, 0.23, 0.66, 0.19, 0.68, 0.57, 0.87, 1.12, 0.54][i],
                z[i],
            )
        } else {
            V(
                i as f32 * 3.9,
                [
                    0., 0.56, 0.38, 0.87, 0.16, 0.25, 0.84, 0.61, 0.92, 1.22, 0.47, 0.44, 0.57,
                ][i],
                0.,
            )
        }
    }
    fn jump_at(&self, i: usize) -> bool {
        (self.p.0 - self.center(i).0).abs() < self.width(i) * 0.5 + 0.1
            && (self.p.2 - self.center(i).2).abs() < 1.39
    }
    fn keyboard(&self, d: &mut Board, s: &State) {
        d.gradient(0x121b39, 0x514380);
        for i in 0..127 {
            let x = (i as f32 * 71. - self.p.0 * 2.48).rem_euclid(960.);
            let y = (i * 137 % 540) as f32;
            d.dot(P(x, y), 0.62 + (i % 3) as f32 * 0.48, alpha(WHITE, 159));
        }
        d.dot(P(719., 93.), 62., 0xf3a592);
        d.oval(P(719., 92.), 102., 9., alpha(0xffdeb8, 127));
        let anchor = V(self.p.0 + 2., 0., 0.);
        let camera = Camera::at(anchor + V(-2.6, 9.37, -12.48), anchor, 632.);
        let mut w = World::new(d, camera, 0x695b9a, 56.);
        let mut labels = vec![];
        for i in 0..=self.finish() {
            let p = self.center(i);
            let width = self.width(i);
            if !w.visible(p, 3.) {
                continue;
            }
            let c = if self.standing == Some(i) {
                0xffa847
            } else if i == 9 {
                0x32b487
            } else {
                [0x4776d5, 0x6b68c1, 0x7a5bc5][i % 3]
            };
            w.cuboid(p - Y * 0.71, V(width + 0.12, 0.39, 2.69), 0x282044);
            w.cuboid(p - Y * 0.38, V(width, 0.66, 2.54), c);
            w.cuboid(p - Y * 0.031, V(width - 0.22, 0.105, 2.37), light(c, 0.28));
            w.cuboid(p - Y * 0.94, V(width * 0.62, 0.12, 1.73), 0x2dbbb3);
            if let Some(p) = camera.project(p + V(0., 0.03, -0.62)) {
                labels.push((p, i));
            }
            if self.item(i) && self.got & (1 << i) == 0 {
                w.group(
                    p + Y * (1.22 + 0.16 * (s.elapsed * 2.6).sin()),
                    s.elapsed * 1.6,
                    0.,
                    0.,
                    |w| {
                        w.cuboid(O, V(0.75, 0.74, 0.23), GOLD);
                        w.cuboid(-Z * 0.13, V(0.49, 0.49, 0.08), 0x205164);
                        for k in -1..=1 {
                            w.bar(
                                V(-0.55, k as f32 * 0.24, 0.),
                                V(0.55, k as f32 * 0.24, 0.),
                                0.043,
                                GOLD,
                            );
                        }
                    },
                );
            }
        }
        let hero = self.p;
        if let Some(k) = self.standing {
            w.disc(hero.flat(self.center(k).1 + 0.041), 0.45, 0.35, 0x354175);
        }
        w.group(hero, 0., 0., -self.v.0 * 0.018, |w| {
            w.cuboid(Y * 0.61, V(0.54, 0.56, 0.45), 0x7cdae7);
            w.cuboid(Y * 1.26, V(0.92, 0.74, 0.67), WHITE);
            w.cuboid(V(0., 1.24, -0.284), V(0.78, 0.42, 0.21), 0x183862);
            w.bar(Y * 1.56, Y * 1.91, 0.04, 0xe4c668);
            w.ball(Y * 1.92, 0.11, RED);
            for side in [-1., 1.] {
                w.ball(V(side * 0.198, 1.25, -0.39), 0.073, AQUA);
                w.bar(
                    V(side * 0.24, 0.73, 0.),
                    V(side * 0.52, 0.6 + self.v.1.abs() * 0.05, 0.),
                    0.092,
                    WHITE,
                );
                let dy = if self.standing.is_some() {
                    0.11 * (self.p.0 * 5.).sin() * side
                } else {
                    0.
                };
                w.cuboid(V(side * 0.24, 0.17 + dy, 0.), V(0.28, 0.31, 0.49), WHITE);
            }
        });
        for (p, i) in labels {
            d.text(
                p,
                ["Esc", "A", "S", "D", "F", "G", "H", "J", "K", "Enter"][i],
                17.,
                WHITE,
            );
        }
    }
    fn rooftops(&self, d: &mut Board, s: &State) {
        d.gradient(0x615290, 0xffaa7c);
        d.dot(P(760., 124.), 61., 0xffd59a);
        for j in 0..3 {
            for i in 0..12 {
                let x = (i as f32 * 99. - self.p.0 * (2. + 7. * j as f32)).rem_euclid(1188.) - 130.;
                let y = 147. + (i * 149 % 126) as f32 + j as f32 * 56.;
                let c = [0x9a6485, 0x764a71, 0x58395f][j];
                d.rect(x, y, 107., 540. - y, c);
                d.rect(x + 12., y - 21., 29., 24., c);
                for k in 0..4 {
                    for h in 0..4 {
                        d.rect(
                            x + 11. + k as f32 * 21.,
                            y + 18. + h as f32 * 28.,
                            10.,
                            15.,
                            if (i + k + h) % 3 == 0 {
                                0xffc275
                            } else {
                                dark(c, 0.14)
                            },
                        );
                    }
                }
            }
        }
        let scale = 66.;
        let follow = (self.p.0 - 4.2).clamp(0., self.center(12).0 - 10.);
        let screen = |p: V| P(151. + (p.0 - follow) * scale, 386. - p.1 * scale);
        for i in 0..=12 {
            let p = screen(self.center(i));
            let width = self.width(i) * scale;
            if p.0 < -155. || p.0 > 1110. {
                continue;
            }
            d.rect(
                p.0 - width / 2.,
                p.1,
                width,
                540. - p.1,
                [0x733e53, 0xa14f45, 0x53395a][i % 3],
            );
            d.round(
                p.0 - width / 2. - 6.,
                p.1 - 4.,
                width + 12.,
                19.,
                5.,
                0x392c48,
            );
            d.round(
                p.0 - width / 2. - 8.,
                p.1 - 5.,
                width + 16.,
                8.,
                4.,
                0xe98658,
            );
            for j in -1..=1 {
                let x = p.0 + j as f32 * 49.;
                d.rect(x - 16., p.1 + 51., 32., 49., 0x312e50);
                d.rect(x - 11., p.1 + 56., 22., 35., 0xffce85);
                d.line(P(x, p.1 + 56.), P(x, p.1 + 91.), 3., 0x61354a);
            }
            if self.item(i) && self.got & (1 << i) == 0 {
                let u = p - P(0., 74. + 6. * (s.elapsed * 3.6).sin());
                d.glow(u, 44., GOLD);
                d.card(u.0 - 21., u.1 - 14., 42., 28., 4., WHITE);
                d.stroke(&[u - P(20., 13.), u, u + P(20., -13.)], 2., 0xbd6642);
                d.dot(u, 5., RED);
            }
            if i == 12 {
                d.round(p.0 - 29., p.1 - 115., 58., 113., 13., 0xd1393e);
                d.round(p.0 - 18., p.1 - 94., 36., 9., 4., INK);
                d.dot(p - P(0., 62.), 9., GOLD);
                d.glow(p - P(0., 62.), 42., GOLD);
            }
        }
        let p = screen(self.p);
        let side = if self.v.0 < 0. { -1. } else { 1. };
        let q = |x: f32, y: f32| p + P(x * side, y);
        d.curve(
            q(-17., -21.),
            q(-48., -34.),
            q(-39., -50. + 6. * (s.elapsed * 5.).cos()),
            10.,
            0xf78c38,
        );
        d.oval(q(-5., -23.), 26., 18., 0xf79736);
        for x in [-17., 8.] {
            let dx = 6. * (self.p.0 * 6. + x).sin();
            d.line(q(x, -17.), q(x + dx, -5.), 9., 0xe9772b);
            d.dot(q(x + dx, -5.), 5., WHITE);
        }
        d.round(q(-12., -26.).0 - 12., p.1 - 36., 24., 19., 5., 0x216774);
        for side in [-1., 1.] {
            d.poly(
                &[
                    q(19. + side * 18., -46.),
                    q(19. + side * 18., -67.),
                    q(19., -49.),
                ],
                0xf68c34,
            );
        }
        d.oval(q(19., -39.), 22., 18., 0xffa239);
        d.oval(q(24., -33.), 12., 8., 0xffdfa6);
        for x in [14., 30.] {
            d.dot(q(x, -41.), 3., INK);
        }
        d.dot(q(24., -36.), 2.6, 0x7c3842);
    }
}
impl Scene for Courier {
    fn controls(&self, en: bool) -> &'static str {
        if self.board {
            tr(
                en,
                "方向键移动 · 空格跳跃 · 拾取芯片，最后跳上 Enter 键",
                "Move with arrows · Space Jump · Collect the chips and land on Enter",
            )
        } else {
            tr(
                en,
                "左右键移动 · 空格或上键跳跃 · 收齐六封信再到邮筒",
                "Left/right Move · Space or Up Jump · Collect six letters and reach the mailbox",
            )
        }
    }
    fn step(&mut self, s: &mut State) {
        let i = &s.input;
        let input = i.dir();
        self.buffer -= DT;
        self.coyote -= DT;
        if i.hit(Action) || !self.board && i.hit(Up) {
            self.buffer = 0.13;
        }
        if self.standing.is_some() {
            self.coyote = 0.107;
        }
        if self.buffer > 0. && self.coyote > 0. {
            self.v.1 = 8.6;
            self.standing = None;
            self.coyote = 0.;
            self.buffer = 0.;
            s.sound(63, 0.14, 0., 0);
        }
        self.v.0 = approach(self.v.0, input.0 * 5.21, 39. * DT);
        if self.board {
            self.v.2 = approach(self.v.2, -input.1 * 4.83, 37. * DT);
        }
        let prev = self.p;
        self.v.1 -= 21.1 * DT;
        self.p += self.v * DT;
        self.p.0 = self.p.0.clamp(-1.33, self.center(self.finish()).0 + 1.46);
        self.standing = None;
        for k in 0..=self.finish() {
            let q = self.center(k);
            if self.v.1 <= 0. && prev.1 + 0.01 >= q.1 && self.p.1 <= q.1 && self.jump_at(k) {
                self.p.1 = q.1;
                self.v.1 = 0.;
                self.standing = Some(k);
                self.safe = k;
            }
            if self.item(k)
                && self.got & (1 << k) == 0
                && self.p.xz().dist(q.xz()) < 1.04
                && (self.p.1 - q.1).abs() < 1.64
            {
                self.got |= 1 << k;
                s.sound(75, 0.28, 0., 1);
            }
        }
        if self.standing == Some(self.finish()) {
            if self.got.count_ones() == self.target() {
                if self.board {
                    s.finish(true, "芯片全部接入", "All chips connected");
                } else {
                    s.finish(true, "六封信已经送达", "All six letters delivered");
                }
            } else {
                s.note("有遗漏的物品，往回找找", "Go back for missing items");
            }
        }
        if self.p.1 < -3. {
            self.tries -= 1;
            if self.tries == 0 {
                s.finish(false, "尝试次数用完了", "No attempts left");
                return;
            }
            self.p = self.center(self.safe);
            self.v = O;
            self.standing = Some(self.safe);
            s.note("已回到上一次落脚点", "Back at the last landing");
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        if self.board {
            self.keyboard(d, s)
        } else {
            self.rooftops(d, s)
        }
        let noun = if self.board {
            s.t("芯片", "Chips")
        } else {
            s.t("信件", "Letters")
        };
        d.hud(
            &format!("{noun}  {} / {}", self.got.count_ones(), self.target()),
            &format!("{}  {}", s.t("机会", "Attempts"), self.tries),
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn fall_preserves_progress_until_out_of_lives() {
        for board in [false, true] {
            let mut g = Courier::new(board);
            let mut s = State::new(false, 0, 5);
            s.phase = Phase::Running;
            g.safe = 2;
            g.got = 1 << 1;
            for attempt in 1..=5 {
                g.p = V(1.92, -3.1, 0.);
                g.standing = None;
                g.step(&mut s);
                assert_eq!(g.tries, 5 - attempt);
                assert_eq!(g.got, 2);
                if attempt < 5 {
                    assert_eq!(g.standing, Some(2));
                    assert_eq!(g.p, g.center(2));
                    assert_eq!(g.v, O);
                }
            }
            assert_eq!(s.phase, Phase::Lost);
        }
    }
    #[test]
    fn bridges_and_jumps() {
        let mut s = State::new(false, 0, 47);
        s.phase = Phase::Running;
        let mut b = Bridges::new(&mut s);
        for _ in 0..6300 {
            s.elapsed += DT;
            s.input
                .key(Action, b.motion == 0. && b.span < b.gap + b.width * 0.42);
            b.step(&mut s);
            s.input.reset();
            if s.phase != Phase::Running {
                break;
            }
        }
        assert_eq!(s.phase, Phase::Won);
        for board in [true, false] {
            let mut s = State::new(false, 0, 8);
            s.phase = Phase::Running;
            let mut g = Courier::new(board);
            for _ in 0..1300 {
                let dst = g.center((g.safe + 1).min(g.finish()));
                let aim = dst - g.p - g.v * 0.069;
                s.input.key(Action, g.standing.is_some());
                s.input.key(Left, aim.0 < -0.12);
                s.input.key(Right, aim.0 > 0.12);
                s.input.key(Up, board && aim.2 > 0.11);
                s.input.key(Down, board && aim.2 < -0.11);
                g.step(&mut s);
                s.input.reset();
                if s.phase != Phase::Running {
                    break;
                }
            }
            assert_eq!(
                s.phase,
                Phase::Won,
                "{board} {:?} safe={} got={}",
                g.p,
                g.safe,
                g.got.count_ones()
            );
        }
    }
}
