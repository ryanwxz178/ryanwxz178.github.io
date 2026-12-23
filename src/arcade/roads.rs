use super::*;
pub(super) fn make(id: &str, _: &mut State) -> Option<Box<dyn Scene>> {
    Some(match id {
        "downhill" | "switchback" => Box::new(Slope::new(id == "switchback")),
        "ridge" => Box::new(Ridge::new()),
        "sunset" => Box::new(Coast::new()),
        _ => return None,
    })
}
fn sunlit(d: &mut Board, t: f32, night: bool) {
    if night {
        d.gradient(0x0f183c, 0x8e5695);
        d.dot(P(750., 107.), 48., 0xfcecc7);
        d.dot(P(765., 94.), 42., 0x2b2553);
        for i in 0..120 {
            let p = P((i * 211 % 960) as f32, (i * 173 % 260) as f32);
            d.dot(
                p,
                1.35,
                alpha(WHITE, (175. + 69. * (i as f32 + t * 1.6).sin()) as u8),
            );
        }
    } else {
        d.gradient(0x5bbde4, 0xffedae);
        d.dot(P(697., 99.), 43., 0xffedb4);
        for i in 0..6 {
            let x = (i as f32 * 212. + t * 1.6).rem_euclid(1200.) - 122.;
            let y = 54. + (i * 31 % 93) as f32;
            d.oval(P(x, y), 98., 11., alpha(WHITE, 170));
            d.oval(P(x - 6., y - 13.), 54., 19., alpha(WHITE, 158));
        }
    }
    for i in 0..15 {
        let x = i as f32 * 97. - 202.;
        let y = 93. + (i * 37 % 73) as f32;
        d.poly(
            &[P(x - 215., 325.), P(x, y), P(x + 171., 325.)],
            if night {
                [0x363569, 0x403670][i % 2]
            } else {
                [0x6c9ca1, 0x7596af][i % 2]
            },
        );
        d.poly(
            &[P(x, y), P(x + 171., 325.), P(x + 52., 325.)],
            if night { 0x292956 } else { 0x72879e },
        );
        if !night {
            d.poly(
                &[
                    P(x, y),
                    P(x - 0.22 * (325. - y), y + 44.),
                    P(x - 8., y + 25.),
                    P(x + 17., y + 44.),
                    P(x + 32., y + 45.),
                ],
                0xf4f3dd,
            );
        }
    }
}
fn car(w: &mut World, p: V, heading: f32, pitch: f32, c: u32) {
    w.group(p, heading, pitch, 0., |w| {
        w.cuboid(Y * 0.57, V(2.22, 0.65, 3.99), c);
        w.cuboid(V(0., 0.96, 0.), V(2.02, 0.25, 3.62), c);
        w.cuboid(V(0., 1.24, -0.25), V(1.81, 0.66, 1.94), 0x142338);
        w.cuboid(V(0., 1.65, -0.25), V(1.92, 0.14, 1.98), 0xffe4b1);
        w.cuboid(V(0., 0.36, -2.), V(2.19, 0.17, 0.15), 0xe9d8c2);
        w.cuboid(V(0., 0.61, -2.02), V(0.68, 0.23, 0.07), 0xf8c754);
        for side in [-1., 1.] {
            for z in [-1.24, 1.24] {
                w.tube(
                    V(side * 0.88, 0.36, z),
                    V(side * 1.15, 0.36, z),
                    0.38,
                    0.38,
                    12,
                    0x101623,
                );
                w.tube(
                    V(side * 1.15, 0.36, z),
                    V(side * 1.16, 0.36, z),
                    0.19,
                    0.19,
                    10,
                    0xffe7c2,
                );
                w.cuboid(
                    V(side * 0.86, 1.33, -0.25 + 0.71 * z),
                    V(0.14, 0.62, 0.15),
                    c,
                );
            }
            w.cuboid(V(side * 0.75, 0.71, -2.04), V(0.54, 0.22, 0.115), 0xff3e46);
            w.ball(V(side * 0.74, 0.68, 2.), 0.193, 0xffefac);
            w.cuboid(V(side * 1.09, 1.29, 0.55), V(0.37, 0.2, 0.12), c);
        }
    });
}
fn rider(w: &mut World, base: V, yaw: f32, pitch: f32, lean: f32, phase: f32) {
    w.group(base, yaw, pitch, lean, |w| {
        let front = V(0., 0.48, 0.91);
        let back = V(0., 0.48, -0.91);
        for axle in [front, back] {
            w.yaw(axle, PI * 0.5, |w| {
                for z in [-0.062, 0.062] {
                    w.ring(Z * z, 0.493, 0.095, 0x222631);
                }
                for k in 0..16 {
                    let a = phase + k as f32 * TAU / 16.;
                    let b = phase + (k + 1) as f32 * TAU / 16.;
                    let u = V(a.cos(), a.sin(), 0.) * 0.492;
                    let v = V(b.cos(), b.sin(), 0.) * 0.492;
                    w.quad(
                        u - Z * 0.064,
                        v - Z * 0.064,
                        v + Z * 0.064,
                        u + Z * 0.064,
                        0x292733,
                    );
                    if k % 2 == 0 {
                        w.bar(O, u, 0.011, 0xcad4da);
                    }
                }
            });
        }
        let saddle = V(0., 1.27, -0.34);
        let crank = V(0., 0.46, 0.06);
        let bar = V(0., 1.33, 0.63);
        for (a, b) in [
            (saddle, crank),
            (back, crank),
            (saddle, back),
            (bar, front),
            (saddle, bar - Y * 0.19),
            (crank, bar - Y * 0.19),
        ] {
            w.bar(a, b, 0.043, 0xe03824);
        }
        w.bar(bar - X * 0.44, bar + X * 0.44, 0.044, INK);
        w.lens(saddle, V(0.16, 0.069, 0.27), INK);
        let pelvis = saddle + Y * 0.164;
        let shoulders = V(0., 2.01, 0.19);
        w.tube(pelvis, shoulders, 0.226, 0.325, 8, 0x22729f);
        w.lens(
            shoulders - Y * 0.19 - Z * 0.27,
            V(0.21, 0.38, 0.164),
            0xee8b28,
        );
        w.lens(pelvis, V(0.257, 0.19, 0.23), INK);
        let head = shoulders + V(0., 0.24, 0.19);
        w.ball(head, 0.239, 0xd38d5d);
        w.lens(head + Y * 0.12, V(0.303, 0.226, 0.336), 0xffb925);
        w.cuboid(head + V(0., 0.096, 0.29), V(0.48, 0.051, 0.24), 0xf56b26);
        for side in [-1., 1.] {
            let hip = pelvis + X * (side * 0.167);
            let a = phase * 0.56 + if side > 0. { PI } else { 0. };
            let pedal = crank + V(0.226 * side, 0.199 * a.cos(), 0.199 * a.sin());
            let knee = hip.mix(pedal, 0.5) + Z * (0.278 + 0.15 * a.cos());
            w.bar(hip, knee, 0.128, 0x20324a);
            w.bar(knee, pedal, 0.092, 0xcb8155);
            w.cuboid(pedal, V(0.19, 0.13, 0.32), WHITE);
            w.bar(crank, pedal, 0.032, INK);
            let shoulder = shoulders + X * (side * 0.258);
            let elbow = V(0.401 * side, 1.65, 0.21);
            let hand = bar + X * 0.38 * side;
            w.bar(shoulder, elbow, 0.11, 0x246595);
            w.bar(elbow, hand, 0.079, 0xd49164);
            w.ball(hand, 0.105, INK);
            w.bar(
                head + V(side * 0.12, 0.14, -0.272),
                head + V(side * 0.13, 0.3, -0.079),
                0.032,
                INK,
            );
        }
    });
}
struct Slope {
    car: bool,
    z: f32,
    x: f32,
    v: f32,
    roll: f32,
    next: usize,
    picked: usize,
    health: i32,
    hit: f32,
}
impl Slope {
    fn new(car: bool) -> Self {
        Self {
            car,
            z: 0.,
            x: 0.,
            v: if car { 16. } else { 11. },
            roll: 0.,
            next: 0,
            picked: 0,
            health: 3,
            hit: 0.,
        }
    }
    fn gap(&self) -> f32 {
        if self.car { 34. } else { 26. }
    }
    fn path(&self, z: f32) -> V {
        let f = z + self.z;
        let x = 6. * (f * 0.051).sin() + 1.38 * (f * 0.093).cos();
        let y = if self.car {
            1.52 * (f * 0.062).sin()
        } else {
            -0.121 * f + 0.62 * (f * 0.125).sin()
        };
        V(x, y, z)
    }
    fn lane(k: usize) -> f32 {
        [
            0., -2.7, 1.9, 2.74, -1.3, 0., -2.3, 2., -1., -2.6, 1., 2.9, 1.2, -2.3,
        ][k % 14]
    }
    fn gate_z(&self, k: usize) -> f32 {
        (k + 1) as f32 * self.gap() - self.z
    }
    fn terrain(&self, w: &mut World) {
        for n in -6..=31 {
            let z = 3. * n as f32 - self.z.rem_euclid(3.);
            let k = ((z + self.z) / 3.).round() as i32;
            let (a, b) = (self.path(z), self.path(z + 3.));
            let strip = |w: &mut World, x: f32, y: f32, h: f32, c: u32| {
                let p = X * x + Y * h;
                let q = X * y + Y * h;
                w.quad(a + p, a + q, b + q, b + p, c);
            };
            strip(
                w,
                -5.5,
                5.5,
                0.,
                if self.car {
                    0x42405c
                } else if k % 2 == 0 {
                    0xd2a36a
                } else {
                    0xd9a86b
                },
            );
            if self.car && k % 2 == 0 {
                strip(w, -0.075, 0.075, 0.025, 0xffcd5c);
            }
            for side in [-1., 1.] {
                let q = X * side;
                strip(
                    w,
                    5.5 * side,
                    18. * side,
                    -0.012,
                    if self.car {
                        0x242849
                    } else if k % 2 == 0 {
                        0x82b565
                    } else {
                        0x79ad5e
                    },
                );
                if self.car {
                    strip(
                        w,
                        5.12 * side,
                        5.5 * side,
                        0.021,
                        if k % 2 == 0 { 0xe68370 } else { 0xf5d5b9 },
                    );
                    if k % 4 == 0 {
                        let pole = a + q * 6.;
                        w.bar(pole, pole + Y * 4.1, 0.093, 0x1d2541);
                        w.bar(pole + Y * 4.04, pole + Y * 4.29 - q * 1.53, 0.07, 0x282942);
                        w.lens(pole + Y * 4.22 - q * 1.61, V(0.49, 0.146, 0.25), GOLD);
                        w.disc(a + q * 4.67 + Y * 0.09, 1.88, 1.01, 0x564e6c);
                    }
                } else {
                    let p = a + q * 5.65;
                    w.bar(p, p + Y * 0.63, 0.095, 0x805235);
                    w.bar(p + Y * 0.56, b + q * 5.65 + Y * 0.56, 0.081, 0xa56e40);
                    strip(w, side * 1.14, side * 1.45, 0.02, 0xc28f57);
                }
                let p = a + q * (7.1 + (k * 41).rem_euclid(7) as f32 * 0.78);
                let height = 3.76 + (k * 33).rem_euclid(5) as f32 * 0.64;
                w.pine(
                    p,
                    height,
                    if self.car {
                        0x254267
                    } else if k % 3 == 0 {
                        0x2b7650
                    } else {
                        0x379655
                    },
                    false,
                );
            }
        }
    }
}
impl Scene for Slope {
    fn controls(&self, en: bool) -> &'static str {
        if self.car {
            tr(
                en,
                "左右控制方向 · 上加速，下减速 · 经过亮星收集，避开路锥",
                "Steer left/right · Up Throttle · Down Brake · Collect stars and avoid cones",
            )
        } else {
            tr(
                en,
                "左右移动车把 · 上加速，下减速 · 穿过旗门，避开石头",
                "Steer left/right · Up Accelerate · Down Brake · Pass the flags and dodge rocks",
            )
        }
    }
    fn step(&mut self, s: &mut State) {
        let dir = s.input.dir();
        self.hit -= DT;
        let base = if self.car { 17.6 } else { 12.1 };
        self.v = approach(self.v, base - dir.1 * base * 0.43, 10. * DT);
        self.roll += (dir.0 - self.roll) * 8. * DT;
        self.x = (self.x + self.roll * DT * 8.9).clamp(-4.81, 4.81);
        self.z += DT * self.v;
        if self.next < 14 && self.gate_z(self.next) <= 0. {
            let target = Self::lane(self.next);
            if (self.x - target).abs() < if self.car { 1.43 } else { 1.76 } {
                self.picked += 1;
                s.sound(65 + (self.picked % 5) as u8 * 2, 0.22, 0., 1);
                s.burst(P(480., 344.), GOLD, 9);
            } else if target.abs() > 1.2 && (self.x + target * 0.89).abs() < 1.13 {
                self.health -= 1;
                self.hit = 0.56;
                self.v *= 0.37;
                s.sound(43, 0.17, 0., 2);
                if self.health == 0 {
                    s.finish(false, "车辆受损，比赛结束", "Vehicle damage limit reached");
                }
            }
            self.next += 1;
        }
        if self.z >= 15. * self.gap() {
            let n = self.picked;
            s.finish(
                n >= 8,
                &format!("到达终点，完成了 {n} / 14"),
                &format!("Finish line reached · {n} / 14"),
            );
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        sunlit(d, s.elapsed, self.car);
        let p = self.path(0.) + X * self.x;
        let cam = if self.car {
            Camera::at(
                p + V(0., 4.39, -9.6),
                self.path(11.) + Y * 0.21 + X * self.x * 0.4,
                522.,
            )
        } else {
            Camera::at(
                p + V(-2.24, 3.34, -6.34),
                self.path(5.) + Y * 0.54 + X * self.x * 0.63,
                529.,
            )
        };
        let mut w = World::new(d, cam, if self.car { 0x615486 } else { 0xc9e8df }, 107.);
        self.terrain(&mut w);
        for i in self.next..14 {
            let z = self.gate_z(i);
            if z > 92. {
                break;
            }
            let mid = self.path(z);
            let target = Self::lane(i);
            let q = mid + X * target;
            let side = mid - X * (target * 0.89);
            if self.car {
                w.group(
                    q + Y * (1.42 + 0.14 * (4. * s.elapsed).sin()),
                    0.59 * (s.elapsed * 2.5).sin(),
                    0.,
                    0.,
                    |w| {
                        let verts: [V; 10] = std::array::from_fn(|i| {
                            let a = i as f32 * PI / 5.;
                            V(a.sin(), a.cos(), 0.) * if i % 2 == 0 { 1.03 } else { 0.5 }
                        });
                        for k in 0..10 {
                            w.tri(
                                verts[k],
                                verts[(k + 1) % 10],
                                -Z * 0.28,
                                if k % 2 == 0 { 0xffbf22 } else { 0xffeb65 },
                            );
                        }
                    },
                );
                w.disc(q + Y * 0.07, 0.75, 0.41, 0x95744e);
                if target.abs() > 1.2 {
                    w.cuboid(side + Y * 0.09, V(1.02, 0.16, 1.02), 0xfb6832);
                    w.cone(side, 0.52, 1.43, 0xff6428);
                    w.tube(side + Y * 0.56, side + Y * 0.88, 0.348, 0.221, 8, WHITE);
                }
            } else {
                for sign in [-1., 1.] {
                    let a = q + X * (sign * 1.76);
                    w.bar(a, a + Y * 2.8, 0.067, WHITE);
                    w.tri(
                        a + Y * 2.81,
                        a + Y * 1.85,
                        a + Y * 2.36 + X * sign * 0.92,
                        if sign > 0. { BLUE } else { RED },
                    );
                }
                if target.abs() > 1.2 {
                    w.lens(side, V(1.08, 0.93, 0.96), 0x7b7a76);
                }
            }
        }
        let limit = self.gate_z(14);
        if limit < 90. {
            let end = self.path(limit);
            for i in [-1., 1.] {
                w.pillar(end + X * i * 5., 0.13, 5.6, 0xff573f);
            }
            for k in 0..16 {
                w.cuboid(
                    end + V(k as f32 * 0.625 - 4.68, 5.34, 0.),
                    V(0.625, 0.71, 0.136),
                    if k % 2 == 0 { WHITE } else { INK },
                );
            }
        }
        let dir = self.path(0.3) - self.path(-0.3);
        let yaw = dir.0.atan2(dir.2) + self.roll * 0.19;
        let pitch = dir.1.atan2(dir.2);
        if self.car {
            car(
                &mut w,
                p + Y * 0.045,
                yaw,
                pitch,
                if self.hit > 0. { RED } else { 0xead046 },
            );
        } else {
            rider(
                &mut w,
                p + Y * 0.057,
                yaw,
                pitch,
                -self.roll * 0.34,
                self.z * 2.1,
            );
        }
        if self.hit > 0. {
            d.rect(0., 0., 960., 540., alpha(RED, (self.hit * 119.) as u8));
        }
        let name = if self.car {
            s.t("星星", "Stars")
        } else {
            s.t("旗门", "Gates")
        };
        d.hud(
            &format!("{name}  {} / 8", self.picked),
            &format!("{:.0} km/h   ·   {} / 3", self.v * 3.6, self.health),
        );
        d.meter(336., 33., 288., 8., self.z / (15. * self.gap()), GOLD);
        if self.next < 14 {
            let target = Self::lane(self.next);
            let x = 480. + target * 23.;
            d.round(337., 487., 286., 34., 17., alpha(INK, 188));
            d.rect(x - 29., 497., 58., 13., 0x479867);
            d.dot(P(480. + self.x * 23., 504.), 7., WHITE);
        }
    }
}

