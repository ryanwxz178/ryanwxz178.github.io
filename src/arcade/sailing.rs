use super::*;
pub(super) fn make(id: &str, _: &mut State) -> Option<Box<dyn Scene>> {
    Some(match id {
        "corsair" | "fleet" => Box::new(Passage::new(id == "corsair")),
        "lagoon" => Box::new(Race::new()),
        _ => return None,
    })
}
fn bearing(v: P) -> f32 {
    v.0.atan2(v.1)
}
fn forward(yaw: f32) -> P {
    P(yaw.sin(), yaw.cos())
}
fn sea(d: &mut Board, t: f32, cam: Camera, center: P, bright: bool) {
    let sky = if bright { 0x4fbfe9 } else { 0x72bee7 };
    let mist = if bright { 0xcfedf3 } else { 0xffe0ae };
    d.gradient(sky, mist);
    d.dot(P(721., 91.), 48., if bright { 0xfff4bc } else { 0xffcb80 });
    for i in 0..8 {
        let x = (i as f32 * 213. + t * 1.26).rem_euclid(1250.) - 126.;
        let y = 71. + (i * 21 % 52) as f32;
        d.oval(P(x, y), 85., 8., alpha(WHITE, 176));
        d.oval(P(x + 9., y - 9.), 38., 15., alpha(WHITE, 146));
    }
    let mut w = World::new(d, cam, mist, 186.);
    w.unlit = true;
    let c = if bright { 0x1494b8 } else { 0x247ca1 };
    let basis = V::at(center, 0.);
    for j in -5..=5 {
        for k in -5..=5 {
            let p = basis + V(k as f32 * 21., 0., j as f32 * 21.);
            if !w.visible(p, 17.) {
                continue;
            }
            let x = X * 10.51;
            let z = Z * 10.51;
            w.quad(p - x - z, p + x - z, p + x + z, p - x + z, c);
        }
    }
    w.unlit = false;
    for i in 0..63 {
        let ang = i as f32 * TAU / 63.;
        let p = basis + V::head(ang) * (76. + (i * 43 % 31) as f32);
        if !w.visible(p, 17.) {
            continue;
        }
        w.cone(
            p - Y * 2.,
            13. + (i % 4) as f32,
            5. + (i * 71 % 14) as f32,
            if bright { 0x619fa8 } else { 0x818e9a },
        );
    }
    for i in 0..420 {
        let x = (i * 173 % 967) as f32 * 0.113;
        let z = (i * 313 % 721) as f32 * 0.128;
        let a = (t * 2. + i as f32).sin();
        let p = V(
            (x - center.0 + 48.).rem_euclid(96.) + center.0 - 48. + a * 0.42,
            0.025,
            (z - center.1 + 45.).rem_euclid(90.) + center.1 - 45.,
        );
        if w.visible(p, 0.9) {
            let u = X * (0.38 + 0.21 * a);
            w.quad(
                p - u,
                p + u,
                p + u + Z * 0.108,
                p - u + Z * 0.098,
                if bright { 0x6dd6d5 } else { 0x449ab8 },
            );
        }
    }
}
fn island(w: &mut World, p: V, r: f32, k: usize) {
    if !w.visible(p, r * 2.2) {
        return;
    }
    w.disc(p + Y * 0.039, r * 1.53, r * 1.48, 0x56c5c2);
    w.lens(p, V(1.14, 0.27, 1.09) * r, 0xf2d195);
    w.lens(p + Y * (0.13 * r), V(0.8, 0.34, 0.75) * r, 0x82bb63);
    if k % 3 == 0 {
        w.cone(p + Y * 0.33 * r, 0.56 * r, 1.18 * r, 0x557679);
        w.cone(p + Y * 0.76 * r, 0.41 * r, 0.87 * r, 0x508e6a);
    }
    for i in 0..3 {
        let o = p + V::head(i as f32 * 2.3 + k as f32) * r * 0.55 + Y * 0.28 * r;
        let top = o + V(0.14, 0.75 + (i % 2) as f32 * 0.38, -0.23) * r;
        w.tube(o, top, 0.075 * r, 0.049 * r, 6, 0x996434);
        for j in 0..7 {
            let v = V::head(j as f32 * TAU / 7. + i as f32);
            let side = v.cross(Y);
            let mid = top + v * r * 0.32 + Y * r * 0.13;
            w.quad(
                top,
                mid - side * r * 0.14,
                top + v * r * 0.62 - Y * 0.11 * r,
                mid + side * r * 0.14,
                if j % 2 == 0 { 0x239864 } else { 0x74bb48 },
            );
        }
    }
}
fn boat(w: &mut World, p: V, yaw: f32, trim: u32, sail: bool, phase: f32, speed: f32) {
    if !w.visible(p, 5.) {
        return;
    }
    w.yaw(p, yaw, |w| {
        let len = 1.2 + speed * 0.49;
        for a in [-1., 1.] {
            let stern = V(a * 0.63, 0.072, -0.98);
            let trail = V(a * len * 0.31, 0., -len);
            w.tri(
                stern,
                stern + trail,
                stern + trail * 0.69 + X * (a * 0.35),
                0xc2f2eb,
            );
            w.tri(
                stern,
                stern + trail * 0.9 - X * (a * 0.42),
                stern + trail * 0.69,
                0x77d1d6,
            );
        }
        w.group(
            Y * (0.09 + phase.sin() * 0.055),
            0.,
            0.037 * (phase * 0.61).cos(),
            0.048 * phase.sin(),
            |w| {
                let hull = [
                    V(-0.84, 0.22, -1.78),
                    V(0.84, 0.22, -1.78),
                    V(0.88, 0.22, 0.84),
                    V(0., 0.47, 2.37),
                    V(-0.88, 0.22, 0.84),
                ];
                for (k, &a) in hull.iter().enumerate() {
                    let b = hull[(k + 1) % 5];
                    w.tri(Y * 0.23, a, b, if sail { 0xcf8f56 } else { WHITE });
                    w.quad(a, b, b * 0.81 - Y * 0.56, a * 0.81 - Y * 0.56, trim);
                    w.bar(a, b, 0.074, if sail { 0x663e29 } else { trim });
                }
                if sail {
                    w.cuboid(V(0., 0.42, -1.14), V(1.35, 0.39, 0.91), 0x8c5732);
                    for (k, z) in [-0.73, 0.81].into_iter().enumerate() {
                        let h = 4.31 - k as f32 * 0.72;
                        w.bar(V(0., 0., z), V(0., h + 0.43, z), 0.069, 0x784326);
                        for q in 0..2 {
                            let y = h - q as f32 * 1.43;
                            let r = 0.87 + 0.24 * q as f32;
                            w.bar(V(-r - 0.14, y, z), V(r + 0.14, y, z), 0.041, 0x684229);
                            for j in 0..5 {
                                let side = |k: usize, dy: f32| {
                                    let u = k as f32 * 0.4 - 1.;
                                    V(
                                        u * (r + dy * 0.079),
                                        y - dy,
                                        z + 0.39 * (1. - u * u) + 0.12 * dy,
                                    )
                                };
                                w.quad(
                                    side(j, 0.05),
                                    side(j + 1, 0.05),
                                    side(j + 1, 1.36),
                                    side(j, 1.36),
                                    if j == 2 || q == 0 && k == 1 {
                                        trim
                                    } else {
                                        0xffe6b3
                                    },
                                );
                            }
                        }
                        w.tri(
                            V(0., h + 0.11, z),
                            V(0., h + 0.58, z),
                            V(0.93, h + 0.32, z - 0.4),
                            trim,
                        );
                    }
                    for a in [-1., 1.] {
                        for j in 0..3 {
                            w.bar(
                                V(a * 0.52, 0.41, -0.75 + j as f32 * 0.56),
                                V(a * 1.067, 0.44, -0.75 + j as f32 * 0.56),
                                0.105,
                                INK,
                            );
                        }
                    }
                } else {
                    w.cuboid(V(0., 0.38, 0.33), V(1.34, 0.33, 1.94), trim);
                    w.cuboid(V(0., 0.6, 0.28), V(1.16, 0.34, 0.93), 0x183751);
                    w.cuboid(V(0., 0.85, 0.32), V(1.22, 0.15, 1.19), WHITE);
                    w.cuboid(V(0., 0.455, -1.52), V(0.64, 0.45, 0.61), 0x203347);
                }
            },
        );
    });
}
fn radar(d: &mut Board, player: P, a: f32, marks: &[(P, u32)], span: f32) {
    let origin = P(868., 444.);
    d.dot(origin, 75., alpha(0x0d2b42, 215));
    d.ring(origin, 74., 2., alpha(WHITE, 148));
    d.ring(origin, 37., 1., alpha(WHITE, 68));
    for &(pos, c) in marks {
        let P(x, z) = (pos - player).rot(a);
        let v = P(x, -z) * 69. / span;
        d.dot(
            origin + if v.len() > 68. { v.unit() * 68. } else { v },
            4.,
            c,
        );
    }
    d.poly(
        &[
            origin - P(0., 9.),
            origin + P(-6., 6.),
            origin + P(0., 3.),
            origin + P(6., 6.),
        ],
        WHITE,
    );
}
const ROCKS: [(P, f32); 8] = [
    (P(-17., -6.), 4.5),
    (P(15., 0.), 4.2),
    (P(5., 21.), 4.),
    (P(-31., 14.), 5.),
    (P(33., -16.), 4.5),
    (P(-39., -23.), 4.),
    (P(39., 26.), 5.),
    (P(-7., 31.), 3.),
];
struct Raider {
    p: P,
    v: P,
    health: i32,
    reload: f32,
}
struct Shell {
    p: P,
    v: P,
    life: f32,
    hostile: bool,
}
struct Passage {
    tall: bool,
    player: P,
    yaw: f32,
    speed: f32,
    health: i32,
    ships: Vec<Raider>,
    shots: Vec<Shell>,
    cool: f32,
    grace: f32,
    kills: usize,
    flash: Vec<(P, f32)>,
}
impl Passage {
    fn new(tall: bool) -> Self {
        let ships = [P(1., 6.), P(-21., 21.), P(29., 13.), P(-29., -22.)]
            .into_iter()
            .take(if tall { 3 } else { 4 })
            .enumerate()
            .map(|(k, p)| Raider {
                p,
                v: P(1., 0.),
                health: 3,
                reload: 2.9 + k as f32 * 0.75,
            })
            .collect();
        Self {
            tall,
            player: P(0., -18.),
            yaw: 0.,
            speed: 1.8,
            health: 10,
            ships,
            shots: vec![],
            cool: 0.,
            grace: 0.,
            kills: 0,
            flash: vec![],
        }
    }
    fn spot(P(x, z): P) -> P {
        P(480. + x * 8.7, 279. - z * 7.16)
    }
    fn steer(p: P, yaw: f32) -> Camera {
        let forward = V::head(yaw);
        let at = V::at(p, 0.);
        Camera::at(
            at - forward * 12.8 + Y * 7.1,
            at + forward * 6.7 + Y * 0.97,
            613.,
        )
    }
    fn target(&self, dir: P) -> Option<&Raider> {
        self.ships.iter().filter(|b| b.health > 0).min_by(|a, b| {
            let cost = |t: &Raider| {
                let u = t.p - self.player;
                let hidden = ROCKS
                    .iter()
                    .any(|&(p, r)| p.to_segment(self.player, t.p) < r);
                u.len() + (1. - u.unit().dot(dir)) * 9. + if hidden { 90. } else { 0. }
            };
            cost(a).total_cmp(&cost(b))
        })
    }
    fn flat(&self, d: &mut Board, s: &State) {
        d.gradient(0x187f9c, 0x0d506f);
        for k in 0..134 {
            let p = P(
                (k * 193 % 960) as f32 + (s.elapsed + k as f32).sin() * 5.,
                (k * 241 % 539) as f32,
            );
            d.curve(p, p + P(9., 3.), p + P(18., 0.), 1.6, alpha(AQUA, 96));
        }
        for (i, &(v, r)) in ROCKS.iter().enumerate() {
            let p = Self::spot(v);
            d.oval(p, r * 11., r * 9.6, 0x42b4b4);
            d.oval(p, r * 8.9, r * 7.8, 0xe9c783);
            d.oval(p - P(2., 3.), r * 7., r * 5.9, 0x69a657);
            for n in 0..6 {
                let q = p + P::polar(n as f32 + 1.5 * i as f32, r * 3.);
                d.dot(q, 8., 0x2a7652);
                d.dot(q - P(2., 3.), 5., 0x63af59);
            }
        }
        let ship = |d: &mut Board, p: P, a: f32, c: u32| {
            let p = Self::spot(p);
            let q = |x: f32, y: f32| p + P(x, y).rot(a);
            d.poly(
                &[
                    q(-7., 17.),
                    q(-18., 32.),
                    q(0., 26.),
                    q(18., 32.),
                    q(7., 17.),
                ],
                alpha(WHITE, 112),
            );
            d.poly(
                &[
                    q(0., -22.),
                    q(10., -6.),
                    q(8., 17.),
                    q(-8., 17.),
                    q(-10., -6.),
                ],
                0x1a3045,
            );
            d.poly(
                &[
                    q(0., -19.),
                    q(8., -4.),
                    q(6., 14.),
                    q(-6., 14.),
                    q(-8., -4.),
                ],
                c,
            );
            d.line(q(0., -12.), q(0., -22.), 3., INK);
            d.dot(q(0., -6.), 5., WHITE);
            d.line(q(-4., 5.), q(4., 5.), 5., INK);
        };
        ship(d, self.player, self.yaw, GOLD);
        for b in &self.ships {
            ship(d, b.p, bearing(b.v), RED);
            let p = Self::spot(b.p);
            d.meter(p.0 - 18., p.1 - 34., 36., 5., b.health as f32 / 3., RED);
        }
        for shell in &self.shots {
            d.dot(
                Self::spot(shell.p),
                4.,
                if shell.hostile { RED } else { GOLD },
            );
        }
        for &(p, t) in &self.flash {
            d.ring(Self::spot(p), 7. + (0.5 - t) * 55., 4., GOLD);
        }
    }
    fn world(&self, d: &mut Board, s: &State) {
        let camera = Self::steer(self.player, self.yaw);
        sea(d, s.elapsed, camera, self.player, false);
        let mut w = World::new(d, camera, 0xffdfbf, 117.);
        for (k, &(p, r)) in ROCKS.iter().enumerate() {
            island(&mut w, V::at(p, 0.), r, k);
        }
        for b in &self.ships {
            boat(
                &mut w,
                V::at(b.p, 0.),
                bearing(b.v),
                0xd03e35,
                true,
                s.elapsed * 2. + b.p.0,
                2.,
            );
        }
        boat(
            &mut w,
            V::at(self.player, 0.),
            self.yaw,
            if self.grace > 0.5 { RED } else { 0x2569a9 },
            true,
            s.elapsed * 2.1,
            self.speed,
        );
        for a in &self.shots {
            w.ball(
                V::at(a.p, 1.18 + 1.53 * (a.life * 2.4).sin().abs()),
                0.22,
                if a.hostile { RED } else { GOLD },
            );
        }
        for &(p, t) in &self.flash {
            w.lens(
                V::at(p, 0.67),
                V(1., 1.5, 1.) * (1.93 - 2. * t),
                if t > 0.22 { 0xff8a3b } else { 0xffdf9e },
            );
        }
        let mut marks = ROCKS
            .iter()
            .map(|&(p, _)| (p, 0x92c17c))
            .collect::<Vec<_>>();
        for b in &self.ships {
            marks.push((b.p, RED));
            if let Some(p) = camera.project(V::at(b.p, 5.36))
                && p.rect(20., 70., 920., 440.)
            {
                d.meter(p.0 - 23., p.1, 46., 5., b.health as f32 / 3., RED);
            }
        }
        radar(d, self.player, self.yaw, &marks, 54.);
    }
}

