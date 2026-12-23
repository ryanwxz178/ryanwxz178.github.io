use super::*;
pub(super) fn make(id: &str, s: &mut State) -> Option<Box<dyn Scene>> {
    Some(match id {
        "harvest" | "town" => Box::new(Island::new(id == "harvest")),
        "aquarium" | "reef" => Box::new(Tank::new(id == "aquarium", s)),
        _ => return None,
    })
}
struct Island {
    terrace: bool,
    tiles: [u8; 25],
    day: usize,
    coins: i32,
    food: i32,
    pick: u8,
    clock: f32,
}
impl Island {
    fn new(terrace: bool) -> Self {
        let mut tiles = [0; 25];
        tiles[12] = 2;
        Self {
            terrace,
            tiles,
            day: 1,
            coins: 16,
            food: 3,
            pick: 1,
            clock: 0.,
        }
    }
    fn goal(&self) -> usize {
        if self.terrace { 36 } else { 24 }
    }
    fn count(&self, k: u8) -> usize {
        self.tiles.iter().filter(|v| **v == k).count()
    }
    fn next(&mut self) {
        self.day += 1;
        self.clock = 0.;
        let farms = self.count(1) as i32;
        let mills = self.count(3) as i32;
        self.coins =
            (self.coins + 2 + self.count(2) as i32 / 2 + mills * (1 + farms.min(3))).min(999);
        self.food = (self.food + farms * (2 + mills.min(2))).min(999);
    }
    fn build(&mut self, k: usize, s: &mut State) {
        let old = self.tiles[k];
        let target = self.pick;
        if target == 4 {
            if old == 2 && self.count(2) == 1 {
                s.note("至少留一座住宅", "Keep at least one home");
                return;
            }
            if old != 0 {
                self.coins += 1;
            }
            self.tiles[k] = 0;
            return;
        }
        if old != 0 {
            s.note(
                "选择草地，或先拆除旧建筑",
                "Choose grass or clear this plot first",
            );
            return;
        }
        let cost = [0, 3, 6, 5][target as usize];
        let grain = if target == 2 { 4 } else { 0 };
        if self.coins < cost {
            s.note("金币不足，等明天收税", "Advance a day for income");
            return;
        }
        if self.food < grain {
            s.note("建农田后进入次日收粮", "Build farms and harvest tomorrow");
            return;
        }
        self.food -= grain;
        self.coins -= cost;
        self.tiles[k] = target;
        s.burst(self.center(k), GOLD, 8);
        if self.count(2) * 4 >= self.goal() {
            s.finish(
                true,
                &format!("小岛已有 {} 位居民", self.goal()),
                &format!("The island has {} residents", self.goal()),
            );
        }
    }
    fn camera() -> Camera {
        Camera::at(V(-9., 14.8, -16.), V(0., 0.35, 0.), 750.)
    }
    fn plot(i: usize) -> V {
        let (x, z) = ((i % 5) as f32 - 2., 2. - (i / 5) as f32);
        V(2.35 * x, 0.14 + 0.24 * (z + 2.) + 0.08 * (x + 2.), 2.35 * z)
    }
    fn center(&self, i: usize) -> P {
        if self.terrace {
            Self::camera().project(Self::plot(i)).unwrap()
        } else {
            P(
                470. + (i % 5) as f32 * 74. - (i / 5) as f32 * 74.,
                115. + (i % 5 + i / 5) as f32 * 39.,
            )
        }
    }
    fn at(&self, p: P) -> Option<usize> {
        if self.terrace {
            let camera = Self::camera();
            (0..25).rev().find(|&i| {
                let a = Self::plot(i);
                camera
                    .floor(p, a.1)
                    .is_some_and(|b| (a.0 - b.0).abs() <= 1.18 && (a.2 - b.2).abs() <= 1.18)
            })
        } else {
            (0..25).find(|&i| {
                let P(x, y) = self.center(i) - p;
                x.abs() / 74. + y.abs() / 39. <= 1.
            })
        }
    }
    fn three(&self, d: &mut Board, s: &State, hover: Option<usize>) {
        d.gradient(0x6dbfdf, 0x86c9ce);
        let mut w = World::new(d, Self::camera(), 0x99d6e2, 84.);
        w.cuboid(V(0., -1.31, 0.), V(63., 0.39, 57.), 0x4cacc1);
        for n in 0..112 {
            let p = V(
                (n * 139 % 361) as f32 * 0.09 - 16.,
                -1.08,
                (n * 83 % 223) as f32 * 0.1 - 11.,
            );
            if p.0.abs() > 6.4 || p.2.abs() > 6.4 {
                w.disc(
                    p + X * ((n as f32 + s.elapsed).cos() * 0.16),
                    0.38,
                    0.039,
                    0xb7e6dc,
                );
            }
        }
        for (k, p) in [
            V(-10., -1., 4.),
            V(-8., -1., -3.6),
            V(9., -1., -4.),
            V(8.9, -1., 5.5),
        ]
        .into_iter()
        .enumerate()
        {
            w.lens(p, V(1.74, 0.72, 1.26), 0x9bbd68);
            w.pine(p + Y * 0.43, 1.5 + k as f32 * 0.29, 0x308865, false);
            w.pine(p + V(0.75, 0.45, 0.24), 1.24, 0x268258, false);
        }
        for (i, &kind) in self.tiles.iter().enumerate() {
            let pos = Self::plot(i);
            w.cuboid(
                pos.flat((pos.1 - 1.4) * 0.5),
                V(2.35, pos.1 + 1.4, 2.35),
                0xbd8857,
            );
            let color = if Some(i) == hover {
                0xffda76
            } else if i % 2 == 0 {
                0x94c765
            } else {
                0x86ba5b
            };
            w.cuboid(pos - Y * 0.055, V(2.3, 0.12, 2.3), color);
            match kind {
                1 => {
                    w.cuboid(pos + Y * 0.05, V(1.94, 0.13, 1.95), 0xaa6d36);
                    for k in 0..4 {
                        let row = pos + V(k as f32 * 0.46 - 0.69, 0.22, 0.);
                        w.cuboid(
                            row,
                            V(0.33, 0.26, 1.77),
                            if k % 2 == 0 { 0xebac2e } else { 0xffce45 },
                        );
                        for j in -2..=2 {
                            w.cone(row + V(0., 0.09, j as f32 * 0.33), 0.15, 0.25, 0xfdeb79);
                        }
                    }
                }
                2 => {
                    w.disc(pos + Y * 0.02, 1.08, 0.86, 0x6f984d);
                    w.house(
                        pos,
                        1.09,
                        if i % 2 == 0 { 0xe36a44 } else { 0x4079a0 },
                        0xffefc2,
                        true,
                    );
                    w.cuboid(pos + V(0., 0.04, -0.94), V(0.64, 0.06, 0.46), 0xe7bd7b);
                }
                3 => {
                    w.tube(pos, pos + Y * 2.37, 0.73, 0.45, 10, 0xffeac4);
                    w.cone(pos + Y * 2.35, 0.78, 0.71, 0xd25336);
                    w.cuboid(pos + V(0., 0.51, -0.59), V(0.42, 1., 0.15), 0x713c28);
                    let hub = pos + V(0., 2., -0.87);
                    w.bar(hub, hub + Z * 0.58, 0.11, 0xaa5432);
                    for j in 0..4 {
                        w.group(hub, 0., 0., j as f32 * PI / 2. + s.elapsed * 1.27, |w| {
                            w.cuboid(Y * 0.75, V(0.074, 1.53, 0.08), 0x844e2e);
                            w.cuboid(V(0.135, 1.01, 0.), V(0.24, 0.96, 0.07), WHITE);
                        });
                    }
                }
                _ => {
                    for k in 0..4 {
                        let u = (k * 71 + i * 31) % 149;
                        let v = (i * 71 + k * 23) % 161;
                        let p = pos + V(u as f32 * 0.011 - 0.8, 0., v as f32 * 0.011 - 0.8);
                        w.cone(p, 0.13, 0.22, 0x69a645);
                        if k == 0 {
                            w.ball(p + Y * 0.17, 0.086, WHITE);
                        }
                    }
                    if i % 7 == 0 {
                        w.pine(pos + V(0.5, 0., 0.17), 1.09, 0x478b58, false);
                    }
                }
            }
        }
    }
    fn two(&self, d: &mut Board, s: &State, hover: Option<usize>) {
        d.gradient(0x5dbae0, 0x207baf);
        for k in 0..113 {
            let p = P(
                (k * 157 % 970) as f32 + (s.elapsed * 0.7 + k as f32).cos() * 8.,
                (k * 73 % 540) as f32,
            );
            d.curve(p, p + P(12., 4.), p + P(24., 0.), 2., alpha(WHITE, 104));
        }
        for k in [0, 1, 2] {
            let p = [P(112., 372.), P(828., 151.), P(86., 142.)][k];
            d.oval(p + P(0., 8.), 38., 7., alpha(INK, 41));
            d.poly(
                &[
                    p - P(30., 0.),
                    p + P(30., 0.),
                    p + P(16., 10.),
                    p + P(-19., 10.),
                ],
                0x9a553a,
            );
            d.line(p, p - Y2 * 41., 3., 0x713e39);
            d.poly(&[p - P(2., 41.), p - P(2., 6.), p + P(-23., -6.)], WHITE);
            d.poly(
                &[p + P(3., -39.), p + P(3., -5.), p + P(24., -5.)],
                0xfc7748,
            );
        }
        for i in 0..25 {
            let p = self.center(i);
            let P(x, y) = p;
            let tile = |p: P| {
                [
                    p - P(73., 0.),
                    p - P(0., 38.),
                    p + P(73., 0.),
                    p + P(0., 38.),
                ]
            };
            let [a, _, b, c] = tile(p);
            d.poly(&[a, c, c + P(0., 16.), a + P(0., 16.)], 0xb27b52);
            d.poly(&[c, b, b + P(0., 16.), c + P(0., 16.)], 0x916442);
            d.poly(
                &tile(p),
                if Some(i) == hover {
                    GOLD
                } else if i % 2 == 1 {
                    0xa2cb62
                } else {
                    0xadd271
                },
            );
            match self.tiles[i] {
                1 => {
                    d.poly(
                        &[
                            p - P(59., 0.),
                            p - P(0., 31.),
                            p + P(59., 0.),
                            p + P(0., 31.),
                        ],
                        0xb17540,
                    );
                    for a in 0..5 {
                        for b in 0..5 {
                            let u = p + P((a as f32 - b as f32) * 10., (a + b) as f32 * 5. - 21.);
                            d.line(u, u - P(0., 9.), 3., 0xf5bc26);
                            d.oval(u - P(0., 10.), 3., 5., 0xffdf5f);
                        }
                    }
                }
                2 => {
                    d.oval(p, 46., 16., alpha(INK, 54));
                    d.rect(x - 33., y - 46., 66., 53., WHITE);
                    d.rect(x - 33., y - 46., 21., 53., 0xd9b88b);
                    d.poly(
                        &[
                            P(x - 42., y - 32.),
                            P(x - 21., y - 68.),
                            P(x + 21., y - 68.),
                            P(x + 43., y - 32.),
                        ],
                        0xcf4c32,
                    );
                    d.poly(
                        &[
                            P(x - 18., y - 32.),
                            P(x - 21., y - 68.),
                            P(x + 21., y - 68.),
                            P(x + 43., y - 32.),
                        ],
                        0xf56d42,
                    );
                    d.rect(x - 3., y - 18., 13., 25., 0x844b36);
                    d.rect(x + 18., y - 23., 9., 12., 0x49819b);
                }
                3 => {
                    d.oval(p, 31., 11., alpha(INK, 47));
                    d.poly(
                        &[
                            P(x - 22., y),
                            P(x - 13., y - 68.),
                            P(x + 13., y - 68.),
                            P(x + 22., y),
                        ],
                        WHITE,
                    );
                    d.poly(
                        &[P(x - 23., y - 60.), P(x, y - 85.), P(x + 23., y - 60.)],
                        0xb3433c,
                    );
                    let h = p - P(0., 53.);
                    for k in 0..4 {
                        let u = P::polar(s.elapsed + k as f32 * PI * 0.5, 41.);
                        d.line(h, h + u, 4., 0x875335);
                        d.line(h + u * 0.49, h + u, 8., 0xe9963b);
                    }
                    d.dot(h, 6., 0x934633);
                }
                _ => {
                    for j in 0..4 {
                        let u = p + P(
                            ((i * 17 + j * 13) % 60) as f32 - 30.,
                            ((i + 3) * 17 * j % 20) as f32 - 10.,
                        );
                        d.oval(u, 3., 2., 0x72a450);
                    }
                    if i % 6 == 1 {
                        d.line(p, p - P(0., 21.), 5., 0x93613a);
                        d.dot(p - P(0., 24.), 15., 0x30996a);
                    }
                }
            }
        }
    }
}
const Y2: P = P(0., 1.);
impl Scene for Island {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "1–4 选择建筑，点击地块 · 空格进入次日 · 风车提高收益 · 每座住宅住 4 人",
            "1–4 Select · Click a plot · Space Next day · Mills raise yields · Four residents per home",
        )
    }
    fn step(&mut self, s: &mut State) {
        let p = s.input.origin;
        self.clock += DT;
        if s.input.hit(Action) || s.input.tap && p.rect(737., 472., 178., 45.) || self.clock > 10. {
            self.next();
            return;
        }
        if let Some(n) = s.input.digit().filter(|&n| (1..=4).contains(&n)) {
            self.pick = n as u8;
        }
        if s.input.tap {
            if let Some(n) = p.grid(47., 472., 168., 45., 4, 1) {
                self.pick = n as u8 + 1;
            } else if let Some(k) = self.at(p) {
                self.build(k, s);
            }
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        let hover = if s.input.inside {
            self.at(s.input.cursor)
        } else {
            None
        };
        if self.terrace {
            self.three(d, s, hover)
        } else {
            self.two(d, s, hover)
        }
        let left = format!(
            "{} {}    {}  {} / {}",
            s.t("第", "Day"),
            self.day,
            s.t("居民", "Residents"),
            self.count(2) * 4,
            self.goal()
        );
        let right = format!(
            "{}  {}     {}  {}",
            s.t("金币", "Coins"),
            self.coins,
            s.t("粮食", "Food"),
            self.food
        );
        d.hud(&left, &right);
        for (k, label) in [
            s.t("1  农田  $3", "1  Farm  $3"),
            s.t("2  住宅  $6 + 4 粮", "2  Home  $6 + 4F"),
            s.t("3  风车  $5", "3  Mill  $5"),
            s.t("4  拆除", "4  Clear"),
        ]
        .iter()
        .enumerate()
        {
            d.button(
                47. + k as f32 * 168.,
                472.,
                158.,
                43.,
                label,
                if self.pick == k as u8 + 1 {
                    GOLD
                } else {
                    WHITE
                },
            );
        }
        d.button(
            737.,
            472.,
            178.,
            43.,
            s.t("进入次日  Space", "Next day  Space"),
            INK,
        );
        d.meter(752., 508., 148., 3., self.clock / 10., AQUA);
    }
}

