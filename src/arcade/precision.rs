use super::*;
pub(super) fn make(id: &str, _: &mut State) -> Option<Box<dyn Scene>> {
    Some(match id {
        "orchard" => Box::new(Orchard::default()),
        "lander" => Box::new(Lander::new(0, 3)),
        _ => return None,
    })
}
struct Toss {
    p: P,
    v: P,
    k: usize,
    angle: f32,
    spin: f32,
    r: f32,
    spiked: bool,
}
struct Slice {
    p: P,
    v: P,
    angle: f32,
    r: f32,
    c: u32,
    life: f32,
}
#[derive(Default)]
struct Orchard {
    fruit: Vec<Toss>,
    cut: Vec<Slice>,
    trail: Vec<(P, P, f32)>,
    spawn: f32,
    hits: usize,
    strikes: usize,
    volley: usize,
}
impl Orchard {
    fn throw(&mut self, s: &mut State) {
        let n = if self.volley == 0 {
            4
        } else {
            2 + s.rng.pick(3)
        };
        self.spawn = s.rng.range(0.88, 1.44);
        self.volley += 1;
        let bad = if self.volley > 2 && s.rng.pick(4) > 0 {
            s.rng.pick(n)
        } else {
            usize::MAX
        };
        let from = s.rng.range(118., 296.);
        for j in 0..n {
            let x = from + (872. - from) * j as f32 / (n - 1) as f32;
            let v = P(
                (480. - x) * s.rng.range(0.19, 0.73),
                -s.rng.range(684., 874.),
            );
            self.fruit.push(Toss {
                p: P(x, 591. + s.rng.range(0., 60.)),
                v,
                k: s.rng.pick(11),
                angle: s.rng.range(-0.4, 0.4),
                spin: s.rng.range(-1.72, 1.72),
                r: s.rng.range(31., 47.),
                spiked: bad == j,
            });
        }
    }
}
impl Scene for Orchard {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "按住鼠标划过水果，50 秒内切开 45 个 · 碰到三次带刺果壳会失败",
            "Drag through 45 fruits in 50 seconds · Avoid the spiky husks · Three hits end the round",
        )
    }
    fn step(&mut self, s: &mut State) {
        self.spawn -= DT;
        if self.spawn <= 0. {
            self.throw(s);
        }
        for pair in &mut self.trail {
            pair.2 -= DT;
        }
        self.trail.retain(|p| p.2 > 0.);
        let (a, b) = (s.input.previous, s.input.cursor);
        let swiping = (s.input.down || s.input.release) && a.dist(b) > 1.1;
        if swiping {
            self.trail.push((a, b, 0.151));
        }
        for piece in &mut self.cut {
            piece.life -= DT;
            piece.v.1 += 865. * DT;
            piece.p += piece.v * DT;
            piece.angle += piece.v.0 * DT * 0.021;
        }
        self.cut.retain(|c| c.life > 0. && c.p.1 < 620.);
        let mut combo = 0;
        self.fruit.retain_mut(|fruit| {
            fruit.p += fruit.v * DT;
            fruit.v.1 += 822. * DT;
            fruit.angle += fruit.spin * DT;
            if swiping && fruit.p.to_segment(a, b) < fruit.r + 2. {
                if fruit.spiked {
                    self.strikes += 1;
                    s.burst(fruit.p, RED, 26);
                    s.sound(35, 0.2, 0., 2);
                    s.note("小心带刺的果壳", "Watch for spiky husks");
                } else {
                    combo += 1;
                    self.hits += 1;
                    let c = [
                        0xfd6e65, 0xb492eb, 0xe0293d, 0xf19940, 0xfddd46, 0xfa768a, 0xb0e240,
                        0xffaf73, 0xffdb39, 0xbede6a, RED,
                    ][fruit.k];
                    s.burst(fruit.p, c, 14 + fruit.k);
                    for side in [-1., 1.] {
                        let normal = (b - a).unit().rot(side * PI * 0.5);
                        let v = normal * 155. + P(0., -114.) + fruit.v * 0.31;
                        self.cut.push(Slice {
                            p: fruit.p + normal * 8.,
                            v,
                            c,
                            angle: (b - a).polar_angle() - (if side < 0. { PI } else { 0. }),
                            r: fruit.r,
                            life: 1.2,
                        });
                    }
                }
                return false;
            }
            fruit.p.1 < 682. || fruit.v.1 < 0.
        });
        if combo >= 2 {
            s.note(
                &format!("一刀切开 {combo} 个"),
                &format!("{combo} in one swipe"),
            );
        }
        if self.strikes >= 3 {
            s.finish(false, "碰到三次带刺果壳", "Three spiky husks hit");
        } else if self.hits >= 45 {
            s.finish(true, "四十五个水果已切好", "45 fresh slices ready");
        } else if s.elapsed >= 50. {
            s.finish(false, "时间到了，果园打烊", "Time is up in the orchard");
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        d.gradient(0xffd1a0, 0xffedba);
        d.dot(P(672., 172.), 87., 0xfff4c3);
        for j in 0..10 {
            let p = P(j as f32 * 134. - 111., 416. + 41. * (j as f32 * 1.7).sin());
            d.oval(p, 221., 132., if j % 2 == 0 { 0xefb87d } else { 0xf8c586 });
        }
        d.rect(0., 394., 960., 146., 0xb2c35f);
        let mut rng = Rng(7193);
        for j in 0..21 {
            let p = P(j as f32 * 64. - 94., 433. + rng.range(-16., 28.));
            let h = rng.range(38., 87.);
            d.line(p, p - P(0., h), 12., 0x955435);
            d.oval(
                p - P(0., h),
                49.,
                h * 0.76,
                if j % 2 == 0 { 0x76ac54 } else { 0x65954d },
            );
            for i in 0..5 {
                d.dot(
                    p - P(rng.range(-30., 30.), h + rng.range(-26., 22.)),
                    5.,
                    if i % 2 == 0 { 0xff8044 } else { GOLD },
                );
            }
        }
        for y in [450., 489.] {
            d.rect(0., y, 960., 17., 0xb77342);
        }
        for i in 0..13 {
            d.round(i as f32 * 82., 416., 21., 135., 6., 0xd18a50);
        }
        for j in 0..38 {
            d.dot(P(j as f32 * 30., 553.), rng.range(31., 43.), 0x5d893e);
        }
        for c in &self.cut {
            let poly = |r: f32| {
                (0..=14)
                    .map(|k| c.p + P::polar(c.angle + k as f32 * PI / 14., r))
                    .collect::<Vec<_>>()
            };
            d.poly(&poly(c.r), dark(c.c, 0.23));
            d.poly(&poly(c.r * 0.86), light(c.c, 0.35));
            for j in 1..=4 {
                d.dot(
                    c.p + P::polar(c.angle + j as f32 * PI / 5., c.r * 0.51),
                    2.65,
                    0x7f4b32,
                );
            }
        }
        for f in &self.fruit {
            let p = f.p;
            let r = f.r;
            if f.spiked {
                for i in 0..12 {
                    let a = f.angle + i as f32 * TAU / 12.;
                    d.poly(
                        &[
                            p + P::polar(a - 0.24, r * 0.9),
                            p + P::polar(a + 0.24, r * 0.9),
                            p + P::polar(a, r * 1.29),
                        ],
                        0x512c3e,
                    );
                }
                d.dot(p, r, 0x352737);
                d.ring(p, r * 0.73, 4., RED);
                for a in [0.78, -0.78] {
                    let u = P::polar(a, r * 0.426);
                    d.line(p - u, p + u, 6., WHITE);
                }
            } else {
                super::merge::fruit(d, p, r, f.k, f.angle);
            }
        }
        for (a, b, ttl) in &self.trail {
            d.line(*a, *b, *ttl * 74., alpha(0x38bacd, 143));
            d.line(*a, *b, *ttl * 44., WHITE);
        }
        if s.input.inside {
            let p = s.input.cursor;
            d.ring(p, 8., 2., INK);
            d.dot(p, 4., WHITE);
        }
        d.hud(
            &format!("{}  {} / 45", s.t("水果", "Fruit"), self.hits),
            &format!("{} s", (50. - s.elapsed).ceil().max(0.) as i32),
        );
        d.round(401., 17., 159., 39., 20., INK);
        for i in 0..3 {
            d.star(
                P(439. + i as f32 * 41., 36.),
                13.,
                if i < self.strikes { 0x445263 } else { GOLD },
            );
        }
    }
}

