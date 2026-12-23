//! Four expeditions in 3D and a side-view sample dive. Positions on the
//! horizontal navigation plane are in metres. Companions follow the actual
//! travelled path around obstacles, including when the player doubles back.
use super::*;
use std::collections::VecDeque;
#[derive(PartialEq, Eq, Clone, Copy)]
enum Biome {
    Snow,
    Garden,
    Lake,
    Reef,
}
use Biome::*;
pub(super) fn make(id: &str, _: &mut State) -> Option<Box<dyn Scene>> {
    if id == "dive" {
        return Some(Box::new(Diver::new()));
    }
    Some(Box::new(Quest::new(match id {
        "frostpaw" => Snow,
        "hanami" => Garden,
        "duckpond" => Lake,
        "hadal" => Reef,
        _ => return None,
    })))
}

struct Quest {
    biome: Biome,
    p: P,
    v: P,
    yaw: f32,
    sites: Vec<P>,
    land: Vec<(P, f32)>,
    found: u16,
    scan: f32,
    ping: f32,
    boost: f32,
    trail: VecDeque<P>,
    feet: f32,
}
const CAMP: P = P(0., -14.);
impl Quest {
    fn new(biome: Biome) -> Self {
        let sites = match biome {
            Snow => vec![P(-9., -4.), P(-3., 14.), P(14., 4.)],
            Garden => vec![
                P(6., -7.),
                P(14., 3.),
                P(1., 14.),
                P(-12., 8.),
                P(-15., -9.),
            ],
            Lake => vec![
                P(-5., -8.),
                P(-16., -3.),
                P(-9., 13.),
                P(6., 11.),
                P(15., 6.),
                P(12., -10.),
            ],
            Reef => vec![
                P(5., -6.),
                P(12., 8.),
                P(-1., 15.),
                P(-15., 6.),
                P(-13., -11.),
            ],
        };
        let mut land: Vec<(P, f32)> = vec![];
        let mut rng = Rng(763718 + biome as u32 * 79);
        for _ in 0..80 {
            let p = P(rng.range(-18., 18.), rng.range(-18., 18.));
            let r = match biome {
                Garden => rng.range(0.62, 1.93),
                Reef => rng.range(0.8, 1.83),
                Lake => rng.range(0.84, 2.2),
                Snow => rng.range(0.61, 1.34),
            };
            if p.dist(CAMP) < r + 4.
                || sites.iter().any(|q| q.dist(p) < r + 1.8)
                || land.iter().any(|(q, a)| q.dist(p) < a + r + 2.)
            {
                continue;
            }
            land.push((p, r));
        }
        Self {
            biome,
            p: CAMP + P(0., 4.02),
            v: P::ZERO,
            yaw: if matches!(biome, Garden | Reef) {
                1.88
            } else {
                -1.88
            },
            sites,
            land,
            found: 0,
            scan: 0.,
            ping: 0.,
            boost: 1.,
            trail: VecDeque::new(),
            feet: 0.,
        }
    }
    fn done(&self) -> bool {
        self.found.count_ones() as usize == self.sites.len()
    }
    fn next(&self) -> Option<usize> {
        (0..self.sites.len())
            .filter(|k| self.found & (1 << k) == 0)
            .min_by(|i, j| {
                self.p
                    .dist(self.sites[*i])
                    .total_cmp(&self.p.dist(self.sites[*j]))
            })
    }
    fn cam(&self) -> Camera {
        let a = V::at(self.p, 0.);
        Camera::at(a + V(0., 3.48, -6.48), a + V(0., 0.73, 1.61), 592.)
    }
    fn lead(&self, idx: usize) -> (P, f32) {
        let k = (idx + 1) * 11;
        let p = self
            .trail
            .get(k)
            .copied()
            .or_else(|| self.trail.back().copied())
            .unwrap_or(self.p);
        let a = (self.trail.get(k - 5).copied().unwrap_or(self.p) - p).unit();
        (p, a.0.atan2(a.1))
    }
    fn pet(&self, w: &mut World, p: V, yaw: f32, child: bool, t: f32) {
        let r = if child { 0.62 } else { 1. };
        let walk = if child { t * 5. } else { self.feet * 6. };
        w.yaw(p, yaw, |w| {
            w.disc(
                Y * 0.026,
                0.47 * r,
                0.68 * r,
                match self.biome {
                    Snow => 0x8498cc,
                    Garden => 0x99776a,
                    Lake => 0x177e93,
                    Reef => 0x123551,
                },
            );
            let body = Y * (0.53 + walk.sin().abs() * 0.068) * r;
            match self.biome {
                Lake => {
                    let c = if child { GOLD } else { WHITE };
                    w.lens(Y * (0.33 * r), V(0.46, 0.42, 0.66) * r, c);
                    w.lens(V(0., 0.82, 0.33) * r, V(0.355, 0.39, 0.35) * r, c);
                    w.lens(V(0., 0.76, 0.685) * r, V(0.24, 0.078, 0.17) * r, 0xf9782d);
                    for side in [-1., 1.] {
                        w.ball(V(side * 0.254, 0.89, 0.555) * r, r * 0.052, INK);
                        w.lens(
                            V(side * 0.38, 0.4, -0.03) * r,
                            V(0.147, 0.22, 0.43) * r,
                            if child { 0xffa725 } else { 0xffe7be },
                        );
                    }
                    w.cone(V(0., 0.31, -0.59) * r, 0.15 * r, 0.32 * r, c);
                    if !child {
                        w.pillar(V(0., 0.59, 0.32), 0.312, 0.105, RED);
                    }
                }
                Garden | Snow => {
                    let coat = if self.biome == Garden {
                        0xf4963c
                    } else if child {
                        0x929fbd
                    } else {
                        0x50647b
                    };
                    w.lens(body, V(0.33, 0.37, 0.567) * r, coat);
                    let head = body + V(0., 0.35, 0.399) * r;
                    w.lens(head, V(0.411, 0.35, 0.386) * r, coat);
                    w.lens(
                        head + V(0., -0.12, 0.293) * r,
                        V(0.24, 0.165, 0.187) * r,
                        WHITE,
                    );
                    w.ball(head + V(0., -0.05, 0.468) * r, 0.055 * r, INK);
                    for side in [-1., 1.] {
                        w.cone(
                            head + V(side * 0.234, 0.157, 0.) * r,
                            r * 0.175,
                            r * 0.347,
                            coat,
                        );
                        w.ball(head + V(side * 0.196, 0.045, 0.327) * r, 0.056 * r, INK);
                        w.bar(
                            head + V(side * 0.09, 0.06, -0.31) * r,
                            head + V(side * 0.105, 0.318, -0.119) * r,
                            r * 0.051,
                            dark(coat, 0.32),
                        );
                        for foot in [-1., 1.] {
                            let q = V(
                                side * 0.189,
                                0.108 + (walk.sin() * side * foot).max(0.) * 0.146,
                                foot * 0.302 + side * foot * walk.cos() * 0.095,
                            ) * r;
                            w.bar(
                                q,
                                body + V(side * 0.181, 0., foot * 0.28) * r,
                                0.107 * r,
                                coat,
                            );
                            w.ball(q, 0.116 * r, WHITE);
                        }
                    }
                    let b = body + V((t * 4.).sin() * 0.158, 0.28, -0.735) * r;
                    w.bar(body - Z * 0.38 * r, b, 0.106 * r, coat);
                    w.bar(b, b + V(0., 0.31, -0.128) * r, 0.111 * r, WHITE);
                    w.pillar(
                        body + V(0., 0.15, 0.28) * r,
                        r * 0.362,
                        r * 0.109,
                        if self.biome == Snow { RED } else { 0x0b9d9a },
                    );
                }
                Reef => {
                    let sub = body + Y * (0.25 + 0.088 * (t * 3.).sin());
                    w.lens(sub, V(0.524, 0.522, 0.84), 0xff922e);
                    w.lens(sub + Z * 0.567, V(0.451, 0.435, 0.516), 0x39b3d5);
                    w.pillar(sub + Y * 0.387, 0.175, 0.33, GOLD);
                    w.ball(sub + Y * 0.729, 0.101, RED);
                    for side in [-1., 1.] {
                        w.cuboid(sub + X * 0.534 * side, V(0.54, 0.11, 0.39), GOLD);
                        w.ball(sub + V(side * 0.375, 0.006, 0.13), 0.206, 0x154266);
                        w.ball(sub + V(side * 0.418, 0.006, 0.13), 0.177, AQUA);
                    }
                    let end = sub - Z * 0.876;
                    w.tube(end, end + Z * 0.259, 0.24, 0.177, 8, INK);
                    w.group(end, 0., 0., t * 18., |w| {
                        w.cuboid(O, V(0.103, 0.81, 0.089), RED)
                    });
                }
            }
        })
    }
    fn island(&self, w: &mut World, q: V, r: f32, k: usize, t: f32) {
        if !w.visible(q, r * 3.) {
            return;
        }
        let near = q.xz() - self.p;
        // Fade the tall canopy to a stump between player and camera.
        let hide = near.1 < 0. && near.1 > -6. && near.0.abs() < r + 0.93;
        w.disc(
            q + Y * 0.018,
            r * 1.11,
            r * 0.99,
            match self.biome {
                Lake => 0x197e98,
                Reef => 0x12314b,
                Garden => 0xa5755a,
                Snow => 0xa3b1de,
            },
        );
        match self.biome {
            Snow => {
                w.lens(q, V(r, 0.46, r), 0xdce7fd);
                if !hide {
                    w.pine(
                        q,
                        3.51 * r,
                        if k % 2 == 0 { 0x177b87 } else { 0x245b70 },
                        true,
                    );
                }
            }
            Garden => {
                if k % 3 == 0 && !hide {
                    w.house(q, 1.26 * r, 0x475779, 0xffe7c6, false);
                } else {
                    w.pillar(q, r * 0.206, if hide { 0.31 } else { r * 1.8 }, 0x734541);
                    if !hide {
                        for j in 0..4 {
                            let v =
                                P::polar(j as f32 * TAU / 3., if j == 3 { 0. } else { 0.535 * r });
                            w.lens(
                                q + V::at(v, if j == 3 { 2.38 * r } else { r * 1.82 }),
                                V(0.866, 0.799, 0.815) * r,
                                [0xff89a9, 0xfca1c0, 0xffb0ba, 0xffc2cc][j],
                            );
                        }
                    }
                }
            }
            Lake => {
                w.lens(q, V(r, r * 0.25, r), 0x69b951);
                for j in 0..7 {
                    let a = j as f32 * TAU / 7.;
                    let pos = q + V::head(a) * r * 0.267 + Y * r * 0.32;
                    w.tube(
                        pos,
                        pos + V::head(a) * 0.183 + Y * 0.245,
                        0.21,
                        0.045,
                        6,
                        0xffafc4,
                    );
                }
                w.ball(q + Y * (r * 0.32 + 0.16), 0.163, GOLD);
            }
            Reef => {
                w.lens(q, V(r, r * 0.49, r), 0x264977);
                if !hide {
                    for j in 0..5 {
                        let c = [0xe15885, 0x46c8c8, 0xa059c9][k % 3];
                        let a = j as f32 * TAU / 5.;
                        let start = q + V::head(a) * r * 0.51 + Y * r * 0.19;
                        let end = start
                            + V::head(a + t.sin() * 0.092) * 0.229
                            + Y * r * (0.58 + ((j + k) % 3) as f32 * 0.43);
                        w.tube(start, end, 0.212, 0.086, 6, c);
                        w.ball(end, 0.139, light(c, 0.35));
                    }
                }
            }
        }
    }

