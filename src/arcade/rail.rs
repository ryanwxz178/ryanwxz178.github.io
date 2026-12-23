use super::*;
pub(super) fn make(id: &str, _: &mut State) -> Option<Box<dyn Scene>> {
    Some(match id {
        "metro" | "viaduct" | "caravan" => Box::new(Service::new(id)),
        _ => return None,
    })
}
struct Service {
    mountain: bool,
    city: bool,
    pos: f32,
    velocity: f32,
    stop: usize,
    dwell: f32,
    side: f32,
    doors: f32,
}
impl Service {
    fn new(id: &str) -> Self {
        Self {
            mountain: id == "caravan",
            city: id == "viaduct",
            pos: 0.,
            velocity: 0.,
            stop: 0,
            dwell: 0.,
            side: 0.,
            doors: 0.,
        }
    }
    fn stations(&self) -> [f32; 3] {
        if self.mountain {
            [88., 202., 355.]
        } else {
            [235., 556., 925.]
        }
    }
    fn offset(&self) -> f32 {
        self.stations()[self.stop.min(2)] - self.pos
    }
    fn tolerance(&self) -> f32 {
        if self.mountain {
            6.
        } else if self.city {
            8.
        } else {
            12.
        }
    }
    fn lane(&self) -> f32 {
        [-1., 1., -1.][self.stop.min(2)]
    }
    fn brake(&self) -> f32 {
        if self.mountain { 8. } else { 11.4 }
    }
    fn stopping(&self) -> f32 {
        self.velocity * self.velocity.abs() / (2. * self.brake())
    }
    fn ready(&self) -> bool {
        self.offset().abs() <= self.tolerance()
            && self.velocity.abs() < 0.72
            && (!self.mountain || self.side * self.lane() > 0.8)
    }
    fn night(&self, d: &mut Board, s: &State) {
        d.gradient(0x141b40, 0xb65468);
        d.dot(P(702., 123.), 47., 0xffc485);
        for i in 0..90 {
            let p = P((i * 227 % 960) as f32, (i * 137 % 192) as f32);
            d.dot(p, 1.4, alpha(WHITE, 165));
        }
        for row in 0..3 {
            let scale = [0.047, 0.138, 0.33][row];
            for i in -2..=19 {
                let k = i + ((self.pos * scale) / 62.).floor() as i32;
                let x = i as f32 * 62. - (self.pos * scale).rem_euclid(62.);
                let h = 48. + ((k * 341 + row as i32 * 24).rem_euclid(171)) as f32;
                let y = 320. + row as f32 * 32. - h;
                let c = [0x60547c, 0x3c3d62, 0x262b50][row];
                d.rect(x, y, 61., h + 23., c);
                d.rect(x + 23., y - 13., 23., 21., c);
                for col in 0..4 {
                    for floor in 0..(h / 18.) as i32 {
                        if (floor * 3 + k + col) % 4 < 2 {
                            d.rect(
                                x + 5. + col as f32 * 14.,
                                y + 9. + floor as f32 * 18.,
                                6.,
                                7.,
                                [0xcd777a, 0xffc487, 0xffde93][row],
                            );
                        }
                    }
                }
            }
        }
        d.rect(0., 361., 960., 179., 0x242840);
        let station = 306. + self.offset() * 3.25;
        d.rect(station - 287., 271., 413., 91., 0x434662);
        d.rect(station - 287., 265., 413., 10., 0xffc36d);
        for j in 0..5 {
            let x = station - 253. + j as f32 * 79.;
            d.rect(x, 182., 6., 85., 0x6e849e);
            d.dot(P(x + 3., 183.), 6., WHITE);
            d.glow(P(x, 181.), 28., GOLD);
        }
        d.rect(station - 280., 160., 403., 20., 0x56658b);
        d.rect(station - 277., 177., 396., 5., 0xfde5b1);
        d.round(station - 68., 193., 136., 35., 6., 0x1b324c);
        d.text(
            P(station, 210.),
            &format!("{} 0{}", s.t("站台", "Station"), (self.stop + 1).min(3)),
            17.,
            WHITE,
        );
        for i in 0..5 {
            let x = station - 161. + 43. * i as f32;
            d.round(x, 241., 13., 24., 5., PALETTE[i]);
            d.dot(P(x + 6., 236.), 6., 0xffbb81);
        }
        for i in 0..22 {
            let x = (i as f32 * 49. - self.pos * 3.25).rem_euclid(1078.) - 59.;
            d.rect(x, 355., 19., 14., 0x665566);
        }
        d.rect(0., 352., 960., 6., 0x7c82a4);
        d.rect(0., 368., 960., 5., 0x696684);
        for car in 0..3 {
            let x = 100. - car as f32 * 225.;
            let y = 269.;
            d.round(x, y, 218., 77., 11., 0xe0eaf0);
            d.rect(x, y + 44., 217., 9., 0x49acb4);
            d.round(x + 5., y + 8., 208., 31., 7., 0x427699);
            d.rect(x + 12., y + 10., 172., 26., 0xffdf94);
            for k in 0..5 {
                d.rect(x + 12. + k as f32 * 34., y + 8., 7., 32., 0x35527a);
            }
            d.round(x + 91., y + 7., 38., 64., 3., 0x383f5d);
            for side in [0., 1.] {
                let a = x + 92. + 18. * side + (side * 2. - 1.) * self.doors * 16.;
                d.rect(a, y + 8., 17., 62., 0x82aebb);
                d.rect(a + 2., y + 11., 13., 26., 0xffe699);
            }
            for i in [30., 179.] {
                d.dot(P(x + i, 345.), 10., 0x101b32);
                d.dot(P(x + i, 345.), 5., 0x687891);
            }
        }
        d.glow(P(311., 328.), 40., GOLD);
        d.dot(P(311., 328.), 5., WHITE);
        if station > -12. && station < 972. {
            d.line(P(station, 238.), P(station, 367.), 3., GOLD);
        }
    }
    fn path(&self, z: f32) -> V {
        let t = z + self.pos * if self.mountain { 0.68 } else { 0.38 };
        if self.mountain {
            V(
                (t * 0.059).sin() * 3.1 + (t * 0.17).sin() * 0.4,
                0.136 * t + 0.73 * (t * 0.11).sin() + 0.16 * (t * 0.38).cos(),
                z,
            )
        } else {
            V(6.4 * (t * 0.031).sin() + 1.9 * (t * 0.064).cos(), 0., z)
        }
    }
    fn train(&self, w: &mut World, s: &State) {
        for n in 0..2 {
            let z = 3.25 - n as f32 * 7.5;
            let p = self.path(z);
            let a = (self.path(z + 1.) - p).0.atan2(1.);
            w.yaw(p, a, |w| {
                w.cuboid(Y * 1.32, V(2.25, 1.93, 7.3), 0xe5e9de);
                w.cuboid(Y * 2.27, V(2.24, 0.22, 7.3), 0x388798);
                w.cuboid(Y * 1.68, V(2.3, 0.77, 7.35), 0x184768);
                w.cuboid(Y * 0.75, V(2.29, 0.22, 7.36), 0x21b6b1);
                for side in [-1., 1.] {
                    for k in 0..6 {
                        let local = V(side * 1.16, 1.65, k as f32 * 1.14 - 2.92);
                        w.cuboid(local, V(0.042, 0.57, 0.92), 0xffd789);
                    }
                    let slot = V(side * 1.17, 1.26, -0.04);
                    w.cuboid(slot, V(0.05, 1.71, 1.12), 0x1f3550);
                    for u in [-1., 1.] {
                        w.cuboid(
                            slot + Z * (u * (0.28 + self.doors * 0.53)),
                            V(0.08, 1.72, 0.54),
                            0xb3cac6,
                        );
                    }
                    for j in [-2.42, 2.42] {
                        let axle = V(side * 0.92, 0.32, j);
                        w.bar(axle - X * 0.12, axle + X * 0.12, 0.28, 0x0f2438);
                    }
                    w.ball(
                        V(side * 0.73, 0.91, -3.68),
                        0.121,
                        if n == 0 { WHITE } else { RED },
                    );
                }
                w.cuboid(V(0., 2.54, 1.88), V(1.49, 0.35, 1.32), 0x7995aa);
                w.bar(V(0., 2.41, -0.45), V(0., 2.93, -1.19), 0.057, INK);
                w.bar(V(0., 2.93, -1.19), V(0., 3.38, -0.46), 0.04, INK);
                w.bar(V(-0.89, 3.38, -0.46), V(0.89, 3.38, -0.46), 0.055, INK);
            });
        }
        let target = self.offset() * 0.38;
        if target > -18. && target < 79. {
            let pos = self.path(target);
            w.cuboid(pos + V(3.22, 0., 0.), V(3.43, 0.74, 19.), 0xaab6b9);
            w.cuboid(pos + V(1.92, 0.4, 0.), V(0.27, 0.09, 19.), GOLD);
            w.cuboid(pos + V(3.14, 3.58, 0.), V(3.46, 0.21, 18.), 0x418395);
            for i in -2..=2 {
                w.cuboid(
                    pos + V(4.24, 1.94, i as f32 * 4.04),
                    V(0.11, 3.2, 0.12),
                    0x34516b,
                );
                let body = pos + V(2.51 + self.doors * 1.22, 0.38, i as f32 * 2.88);
                w.pillar(body, 0.19, 1.04, PALETTE[(i + 2) as usize]);
                w.ball(body + Y * 1.18, 0.22, 0xfec18c);
            }
            w.cuboid(pos + V(0., 0.13, 0.), V(6.1, 0.12, 0.31), 0xffd256);
            w.cuboid(pos + V(-2.18, 1.31, 0.), V(0.12, 2.61, 0.12), 0x223347);
            w.ball(
                pos + V(-2.18, 2.61, 0.),
                0.34,
                if self.ready() { AQUA } else { RED },
            );
        }
        let _ = s;
    }
    fn viaduct(&self, d: &mut Board, s: &State) {
        d.gradient(0x53558e, 0xffa982);
        d.dot(P(723., 140.), 63., 0xffd09a);
        for i in 0..78 {
            let p = P((i * 217 % 960) as f32, (i * 77 % 156) as f32);
            d.dot(p, 0.85, alpha(WHITE, 182));
        }
        let eye = self.path(-15.) + V(-6.45, 6.93, 0.);
        let cam = Camera::at(eye, self.path(2.8) + V(1.6, 0.17, 0.), 588.);
        let mut w = World::new(d, cam, 0xf6a180, 149.);
        let z = self.pos * 0.38;
        w.cuboid(V(0., -5.8, 37.), V(154., 0.6, 195.), 0x456b9b);
        for i in 0..118 {
            let p = V(
                (i * 131 % 72) as f32 - 32.,
                -5.44,
                ((i * 197 % 127) as f32 - z).rem_euclid(127.) - 7.,
            );
            if w.visible(p, 1.) {
                w.disc(p, 0.92, 0.11, if i % 4 == 0 { 0xffbb82 } else { 0x939bab });
            }
        }
        for i in 0..43 {
            let side = if i % 2 == 0 { 1. } else { -1. };
            let p = V(
                side * (28. + (i * 17 % 21) as f32),
                -5.47,
                (i as f32 * 5.93 - z).rem_euclid(117.) - 6.,
            );
            let h = (i * 71 % 14) as f32 + 6.;
            if !w.visible(p + Y * h * 0.5, h) {
                continue;
            }
            w.cuboid(
                p + Y * h * 0.5,
                V(4.65, h, 5.87),
                [0x4d4f76, 0x62678b, 0x705879][i % 3],
            );
            for n in 0..h as usize / 2 {
                w.cuboid(
                    p + V(-2.35 * side, 1.24 + n as f32 * 2., 0.),
                    V(0.04, 0.52, 4.91),
                    if n % 3 == 0 { 0xffcf8d } else { 0x979bc0 },
                );
            }
        }
        let tower = V(17., -5.51, (42. - z).rem_euclid(117.));
        for x in [-1., 1.] {
            for z in [-1., 1.] {
                let a = tower + V(x * 4., 0., z * 4.);
                let b = tower + V(x * 1.72, 12., z * 1.72);
                let top = tower + Y * 26.;
                w.bar(a, b, 0.38, 0x653c4b);
                w.tube(b, top, 0.32, 0.16, 6, 0x693b4c);
                for n in 0..5 {
                    let l = n as f32 / 5.;
                    w.bar(
                        a.mix(b, l),
                        a.mix(b, l + 0.2) - X * x * (7.15 - l * 4.53),
                        0.105,
                        0x945b4c,
                    );
                }
            }
        }
        for (h, wid) in [(8., 7.2), (12., 4.75), (19., 2.58)] {
            w.cuboid(tower + Y * h, V(wid, 0.48, wid), 0xf89642);
        }
        w.ball(tower + Y * 26., 0.39, RED);
        for k in -6..=32 {
            let z = k as f32 * 3. - z.rem_euclid(3.);
            let a = self.path(z);
            let b = self.path(z + 3.);
            w.quad(a - X * 2., a + X * 2., b + X * 2., b - X * 2., 0x888595);
            for side in [-1., 1.] {
                let o = X * 0.86 * side + Y * 0.086;
                w.bar(a + o, b + o, 0.076, INK);
            }
            if ((z + self.pos * 0.38) / 3.).round() as i32 % 3 == 0 {
                w.cuboid(a - Y * 2.91, V(1.39, 5.8, 1.22), 0x776e87);
                w.cuboid(a - Y * 0.38, V(4.18, 0.82, 0.78), 0x9491a2);
                w.bar(a + X * 1.8, a + X * 1.8 + Y * 4.2, 0.064, 0x314056);
                w.bar(
                    a + X * 1.86 + Y * 3.4,
                    a - X * 0.53 + Y * 3.4,
                    0.042,
                    0x314056,
                );
            }
            w.bar(a + Y * 3.4, b + Y * 3.4, 0.018, INK);
        }
        self.train(&mut w, s);
    }

