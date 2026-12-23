use super::*;
pub(super) fn make(id: &str, _: &mut State) -> Option<Box<dyn Scene>> {
    Some(match id {
        "skyport" => Box::new(Plane {
            p: P::ZERO,
            v: P::ZERO,
            course: 0.,
            next: 0,
            passed: 0,
        }),
        "inkflight" => Box::new(Kite {
            y: 270.,
            lift: 0.,
            distance: 0.,
            index: 0,
            hits: 0,
            tail: [270.; 16],
        }),
        _ => return None,
    })
}
fn results(s: &mut State, c: usize, n: usize) {
    s.finish(
        c >= 12,
        &format!("穿过了 {c} / {n} 道风环"),
        &format!("{c} / {n} rings cleared"),
    );
}
struct Plane {
    p: P,
    v: P,
    course: f32,
    next: usize,
    passed: usize,
}
impl Plane {
    fn gate(i: usize) -> V {
        let n = i as f32;
        V(
            (n * 1.56).sin() * 5.7,
            (n * 0.93).sin() * 3.26,
            33. + i as f32 * 29.,
        )
    }
    fn airframe(&self, w: &mut World, s: &State) {
        w.group(
            V(self.p.0, self.p.1, 0.),
            self.v.0 * 0.015,
            self.v.1 * 0.043,
            -self.v.0 * 0.083,
            |w| {
                w.tube(V(0., 0., 0.82), V(0., 0., -1.81), 0.44, 0.135, 10, 0xef4933);
                w.tube(V(0., 0., 0.81), V(0., 0., 1.21), 0.44, 0.36, 10, 0xffbd42);
                w.lens(V(0., 0.33, 0.17), V(0.31, 0.28, 0.45), 0x32647a);
                for height in [-0.24, 0.78] {
                    w.cuboid(V(0., height, 0.43), V(5.76, 0.13, 0.88), 0xeb4728);
                    for side in [-1., 1.] {
                        w.cuboid(V(side * 2.38, height, 0.43), V(0.35, 0.15, 0.9), WHITE);
                        w.lens(V(side * 2.88, height, 0.43), V(0.32, 0.071, 0.44), 0xffad32);
                    }
                }
                for side in [-1., 1.] {
                    for z in [0.06, 0.77] {
                        w.bar(V(side * 2., -0.21, z), V(side * 2., 0.77, z), 0.041, INK);
                    }
                    w.bar(V(0., -0.31, 0.62), V(side * 0.65, -0.86, 0.62), 0.057, INK);
                    w.tube(
                        V(side * 0.58, -0.86, 0.62),
                        V(side * 0.73, -0.86, 0.62),
                        0.23,
                        0.23,
                        10,
                        INK,
                    );
                }
                w.cuboid(V(0., 0., -1.43), V(2.03, 0.075, 0.56), 0xffb335);
                w.lens(V(0., 0.36, -1.5), V(0.105, 0.56, 0.41), 0xe53e31);
                w.cuboid(V(0., 0.42, -1.5), V(0.23, 0.14, 0.75), WHITE);
                w.group(V(0., 0., 1.29), 0., 0., s.elapsed * 26., |w| {
                    w.cuboid(O, V(0.16, 2.64, 0.063), INK);
                    w.ball(O, 0.174, 0xffdc78);
                });
            },
        );
    }
}
impl Scene for Plane {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "方向键或 WASD 调整航向和高度 · 对准金色光环中心",
            "Arrows or WASD to steer and climb · Aim for the gold ring",
        )
    }
    fn step(&mut self, s: &mut State) {
        let dir = s.input.dir();
        let goal = P(dir.0 * 9.3, -dir.1 * 7.5);
        self.v += (goal - self.v) * (DT * 5.56);
        self.p = (self.p + self.v * DT).clamp(-10., -6., 10., 6.);
        self.course += 15.4 * DT;
        let V(x, y, z) = Self::gate(self.next);
        if self.course >= z {
            self.next += 1;
            if self.p.dist(P(x, y)) < 2.33 {
                self.passed += 1;
                s.sound(76, 0.26, 0., 0);
                s.burst(P(480., 320.), GOLD, 10);
            } else {
                s.note("错过一道光环", "Ring missed");
            }
            if self.next == 18 {
                results(s, self.passed, 18);
            }
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        d.gradient(0x2e9bdb, 0xfce9cb);
        d.dot(P(785., 104.), 52., 0xffe99d);
        let eye = V(self.p.0 * 0.82, self.p.1 * 0.85 + 2.2, -10.47);
        let cam = Camera::at(eye, V(self.p.0 * 0.66, self.p.1 * 0.67 + 0.03, 8.), 519.);
        let mut w = World::new(d, cam, 0xcce6ee, 126.);
        for i in 0..42 {
            let a = i as f32;
            let p = V(
                (i * 337 % 107) as f32 - 53.,
                (i * 73 % 29) as f32 - 18.,
                (a * 11.4 - self.course).rem_euclid(119.) - 5.,
            );
            if !w.visible(p, 8.) {
                continue;
            }
            if i % 3 == 2 && p.0.abs() > 12. {
                w.tube(p, p - Y * 6., 4.91, 0.79, 8, 0x926751);
                w.pillar(p - Y * 0.22, 5., 0.31, 0x71be71);
                w.house(p, 1.52, 0xe07e41, 0xf8e8b3, true);
                w.pine(p + X * 2.7, 3.4, 0x338479, false);
                w.pine(p - X * 2., 2.41, 0x27947e, false);
            } else if p.0.abs() > 16. || p.1 < -8. {
                for k in -1..=1 {
                    w.lens(
                        p + X * k as f32 * 3.,
                        V(4.8, if k == 0 { 2.8 } else { 1.9 }, 3.8),
                        0xf6f9fb,
                    );
                }
            }
        }
        for j in self.next..(self.next + 5).min(18) {
            let center = Self::gate(j) - Z * self.course;
            w.unlit = true;
            w.ring(
                center,
                2.63,
                0.31,
                if j == self.next { 0xffb11b } else { WHITE },
            );
            w.ring(center - Z * 0.06, 2.48, 0.079, 0xfff5ac);
            if j == self.next {
                for i in 0..8 {
                    let a = i as f32 * TAU / 8. + s.elapsed * 0.8;
                    w.ball(center + V(a.cos(), a.sin(), 0.) * 2.82, 0.109, WHITE);
                }
            }
            w.unlit = false;
        }
        self.airframe(&mut w, s);
        let V(x, y, _) = Self::gate(self.next);
        let delta = P(x, y) - self.p;
        let radar = P(860., 438.);
        d.dot(radar, 66., alpha(INK, 173));
        d.ring(radar, 63., 1., alpha(WHITE, 145));
        d.ring(
            radar + P(delta.0, -delta.1).clamp(-12., -9., 12., 9.) * 3.2,
            9.,
            3.,
            GOLD,
        );
        d.poly(
            &[
                radar - P(10., 0.),
                radar - P(0., 6.),
                radar + P(10., 0.),
                radar + P(0., 1.),
            ],
            WHITE,
        );
        d.hud(
            &format!("{}  {} / 12", s.t("穿环", "Cleared"), self.passed),
            &format!("{}  {} / 18", s.t("航程", "Course"), self.next),
        );
    }
}
struct Kite {
    y: f32,
    lift: f32,
    distance: f32,
    index: usize,
    hits: usize,
    tail: [f32; 16],
}
impl Kite {
    fn gate(i: usize) -> P {
        let t = i as f32;
        P(
            341. + 292. * t,
            256. + (t * 1.43).sin() * 115. + (t * 3.3).cos() * 39.,
        )
    }
    fn mountain(d: &mut Board, x: f32, y: f32, r: f32, h: f32, c: u32, n: usize) {
        let mut pts = vec![P(x - r, y)];
        for i in 0..=36 {
            let t = i as f32 / 18. - 1.;
            let height = (1. - t.abs().powf(1.41)).powf(2.26);
            let noise = (i as f32 * 1.34 + n as f32).sin() * 0.05 + (i as f32 * 3.6).cos() * 0.025;
            pts.push(P(x + r * t, y - h * (height + noise)));
        }
        pts.push(P(x + r, y));
        d.poly(&pts, c);
        for k in 0..8 {
            let z = x + r * (k as f32 * 0.05 - 0.11);
            d.curve(
                P(z, y - h * (0.79 + k as f32 * 0.02)),
                P(z - r * 0.16, y - h * 0.43),
                P(z - r * 0.42, y),
                1.8,
                alpha(INK, 11),
            );
        }
    }
}
impl Scene for Kite {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "按住空格、上键或鼠标让纸鸢上升，松开下降 · 下键俯冲",
            "Hold Space, Up or mouse to climb · Release to descend · Down to dive",
        )
    }
    fn step(&mut self, s: &mut State) {
        let i = &s.input;
        let force = if i.held(Action) || i.held(Up) || i.down {
            -167.
        } else if i.held(Down) {
            224.
        } else {
            117.
        };
        self.lift += (force + 29. * (s.elapsed * 1.47).sin() - self.lift) * 4.21 * DT;
        self.y = (self.y + self.lift * DT).clamp(38., 490.);
        self.distance += 171. * DT;
        self.tail.rotate_right(1);
        self.tail[0] = self.y;
        let p = Self::gate(self.index);
        if self.distance >= p.0 {
            if (self.y - p.1).abs() <= 60. {
                self.hits += 1;
                s.sound(72, 0.37, 0., 3);
                s.burst(P(205., p.1), 0xbf4936, 11);
            }
            self.index += 1;
            if self.index == 20 {
                results(s, self.hits, 20);
            }
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        d.gradient(0xf9f5e5, 0xd1ddca);
        d.dot(P(741., 121.), 55., 0xd36546);
        for k in 0..7 {
            let x = 160. + k as f32 * 97. - (self.distance * 0.04).rem_euclid(340.);
            let y = 98. + (k * 29 % 74) as f32;
            let p = P(x, y);
            d.curve(p - P(10., 4.), p, p + P(0., 4.), 2., 0x6f736b);
            d.curve(p + P(0., 4.), p + P(6., -4.), p + P(13., -3.), 2., 0x6f736b);
        }
        for layer in 0..3 {
            for j in 0..7 {
                let x = (j as f32 * 261. - self.distance * [0.11, 0.24, 0.42][layer])
                    .rem_euclid(1827.)
                    - 410.;
                let h = (306. - layer as f32 * 76.) + (j * 97 % 123) as f32;
                Self::mountain(
                    d,
                    x,
                    529. + layer as f32 * 11.,
                    231.,
                    h,
                    [0xc3d1c6, 0x8ca7a0, 0x567876][layer],
                    j,
                );
            }
        }
        d.rect(0., 460., 960., 80., 0x83a59d);
        for j in 0..86 {
            let x = (j as f32 * 139. - self.distance * 0.34).rem_euclid(1011.) - 33.;
            let y = 465. + (j * 67 % 78) as f32;
            d.line(P(x, y), P(x + 32., y), 1., alpha(WHITE, 87));
        }
        for j in self.index..(self.index + 3).min(20) {
            let p = Self::gate(j) + P(205. - self.distance, 0.);
            d.ring(p, 59., 7., 0xfaf2ce);
            d.ring(p, 61., 2., 0xc8873e);
            for k in 0..8 {
                d.dot(
                    p + P::polar(k as f32 * PI / 4. + s.elapsed * 0.5, 60.),
                    3.4,
                    0xbe5236,
                );
            }
        }
        let p = P(205., self.y);
        let q = |x: f32, y: f32| p + P(x, y).rot(self.lift * 0.0019);
        for i in 0..15 {
            let a = P(
                190. - 9. * i as f32,
                self.tail[i] + 6. * (s.elapsed * 4. - i as f32 * 0.44).sin(),
            );
            let b = P(
                a.0 - 9.,
                self.tail[i + 1] + 6. * (s.elapsed * 4. - (i + 1) as f32 * 0.44).sin(),
            );
            d.line(a, b, 2.1, 0x9c4635);
            if i % 4 == 3 {
                d.poly(&[a, a + P(-13., -6.), a + P(-11., 7.)], 0xdf6845);
            }
        }
        let pts = [q(42., 0.), q(0., -36.), q(-38., 0.), q(0., 36.)];
        for i in 0..4 {
            d.poly(
                &[p, pts[i], pts[(i + 1) % 4]],
                if i % 2 == 0 { 0xdb482c } else { 0xffc462 },
            );
            d.line(pts[i], pts[(i + 1) % 4], 1.7, 0x562b22);
        }
        d.dot(p, 6., WHITE);
        d.dot(p, 3., 0xaf392f);
        d.hud(
            &format!("{}  {} / 12", s.t("穿环", "Cleared"), self.hits),
            &format!("{}  {} / 20", s.t("风环", "Rings"), self.index),
        );
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn fly_both_courses() {
        let mut s = State::new(false, 0, 19);
        s.phase = Phase::Running;
        let mut p = Plane {
            p: P::ZERO,
            v: P::ZERO,
            next: 0,
            passed: 0,
            course: 0.,
        };
        while s.phase == Phase::Running && s.elapsed < 40. {
            let V(x, y, _) = Plane::gate(p.next);
            let aim = P(x, y) - p.p - p.v * 0.158;
            s.input.key(Left, aim.0 < -0.12);
            s.input.key(Right, aim.0 > 0.12);
            s.input.key(Down, aim.1 < -0.13);
            s.input.key(Up, aim.1 > 0.13);
            s.elapsed += DT;
            p.step(&mut s);
            s.input.reset();
        }
        assert_eq!(s.phase, Phase::Won);
        s = State::new(true, 0, 34);
        s.phase = Phase::Running;
        let mut kite = Kite {
            y: 270.,
            lift: 0.,
            distance: 0.,
            index: 0,
            hits: 0,
            tail: [270.; 16],
        };
        while s.phase == Phase::Running && s.elapsed < 40. {
            let y = Kite::gate(kite.index).1;
            let gap = kite.y + kite.lift * 0.18 - y;
            s.input.key(Up, gap > 0.);
            s.input.key(Down, gap < -48.);
            s.elapsed += DT;
            kite.step(&mut s);
            s.input.reset();
        }
        assert_eq!(s.phase, Phase::Won);
    }
}