    fn camp(&self, w: &mut World, t: f32) {
        let home = V::at(CAMP, 0.041);
        match self.biome {
            Snow => {
                w.disc(home, 1.42, 1.42, 0x726389);
                for k in 0..12 {
                    w.ball(home + V::head(k as f32 * TAU / 12.) * 1.27, 0.265, 0x685a68);
                }
                for k in 0..5 {
                    let a = k as f32 * TAU / 5.;
                    let h = (t * 8. + a).sin() * 0.24 + 1.02;
                    w.cone(home + V::head(a) * 0.369, 0.36, h, 0xff5535);
                }
                w.cone(home, 0.451, 1.59 + (t * 12.).sin() * 0.2, GOLD);
            }
            Garden => {
                for side in [-1., 1.] {
                    let p = home + X * side * 1.48;
                    w.pillar(p, 0.172, 3.29, 0xe02f21);
                    w.pillar(p, 0.199, 0.471, 0x294156);
                }
                for (h, width) in [(3.2, 4.28), (2.59, 3.77)] {
                    w.cuboid(home + Y * h, V(width, 0.218, 0.32), 0xe02f21);
                }
                w.cuboid(home + Y * 3.41, V(4.56, 0.21, 0.41), 0x294156);
                w.cuboid(home + Y * 2.887, V(0.44, 0.647, 0.427), 0xffce7d);
            }
            Lake => {
                w.cuboid(home - Z * 1.65, V(5., 0.35, 4.2), 0xba7749);
                w.yaw(home - Z * 1.85 + Y * 0.175, PI, |w| {
                    w.house(O, 1.74, 0xf06436, 0xffdb73, true)
                });
            }
            Reef => {
                w.pillar(home, 1.837, 0.25, 0x3e86e4);
                w.pillar(home + Y * 0.24, 1.556, 0.04, 0x2ab8e3);
                w.pillar(home - Z * 1.2, 1.03, 1.48, BLUE);
                w.ball(home - Z * 1.2 + Y * 1.42, 1., 0x35cfde);
                w.ring(home - Z * 0.134 + Y * 1.41, 0.671, 0.15, 0xc8f5ff);
            }
        }
    }
}
impl Scene for Quest {
    fn controls(&self, en: bool) -> &'static str {
        match self.biome {
            Snow => tr(
                en,
                "方向键或 WASD 移动 · 空格呼唤附近的小狼 · 带三只幼崽回到火堆",
                "Move with arrows or WASD · Space to call nearby cubs · Return all three to the fire",
            ),
            Garden => tr(
                en,
                "方向键或 WASD 找风铃 · 按住空格加速 · 找齐五枚后返回鸟居",
                "Move with arrows or WASD · Hold Space to sprint · Collect five bells and return to the gate",
            ),
            Lake => tr(
                en,
                "方向键或 WASD 游泳 · 空格召集附近的小鸭 · 带六只小鸭回家",
                "Swim with arrows or WASD · Space to call ducklings · Lead all six to the cabin",
            ),
            Reef => tr(
                en,
                "方向键或 WASD 驾驶 · 靠近后按住空格扫描 · 五座信标全部点亮后返回蓝舱",
                "Steer with arrows or WASD · Hold Space near each beacon to scan · Return to the blue pod",
            ),
        }
    }
    fn step(&mut self, s: &mut State) {
        let dir = s.input.dir().unit();
        let dir = P(dir.0, -dir.1);
        let action = s.input.held(Action);
        let boost = self.biome == Garden && action && self.boost > 0.055 && dir != P::ZERO;
        self.boost = (self.boost
            + DT * if boost {
                -0.316
            } else if action {
                0.
            } else {
                0.192
            })
        .clamp(0., 1.);
        let (speed, traction) = match self.biome {
            Snow => (4.35, 8.),
            Garden => (if boost { 7.88 } else { 4.37 }, 13.),
            Lake => (3.62, 4.),
            Reef => (4.28, 4.8),
        };
        self.v = self.v.mix(dir * speed, traction * DT);
        if self.v.len() > 0.1 {
            self.yaw += angle_diff(self.yaw, self.v.0.atan2(self.v.1)) * DT * 11.7;
        }
        let mut q = self.p + self.v * DT;
        for (land, r) in &self.land {
            let diff = q - *land;
            if diff.len() < r + 0.409 {
                q = *land + diff.unit() * (r + 0.409);
            }
        }
        q = q.clamp(-18.94, -18.94, 18.94, 18.94);
        self.feet += self.p.dist(q);
        self.p = q;
        if self.trail.front().is_none_or(|a| a.dist(q) > 0.085) {
            self.trail.push_front(q);
            self.trail.truncate(80);
        }
        self.ping = (self.ping - DT).max(0.);
        if matches!(self.biome, Snow | Lake) && action && self.ping <= 0. {
            self.ping = 0.97;
            s.sound(if self.biome == Snow { 60 } else { 68 }, 0.39, 0., 1);
            s.sound(67, 0.24, 0.146, 1);
        }
        if let Some(k) = self.next() {
            let dist = self.sites[k].dist(q);
            let rescue = match self.biome {
                Snow | Lake => dist < 3.9 && (self.ping > 0.05 || action),
                Garden => dist < 1.13,
                Reef => {
                    self.scan = if dist < 2.83 && action {
                        self.scan + DT
                    } else {
                        0.
                    };
                    self.scan >= 0.86
                }
            };
            if rescue {
                self.found |= 1 << k;
                self.scan = 0.;
                s.score += 1;
                let pos = self
                    .cam()
                    .project(V::at(self.sites[k], 0.65))
                    .unwrap_or(P(480., 315.));
                s.burst(pos, GOLD, k + 13);
                if self.done() {
                    s.note(
                        "都找到了，沿蓝色标记回家",
                        "All found! Follow the blue marker home.",
                    );
                }
            }
        } else if self.p.dist(CAMP) < 2.27 {
            let (a, b) = match self.biome {
                Snow => ("三只小狼围坐在火堆边", "Three cubs by the fire"),
                Lake => ("六只小鸭平安归塘", "All six ducklings are home"),
                Reef => (
                    "五组信号已传回蓝色潜水舱",
                    "All five signals delivered to the pod",
                ),
                Garden => (
                    "五枚风铃在鸟居下摇响",
                    "All five bells are ringing at the gate",
                ),
            };
            s.finish(true, a, b);
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        let (sky, mist, ground, mark) = match self.biome {
            Snow => (0x151c52, 0x919ade, 0xc0d5f4, 0xeffbff),
            Garden => (0x86d7fb, 0xffe9cf, 0xe6c19b, 0xfcefbd),
            Lake => (0x77d6f7, 0xf2f6d7, 0x38b7be, 0x8af2df),
            Reef => (0x0a5891, 0x062444, 0x135681, 0x3586a3),
        };
        let t = s.elapsed;
        let cam = self.cam();
        d.gradient(sky, mist);
        if self.biome == Snow {
            for j in 0..241 {
                let x = j as f32 * 4.;
                let dy = 19. * (x * 0.012 + t * 0.21).sin();
                let c = mix(0x26efd1, 0xa58deb, j as f32 / 240.);
                d.line(
                    P(x - 2., -12.),
                    P(x + 4., 42. + dy * 0.78),
                    10.,
                    alpha(c, (43. + (x * 0.041).sin() * 24.) as u8),
                );
            }
        }
        let mut w = World::new(d, cam, mist, if self.biome == Reef { 24. } else { 35. });
        w.unlit = true;
        let a = X * 22.;
        let b = Z * 22.;
        w.quad(-a - b, a - b, a + b, -a + b, ground);
        let mut rng = Rng(12221);
        if self.biome == Garden {
            for center in [-11., 0., 11.] {
                w.cuboid(V(center, 0., 0.), V(2.6, 0.01, 40.), mark);
                w.cuboid(V(0., 0., center), V(40., 0.016, 2.6), mark);
            }
        }
        for j in 0..580 {
            let p = V(rng.range(-20., 20.), 0.015, rng.range(-20., 20.));
            if !w.visible(p, 0.9) {
                continue;
            }
            if matches!(self.biome, Lake | Reef) {
                w.disc(
                    p + X * (t + 3.64 * j as f32).sin() * 0.26,
                    0.31,
                    0.043,
                    mark,
                );
            } else {
                w.disc(p, 0.092, 0.094, mark);
            }
        }
        w.unlit = false;
        for k in 0..72 {
            let edge = (k % 18) as f32 * 2.3 - 19.56;
            let p = V(edge, 0., 20.47).turn((k / 18) as f32 * PI / 2.);
            if !w.visible(p, 4.) {
                continue;
            }
            let h = 2.89 + (k * 31 % 11) as f32 * 0.287;
            if self.biome == Lake {
                w.lens(p, V(2., 0.55, 1.74), 0x80cb56);
                w.pine(p + Y * 0.3, h, 0x299060, false);
            } else if self.biome == Reef {
                w.tube(p - Y, p + Y * h, 2.3, 1.2, 7, 0x21518a);
                w.cone(p + Y * h, 0.941, 0.71, 0x49b5be);
            } else if self.biome == Snow {
                w.pine(p, h, 0x0b6476, true);
            } else {
                w.yaw(p, (k / 18) as f32 * PI / 2., |w| {
                    w.house(O, 1.6, 0x404e75, 0xffe9c6, false)
                });
            }
        }
        for (k, (a, r)) in self.land.iter().enumerate() {
            self.island(&mut w, V::at(*a, 0.), *r, k, t);
        }
        if self.p.1 > CAMP.1 - 2.4
            && self.p.1 < CAMP.1 + (if self.biome == Garden { 6. } else { 3.46 })
            && self.p.0.abs() < 2.56
        {
            w.group(V::at(CAMP, 0.038), 0., PI / 2., 0., |w| {
                w.ring(
                    O,
                    1.64,
                    0.161,
                    if self.biome == Garden { 0xf76343 } else { BLUE },
                )
            });
        } else {
            self.camp(&mut w, t)
        }
        for (k, p) in self.sites.iter().enumerate() {
            let done = self.found & (1 << k) != 0;
            let a = V::at(*p, 0.);
            if !w.visible(a, 2.5) {
                continue;
            }
            let bob = (k as f32 + t * 3.).sin() * 0.127;
            if !done {
                w.cone(a + Y * (1.87 + bob), 0.18, -0.321, GOLD);
                match self.biome {
                    Garden => {
                        w.pillar(a, 0.088, 1.55, 0x743e36);
                        w.pillar(a + Y * 1.4, 0.312, 0.067, RED);
                        w.tube(a + Y * 0.662, a + Y * 1.194, 0.379, 0.183, 9, GOLD);
                        w.ball(a + Y * (0.596 + bob * 0.53), 0.139, RED);
                    }
                    Snow | Lake => self.pet(&mut w, a, PI + 0.5 * (t * 0.84).sin(), true, t),
                    Reef => {}
                }
            }
            if self.biome == Reef {
                w.tube(a, a + Y * 0.68, 0.64, 0.32, 7, 0x8a94b9);
                w.ball(a + Y * 0.94, 0.358, if done { AQUA } else { GOLD });
                w.ring(
                    a + Y * 0.94,
                    0.487 + bob * 0.45,
                    0.068,
                    if done { AQUA } else { GOLD },
                );
            }
        }
        if matches!(self.biome, Snow | Lake) {
            for j in 0..self.found.count_ones() as usize {
                let (p, y) = self.lead(j);
                self.pet(&mut w, V::at(p, 0.), y, true, t + j as f32 * 0.125);
            }
        }
        if self.ping > 0. || self.scan > 0. {
            let r = if self.scan > 0. {
                (self.scan * 7.3) % 2.8
            } else {
                (1. - self.ping) * 4.31
            };
            w.group(V::at(self.p, 0.052), 0., PI / 2., 0., |w| {
                w.ring(O, r, 0.087, WHITE)
            });
        }
        self.pet(&mut w, V::at(self.p, 0.), self.yaw, false, t);
        if self.biome != Lake {
            for j in 0..94 {
                let sign = if self.biome == Reef { -1. } else { 1. };
                let p = P(
                    (j as f32 * 117.45 + 41. * (j as f32 * 0.193 + t).sin() - self.p.0 * 37.)
                        .rem_euclid(960.),
                    (j as f32 * 249.1 + sign * t * 39. + self.p.1 * 17.).rem_euclid(540.),
                );
                match self.biome {
                    Reef => d.ring(p, 2. + (j % 4) as f32, 1.21, alpha(0x91e8ff, 120)),
                    Snow => d.dot(p, (j % 3 + 1) as f32, alpha(WHITE, 210)),
                    _ => d.oval(p, 4., 2.6, alpha(0xffaded, 196)),
                }
            }
        }
        let next = self.next();
        let dest = next.map(|i| self.sites[i]).unwrap_or(CAMP);
        let noun = match self.biome {
            Reef => s.t("信标", "Beacons"),
            Lake => s.t("小鸭", "Ducklings"),
            Garden => s.t("风铃", "Bells"),
            Snow => s.t("幼崽", "Cubs"),
        };
        d.hud(
            &format!("{noun}  {} / {}", self.found.count_ones(), self.sites.len()),
            &format!(
                "{}  {:.0} m",
                if next.is_some() {
                    s.t("最近", "Nearest")
                } else {
                    s.t("回家", "Home")
                },
                self.p.dist(dest)
            ),
        );
        let center = P(864., 440.);
        let map = |v: P| center + P(v.0, -v.1) * 3.59;
        d.round(778., 354., 172., 172., 22., alpha(INK, 221));
        for (p, r) in &self.land {
            d.dot(map(*p), *r * 3.59, 0x425e77);
        }
        for (k, p) in self.sites.iter().enumerate() {
            if self.found & (1 << k) == 0 {
                d.dot(map(*p), 3.5, GOLD);
            }
        }
        d.ngon(map(CAMP), 5.3, 4, 0., 0x49c8ff);
        d.ring(map(dest), 7.4 + (t * 5.).sin(), 1.47, WHITE);
        let hero = map(self.p);
        let a = self.yaw - PI / 2.;
        d.poly(
            &[
                hero + P::polar(a, 7.),
                hero + P::polar(a + 2.44, 5.4),
                hero + P::polar(a - 2.44, 5.4),
            ],
            WHITE,
        );
        if self.biome == Garden {
            d.meter(27., 68., 127., 7., self.boost, RED);
        }
        if self.scan > 0. {
            d.meter(400., 413., 160., 12., self.scan / 0.86, AQUA);
        }
        if next.is_some()
            && self.biome != Garden
            && self.p.dist(dest) < if self.biome == Reef { 2.83 } else { 3.9 }
        {
            let hint = if self.biome == Reef {
                s.t("按住空格扫描", "Hold Space to scan")
            } else {
                s.t("按空格呼唤", "Space to call")
            };
            d.pill(455. - d.width(hint, 18.) * 0.5, 101., hint, GOLD);
        }
    }
}

