//! Standalone desert gun emplacement and mobile harbour defence.
use super::*;
pub(super) fn make(id: &str, s: &mut State) -> Option<Box<dyn Scene>> {
    if !matches!(id, "garrison" | "nightshift") {
        return None;
    }
    Some(Box::new(Siege::new(id == "nightshift", s)))
}
struct Foe {
    p: P,
    hp: i32,
    armor: bool,
    flash: f32,
    dir: P,
    origin: f32,
}
struct Bolt {
    p: P,
    v: P,
    age: f32,
    pierce: bool,
}
struct Siege {
    mech: bool,
    foes: Vec<Foe>,
    shots: Vec<Bolt>,
    hero: P,
    aim: P,
    hp: i32,
    stage: usize,
    spawned: usize,
    wait: f32,
    reload: f32,
    pulse: f32,
    shock: P,
    shield: f32,
    flash: f32,
}
impl Siege {
    fn new(mech: bool, s: &mut State) -> Self {
        let mut g = Self {
            mech,
            foes: vec![],
            shots: vec![],
            hero: if mech { P(-2., -1.73) } else { P(0., -6.5) },
            aim: P(0., 1.),
            hp: 8,
            stage: 0,
            spawned: 0,
            wait: 1.39,
            reload: 0.,
            pulse: 0.,
            shock: P::ZERO,
            shield: 0.,
            flash: 0.,
        };
        for k in 0..3 {
            g.add(s);
            g.foes[k].p *= 0.713 + 0.104 * k as f32;
        }
        g
    }
    fn camera(&self) -> Camera {
        if self.mech {
            Camera::at(V(0., 14.4, -11.21), V(0., 0., -0.971), 599.)
        } else {
            Camera::at(V(0., 10.45, -16.93), V(0., 0., 1.58), 679.)
        }
    }
    fn add(&mut self, s: &mut State) {
        let k = self.spawned;
        self.spawned += 1;
        let tough = if self.stage >= 1 {
            k % 3 == 1
        } else {
            k % 5 == 1
        };
        let p = if self.mech {
            let a = (k as f32 * 2.401) + (self.stage as f32 * 1.2) + s.rng.range(-0.236, 0.236);
            P(11.56 * a.cos(), 7.46 * a.sin())
        } else {
            let n = (k * 3 + self.stage * 2) % 7;
            P((n as f32 - 3.) * 3.04 + s.rng.range(-0.44, 0.44), 13.54)
        };
        let hp = if tough {
            5
        } else {
            if self.mech { 2 } else { 3 }
        };
        self.foes.push(Foe {
            p,
            hp,
            armor: tough,
            flash: 0.,
            dir: -p.unit(),
            origin: p.0,
        });
    }
    fn target(&self) -> P {
        let dist = |e: &Foe| if self.mech { e.p.len() } else { e.p.1 + 7. };
        self.foes
            .iter()
            .min_by(|a, b| dist(a).total_cmp(&dist(b)))
            .map(|e| e.p)
            .unwrap_or(P(0., 7.))
    }
    fn burst(&mut self, s: &mut State) {
        if self.pulse > 0. {
            return;
        }
        self.pulse = 7.4;
        self.shield = 1.17;
        self.shock = if self.mech { self.hero } else { P(0., -2.76) };
        for e in &mut self.foes {
            if e.p.dist(self.shock) < if self.mech { 6.34 } else { 10.56 } {
                e.hp -= 3;
                e.flash = 0.124;
                if self.mech {
                    e.p += e.p.unit() * 0.815;
                } else {
                    e.p.1 += 1.46;
                }
            }
        }
        s.sound(47, 0.41, 0., 2);
    }
    fn run(&mut self, s: &mut State) {
        let cam = self.camera();
        self.pulse = (self.pulse - DT).max(0.);
        self.shield -= DT;
        self.reload -= DT;
        self.flash -= DT;
        if self.mech {
            let v = s.input.dir().unit();
            let p = (self.hero + P(v.0, -v.1) * DT * 6.82).clamp(-9.43, -6.07, 9.43, 6.039);
            self.hero = if p.len() < 1.26 { p.unit() * 1.26 } else { p };
        }
        if s.input.hit(Extra) {
            self.burst(s);
        }
        let mouse = s.input.down || s.input.tap;
        let target = if s.input.held(Action) && !mouse {
            self.target()
        } else if s.input.inside {
            cam.floor(s.input.cursor, 0.681)
                .map(V::xz)
                .unwrap_or(self.target())
        } else {
            self.target()
        };
        if (target - self.hero).len() > 0.09 {
            self.aim = (target - self.hero).unit();
        }
        if (mouse || s.input.held(Action)) && self.reload <= 0. {
            let auto = !mouse;
            let factor = if auto { 1.41 } else { 1. };
            self.reload = factor * if self.mech { 0.122 } else { 0.15 };
            self.shots.push(Bolt {
                p: self.hero,
                v: self.aim * if self.mech { 24.92 } else { 31.7 },
                age: 0.,
                pierce: self.shield > 0.,
            });
            s.sound(if self.mech { 58 } else { 46 }, 0.083, 0., 2);
        }
        let speed = (if self.mech { 1.42 } else { 2.02 }) * (1. + 0.164 * self.stage as f32);
        for e in &mut self.foes {
            if e.hp <= 0 {
                continue;
            }
            e.flash -= DT;
            let v = if e.armor { speed * 0.739 } else { speed };
            if self.mech {
                let a = if e.p.len() > 2.7 {
                    0.37 * (s.elapsed * 2.29 + e.origin).sin()
                } else {
                    0.
                };
                e.dir = (-e.p.unit()).rot(a);
                if self.hero.dist(e.p) < 0.876 && self.shield <= 0. {
                    self.hp -= 1;
                    self.flash = 0.245;
                    self.shield = 0.96;
                    e.hp -= 2;
                    e.p += e.p.unit() * 0.7;
                }
            } else {
                let sway = (e.origin * 2.06 + s.elapsed * 1.91).cos();
                e.dir = P(sway * 0.188, -1.).unit();
            }
            e.p += e.dir * v * DT;
            if if self.mech {
                e.p.len() < 1.16
            } else {
                e.p.1 < -5.79
            } {
                self.hp -= if e.armor { 2 } else { 1 };
                e.hp = 0;
                self.flash = 0.27;
                s.sound(39, 0.31, 0., 0);
            }
        }
        self.shots.retain_mut(|a| {
            a.p += a.v * DT;
            a.age += DT;
            if a.age > 1.28 {
                return false;
            }
            for e in &mut self.foes {
                if e.hp <= 0 {
                    continue;
                }
                let size = if self.mech { 0.77 } else { 0.951 };
                if e.p.dist(a.p) < size {
                    e.hp -= if a.pierce { 2 } else { 1 };
                    e.flash = 0.118;
                    return false;
                }
            }
            true
        });
        self.foes.retain(|e| {
            if e.hp > 0 {
                return true;
            }
            if let Some(q) = cam.project(V::at(e.p, 0.675)) {
                s.burst(q, if self.mech { 0xff5b83 } else { GOLD }, 11);
            }
            false
        });
        if self.hp <= 0 {
            s.finish(false, "防线失守", "The line has fallen");
            return;
        }
        self.wait -= DT;
        if self.spawned < 8 + self.stage * 3 {
            if self.wait <= 0. {
                self.add(s);
                self.wait = if self.mech { 1.04 } else { 1.19 } - self.stage as f32 * 0.151;
            }
        } else if self.foes.is_empty() {
            if self.stage == 2 {
                s.finish(true, "三波攻势全部击退", "All three waves repelled");
                return;
            }
            self.stage += 1;
            self.spawned = 0;
            self.wait = 1.42;
            self.hp = (self.hp + 2).min(8);
            self.pulse = 0.;
            s.note(
                "下一波即将到达 · 已修复防线",
                "Next wave inbound · Repairs complete",
            );
        }
    }
    fn desert(&self, w: &mut World, t: f32) {
        w.cuboid(V(0., -0.43, 6.), V(99., 0.841, 68.), 0xedb36e);
        for k in -6..=6 {
            let p = V(k as f32 * 5.2, 0., 25. + (k % 2) as f32 * 2.84);
            w.tube(
                p,
                p + Y * (1.362 + (k * 31 % 7) as f32 * 0.498),
                4.,
                2.26,
                7,
                0xc06b47,
            );
        }
        for side in [-1., 1.] {
            for k in 0..8 {
                let p = V(
                    (12.35 + 0.73 * (k as f32).sin()) * side,
                    0.,
                    -6. + k as f32 * 3.2,
                );
                w.lens(p, V(2.34, 1.18, 1.97), 0xcc8358);
                if k % 2 == 0 {
                    w.pillar(p, 0.221, 2.246, 0x469575);
                    w.bar(p + Y * 1.24, p + X * 0.548 + Y * 1.49, 0.14, 0x389473);
                }
            }
        }
        for lane in -3..=3 {
            for offset in [-0.54, 0.54] {
                let p = V(lane as f32 * 3.04 + offset, 0., 4.09);
                w.cuboid(p, V(0.127, 0.012, 19.89), 0xe19e5d);
            }
        }
        for k in -6..=6 {
            let p = V(k as f32 * 1.574, 0., -6.96);
            w.cuboid(p, V(1.52, 1.58, 0.78), 0x8d694a);
            w.cuboid(p + Y * 0.81, V(1.54, 0.14, 0.782), 0xffd486);
        }
        for a in &self.foes {
            let q = V::at(a.p, 0.);
            let c = if a.flash > 0. {
                WHITE
            } else if a.armor {
                0x593f77
            } else {
                0xc74232
            };
            w.yaw(q, a.dir.0.atan2(a.dir.1), |w| {
                w.disc(Y * 0.022, 0.874, 1.37, 0xb47949);
                w.cuboid(Y * 0.493, V(1.224, 0.516, 1.826), c);
                for side in [-1., 1.] {
                    w.cuboid(X * side * 0.666 + Y * 0.343, V(0.37, 0.6, 2.12), 0x333345);
                    for j in -2..=2 {
                        w.cuboid(
                            V(side * 0.667, 0.637, j as f32 * 0.406),
                            V(0.384, 0.086, 0.186),
                            0x5e5961,
                        );
                    }
                }
                w.pillar(Y * 0.758, 0.573, 0.48, dark(c, 0.09));
                w.pillar(Y * 1.24, 0.276, 0.072, GOLD);
                w.bar(Y * 0.989, Y * 0.989 + Z * 1.42, 0.126, 0x464350);
            });
            for k in 0..4 {
                let u = ((t * 1.29 + k as f32 * 0.25) % 1.) * 1.4;
                w.ball(
                    q + V((k as f32 * 8.).sin() * 0.52, 0.171, 0.99 + u),
                    0.238 - u * 0.155,
                    0xf8d393,
                );
            }
        }
        let p = V::at(self.hero, 0.);
        w.pillar(p, 1.473, 0.544, 0x244158);
        w.pillar(p + Y * 0.527, 1.117, 0.642, 0x3178ad);
        w.pillar(p + Y * 1.17, 0.687, 0.15, 0x6ddfd8);
        let end = p + V::at(self.aim * 2.3, 1.027);
        w.bar(p + Y * 0.96, end, 0.27, INK);
        w.bar(end - V::at(self.aim * 0.382, 0.), end, 0.316, GOLD);
    }