impl Scene for Passage {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "左右转舵 · 上下调速 · 按住空格或鼠标自动瞄准射击 · 避开礁岛",
            "Left/right Steer · Up/down Throttle · Hold Space or mouse to auto-aim and fire · Avoid shoals",
        )
    }
    fn step(&mut self, s: &mut State) {
        let i = &s.input;
        let t = s.elapsed;
        self.cool -= DT;
        self.grace -= DT;
        self.yaw += i.dir().0 * DT * 1.95;
        let wind = if self.tall {
            0.78 + 0.21 * (t * 0.16 - self.yaw - 0.6).cos()
        } else {
            1.
        };
        self.speed = (self.speed - i.dir().1 * 7.7 * DT).clamp(0., 8.8);
        let dir = forward(self.yaw);
        self.player += dir * (self.speed * DT * wind);
        self.player = self.player.clamp(-48., -30., 48., 33.);
        for &(p, r) in &ROCKS {
            if self.player.dist(p) < r + 1.25 {
                self.player = p + (self.player - p).unit() * (r + 1.35);
                self.speed *= 0.12;
                if self.grace <= 0. {
                    self.health -= 1;
                    self.grace = 1.4;
                    s.sound(41, 0.24, 0., 2);
                }
            }
        }
        if self.cool <= 0.
            && (s.input.held(Action) || s.input.tap || s.input.down)
            && let Some(enemy) = self.target(dir)
        {
            let aim = enemy.p - self.player + enemy.v * (enemy.p.dist(self.player) / 31.);
            self.shots.push(Shell {
                p: self.player,
                v: aim.unit() * 31.,
                life: 1.72,
                hostile: false,
            });
            self.cool = 0.52;
            s.sound(44, 0.23, 0., 2);
        }
        for (k, b) in self.ships.iter_mut().enumerate() {
            let delta = self.player - b.p;
            let distance = delta.len();
            let unit = delta.unit();
            let cross = P(unit.1, -unit.0) * if k % 2 == 0 { 1. } else { -1. };
            b.v = unit * ((distance - 14.) * 0.39).clamp(-2.1, 3.3) + cross * 2.38;
            for &(p, r) in &ROCKS {
                if b.p.dist(p) < r + 3.6 {
                    b.v += (b.p - p).unit() * 3.12;
                }
            }
            b.p = (b.p + b.v * DT).clamp(-46., -30., 46., 31.);
            b.reload -= DT;
            if b.reload <= 0. && distance < 33. {
                self.shots.push(Shell {
                    p: b.p,
                    v: unit * 10.8,
                    life: 3.42,
                    hostile: true,
                });
                b.reload = 3.3 + k as f32 * 0.44;
            }
        }
        for shot in &mut self.shots {
            shot.p += shot.v * DT;
            shot.life -= DT;
            if ROCKS.iter().any(|&(p, r)| p.dist(shot.p) < r) {
                shot.life = 0.;
                self.flash.push((shot.p, 0.41));
                continue;
            }
            if shot.hostile {
                if shot.p.dist(self.player) < 1.46 {
                    shot.life = 0.;
                    self.flash.push((shot.p, 0.49));
                    if self.grace <= 0. {
                        self.health -= 1;
                        self.grace = 0.86;
                        s.sound(40, 0.22, 0., 3);
                    }
                }
            } else if let Some(ship) = self
                .ships
                .iter_mut()
                .find(|b| b.health > 0 && b.p.dist(shot.p) < 1.76)
            {
                shot.life = 0.;
                ship.health -= 1;
                self.flash.push((ship.p, 0.48));
                if ship.health == 0 {
                    self.kills += 1;
                    s.sound(65, 0.36, 0., 1);
                }
            }
        }
        self.flash.retain_mut(|(_, remaining)| {
            *remaining -= DT;
            *remaining > 0.
        });
        self.shots.retain(|a| a.life > 0.);
        self.ships.retain(|b| b.health > 0);
        if self.ships.is_empty() {
            s.finish(true, "航线已畅通", "Passage cleared")
        } else if self.health <= 0 {
            s.finish(false, "船体受损，返港修理", "Hull damaged. Return to port.")
        } else if self.tall && t >= 98. {
            s.finish(false, "潮汐窗口已过", "Time is up");
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        if self.tall {
            self.world(d, s)
        } else {
            self.flat(d, s)
        }
        let target = if self.tall { 3 } else { 4 };
        let hud = if self.tall {
            format!(
                "{} / {target}    {:02} s",
                self.kills,
                (98. - s.elapsed).ceil()
            )
        } else {
            format!("{} / {target}", self.kills)
        };
        d.hud(
            &format!("{}   {} / 10", s.t("船体", "Hull"), self.health),
            &format!("{}   {hud}", s.t("击沉", "Sunk")),
        );
        d.meter(
            36.,
            62.,
            132.,
            6.,
            self.health as f32 / 10.,
            if self.health <= 3 { RED } else { AQUA },
        );
        d.pill(18., 481., &format!("{:.1} kn", self.speed), WHITE);
        d.meter(152., 495., 110., 8., 1. - self.cool / 0.52, GOLD);
        if self.tall {
            let angle = s.elapsed * 0.16 - self.yaw - 0.6;
            let p = P(76., 420.);
            d.dot(p, 28., alpha(0x122c40, 169));
            let dir = P(angle.sin(), -angle.cos());
            d.line(p - dir * 15., p + dir * 12., 3., WHITE);
            d.poly(
                &[
                    p + dir * 21.,
                    p + dir.rot(0.71) * 10.,
                    p + dir.rot(-0.71) * 10.,
                ],
                WHITE,
            );
            d.left(p + P(37., 0.), s.t("风向", "Wind"), 15., WHITE);
        }
    }
}
struct Racer {
    p: P,
    yaw: f32,
    speed: f32,
    gate: usize,
}
const GATES: usize = 12;
impl Racer {
    fn at(i: usize) -> Self {
        Self {
            p: P(34. + i as f32 * 2.7, 0.),
            yaw: 0.,
            speed: 0.,
            gate: 1,
        }
    }
    fn goal(&self) -> P {
        let angle = (self.gate % GATES) as f32 * TAU / GATES as f32;
        let r = 34. + 4. * (3. * angle).sin();
        P(r * angle.cos(), r * angle.sin())
    }
    fn progress(&self) -> f32 {
        self.gate as f32 - (self.p.dist(self.goal()) / 20.).min(1.)
    }
    fn step(&mut self, steer: f32, throttle: f32) -> bool {
        self.yaw += steer * DT * 1.87;
        self.speed = approach(self.speed, throttle, 7.4 * DT);
        let mut p = self.p + forward(self.yaw) * (self.speed * DT);
        if p.len() < 14. || p.len() > 55. {
            self.speed *= 0.6;
            p = p.unit() * p.len().clamp(14., 55.);
        }
        self.p = p;
        if self.gate <= 2 * GATES && self.p.dist(self.goal()) <= 5.5 {
            self.gate += 1;
            true
        } else {
            false
        }
    }
    fn aim(&self) -> f32 {
        angle_diff(self.yaw, bearing(self.goal() - self.p))
    }
}
struct Race {
    boats: [Racer; 4],
}
impl Race {
    fn new() -> Self {
        Self {
            boats: std::array::from_fn(Racer::at),
        }
    }
    fn rank(&self) -> usize {
        let user = self.boats[0].progress();
        1 + self.boats[1..]
            .iter()
            .filter(|b| b.gate > 24 || b.progress() > user)
            .count()
    }
}
impl Scene for Race {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "左右转向 · 上加速，下减速 · 按箭头顺序穿过金色浮标门",
            "Steer with left/right · Up Boost · Down Brake · Follow the arrows through gold gates",
        )
    }
    fn step(&mut self, s: &mut State) {
        let dir = s.input.dir();
        if self.boats[0].step(
            dir.0,
            if dir.1 > 0. {
                3.
            } else if dir.1 < 0. {
                15.2
            } else {
                10.4
            },
        ) {
            s.sound(77, 0.21, 0., 1);
        }
        for (k, b) in self.boats.iter_mut().enumerate().skip(1) {
            if b.gate <= 24 {
                b.step((b.aim() * 4.).clamp(-1., 1.), 8.6 + k as f32 * 1.16);
            }
        }
        if self.boats[0].gate > 24 {
            let rank = self.rank();
            s.finish(
                rank <= 3,
                &format!("两圈完成 · 第 {rank} 名"),
                &format!("Two laps complete · Place {rank} / 4"),
            );
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        let b = &self.boats[0];
        let ahead = V::head(b.yaw);
        let eye = V::at(b.p, 0.);
        let camera = Camera::at(
            eye - ahead * 10.3 + Y * 5.56,
            eye + ahead * 7.6 + Y * 0.46,
            564.,
        );
        sea(d, s.elapsed, camera, b.p, true);
        let mut w = World::new(d, camera, 0xb5e6ef, 115.);
        island(&mut w, O, 12.2, 0);
        let mut marks = vec![];
        for k in 0..GATES {
            let angle = k as f32 * TAU / GATES as f32;
            let v = P::polar(angle, 1.);
            let gate = v * (34. + 4. * (angle * 3.).sin());
            island(&mut w, V::at(v * 63., 0.), 7.5, k);
            let active = k == b.gate % GATES;
            let c = if active { GOLD } else { 0xff5237 };
            for side in [-1., 1.] {
                let p = V::at(gate + v * (5.5 * side), 0.);
                if !w.visible(p, 4.) {
                    continue;
                }
                w.pillar(p, 0.54, 0.56, c);
                w.pillar(p + Y * 0.56, 0.33, 0.29, WHITE);
                w.cone(p + Y * 0.81, 0.41, 0.69, c);
                if active {
                    w.bar(p, p + Y * 3.71, 0.058, WHITE);
                    w.tri(
                        p + Y * 3.7,
                        p + Y * 2.82,
                        p + Y * 3.17 - V::at(v, 0.) * side * 1.22,
                        GOLD,
                    );
                }
            }
            if active {
                w.bar(
                    V::at(gate - v * 5.5, 3.66),
                    V::at(gate + v * 5.5, 3.66),
                    0.097,
                    GOLD,
                );
                w.disc(V::at(gate, 0.057), 4.4, 1.75, 0xfce499);
            }
            marks.push((gate, if active { GOLD } else { 0x7da7ae }));
        }
        for (i, r) in self.boats.iter().enumerate() {
            let c = [0xff7439, 0x1a6bea, 0xef4c7d, 0x38dca7][i];
            boat(
                &mut w,
                V::at(r.p, 0.),
                r.yaw,
                c,
                false,
                s.elapsed * 3.1 + i as f32,
                r.speed,
            );
            if i > 0 {
                marks.push((r.p, c));
            }
        }
        radar(d, b.p, b.yaw, &marks, 79.);
        let a = b.aim();
        let u = P(a.sin(), -a.cos());
        let origin = P(480., 77.);
        d.dot(origin, 30., alpha(INK, 207));
        d.poly(
            &[
                origin + u * 22.,
                origin + u.rot(2.34) * 18.,
                origin - u * 6.,
                origin + u.rot(-2.34) * 18.,
            ],
            GOLD,
        );
        d.hud(
            &format!(
                "{}  {} / 2     {}  {} / 24",
                s.t("圈", "Lap"),
                if b.gate <= 12 { 1 } else { 2 },
                s.t("浮标门", "Gates"),
                b.gate - 1
            ),
            &format!("{}  {} / 4", s.t("名次", "Place"), self.rank()),
        );
        d.pill(22., 479., &format!("{:02.0} km/h", b.speed * 3.6), AQUA);
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn both_passages_and_race() {
        for tall in [false, true] {
            let mut s = State::new(false, 0, 41);
            s.phase = Phase::Running;
            let mut g = Passage::new(tall);
            s.input.key(Action, true);
            for _ in 0..5880 {
                let target = g.target(forward(g.yaw)).unwrap().p - g.player;
                let steer = angle_diff(g.yaw, bearing(target));
                s.input.key(Left, steer < -0.03);
                s.input.key(Right, steer > 0.03);
                s.input.key(Up, target.len() > 18. && steer.abs() < 0.46);
                s.input.key(Down, target.len() < 17. || steer.abs() > 0.6);
                s.elapsed += DT;
                g.step(&mut s);
                s.input.reset();
                if s.phase != Phase::Running {
                    break;
                }
            }
            assert_eq!(
                s.phase,
                Phase::Won,
                "tall={tall}, kills={}, health={}",
                g.kills,
                g.health
            );
        }
        let mut race = Race::new();
        let mut s = State::new(false, 0, 44);
        s.phase = Phase::Running;
        s.input.key(Up, true);
        for _ in 0..3700 {
            let a = race.boats[0].aim();
            s.input.key(Left, a < -0.027);
            s.input.key(Right, a > 0.027);
            s.elapsed += DT;
            race.step(&mut s);
            s.input.reset();
            if s.phase != Phase::Running {
                break;
            }
        }
        assert_eq!(
            s.phase,
            Phase::Won,
            "gate {}, rank {}",
            race.boats[0].gate,
            race.rank()
        );
    }
}