struct Ridge {
    distance: f32,
    speed: f32,
    y: f32,
    vy: f32,
    badges: usize,
    last: usize,
    lives: i32,
    hit: f32,
}
impl Ridge {
    fn new() -> Self {
        Self {
            distance: 0.,
            speed: 194.,
            y: 0.,
            vy: 0.,
            badges: 0,
            last: 0,
            lives: 3,
            hit: 0.,
        }
    }
    fn floor(x: f32) -> f32 {
        375. + 38. * (x * 0.0067).sin() + 19. * (x * 0.011).cos()
    }
    fn at(k: usize) -> f32 {
        350. + k as f32 * 423.
    }
    fn bike(&self, d: &mut Board, s: &State) {
        let x = self.distance;
        let y = Self::floor(x) - 28. - self.y;
        let angle =
            ((Self::floor(x + 37.) - Self::floor(x - 37.)) / 74.).atan() - self.vy * 0.00054;
        let q = |u: f32, v: f32| P(212., y) + P(u, v).rot(angle);
        let crank = q(-4., -1.);
        d.oval(P(212., Self::floor(x) - 2.), 58., 7., alpha(0x382c2d, 81));
        for x in [-37., 37.] {
            let p = q(x, 0.);
            d.ring(p, 24., 6., INK);
            d.ring(p, 21., 2., 0x90a9a4);
            for k in 0..9 {
                d.line(
                    p,
                    p + P::polar(k as f32 * TAU / 9. + self.distance / 24., 21.),
                    1.,
                    0x486c76,
                );
            }
            d.dot(p, 4., INK);
        }
        let saddle = q(-14., -36.);
        let bar = q(24., -36.);
        for (a, b) in [
            (crank, q(-37., 0.)),
            (crank, saddle),
            (saddle, q(-37., 0.)),
            (saddle, bar),
            (bar, crank),
            (bar, q(37., 0.)),
        ] {
            d.line(a, b, 4., 0xe34928);
        }
        let hips = saddle - P(0., 6.);
        let shoulder = q(9., -69.);
        let a = self.distance / 37.;
        for side in [1., -1.] {
            let foot = crank + P::polar(a + side * PI / 2., 11.);
            let knee = foot.mix(hips, 0.52) + P(18. + 7. * a.cos() * side, 0.);
            d.line(crank, foot, 3., INK);
            d.line(hips, knee, 11., 0x364159);
            d.line(knee, foot, 7., 0xd4935a);
            d.line(foot, foot + P(9., 0.), 6., WHITE);
        }
        d.line(
            hips,
            shoulder,
            23.,
            if self.hit > 0. { RED } else { 0x1b7791 },
        );
        d.line(hips - P(5., 7.), shoulder - P(13., 8.), 14., 0xf79f29);
        d.line(shoulder, q(11., -48.), 8., 0xe8ac69);
        d.line(q(11., -48.), bar, 8., 0xe8ac69);
        d.dot(bar, 6., INK);
        let head = q(19., -82.);
        d.dot(head, 13., 0xf6b66f);
        d.oval(head - P(2., 8.), 16., 10., GOLD);
        d.line(head + P(0., -4.), head + P(18., -3.), 5., 0xed7c1a);
        d.dot(head + P(9., 2.), 2., INK);
        let _ = s;
    }
}
impl Scene for Ridge {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "空格或点击跳跃 · 碰到路障前提前起跳拿徽章 · 左右调速",
            "Space or click to jump for badges just before an obstacle · Left/right to change speed",
        )
    }
    fn step(&mut self, s: &mut State) {
        self.hit -= DT;
        self.speed = approach(self.speed, 194. + s.input.dir().0 * 63., 132. * DT);
        if self.y < 1. && (s.input.hit(Action) || s.input.hit(Up) || s.input.tap) {
            self.vy = 470.;
            s.sound(60, 0.11, 0., 0);
        }
        self.vy -= 1000. * DT;
        self.y += self.vy * DT;
        if self.y < 0. {
            self.y = 0.;
            self.vy = 0.;
        }
        self.distance += self.speed * DT;
        if self.last < 10 && self.distance >= Self::at(self.last) {
            if self.y >= 55. {
                self.badges += 1;
                s.burst(P(211., Self::floor(self.distance) - 136.), GOLD, 13);
            } else if self.y < 33. {
                self.lives -= 1;
                self.hit = 0.6;
                self.speed = 139.;
                s.sound(43, 0.15, 0., 2);
            }
            self.last += 1;
        }
        if self.lives <= 0 {
            s.finish(false, "路障撞击次数过多", "Too many obstacles hit");
        }
        if self.distance > 4430. {
            s.finish(
                self.badges >= 5,
                &format!("到达终点 · 收集 {} 枚徽章", self.badges),
                &format!("Finished · {} badges", self.badges),
            );
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        sunlit(d, s.elapsed, false);
        d.rect(0., 283., 960., 257., 0x79b7bd);
        for k in 0..29 {
            let x = (k as f32 * 46. - self.distance * 0.47).rem_euclid(1300.) - 114.;
            let y = 368. + (k * 51 % 57) as f32;
            let r = 78. + (k * 19 % 87) as f32;
            d.rect(x - 4., y - r, 8., r + 26., 0x6a5743);
            for n in 0..3 {
                let p = P(x, y - r * 1.21 + n as f32 * r * 0.24);
                let width = (0.19 + n as f32 * 0.052) * r;
                d.poly(
                    &[p, p + P(width, r * 0.57), p + P(-width, r * 0.57)],
                    if n == 0 { 0x519774 } else { 0x367359 },
                );
            }
        }
        let points = (0..=120)
            .map(|i| {
                let x = i as f32 * 8.;
                P(x, Self::floor(self.distance + x - 212.))
            })
            .collect::<Vec<_>>();
        let mut land = points.clone();
        land.extend([P(960., 540.), P(0., 540.)]);
        d.poly(&land, 0xb56e48);
        d.stroke(&points, 17., 0xe3a758);
        d.stroke(&points, 6., 0xffd784);
        for i in self.last..10 {
            let x = 212. + Self::at(i) - self.distance;
            if x > 1040. {
                break;
            }
            let y = Self::floor(Self::at(i));
            d.round(x - 18., y - 31., 36., 29., 4., 0xd44c29);
            for n in 0..3 {
                d.line(
                    P(x - 15. + n as f32 * 11., y - 9.),
                    P(x - 7. + n as f32 * 11., y - 25.),
                    4.,
                    WHITE,
                );
            }
            let p = P(x, y - 139.);
            d.dot(p, 20., 0xef9321);
            d.dot(p, 16., GOLD);
            d.star(p, 13., WHITE);
        }
        let x = 212. + 4430. - self.distance;
        if x < 980. {
            d.rect(x, Self::floor(4430.) - 184., 5., 174., WHITE);
            d.rect(x, Self::floor(4430.) - 182., 96., 46., RED);
        }
        self.bike(d, s);
        d.hud(
            &format!("{}  {} / 5", s.t("徽章", "Badges"), self.badges),
            &format!("{}   {} / 3", s.t("车况", "Health"), self.lives),
        );
        d.meter(346., 32., 274., 8., self.distance / 4430., GOLD);
    }
}
struct Coast {
    lane: f32,
    speed: f32,
    distance: f32,
    hit: f32,
    passed: usize,
}
impl Coast {
    fn new() -> Self {
        Self {
            lane: 0.,
            speed: 45.,
            distance: 0.,
            hit: 0.,
            passed: 0,
        }
    }
    fn blocked(i: usize) -> f32 {
        [0., 1., 0., -1., 1., -1., 0., 1.][i % 8]
    }
    fn at(i: usize) -> f32 {
        132. + 112. * i as f32
    }
    fn center(&self, t: f32) -> f32 {
        480. + 117. * (self.distance * 0.006 + t * 1.2).sin() * (1. - t)
    }
    fn auto(d: &mut Board, p: P, z: f32, c: u32, small: bool) {
        let P(x, y) = p;
        let q = |a: f32, b: f32| p + P(a * z, b * z);
        d.oval(q(0., 4.), 66. * z, 9. * z, alpha(INK, 76));
        for k in [-1., 1.] {
            d.round(
                x + (-11. + k * 43.) * z,
                y - 13. * z,
                22. * z,
                20. * z,
                4. * z,
                0x151c37,
            );
        }
        d.poly(
            &[q(-53., -18.), q(-36., -55.), q(36., -55.), q(53., -18.)],
            c,
        );
        d.poly(
            &[q(-41., -27.), q(-32., -51.), q(32., -51.), q(41., -27.)],
            0x342c55,
        );
        d.poly(
            &[q(-36., -28.), q(-31., -49.), q(16., -49.), q(2., -28.)],
            0x5f4d7d,
        );
        d.round(x - 60. * z, y - 30. * z, 120. * z, 29. * z, 7. * z, c);
        d.rect(x - 56. * z, y - 25. * z, 112. * z, 10. * z, 0x382239);
        for k in [-1., 1.] {
            let a = q(39. * k, -20.);
            d.round(
                a.0 - 14. * z,
                a.1 - 4. * z,
                28. * z,
                8. * z,
                2. * z,
                0xff534e,
            );
            if !small {
                d.glow(a, 19. * z, 0xff5841);
            }
        }
        d.rect(x - 14. * z, y - 14. * z, 28. * z, 10. * z, 0xffde8d);
    }
}
impl Scene for Coast {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "左右换道 · 上加速，下刹车 · 碰车会减速 · 60 秒跑完 2.4 公里",
            "Left/right Steer · Up Boost · Down Brake · Dodge traffic · Finish 2.4 km in 60 s",
        )
    }
    fn step(&mut self, s: &mut State) {
        let i = &s.input;
        self.hit -= DT;
        self.lane = (self.lane + i.dir().0 * DT * 2.9).clamp(-1.22, 1.22);
        if i.down {
            self.lane = ((i.cursor.0 - 480.) / 184.).clamp(-1.2, 1.2);
        }
        self.speed = approach(self.speed, 45. - i.dir().1 * 13., 8.2 * DT);
        self.distance += self.speed * DT;
        if self.distance >= Self::at(self.passed) {
            if (Self::blocked(self.passed) - self.lane).abs() < 0.61 {
                self.speed = 18.;
                self.hit = 0.95;
                s.sound(41, 0.21, 0., 2);
            } else {
                s.sound(71, 0.106, 0., 0);
            }
            self.passed += 1;
        }
        if self.distance >= 2400. {
            s.finish(
                true,
                &format!("抵达海湾 · {:.1} 秒", s.elapsed),
                &format!("At the bay in {:.1} s", s.elapsed),
            );
        }
        if s.elapsed >= 60. {
            s.finish(
                false,
                "日落了，未能准时抵达",
                "Sunset came before the finish",
            );
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        d.gradient(0x663a8a, 0xffaf68);
        let sunset = P(684., 125. + s.elapsed * 0.81);
        d.glow(sunset, 105., 0xffb16b);
        d.dot(sunset, 67., 0xffcd73);
        for k in 0..7 {
            d.rect(
                616.,
                131. + k as f32 * 9.,
                139.,
                1.5 + k as f32 * 0.44,
                0xe87b66,
            );
        }
        d.rect(0., 191., 960., 350., 0x574e89);
        for i in 0..39 {
            let x = 690. + (i * 73 % 129) as f32 - 69.;
            d.oval(P(x, 192. + i as f32 * 5.), 33., 1.5, 0xea836f);
        }
        for i in 0..5 {
            let x = i as f32 * 100. - 42.;
            d.poly(
                &[
                    P(x - 108., 244.),
                    P(x, 99. + (i * 43 % 81) as f32),
                    P(x + 142., 244.),
                ],
                0x543568,
            );
        }
        let row = |k: f32| {
            let f = k * k;
            let y = 193. + f * 355.;
            (self.center(f), y, 22. + f * 409.)
        };
        for k in 0..52 {
            let (x, y, w) = row(k as f32 / 52.);
            let (u, v, h) = row((k + 1) as f32 / 52.);
            let band = |d: &mut Board, lo: f32, hi: f32, c: u32| {
                d.poly(
                    &[
                        P(x + lo * w, y),
                        P(x + hi * w, y),
                        P(u + hi * h, v + 0.7),
                        P(u + lo * h, v + 0.7),
                    ],
                    c,
                )
            };
            band(d, -45., -1., 0x6f3766);
            band(d, -1., 1., 0x332c51);
            let phase = (k + self.distance as usize / 2) % 6;
            for side in [-1., 1.] {
                band(
                    d,
                    side,
                    1.055 * side,
                    if phase < 3 { 0xff8658 } else { 0xffd5b0 },
                );
                if phase < 3 {
                    band(d, side * 0.32, side * 0.34, 0xf7cda8);
                }
            }
        }
        for i in 0..11 {
            let t = ((i as f32 / 11. + self.distance * 0.0064).fract()).sqrt();
            let (x, y, w) = row(t);
            let side = if i % 2 == 0 { 1. } else { -1. };
            let p = P(x + side * w * 1.25, y);
            let h = 17. + 182. * t * t;
            let top = p + P(0.15 * h, -h);
            d.line(p, top, h * 0.051, 0x271c43);
            for j in 0..7 {
                let a = (j as f32 - 3.) * 0.71;
                let end = top + P::polar(a - PI / 2., 0.36 * h);
                d.curve(
                    top,
                    top.mix(end, 0.6) - P(0., 0.18 * h),
                    end,
                    0.076 * h,
                    0x301b46,
                );
            }
        }
        for n in (self.passed..self.passed + 3).rev() {
            let dx = Self::at(n) - self.distance;
            let p = 1. / (1. + dx * 0.021);
            let z = 0.13 + 0.87 * p;
            let f = p * 0.82;
            let x = self.center(f) + Self::blocked(n) * (22. + 409. * f) * 0.63;
            Self::auto(d, P(x, 197. + 281. * p), z, PALETTE[(n + 1) % 7], true);
        }
        Self::auto(
            d,
            P(self.center(0.82) + self.lane * 224., 479.),
            1.27,
            if self.hit > 0. { RED } else { GOLD },
            false,
        );
        d.hud(
            &format!("{:.2} / 2.40 km", self.distance / 1000.),
            &format!(
                "{:.0} km/h    {:.1} s",
                self.speed * 3.6,
                (60. - s.elapsed).max(0.)
            ),
        );
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn mountain_and_coast_routes() {
        for id in ["downhill", "switchback", "ridge", "sunset"] {
            let mut s = State::new(false, 0, 59);
            s.phase = Phase::Running;
            let mut slope = Slope::new(id == "switchback");
            let mut ridge = Ridge::new();
            let mut coast = Coast::new();
            for _ in 0..3601 {
                s.elapsed += DT;
                if id == "ridge" {
                    let gap = Ridge::at(ridge.last) - ridge.distance;
                    s.input.key(Action, gap > 0. && gap < 87.);
                    ridge.step(&mut s);
                } else if id == "sunset" {
                    let goal = if Coast::blocked(coast.passed) == 0. {
                        1.
                    } else {
                        0.
                    };
                    s.input.key(Left, goal - coast.lane < -0.05);
                    s.input.key(Right, goal - coast.lane > 0.05);
                    coast.step(&mut s);
                } else {
                    let err = Slope::lane(slope.next) - slope.x - slope.roll * 0.76;
                    s.input.key(Left, err < -0.1);
                    s.input.key(Right, err > 0.1);
                    slope.step(&mut s);
                }
                s.input.reset();
                if s.phase != Phase::Running {
                    break;
                }
            }
            assert_eq!(s.phase, Phase::Won, "{id} {}", s.result);
        }
    }
}