    fn mountains(&self, d: &mut Board, s: &State) {
        d.gradient(0x579bc7, 0xf7d6b6);
        d.dot(P(703., 106.), 53., 0xffe7be);
        for j in 0..2 {
            for k in 0..11 {
                let x =
                    (k as f32 * 162. - self.pos * 0.32 * (j as f32 + 1.)).rem_euclid(1560.) - 169.;
                let y = 72. + ((k * 47 + j * 89) % 97) as f32;
                d.poly(
                    &[P(x - 217., 375.), P(x, y), P(x + 218., 375.)],
                    if j == 0 { 0x8dbdca } else { 0x5e93aa },
                );
                d.poly(
                    &[
                        P(x, y),
                        P(x - 43., y + (375. - y) * 0.2),
                        P(x - 9., y + 26.),
                        P(x + 14., y + 43.),
                        P(x + 56., y + (375. - y) * 0.256),
                    ],
                    0xfff4da,
                );
            }
        }
        let at = self.path(0.) + X * self.side;
        let cam = Camera::at(at + V(-4.9, 6.2, -11.6), self.path(4.3) + Y * 0.47, 560.);
        let mut w = World::new(d, cam, 0xe8d7cd, 118.);
        let z = self.pos * 0.68;
        for i in 0..38 {
            let side = if i % 2 == 0 { 1. } else { -1. };
            let p = at
                + V(
                    side * (13. + (i * 79 % 27) as f32),
                    -21.,
                    (i as f32 * 6.5 - z * 0.33).rem_euclid(87.) - 10.,
                );
            if w.visible(p + Y * 10., 16.) {
                w.cone(
                    p,
                    13.,
                    15. + (i * 53 % 17) as f32,
                    if i % 3 == 0 { 0x5c947c } else { 0x4c7684 },
                );
                w.lens(p + Y * 17., V(7., 1.3, 5.5), 0xf5f3eb);
            }
        }
        for k in -5..=30 {
            let f = k as f32 * 3. - z.rem_euclid(3.);
            let a = self.path(f);
            let b = self.path(f + 3.);
            let n = ((f + z) / 3.).round() as i32;
            let color = if n % 2 == 0 { 0xc79a63 } else { 0xd6ab70 };
            w.quad(
                a - X * 2.85,
                b - X * 2.85,
                b + X * 2.85,
                a + X * 2.85,
                color,
            );
            for side in [-1., 1.] {
                let u = X * 2.85 * side;
                let v = X * 5.7 * side;
                w.quad(a + u, b + u, b + v, a + v, 0x86a35f);
                w.quad(a + v, b + v, b + v - Y * 23., a + v - Y * 23., 0x8c6550);
                w.bar(a + u, b + u, 0.085, 0x895b35);
                w.bar(a + u, a + u + Y * 0.62, 0.1, 0x81522e);
                if n % 3 != 0 {
                    w.pine(
                        a + v * 0.89,
                        2. + (n % 5).abs() as f32 * 0.51,
                        0x35725b,
                        false,
                    );
                }
            }
        }
        let goal = self.path(self.offset() * 0.68);
        if self.offset().abs() < 95. {
            let x = self.lane();
            let station = goal + X * x * 4.25;
            w.house(station, 1.89, 0xb34c30, 0xffd69c, true);
            w.cuboid(goal + X * x * 1.42 + Y * 0.11, V(2.57, 0.19, 0.53), GOLD);
            w.pillar(goal + X * x * 2., 0.09, 2.23, 0x684321);
            w.cuboid(goal + Y * 2. + X * x * 2.24, V(0.96, 0.53, 0.119), RED);
        }
        let swing = self.pos * 1.09;
        let stride = (self.velocity.abs() / 5.).min(1.);
        let frame = at + Y * (1.29 + 0.093 * (swing * 2.).cos() * stride);
        for side in [-1., 1.] {
            for sign in [-1., 1.] {
                let beat = swing + if side == sign { 0. } else { PI };
                let z = sign * 1.07 + stride * beat.cos() * 0.64;
                let foot = self.path(z)
                    + X * (self.side + side * 0.91)
                    + Y * (0.16 + 0.41 * stride * beat.sin().max(0.));
                let hip = frame + V(side * 0.68, -0.06, sign * 0.81);
                let hinge = hip.mix(foot, 0.5) + V(side * 0.18, 0.04, -0.35 * sign);
                w.bar(hip, hinge, 0.16, 0x6d4430);
                w.bar(hinge, foot, 0.11, 0xe49731);
                w.ball(hinge, 0.25, 0x405169);
                w.cuboid(foot, V(0.55, 0.24, 0.73), 0x30455c);
            }
        }
        w.cuboid(frame, V(2.2, 0.3, 2.62), 0x485d67);
        w.house(frame + Y * 0.15, 1.39, 0xd55b3d, 0xffdb8f, true);
        for k in 0..3 - self.stop.min(3) {
            w.cuboid(
                frame + V(-0.76 + k as f32 * 0.74, 0.49, -1.01),
                V(0.65, 0.53, 0.48),
                0xad6c37,
            );
            w.cuboid(
                frame + V(-0.76 + k as f32 * 0.74, 0.52, -1.26),
                V(0.46, 0.31, 0.06),
                WHITE,
            );
        }
        for k in 0..5 {
            let phase = (s.elapsed * 1.25 + k as f32 * 0.21).fract();
            w.ball(
                frame
                    + V(
                        0.66 + phase * 0.46,
                        2.49 + phase * 1.49,
                        0.39 - phase * 0.73,
                    ),
                0.095 + phase * 0.179,
                0xe3e7df,
            );
        }
    }
}
impl Scene for Service {
    fn controls(&self, en: bool) -> &'static str {
        if self.mountain {
            tr(
                en,
                "上下控制速度 · 左右靠站 · 停稳后按空格投递 · 过站可倒退",
                "Up/down Throttle · Left/right Choose side · Stop, then Space Deliver · Reverse if needed",
            )
        } else {
            tr(
                en,
                "上加速 · 下制动，按住可倒车 · 在停车线附近停稳，空格开门",
                "Up Accelerate · Down Brake / reverse · Stop near the line and press Space to open doors",
            )
        }
    }
    fn step(&mut self, s: &mut State) {
        if self.dwell > 0. {
            self.dwell -= DT;
            self.doors = (self.dwell * 3.)
                .min(1.)
                .min((1.37 - self.dwell) * 3.)
                .max(0.);
            if self.dwell <= 0. {
                self.stop += 1;
                self.doors = 0.;
                if self.stop == 3 {
                    if self.mountain {
                        s.finish(true, "三封信都送到了山顶", "All three letters delivered");
                    } else {
                        s.finish(true, "三站接客完毕，准点抵达", "All three stations served");
                    }
                }
            }
            return;
        }
        let i = &s.input;
        if i.hit(Action) || i.tap && i.origin.rect(722., 455., 216., 58.) {
            if self.ready() {
                self.dwell = 1.36;
                self.velocity = 0.;
                s.sound(72, 0.27, 0., 0);
                s.sound(79, 0.34, 0.24, 0);
            } else {
                s.note(
                    "进入停车区并完全停稳",
                    "Come to a full stop in the indicated zone",
                );
            }
            return;
        }
        if self.mountain {
            self.side = (self.side + i.dir().0 * 2.91 * DT).clamp(-1.52, 1.52);
        }
        let mut direction = -i.dir().1;
        if i.down && i.cursor.rect(18., 455., 220., 58.) {
            direction = if i.cursor.0 < 128. { -1. } else { 1. };
        }
        let vmax = if self.mountain { 12.6 } else { 32.5 };
        if direction > 0. {
            self.velocity = approach(
                self.velocity,
                vmax,
                if self.velocity < 0. {
                    self.brake() * DT
                } else {
                    vmax * 0.23 * DT
                },
            );
        } else if direction < 0. {
            if self.velocity > 0. {
                self.velocity = (self.velocity - self.brake() * DT).max(0.);
            } else {
                self.velocity = (self.velocity - 2.1 * DT).max(-5.);
            }
        } else {
            self.velocity = approach(
                self.velocity,
                0.,
                if self.velocity.abs() < 2.2 {
                    3.8 * DT
                } else {
                    0.63 * DT
                },
            );
        }
        self.pos += self.velocity * DT;
        if self.pos < 0. || self.pos > self.stations()[2] + 42. {
            self.pos = self.pos.clamp(0., self.stations()[2] + 42.);
            self.velocity = 0.;
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        if self.mountain {
            self.mountains(d, s)
        } else if self.city {
            self.viaduct(d, s)
        } else {
            self.night(d, s)
        }
        let offset = self.offset();
        d.hud(
            &format!(
                "{}  {} / 3",
                if self.mountain {
                    s.t("驿站", "Post")
                } else {
                    s.t("站台", "Station")
                },
                (self.stop + 1).min(3)
            ),
            &format!("{:>4.0} km/h", self.velocity * 3.6),
        );
        d.round(306., 16., 348., 44., 22., alpha(0x102239, 218));
        let next = if self.mountain {
            if self.lane() < 0. {
                s.t("左侧", "Left")
            } else {
                s.t("右侧", "Right")
            }
        } else {
            s.t("停车线", "Stop line")
        };
        let tip = if self.dwell > 0. {
            if self.mountain {
                s.t("投递中", "Delivering")
            } else {
                s.t("乘客上车中", "Boarding")
            }
        } else if self.ready() {
            s.t("已停稳", "Stopped")
        } else if offset < -self.tolerance() {
            s.t("倒车", "Reverse")
        } else if offset < self.stopping() + self.tolerance() && self.velocity > 0. {
            s.t("制动", "Brake")
        } else if self.mountain && self.side * self.lane() < 0.8 {
            s.t("靠站", "Pull over")
        } else {
            s.t("前进", "Proceed")
        };
        d.text(
            P(480., 38.),
            &format!("{next}  {offset:.0} m    {tip}"),
            18.,
            if self.ready() { AQUA } else { GOLD },
        );
        d.rect(0., 440., 960., 100., 0x142539);
        d.button(19., 456., 105., 55., s.t("制动 ↓", "Brake ↓"), 0xff9579);
        d.button(133., 456., 105., 55., s.t("加速 ↑", "Drive ↑"), AQUA);
        d.button(
            722.,
            456.,
            216.,
            55.,
            if self.mountain {
                s.t("投递  Space", "Deliver  Space")
            } else {
                s.t("开门  Space", "Doors  Space")
            },
            if self.ready() { GOLD } else { 0xbac6d3 },
        );
        d.rect(271., 480., 418., 5., 0x526780);
        let tolerance = self.tolerance() * 3.3;
        d.round(480. - tolerance, 473., 2. * tolerance, 20., 4., 0x25836e);
        let x = 480. - (offset * 3.3).clamp(-209., 209.);
        d.dot(P(x, 483.), 8., WHITE);
        d.line(P(480., 464.), P(480., 500.), 3., GOLD);
        d.text(
            P(480., 517.),
            &format!(
                "{}  {:.0} m",
                s.t("制动距离", "Stopping distance"),
                self.stopping().abs()
            ),
            15.,
            WHITE,
        );
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reverse_after_overshoot() {
        for id in ["metro", "caravan", "viaduct"] {
            let mut g = Service::new(id);
            let mut s = State::new(false, 0, 8);
            s.phase = Phase::Running;
            g.pos = g.stations()[0] + 24.;
            g.velocity = 4.;
            s.input.key(Action, true);
            g.step(&mut s);
            s.input.clear();
            assert_eq!(g.dwell, 0.);
            s.input.key(Down, true);
            s.input.key(Left, true);
            for _ in 0..600 {
                g.step(&mut s);
                if g.offset() > -2. {
                    break;
                }
            }
            s.input.clear();
            s.input.key(Up, true);
            for _ in 0..60 {
                g.step(&mut s);
                if g.velocity.abs() < 0.48 {
                    break;
                }
            }
            assert!(g.ready(), "{id} {}", g.offset());
            s.input.clear();
            s.input.key(Action, true);
            g.step(&mut s);
            s.input.reset();
            for _ in 0..90 {
                g.step(&mut s);
            }
            assert_eq!(g.stop, 1);
        }
    }
    #[test]
    fn stop_and_open() {
        for id in ["viaduct", "metro", "caravan"] {
            let mut s = State::new(false, 0, 1);
            s.phase = Phase::Running;
            let mut g = Service::new(id);
            for _ in 0..6800 {
                let brake = g.offset() < g.stopping() + 3.;
                s.input.key(Action, g.ready());
                s.input.key(Up, !brake);
                s.input.key(Down, brake && g.velocity > 0.42);
                s.input.key(Left, g.lane() < 0.);
                s.input.key(Right, g.lane() > 0.);
                g.step(&mut s);
                s.input.reset();
                if s.phase == Phase::Won {
                    break;
                }
            }
            assert_eq!(s.phase, Phase::Won, "{id} {} {}", g.stop, g.offset());
        }
    }
}