struct Fish {
    p: V,
    v: V,
    age: f32,
    tint: usize,
    phase: f32,
}
struct Tank {
    glass: bool,
    school: Vec<Fish>,
    food: Vec<V>,
    plants: Vec<f32>,
    bar: usize,
    seed: bool,
    wait: f32,
    air: f32,
}
fn tank_cam() -> Camera {
    Camera::at(V(0., 0., -15.), O, 663.)
}
impl Tank {
    fn new(glass: bool, s: &mut State) -> Self {
        let mut tank = Self {
            glass,
            school: vec![],
            food: vec![],
            plants: vec![-7.6, 6.8],
            bar: 0,
            seed: false,
            wait: 0.,
            air: 1.,
        };
        for k in 0..if glass { 3 } else { 4 } {
            tank.add(
                V(
                    k as f32 * 3.45 - 4.9,
                    1.4 - (k % 2) as f32 * 2.5,
                    k as f32 * 0.46 - 0.7,
                ),
                s,
            );
            tank.school[k].age = 9.;
        }
        tank
    }
    fn goal(&self) -> usize {
        if self.glass { 10 } else { 12 }
    }
    fn add(&mut self, p: V, s: &mut State) {
        let phase = s.rng.range(0., TAU);
        self.school.push(Fish {
            p,
            v: V(
                (if self.school.len() % 2 == 0 { 1. } else { -1. }) * 1.42,
                phase.sin() * 0.25,
                0.,
            ),
            tint: self.school.len() % 8,
            phase,
            age: 0.,
        });
    }
    fn location(&self, p: P) -> V {
        if self.glass {
            V((p.0 - 480.) / 44.2, (270. - p.1) / 44.2, 0.)
        } else {
            V((p.0 - 480.) / 48., (270. - p.1) / 43., 0.)
        }
    }
    fn show(&self, p: V) -> P {
        if self.glass {
            tank_cam().project(p).unwrap_or_default()
        } else {
            P(480. + p.0 * 48., 270. - p.1 * 43.)
        }
    }
    fn draw_tank(&self, d: &mut Board, s: &State) {
        ocean(d, s.elapsed, 0x34bdbf, 0x123567);
        let mut w = World::new(d, tank_cam(), 0x30688b, 46.);
        w.cuboid(V(0., -5.22, 0.), V(25., 1., 13.), 0xe5c592);
        for i in 0..22 {
            let u = ((i * 37 % 47) as f32 - 23.) * 0.52;
            let p = V(u, -4.73, 2. + (i % 4) as f32 * 0.84);
            let r = 0.48 + (i * 5 % 11) as f32 * 0.15;
            w.lens(
                p,
                V(r, r * 1.22, r * 0.8),
                [0x346582, 0x45778a, 0x528592][i % 3],
            );
        }
        for i in 0..9 {
            let p = V((i * 83 % 51) as f32 * 0.37 - 9., -4.6, 1.2);
            let c = [0xf48473, 0xf45f7a, 0xe469a4][i % 3];
            let h = 1.21 + (i % 3) as f32 * 0.53;
            w.tube(p, p + Y * h, 0.19, 0.08, 6, c);
            for side in [-1., 1.] {
                let end = p + V(0.48 * side, h * 0.79, 0.);
                w.bar(p + Y * 0.4, end, 0.096, c);
                w.bar(end, end + Y * 0.44, 0.094, c);
            }
        }
        for (k, &x) in self.plants.iter().enumerate() {
            for i in -3..=3 {
                let p = V(x, -4.71, -0.51);
                let z = (s.elapsed * 1.5 + i as f32 + x).cos();
                let end = p + V(
                    i as f32 * 0.46 + 0.23 * z,
                    2.34 + (i + k as i32).rem_euclid(3) as f32 * 0.5,
                    0.55 * z,
                );
                let mid = p.mix(end, 0.56) + X * 0.2 * z;
                let col = if i % 2 == 0 { 0x35b482 } else { 0x69ce69 };
                w.tri(p, mid - X * 0.23, mid + X * 0.23, col);
                w.tri(mid - X * 0.23, mid + X * 0.23, end, col);
            }
        }
        for f in &self.school {
            let phase = f.phase + s.elapsed * 6.5;
            let c = PALETTE[f.tint];
            let face = if f.v.0 >= 0. { 1. } else { -1. };
            let scale = 0.57 + f.age.min(6.) * 0.061;
            let yaw = face * 1.52 + 0.14 * phase.sin();
            w.group(f.p, yaw, (f.v.1 * 0.19).clamp(-0.51, 0.51), 0., |w| {
                let v = |x: f32, y: f32, z: f32| V(x, y, z) * scale;
                w.lens(O, v(0.37, 0.59, 1.02), c);
                w.tri(
                    v(0., 0.25, 0.62),
                    v(0., 0.88, -0.36),
                    v(0., 0.31, -0.62),
                    dark(c, 0.24),
                );
                let tip = 0.42 * phase.sin();
                w.tri(
                    v(0., 0., -0.74),
                    v(tip, 0.59, -1.48),
                    v(tip, -0.56, -1.51),
                    light(c, 0.14),
                );
                for side in [-1., 1.] {
                    let eye = v(side * 0.26, 0.13, 0.63);
                    w.ball(eye, 0.151 * scale, WHITE);
                    w.ball(eye + v(side * 0.11, 0., 0.04), 0.091 * scale, INK);
                    w.tri(
                        v(side * 0.28, 0.12, 0.12),
                        v(side * 0.31, -0.3, 0.09),
                        v(side * (0.68 + 0.08 * phase.cos()), -0.38, -0.55),
                        dark(c, 0.23),
                    );
                    for n in 0..3 {
                        w.ball(
                            v(
                                0.342 * side,
                                0.113 - 0.046 * n as f32,
                                0.09 - 0.21 * n as f32,
                            ),
                            0.066 * scale,
                            WHITE,
                        );
                    }
                }
            });
        }
        for &p in &self.food {
            w.ball(p, 0.11, GOLD);
        }
    }
    fn draw_reef(&self, d: &mut Board, s: &State) {
        ocean(d, s.elapsed, 0x63d9db, 0x103979);
        for i in 0..18 {
            let p = P(i as f32 * 57., 450. + (i * 31 % 56) as f32);
            d.oval(p, 56., 51., [0x23547e, 0x35748b, 0x246b81][i % 3]);
        }
        for (i, &x) in self.plants.iter().enumerate() {
            let p = self.show(V(x, -4.67, 0.));
            for k in -3..=3 {
                let col = [0x37b97c, 0x38c79b, 0x69df70][(k + 3) as usize % 3];
                let sway = 12. * (x + s.elapsed * 1.7 + k as f32).sin();
                d.curve(
                    p,
                    p + P(k as f32 * 21. + sway, -44.),
                    p + P(k as f32 * 10. - sway, -118. + (i as f32 + k as f32) * 5.),
                    13.,
                    col,
                );
            }
        }
        for i in 0..33 {
            let p = P((i * 137 % 966) as f32, 473. + (i * 109 % 31) as f32);
            d.oval(p, 43., 25., [0x1b466f, 0x18426b, 0x17547c][i % 3]);
        }
        for f in &self.school {
            let p = self.show(f.p);
            let c = PALETTE[f.tint];
            let face = f.v.0.signum();
            let wave = (s.elapsed * 8. + f.phase).sin();
            let size = 0.55 + f.age.min(7.) * 0.075;
            let q = |x: f32, y: f32| p + P(x * face, y) * size;
            d.poly(
                &[
                    q(-21., 0.),
                    q(-53. - 4. * wave, -20.),
                    q(-47. + 3. * wave, 2.),
                    q(-56., 22.),
                ],
                dark(c, 0.16),
            );
            d.poly(&[q(8., -13.), q(-13., -36.), q(-24., -8.)], light(c, 0.12));
            d.oval(p, 38. * size, 25. * size, c);
            d.oval(q(4., 12.), 27. * size, 11. * size, light(c, 0.37));
            for i in 0..2 {
                let x = i as f32 * 11. - 17.;
                d.curve(
                    q(x, -18.),
                    q(x - 6., -7.),
                    q(x, 3.),
                    4. * size,
                    light(c, 0.41),
                );
            }
            d.oval(q(-5., 8. + wave * 3.), 13. * size, 7. * size, dark(c, 0.21));
            d.dot(q(21., -5.), 8. * size, WHITE);
            d.dot(q(23., -4.), 5. * size, INK);
        }
        for &p in &self.food {
            d.dot(self.show(p), 5., GOLD);
        }
    }
}
impl Scene for Tank {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "点击水中投喂 · 每吃三粒增加一尾鱼 · E 切换种草，种草能补充氧气",
            "Click to feed · Three pellets add one fish · E Switch to planting for more oxygen",
        )
    }
    fn step(&mut self, s: &mut State) {
        self.wait -= DT;
        let tap = s.input.tap;
        let pos = s.input.origin;
        if s.input.hit(Extra) || tap && pos.rect(735., 472., 208., 47.) {
            self.seed = !self.seed;
            return;
        }
        if tap && pos.1 > 54. && self.wait <= 0. {
            let mut p = self.location(pos);
            p.0 = p.0.clamp(-8.8, 8.8);
            p.1 = p.1.clamp(-3.1, 4.28);
            if self.seed {
                if self.plants.len() < 10 {
                    self.plants.push(p.0);
                    self.air = 1.;
                } else {
                    s.note("水草已经足够了", "Your tank has plenty of plants");
                }
            } else if self.food.len() < 12 && self.air > 0.08 {
                self.food.push(p);
                self.wait = 0.2;
            } else if self.air <= 0.08 {
                s.note("点击右下角切换种草补氧", "Switch to plants for oxygen");
            }
        }
        self.air = (self.air
            + DT * (self.plants.len() as f32 * 0.006 - 0.003 * self.school.len() as f32))
            .clamp(0., 1.);
        for drop in &mut self.food {
            drop.1 -= DT * 0.43;
        }
        self.food.retain(|p| p.1 > -4.32);
        let snapshot = self.school.iter().map(|f| f.p).collect::<Vec<_>>();
        let mut newborn = None;
        for (index, f) in self.school.iter_mut().enumerate() {
            f.age += DT;
            let time = s.elapsed;
            let mut target = V(
                6.9 * (time * 0.36 + index as f32 * 2.17).sin(),
                2.24 * (time * 0.59 + f.phase).cos(),
                (time * 0.66 + f.phase).sin() * 1.5,
            );
            let mut speed = 1.75;
            if let Some((n, &pellet)) = self
                .food
                .iter()
                .enumerate()
                .min_by(|(_, a), (_, b)| f.p.dist(**a).total_cmp(&f.p.dist(**b)))
            {
                target = pellet;
                speed = 4.67;
                if f.p.dist(pellet) < 0.83 {
                    self.food.swap_remove(n);
                    self.bar += 1;
                    if self.bar >= 3 {
                        self.bar -= 3;
                        newborn = Some(f.p);
                    }
                }
            }
            let mut desire = (target - f.p).unit() * speed;
            for (k, &p) in snapshot.iter().enumerate() {
                if k != index {
                    let sep = f.p - p;
                    let dist = sep.len();
                    if dist < 1.8 {
                        desire += sep.unit() * (1.8 - dist) * if speed > 2. { 0.71 } else { 1.5 };
                    }
                }
            }
            f.v += (desire - f.v) * DT * 2.8;
            f.p += f.v * DT;
            f.p.0 = f.p.0.clamp(-8.6, 8.6);
            f.p.1 = f.p.1.clamp(-3.85, 3.85);
            f.p.2 = f.p.2.clamp(-1.7, 1.7);
        }
        if let Some(pos) = newborn {
            self.add(pos, s);
            s.burst(self.show(pos), AQUA, 22);
            if self.school.len() >= self.goal() {
                s.finish(true, "水族馆迎来了完整的鱼群", "The aquarium is thriving");
            }
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        if self.glass {
            self.draw_tank(d, s)
        } else {
            self.draw_reef(d, s)
        }
        d.hud(
            &format!(
                "{}  {} / {}",
                s.t("鱼群", "Fish"),
                self.school.len(),
                self.goal()
            ),
            &format!("{}  {} / 3", s.t("成长", "Growth"), self.bar),
        );
        d.pill(19., 478., &format!("O₂   {:.0}%", self.air * 100.), AQUA);
        d.button(
            735.,
            472.,
            208.,
            47.,
            if self.seed {
                s.t("种草中 · 切到投喂", "Planting · Feed instead")
            } else {
                s.t("投喂中 · 切到种草", "Feeding · Plant instead")
            },
            if self.seed { AQUA } else { GOLD },
        );
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn screen_picking_and_growth() {
        for terrace in [false, true] {
            let mut s = State::new(false, 0, 77);
            s.phase = Phase::Running;
            let mut town = Island::new(terrace);
            for k in 0..25 {
                assert_eq!(town.at(town.center(k)), Some(k));
            }
            for (k, kind) in [(0, 1), (1, 1), (2, 3)] {
                town.pick = kind;
                town.build(k, &mut s);
            }
            town.pick = 2;
            for k in 3..11 {
                town.next();
                town.next();
                town.build(k, &mut s);
                if s.phase == Phase::Won {
                    break;
                }
            }
            assert_eq!(s.phase, Phase::Won);
            s.phase = Phase::Running;
            let mut tank = Tank::new(terrace, &mut s);
            for n in 0..5400 {
                s.elapsed += DT;
                s.input.tap = n % 20 == 0;
                s.input.origin = P(414. + (n % 110) as f32, 156.);
                tank.step(&mut s);
                if s.phase != Phase::Running {
                    break;
                }
            }
            assert_eq!(s.phase, Phase::Won);
        }
    }
}