struct Lander {
    p: P,
    v: P,
    stage: usize,
    fuel: f32,
    lives: usize,
    delay: f32,
    safe: bool,
    tilt: f32,
    thrust: bool,
}
impl Lander {
    fn new(stage: usize, lives: usize) -> Self {
        let p = [P(233., 108.), P(727., 102.), P(152., 117.)][stage];
        Self {
            p,
            v: P::ZERO,
            stage,
            lives,
            fuel: 12.,
            delay: 0.,
            safe: false,
            tilt: 0.,
            thrust: false,
        }
    }
    fn site(&self) -> P {
        [P(591., 429.), P(258., 383.), P(726., 435.)][self.stage]
    }
    fn width(&self) -> f32 {
        [86., 73., 64.][self.stage]
    }
    fn terrain(&self, x: f32) -> f32 {
        let site = self.site();
        let u = (x - site.0).abs() - self.width();
        if u <= 0. {
            return site.1;
        }
        let h = 367.
            + 46. * (x * 0.022).sin()
            + 25. * (x * 0.057).sin()
            + 27. * (x * 0.012 + self.stage as f32).cos();
        site.1 + (h - site.1) * (u / 94.).min(1.)
    }
    fn aligned(&self) -> bool {
        (self.p.0 - self.site().0).abs() <= self.width() - 19.
    }
    fn steady(&self) -> bool {
        self.v.0.abs() <= 27. && self.v.1 <= 42.
    }
    fn breeze(&self, t: f32) -> f32 {
        [0., 11.2, -15.9][self.stage] * (t * 1.34).cos()
    }
}
impl Scene for Lander {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "左右平移 · 上或空格推进 · 两脚落在灯带内，水平速度 ≤ 27、下降速度 ≤ 42",
            "Left/right steer · Up or Space thrusts · Put both feet inside the lights at horizontal ≤ 27 and descent ≤ 42",
        )
    }
    fn step(&mut self, s: &mut State) {
        if self.delay > 0. {
            self.delay -= DT;
            if self.delay <= 0. {
                *self = Self::new(self.stage + usize::from(self.safe), self.lives);
            }
            return;
        }
        let dx = if self.fuel > 0. {
            s.input.axis(Left, Right)
        } else {
            0.
        };
        self.thrust = self.fuel > 0. && (s.input.held(Up) || s.input.held(Action));
        self.tilt = approach(self.tilt, 0.147 * dx, DT * 1.39);
        self.v.1 += DT * if self.thrust { -87. } else { 63. };
        self.v.0 += DT * (118. * dx + self.breeze(s.elapsed) - 0.24 * self.v.0);
        self.fuel =
            (self.fuel - DT * (dx.abs() * 0.45 + if self.thrust { 1. } else { 0. })).max(0.);
        self.p += self.v * DT;
        if self.p.1 < 71. {
            self.p.1 = 71.;
            self.v.1 = self.v.1.max(0.);
        }
        let ground = [-19., 0., 19.]
            .iter()
            .map(|x| self.terrain(self.p.0 + x))
            .fold(500., f32::min);
        if self.p.1 + 23. >= ground || self.p.0 < 17. || self.p.0 > 943. {
            self.safe = self.aligned() && self.steady();
            self.thrust = false;
            if self.safe {
                self.p.1 = self.site().1 - 23.;
                self.tilt = 0.;
                s.burst(self.p, GOLD, 14);
                if self.stage == 2 {
                    s.finish(true, "三次平稳着陆", "Three soft landings");
                    return;
                }
                s.note(
                    "平稳着陆，前往下一座月谷",
                    "Soft landing. Next valley ahead",
                );
            } else {
                self.lives -= 1;
                s.burst(self.p, RED, 26);
                if self.lives == 0 {
                    s.finish(false, "着陆尝试用完了", "No attempts left");
                    return;
                }
                if !self.aligned() {
                    s.note(
                        "让两个支脚都落在灯光平台内",
                        "Get both feet inside the lit pad",
                    );
                } else {
                    s.note("速度过快，提前减速", "Too fast. Brake earlier.");
                }
            }
            self.delay = 1.34;
        }
    }

    fn draw(&self, d: &mut Board, s: &State) {
        let t = s.elapsed;
        let (bg, far, ridge, soil) = [
            (0x08132e, 0x4a5480, 0x333962, 0x191e38),
            (0x26153e, 0x875187, 0x462c5f, 0x201c37),
            (0x121939, 0x307685, 0x225269, 0x1f263c),
        ][self.stage];
        d.gradient(bg, far);
        let mut rng = Rng(43432);
        for _ in 0..113 {
            d.dot(
                P(rng.range(0., 960.), rng.range(0., 414.)),
                rng.range(0.81, 1.82),
                alpha(WHITE, 195),
            );
        }
        let planet = P(if self.stage == 1 { 235. } else { 693. }, 164.);
        d.glow(planet, 127., 0x8cdfff);
        d.dot(planet, 78., 0x6599e4);
        d.oval(planet - P(21., 23.), 47., 23., 0x82b8b3);
        d.oval(planet + P(32., 11.), 31., 29., 0x71baae);
        for i in [-1., 1.] {
            d.oval(planet + P(7., i * 36.), 48., 6., alpha(WHITE, 134));
        }
        d.dot(planet + P(13., 15.), 69., alpha(0x1b3271, 133));
        for k in 0..15 {
            let p = P(k as f32 * 71., 475.);
            let h = rng.range(109., 239.);
            d.poly(
                &[
                    p - P(133., 0.),
                    p - P(26., h - 31.),
                    p - P(11., h),
                    p + P(26., -h + 42.),
                    p + P(102., 2.),
                ],
                ridge,
            );
        }
        let mut ground = (0..=160)
            .map(|k| {
                let x = k as f32 * 6.;
                P(x, self.terrain(x))
            })
            .collect::<Vec<_>>();
        ground.extend([P(960., 541.), P(0., 541.)]);
        d.poly(&ground, soil);
        d.stroke(&ground[..161], 4., light(ridge, 0.41));
        for _ in 0..38 {
            let x = rng.range(0., 960.);
            d.oval(
                P(x, rng.range(self.terrain(x) + 8., 538.)),
                rng.range(3., 20.),
                3.6,
                light(soil, 0.071),
            );
        }
        let site = self.site();
        let w = self.width();
        d.round(site.0 - w, site.1, w * 2., 15., 4., 0x92a6bb);
        for j in -3..=3 {
            d.rect(
                site.0 + w * j as f32 * 0.291 - 7.,
                site.1,
                14.,
                6.,
                if j % 2 == 0 { GOLD } else { INK },
            );
        }
        for sign in [-1., 1.] {
            let a = site + P(w * sign, 0.);
            d.line(a, a - P(0., 22.), 4., WHITE);
            d.glow(a - P(0., 23.), 20. + (t * 5.).sin() * 7., AQUA);
            d.dot(a - P(0., 23.), 5., AQUA);
        }
        if self.delay <= 0. || self.safe {
            let p = self.p;
            let point = |x, y| p + P(x, y).rot(self.tilt);
            if self.thrust {
                d.poly(
                    &[
                        point(-9., 10.),
                        point(9., 10.),
                        point(0., 39. + 8. * (t * 61.).sin()),
                    ],
                    0xff7732,
                );
                d.line(point(0., 12.), point(0., 28.), 8., 0xffdf72);
            }
            for sign in [-1., 1.] {
                d.line(point(sign * 11., 3.), point(sign * 19., 22.), 4., 0xb5d8e3);
                d.line(point(sign * 16., 22.), point(sign * 23., 22.), 4., GOLD);
            }
            d.ngon(p, 20., 8, PI / 8. + self.tilt, WHITE);
            d.dot(point(0., -4.), 12., 0x224a78);
            d.dot(point(-2., -6.), 7., 0x5dcee6);
            d.line(point(-10., 14.), point(10., 14.), 7., GOLD);
            d.line(point(9., -11.), point(15., -29.), 2., WHITE);
            d.dot(point(15., -29.), 3., RED);
        }
        let color = if self.steady() { AQUA } else { 0xff8f79 };
        d.round(337., 18., 284., 38., 19., alpha(INK, 224));
        d.text(
            P(479., 37.),
            &format!(
                "{} {:>4.0}    {} {:>4.0}",
                s.t("水平", "Side"),
                self.v.0,
                s.t("下降", "Fall"),
                self.v.1
            ),
            17.,
            color,
        );
        d.hud(
            &format!(
                "{} {} / 3    {} {}",
                s.t("月谷", "Site"),
                self.stage + 1,
                s.t("机会", "Lives"),
                self.lives
            ),
            &format!("{} {:.0}%", s.t("燃料", "Fuel"), self.fuel / 0.12),
        );
        if self.stage > 0 {
            let wind = self.breeze(t);
            d.line(P(479., 82.), P(479. + wind * 3., 82.), 3., WHITE);
            d.ngon(
                P(479. + wind * 3., 82.),
                6.,
                3,
                if wind < 0. { PI } else { 0. },
                WHITE,
            );
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn fast_swipe_released_between_ticks_splits_both() {
        let mut g = Orchard::default();
        let mut s = State::new(true, 0, 825);
        s.phase = Phase::Running;
        for x in [212., 445.] {
            g.fruit.push(Toss {
                p: P(x, 240.),
                v: P::ZERO,
                r: 32.,
                k: 5,
                angle: 0.,
                spin: 0.,
                spiked: false,
            });
        }
        s.input.position(110., 240.);
        s.input.mouse(true);
        s.input.position(631., 240.);
        s.input.mouse(false);
        g.step(&mut s);
        assert_eq!(g.hits, 2);
        assert_eq!(g.cut.len(), 4);
        for _ in 0..3000 {
            s.input.reset();
            if let Some(q) = g
                .fruit
                .iter()
                .find(|f| {
                    !f.spiked
                        && f.p.1 < 470.
                        && g.fruit.iter().all(|h| !h.spiked || h.p.dist(f.p) > 91.)
                })
                .map(|f| f.p)
            {
                s.input.position(q.0 - 11., q.1);
                s.input.mouse(true);
                s.input.position(q.0 + 11., q.1);
                s.input.mouse(false);
            }
            s.elapsed += DT;
            g.step(&mut s);
            if s.phase != Phase::Running {
                break;
            }
        }
        assert_eq!(s.phase, Phase::Won);
    }
    #[test]
    fn soft_land_with_crosswinds() {
        let mut g = Lander::new(0, 3);
        let mut s = State::new(true, 0, 7);
        s.phase = Phase::Running;
        for _ in 0..4500 {
            let e = g.site() - g.p;
            let error = (e.0 * 1.28).clamp(-115., 115.) - g.v.0;
            s.input.key(Left, error < -1.);
            s.input.key(Right, error > 1.);
            let target = if e.0.abs() > 26. {
                (168. - g.p.1) * 0.75
            } else {
                ((e.1 - 23.) * 1.34).clamp(22., 83.)
            };
            s.input.key(Action, g.v.1 > target);
            g.step(&mut s);
            s.input.reset();
            s.elapsed += DT;
            if s.phase != Phase::Running {
                break;
            }
        }
        assert_eq!(
            s.phase,
            Phase::Won,
            "site={} v={:?} fuel={}",
            g.stage,
            g.v,
            g.fuel
        );
        assert_eq!(g.lives, 3);
    }
}