    fn port(&self, w: &mut World, t: f32) {
        w.cuboid(-Y * 0.641, V(61., 0.47, 53.), 0x12274a);
        for k in -8..=8 {
            for j in -5..=5 {
                let p = V(k as f32 * 1.489, -0.113, j as f32 * 1.414);
                let ink = if (k + j) % 2 == 0 { 0x22446a } else { 0x24476f };
                w.cuboid(p, V(1.476, 0.226, 1.396), ink);
                if k % 5 == 0 && j % 2 == 0 {
                    w.cuboid(p + Y * 0.121, V(0.91, 0.041, 0.047), 0x36a7bc);
                }
            }
        }
        for side in [-1., 1.] {
            for k in -4..=4 {
                let p = V(side * 12.458, 0., k as f32 * 1.826);
                w.cuboid(p, V(0.276, 0.26, 1.614), 0xea52b1);
            }
            w.cuboid(V(0., 0.06, 7.693 * side), V(24.9, 0.146, 0.086), AQUA);
        }
        for k in -9..=9 {
            let q = V(k as f32 * 2.673, 0., 12. + (k % 2) as f32 * 1.643);
            let h = 3 + (k * 3i32).unsigned_abs() % 7;
            w.cuboid(q, V(2.56, h as f32 * 1.71, 2.43), 0x221e42);
            for j in 1..=h {
                let p = q + Y * (j as f32 * 0.788) - Z * 1.22;
                let c = if k % 3 == 0 { 0xe54ab4 } else { 0x1d86db };
                w.cuboid(p, V(1.68, 0.164, 0.081), c);
            }
        }
        w.pillar(O, 1.161, 0.49, 0x526ca3);
        w.pillar(Y * 0.48, 0.938, 0.134, AQUA);
        w.tube(Y * 0.61, Y * 2.54, 0.61, 0.19, 7, 0x4c92c7);
        w.ball(Y * 2.66, 0.455, AQUA);
        w.ring(Y * 2.66, 0.784 + 0.113 * (t * 3.).sin(), 0.058, 0x6de6fa);
        for e in &self.foes {
            let q = V::at(e.p, 0.032);
            w.disc(q, 0.856, 0.684, 0x0d213c);
            w.yaw(q, e.dir.0.atan2(e.dir.1), |w| {
                let c = if e.flash > 0. {
                    WHITE
                } else if e.armor {
                    0xfc8642
                } else {
                    0xef3c8b
                };
                w.lens(Y * 0.496, V(0.443, 0.491, 0.59), c);
                w.cuboid(Y * 0.72 + Z * 0.186, V(0.473, 0.192, 0.58), INK);
                for side in [-1., 1.] {
                    w.ball(V(0.146 * side, 0.749, 0.49), 0.097, GOLD);
                    for k in -1..=1 {
                        let v = k as f32;
                        let s = (t * 10.94 + v * 3.41).sin() * side;
                        let knee = V(side * 0.633, 0.49 + s * 0.091, 0.424 * v);
                        w.bar(Y * 0.443, knee, 0.072, 0x9f547d);
                        w.bar(
                            knee,
                            V(side * 0.792, 0.102 + s * 0.09, v * 0.574 + 0.112 * s),
                            0.06,
                            c,
                        );
                    }
                }
            });
        }
        let q = V::at(self.hero, 0.893 + 0.114 * (t * 3.75).sin());
        w.disc(q.flat(0.036), 0.745, 0.628, 0x121d38);
        w.yaw(q, self.aim.0.atan2(self.aim.1), |w| {
            w.lens(O, V(0.514, 0.524, 0.671), 0x93eaff);
            w.lens(V(0., 0.241, 0.24), V(0.403, 0.358, 0.51), 0x236ac5);
            for side in [-1., 1.] {
                let a = X * side * 0.511;
                w.cuboid(a, V(0.374, 0.456, 0.974), WHITE);
                w.cone(a - Y * 0.188, 0.166, -0.547, 0x20e0ee);
                w.bar(a, a + Z * 0.899, 0.118, 0x225088);
            }
        });
        if self.shield > 0. {
            w.group(q.flat(0.068), 0., PI / 2., 0., |w| {
                w.ring(O, 1.143, 0.076, AQUA)
            });
        }
    }
}
impl Scene for Siege {
    fn controls(&self, en: bool) -> &'static str {
        if self.mech {
            tr(
                en,
                "WASD 移动 · 按住鼠标射击或按空格自动瞄准 · E 释放近身脉冲 · 守住信号塔",
                "WASD moves · Hold mouse to fire or Space to auto-aim · E emits a close pulse · Protect the tower",
            )
        } else {
            tr(
                en,
                "按住鼠标瞄准射击，空格自动瞄准 · E 释放防线冲击波 · 拦截三波装甲车",
                "Hold mouse to aim and fire · Space auto-aims · E shocks the front line · Stop three waves",
            )
        }
    }
    fn step(&mut self, s: &mut State) {
        self.run(s)
    }
    fn draw(&self, d: &mut Board, s: &State) {
        let t = s.elapsed;
        let cam = self.camera();
        let (sky, far) = if self.mech {
            (0x110d30, 0x48275c)
        } else {
            (0x65b9e8, 0xfcd495)
        };
        d.gradient(sky, far);
        if !self.mech {
            d.dot(P(699., 81.), 46., 0xffedba);
        }
        let mut w = World::new(d, cam, far, if self.mech { 65. } else { 46. });
        if self.mech {
            self.port(&mut w, t);
        } else {
            self.desert(&mut w, t);
        }
        for a in &self.shots {
            let p = V::at(a.p, 0.711);
            w.bar(
                p,
                p - V::at(a.v * 0.024, 0.),
                0.071,
                if self.mech { AQUA } else { 0xff6514 },
            );
            w.ball(p, 0.151, WHITE);
        }
        if self.pulse > 6.78 {
            let r = (7.4 - self.pulse) * if self.mech { 10.42 } else { 16.19 };
            w.group(V::at(self.shock, 0.131), 0., PI / 2., 0., |w| {
                w.ring(O, r.max(0.11), 0.118, AQUA)
            });
        }
        if self.mech {
            for k in 0..128 {
                let p = P(
                    (k as f32 * 77.3 - t * 81.).rem_euclid(974.),
                    (k as f32 * 183.7 + t * 468.).rem_euclid(561.),
                );
                d.line(p, p - P(-3., 16.), 1., alpha(0xafd3ff, 102));
            }
        }
        for a in &self.foes {
            if let Some(p) = cam.project(V::at(a.p, if self.mech { 1.42 } else { 1.79 })) {
                let max = if a.armor {
                    5.
                } else if self.mech {
                    2.
                } else {
                    3.
                };
                d.meter(
                    p.0 - 17.,
                    p.1,
                    34.,
                    4.,
                    a.hp as f32 / max,
                    if a.armor { GOLD } else { 0xff7769 },
                );
            }
        }
        if let Some(p) = cam.project(V::at(self.hero + self.aim * 2., 1.)) {
            if self.mech {
                d.ring(p, 7., 1.51, WHITE);
            }
        }
        if self.flash > 0. {
            d.rect(0., 0., 960., 540., alpha(RED, (self.flash * 248.) as u8));
        }
        if s.input.inside {
            d.ring(s.input.cursor, 14., 2., WHITE);
            d.dot(s.input.cursor, 4., RED);
        }
        let power = if self.pulse <= 0. {
            s.t("就绪", "Ready").to_owned()
        } else {
            format!("{:.1} s", self.pulse)
        };
        d.hud(
            &format!(
                "{}  {} / 3    {}  {} / 8",
                s.t("波次", "Wave"),
                self.stage + 1,
                s.t("防线", "Base"),
                self.hp.max(0)
            ),
            &format!("E    {}  {power}", s.t("脉冲", "Pulse")),
        );
        d.meter(32., 64., 137., 6., self.hp as f32 / 8., AQUA);
        d.meter(805., 64., 123., 6., 1. - self.pulse / 7.4, GOLD);
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn defend_or_lose_both_bases() {
        for mech in [true, false] {
            for defend in [false, true] {
                for seed in [238, 5, 7129] {
                    let mut s = State::new(true, 0, seed);
                    s.phase = Phase::Running;
                    let mut g = Siege::new(mech, &mut s);
                    s.input.key(Action, defend);
                    for _ in 0..60 * 81 {
                        s.input.key(
                            Extra,
                            defend
                                && g.pulse <= 0.
                                && g.foes
                                    .iter()
                                    .any(|a| if mech { a.p.len() < 4. } else { a.p.1 < 4. }),
                        );
                        g.step(&mut s);
                        s.input.reset();
                        s.elapsed += DT;
                        if s.phase != Phase::Running {
                            break;
                        }
                    }
                    assert_eq!(
                        s.phase,
                        if defend { Phase::Won } else { Phase::Lost },
                        "mech={mech} wave {} hp {} t {}",
                        g.stage,
                        g.hp,
                        s.elapsed
                    );
                }
            }
        }
    }
}