const SAMPLES: [P; 5] = [
    P(142., 188.),
    P(754., 166.),
    P(477., 286.),
    P(795., 394.),
    P(206., 429.),
];
struct Diver {
    p: P,
    v: P,
    got: u8,
    air: f32,
    immune: f32,
    facing: f32,
}
impl Diver {
    fn new() -> Self {
        Self {
            p: P(475., 119.),
            v: P::ZERO,
            got: 0,
            air: 55.,
            immune: 0.,
            facing: 1.,
        }
    }
    fn jelly(i: usize, t: f32) -> P {
        let k = i as f32;
        P(
            152. + k * 227. + 84. * (t * 0.93 + k * 1.81).sin(),
            317. + 91. * (t * 0.7 + k * 3.4).cos(),
        )
    }
}
impl Scene for Diver {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "方向键或 WASD 游泳，空格加速 · 避开水母，采满五枚晶体后浮出水面补气",
            "Swim with arrows or WASD · Space to boost · Avoid jellyfish, collect all crystals and surface",
        )
    }
    fn step(&mut self, s: &mut State) {
        let i = &s.input;
        let dir = i.dir().unit();
        let boost = i.held(Action) && dir != P::ZERO;
        self.immune -= DT;
        self.v = self.v.mix(
            dir * if boost { 257. } else { 161. }
                + P((s.elapsed + self.p.1 * 0.021).sin() * 22., 0.),
            DT * 6.2,
        );
        if dir.0 != 0. {
            self.facing = dir.0.signum();
        }
        self.p = (self.p + self.v * DT).clamp(26., 83., 934., 462.);
        if self.p.1 <= 94. {
            self.air = (self.air + DT * 15.).min(55.);
            if self.got == 31 {
                s.finish(true, "五枚晶体安全出水", "All five samples recovered");
                return;
            }
        } else {
            self.air -= DT * if boost { 1.75 } else { 1. };
        }
        for (k, p) in SAMPLES.iter().enumerate() {
            if self.got & (1 << k) == 0 && self.p.dist(*p) < 36. {
                self.got |= 1 << k;
                s.burst(*p, AQUA, 13 + k);
                if self.got == 31 {
                    s.note("样本齐了，游回水面", "Samples ready, swim to the surface");
                }
            }
        }
        for k in 0..4 {
            let q = Self::jelly(k, s.elapsed);
            if self.immune <= 0. && self.p.dist(q) < 38. {
                self.air -= 5.6;
                self.immune = 2.;
                self.v = (self.p - q).unit() * 311.;
                s.sound(44, 0.16, 0., 1);
                s.note("水母蛰伤 · 氧气减少", "Jellyfish sting · Oxygen lost");
            }
        }
        if self.air <= 0. {
            s.finish(
                false,
                "氧气耗尽，记得回水面补气",
                "Out of oxygen. Surface to refill.",
            );
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        let t = s.elapsed;
        d.gradient(0x28c3cf, 0x081837);
        d.rect(0., 0., 960., 77., 0x88e1ed);
        for j in 0..8 {
            let x = (j * 147) as f32 + 26. * (t * 0.56 + j as f32).sin();
            d.poly(
                &[
                    P(x, 71.),
                    P(x + 26., 71.),
                    P(x - 56., 540.),
                    P(x - 160., 540.),
                ],
                alpha(0x7be6f4, 23),
            );
        }
        for k in 0..50 {
            let x = k as f32 * 20.;
            let p = P(x, 77. + (t * 2.2 + 0.067 * x).sin() * 4.);
            d.oval(p, 24., 6., 0xacf4fc);
            let h = 26. + (k * 73 % 58) as f32;
            d.oval(P(x, 540.), 42., h, 0x123654);
            for j in 0..3 {
                let a = P(x + j as f32 * 17. - 12., 552. - h * 0.73);
                d.curve(
                    a,
                    a + P(8., -18.),
                    a + P((t + x).sin() * 8., -h * 0.54),
                    5.,
                    [0x1a6984, 0x2091a3, 0x0e394e][j],
                );
            }
        }
        for i in 0..6 {
            let a = P(
                (207. * i as f32 + t * 30.).rem_euclid(1080.) - 55.,
                177. + 33. * i as f32 + 18. * (t + i as f32).cos(),
            );
            for k in 0..3 {
                let q = a + P(-27. * k as f32, 14. * (k % 2) as f32);
                d.oval(q, 9., 4., 0x137089);
                d.poly(&[q - P(6., 0.), q - P(13., 6.), q - P(13., -6.)], 0x137089);
            }
        }
        for i in 0..4 {
            let q = Self::jelly(i, t);
            for j in -2..=2 {
                let b = q + P(j as f32 * 7., 1.);
                d.curve(
                    b,
                    b + P((t * 4. + j as f32).cos() * 14., 15.),
                    b + P(0., 32. + 7. * (j as f32).cos()),
                    3.,
                    0xffadcf,
                );
            }
            d.oval(q, 24. + 2.1 * (t * 4.).sin(), 16., 0xed77bc);
            d.oval(q + P(-3., -6.), 14., 6., 0xffbcdc);
            for x in [-7., 7.] {
                d.dot(q + P(x, 6.), 2.43, INK);
            }
        }
        for (k, p) in SAMPLES.iter().enumerate() {
            if self.got & (1 << k) != 0 {
                continue;
            }
            let q = *p + P(0., (t * 2.8 + k as f32).sin() * 3.);
            d.glow(q, 37., AQUA);
            for (x, y, c) in [
                (-1., -1., 0x9efcfe),
                (1., -1., WHITE),
                (-1., 1., 0x11c0ee),
                (1., 1., AQUA),
            ] {
                d.poly(&[q, q + P(x * 14., 0.), q + P(0., y * 21.)], c);
            }
            d.star(q + P(12., -12.), 6., WHITE);
        }
        let p = self.p;
        let sign = self.facing;
        let local = |x: f32, y: f32| p + P(sign * x, y);
        if self.immune < 0. || (t * 12.) as i32 % 2 == 0 {
            for i in [-1., 1.] {
                let f = local(-31., i * 9. + i * (7. * t).sin() * 9.);
                d.line(local(-7., 4. * i), f, 6., INK);
                d.line(f, f - P(11. * sign, 3. * i), 7., GOLD);
            }
            d.oval(p, 19., 12., 0xfb8840);
            d.line(local(-13., -11.), local(6., -11.), 11., 0xd3ecdc);
            d.dot(local(16., 0.), 18., GOLD);
            d.dot(local(21., 0.), 14., INK);
            d.oval(local(24., -2.), 9., 8., 0x419ccd);
            d.dot(local(22., -5.), 3.6, WHITE);
            d.line(local(-4., 6.), local(7., 14.), 6., INK);
        }
        for j in 0..8 {
            let k = (t * 0.51 + j as f32 * 0.125).fract();
            d.ring(
                local(
                    21. - self.v.0 * k * 0.11 + (k * 13.).sin() * 7.,
                    -12. - k * 126.,
                ),
                5. - k * 3.,
                1.32,
                alpha(WHITE, 155),
            );
        }
        d.hud(
            &format!("{}  {} / 5", s.t("样本", "Samples"), self.got.count_ones()),
            &format!(
                "{}  {:.0}%",
                s.t("氧气", "Oxygen"),
                (self.air / 55.).clamp(0., 1.) * 100.
            ),
        );
        d.meter(
            355.,
            30.,
            250.,
            13.,
            self.air / 55.,
            if self.air < 12. { RED } else { AQUA },
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn steer(i: &mut Input, d: P, tol: f32) {
        for (k, go) in [
            (Left, d.0 < -tol),
            (Right, d.0 > tol),
            (Up, d.1 < -tol),
            (Down, d.1 > tol),
        ] {
            i.key(k, go);
        }
    }
    // Plan on a conservative collision grid, then follow the route with ordinary key inputs.
    fn route(g: &Quest, dst: P) -> Vec<P> {
        let cell = |p: P| (p.0.round() + 19.) as usize + (p.1.round() + 19.) as usize * 39;
        let pos = |k: usize| P((k % 39) as f32 - 19., (k / 39) as f32 - 19.);
        let mut from = [usize::MAX; 39 * 39];
        let mut queue = VecDeque::from([cell(g.p)]);
        from[cell(g.p)] = cell(g.p);
        while let Some(k) = queue.pop_front() {
            if k == cell(dst) {
                break;
            }
            for n in [k.wrapping_sub(1), k + 1, k.wrapping_sub(39), k + 39] {
                if n >= from.len()
                    || from[n] != usize::MAX
                    || pos(k).dist(pos(n)) > 1.01
                    || g.land.iter().any(|(p, r)| pos(n).dist(*p) < r + 0.91)
                {
                    continue;
                }
                from[n] = k;
                queue.push_back(n);
            }
        }
        let mut k = cell(dst);
        let mut path = vec![];
        while k != cell(g.p) {
            assert_ne!(from[k], usize::MAX);
            path.push(pos(k));
            k = from[k];
        }
        path.reverse();
        path
    }
    #[test]
    fn every_beacon_and_home_is_reachable() {
        for biome in [Lake, Snow, Garden, Reef] {
            let mut g = Quest::new(biome);
            let mut s = State::new(true, 0, 30);
            s.phase = Phase::Running;
            let mut destinations = g.sites.clone();
            destinations.push(CAMP);
            for dst in destinations {
                for p in route(&g, dst) {
                    for _ in 0..70 {
                        let a = p - g.p;
                        if a.len() < 0.21 {
                            break;
                        }
                        let e = a - g.v
                            * if matches!(biome, Lake | Reef) {
                                0.156
                            } else {
                                0.066
                            };
                        steer(&mut s.input, P(e.0, -e.1), 0.081);
                        s.elapsed += DT;
                        g.step(&mut s);
                        s.input.reset();
                    }
                }
                s.input.clear();
                s.input.key(Action, true);
                for _ in 0..96 {
                    s.elapsed += DT;
                    g.step(&mut s);
                    s.input.reset();
                }
                s.input.clear();
            }
            assert_eq!(
                s.phase,
                Phase::Won,
                "{} sites missed in {}",
                g.sites.len() - g.found.count_ones() as usize,
                biome as u8
            );
        }
    }
    #[test]
    fn samples_must_come_back_to_surface() {
        let mut g = Diver::new();
        let mut s = State::new(true, 0, 4);
        s.phase = Phase::Running;
        for k in [0, 4, 2, 3, 1, 5] {
            for _ in 0..310 {
                let goal = if k == 5 { P(754., 48.) } else { SAMPLES[k] };
                steer(&mut s.input, goal - g.p - g.v * 0.073, 4.);
                s.input.key(Action, true);
                s.elapsed += DT;
                g.step(&mut s);
                s.input.reset();
                if s.phase != Phase::Running || k != 5 && g.got & (1 << k) != 0 {
                    break;
                }
            }
        }
        assert_eq!(s.phase, Phase::Won);
    }
}
