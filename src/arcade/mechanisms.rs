use super::*;
pub(super) fn make(id: &str, _: &mut State) -> Option<Box<dyn Scene>> {
    Some(match id {
        "sunwell" => Box::new(Garden::new(0)),
        "droplet" => Box::new(Marble::new(0)),
        "orbital" => Box::new(Drum::new(0)),
        _ => return None,
    })
}
fn jewel(w: &mut World, p: V, r: f32, c: u32) {
    w.tube(p - Y * (r * 1.33), p + Y * (r * 0.24), 0., r, 5, c);
    w.tube(
        p + Y * (r * 0.24),
        p + Y * r,
        r,
        r * 0.31,
        5,
        light(c, 0.31),
    );
}

struct Garden {
    stage: usize,
    source: i32,
    target: i32,
    prisms: Vec<(i32, i32)>,
    bits: u16,
    picked: usize,
    delay: f32,
}
impl Garden {
    fn new(stage: usize) -> Self {
        let (source, target, prisms, bits) = match stage {
            0 => (-1, 2, vec![(-2, -1), (-2, 2), (1, -1), (1, 1)], 0b0100),
            1 => (
                2,
                1,
                vec![(-3, 2), (-3, -2), (0, -2), (0, 1), (2, -1), (2, 0)],
                0b100011,
            ),
            _ => (
                0,
                -1,
                vec![
                    (-3, 0),
                    (-3, -2),
                    (-1, -2),
                    (-1, 2),
                    (2, 2),
                    (2, -1),
                    (0, 0),
                    (-2, 1),
                ],
                0b01101101,
            ),
        };
        Self {
            stage,
            source,
            target,
            prisms,
            bits,
            picked: 0,
            delay: 0.,
        }
    }
    fn cam() -> Camera {
        Camera::at(V(0., 8.25, -6.98), V(0., 0., -0.48), 623.)
    }
    fn at((x, z): (i32, i32)) -> V {
        V(x as f32 * 1.28, 0.72, z as f32 * 1.34)
    }
    fn point(&self, k: usize) -> P {
        Self::cam().project(Self::at(self.prisms[k])).unwrap()
    }
    fn trace(&self) -> (Vec<V>, bool) {
        let mut route = vec![Self::at((-5, self.source))];
        let (mut x, mut z) = (-5i32, self.source);
        let (mut dx, mut dz) = (1, 0);
        // A directed ray has four possible entries per mirror. This also
        // bounds reflection loops if the level data changes.
        for _ in 0..4 * (self.prisms.len() + 1) * 10 {
            x += dx;
            z += dz;
            if x.abs() >= 5 || z.abs() >= 3 {
                route.push(Self::at((x, z)));
                return (route, x == 5 && z == self.target);
            }
            if let Some(k) = self.prisms.iter().position(|p| *p == (x, z)) {
                route.push(Self::at((x, z)));
                let sign = if self.bits & (1 << k) != 0 { 1 } else { -1 };
                (dx, dz) = (dz * sign, dx * sign);
            }
        }
        (route, false)
    }
    fn pick(&self, p: P) -> Option<usize> {
        (0..self.prisms.len())
            .map(|j| (j, self.point(j).dist(p)))
            .filter(|(_, dist)| *dist < 37.)
            .min_by(|a, b| a.1.total_cmp(&b.1))
            .map(|a| a.0)
    }
}
impl Scene for Garden {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "点击棱镜或按对应数字旋转 · 沿光路把左侧光束送到右侧水晶 · E 复位",
            "Click a prism or press its number to turn it · Direct the beam into the crystal on the right · E resets",
        )
    }
    fn step(&mut self, s: &mut State) {
        if self.delay > 0. {
            self.delay -= DT;
            if self.delay <= 0. {
                if self.stage == 2 {
                    s.finish(true, "三座水庭同时亮起", "All three water gardens lit");
                } else {
                    *self = Self::new(self.stage + 1);
                }
            }
            return;
        }
        if s.input.hit(Extra) {
            *self = Self::new(self.stage);
            return;
        }
        if let Some(k) = self.pick(s.input.cursor) {
            self.picked = k;
        }
        let tapped = if s.input.tap {
            self.pick(s.input.origin)
        } else {
            s.input.digit().and_then(|n| n.checked_sub(1))
        };
        if let Some(k) = tapped.filter(|n| *n < self.prisms.len()) {
            self.picked = k;
            self.bits ^= 1 << k;
            s.sound(65 + k as u8, 0.22, 0., 1);
            if self.trace().1 {
                s.burst(
                    Self::cam().project(Self::at((5, self.target))).unwrap(),
                    GOLD,
                    32,
                );
                self.delay = 1.36;
            }
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        let t = s.elapsed;
        let (water, deep, stone, tree) = [
            (0x2baeb8, 0x146d88, 0xffdfbb, 0x6fa95c),
            (0x607cc0, 0x304985, 0xe6ceef, 0xef9bb3),
            (0x186294, 0x193266, 0xc2c0fa, 0x685ca1),
        ][self.stage];
        d.gradient(light(water, 0.29), deep);
        let cam = Self::cam();
        let (path, solved) = self.trace();
        let mut w = World::new(d, cam, light(water, 0.14), 38.);
        let mut rng = Rng(424);
        w.cuboid(-Y * 0.17, V(32., 0.32, 24.), water);
        for i in 0..129 {
            let p = V(
                rng.range(-10., 10.) + (t + i as f32).sin() * 0.094,
                0.016,
                rng.range(-8., 10.),
            );
            w.disc(p, 0.24, 0.033, light(water, 0.25));
            if i % 7 == 0 && p.0.abs() > 4.85 {
                w.disc(p + Y * 0.021, 0.333, 0.284, LEAF);
                w.ball(p + Y * 0.105, 0.148, 0xffa2bd);
            }
        }
        for i in -6..=6 {
            let a = V(i as f32 * 1.38, 0., 4.09);
            w.cuboid(a, V(1.33, 0.68, 1.), stone);
            if i % 2 == 0 {
                w.pillar(a, 0.267, 1.32, 0x73523e);
                w.lens(a + Y * 1.56, V(1.39, 0.747, 0.89), tree);
                w.lens(
                    a + Y * 2.11 + X * 0.32,
                    V(0.825, 0.462, 0.63),
                    light(tree, 0.22),
                );
            } else {
                w.pillar(a, 0.18, 0.761, 0x63473e);
                w.ball(a + Y * 0.953, 0.247, GOLD);
                w.cone(a + Y * 1.135, 0.356, 0.258, deep);
            }
        }
        for x in -3..=3 {
            for z in -2..=2 {
                let p = Self::at((x, z)).flat(0.02);
                if self.prisms.contains(&(x, z)) {
                    continue;
                }
                w.pillar(p, 0.179, 0.066, light(water, 0.4));
            }
        }
        let src = Self::at((-5, self.source));
        let dst = Self::at((5, self.target));
        for p in [src, dst] {
            w.pillar(p.flat(0.), 0.653, 0.211, deep);
            w.pillar(p.flat(0.184), 0.539, 0.126, stone);
            w.pillar(p.flat(0.296), 0.326, 0.15, GOLD);
        }
        w.ball(src, 0.375, GOLD);
        w.ball(src - Y * 0.055 + X * 0.201, 0.239, WHITE);
        jewel(
            &mut w,
            dst + Y * 0.131,
            0.437,
            if solved { GOLD } else { 0x8c38c6 },
        );
        for (k, xy) in self.prisms.iter().enumerate() {
            let p = Self::at(*xy);
            w.pillar(p.flat(0.), 0.516, 0.156, deep);
            w.pillar(
                p.flat(0.156),
                0.483,
                0.13,
                if self.picked == k { GOLD } else { stone },
            );
            w.pillar(p.flat(0.288), 0.293, 0.134, deep);
            let angle = if self.bits & (1 << k) == 0 {
                PI / 4.
            } else {
                -PI / 4.
            };
            w.yaw(p, angle, |w| {
                w.cuboid(O, V(1.15, 0.68, 0.14), 0xa5faff);
                w.cuboid(Y * 0.321, V(1.174, 0.071, 0.166), 0xfef6de);
                for sign in [-1., 1.] {
                    w.pillar(X * sign * 0.551 - Y * 0.392, 0.062, 0.782, 0xe5ac54);
                }
            });
        }
        w.unlit = true;
        for a in path.windows(2) {
            w.bar(a[0], a[1], 0.068, 0xff9836);
            w.bar(a[0] + Y * 0.035, a[1] + Y * 0.035, 0.057, 0xfff89c);
            w.ball(a[0].mix(a[1], (t * 0.81).fract()), 0.11, WHITE);
        }
        for k in 0..self.prisms.len() {
            let p = self.point(k) + P(0., 26.);
            d.dot(p, 12., if self.picked == k { GOLD } else { INK });
            d.text(
                p,
                &(k + 1).to_string(),
                14.,
                if self.picked == k { INK } else { WHITE },
            );
        }
        d.glow(cam.project(src).unwrap(), 39., GOLD);
        if solved {
            d.glow(cam.project(dst).unwrap(), 69., GOLD);
        }
        d.hud(
            &format!("{}  {} / 3", s.t("水庭", "Garden"), self.stage + 1),
            s.t("点亮水晶", "Light the crystal"),
        );
    }
}

const GEMS: [P; 4] = [
    P(-4.22, 2.35),
    P(4.22, 2.35),
    P(4.22, -2.35),
    P(-1.52, -2.35),
];
const WELL: P = P(0., 0.);
const BEGIN: P = P(-4.22, -2.35);
struct Marble {
    p: P,
    v: P,
    tilt: P,
    stage: usize,
    mask: u8,
    bump: f32,
}
impl Marble {
    fn new(stage: usize) -> Self {
        Self {
            p: BEGIN,
            v: P::ZERO,
            tilt: P::ZERO,
            stage,
            mask: 0,
            bump: 0.,
        }
    }
    fn rails(&self, t: f32) -> Vec<(P, P)> {
        let mut rails = vec![
            (P(-2.68, -1.34), P(-2.68, 1.31)),
            (P(2.66, -1.34), P(2.66, 1.33)),
        ];
        if self.stage >= 1 {
            rails.push((P(-2.7, 1.34), P(0., 1.34)));
            let z = (1.21 * t).sin() * 0.46;
            rails.push((P(1.12, -0.89 + z), P(2.65, -0.89 + z)));
        }
        if self.stage == 2 {
            let p = P(-1.58, 0.);
            let dir = P::polar(t * 1.91, 0.829);
            rails.push((p - dir, p + dir));
            let p = P(1.36, 1.26);
            let dir = P::polar(t * 1.75, 0.56);
            rails.push((p - dir, p + dir));
        }
        rails
    }
}
impl Scene for Marble {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "方向键或 WASD 倾斜机关盘 · 空格减速 · 收齐四枚水晶后滚进中央泉眼 · E 复位",
            "Tilt with arrows or WASD · Space brakes · Gather all crystals and roll into the well · E resets",
        )
    }
    fn step(&mut self, s: &mut State) {
        if s.input.hit(Extra) {
            *self = Self::new(self.stage);
            return;
        }
        let dir = s.input.dir().unit();
        self.tilt = self.tilt.mix(P(dir.0, -dir.1), DT * 10.91);
        self.v += self.tilt * DT * 13.68;
        self.v *= 1. - DT * if s.input.held(Action) { 11.8 } else { 1.75 };
        self.p += self.v * DT;
        self.bump -= DT;
        let mut hit = false;
        for (a, b) in self.rails(s.elapsed) {
            let ab = b - a;
            let nearest = a + ab * ((self.p - a).dot(ab) / ab.dot(ab)).clamp(0., 1.);
            let n = self.p - nearest;
            if n.len() < 0.409 {
                let u = if n.len() > 0.0001 {
                    n.unit()
                } else {
                    P(1., 0.)
                };
                self.p = nearest + u * 0.409;
                let v = self.v.dot(u);
                if v < 0. {
                    self.v -= u * (v * 1.56);
                    hit = v < -1.;
                }
            }
        }
        let q = self.p.clamp(-4.949, -2.89, 4.949, 2.89);
        if self.p.0 != q.0 {
            self.v.0 *= -0.526;
            hit |= self.v.0.abs() > 0.71;
        }
        if self.p.1 != q.1 {
            self.v.1 *= -0.526;
            hit |= self.v.1.abs() > 0.71;
        }
        self.p = q;
        if hit && self.bump <= 0. {
            self.bump = 0.18;
            s.sound(52, 0.076, 0., 2);
        }
        for (k, p) in GEMS.iter().enumerate() {
            if self.mask & (1 << k) == 0 && self.p.dist(*p) < 0.571 {
                self.mask |= 1 << k;
                s.sound(64 + 3 * self.mask.count_ones() as u8, 0.33, 0., 0);
                if self.mask == 15 {
                    s.note("泉眼打开了，滚到中心", "The central well is open");
                }
            }
        }
        if self.mask == 15 && self.p.dist(WELL) < 0.457 {
            if self.stage == 2 {
                s.finish(true, "一滴水，穿过三个时代", "One drop through three eras");
            } else {
                *self = Self::new(self.stage + 1);
                s.burst(P(480., 268.), AQUA, 24);
            }
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        let t = s.elapsed;
        let (title, sky, bg, base, plate, wall) = match self.stage {
            0 => (
                s.t("青铜", "Bronze"),
                0x417572,
                0x1f3840,
                0x724637,
                0xe9b975,
                0xb66036,
            ),
            1 => (
                s.t("蒸汽", "Steam"),
                0xa3645e,
                0x431d35,
                0x442837,
                0xc4a28a,
                0x89483a,
            ),
            _ => (
                s.t("星际", "Orbit"),
                0x293770,
                0x130e33,
                0x514498,
                0x677bc0,
                0x2e285a,
            ),
        };
        d.gradient(sky, bg);
        for j in 0..13 {
            let p = P((j * 163 % 1000) as f32, (j * 273 % 540) as f32);
            d.ring(p, 57., 16., alpha(plate, 36));
            for k in 0..12 {
                let a = k as f32 * TAU / 12. + t * 0.131;
                d.line(
                    p + P::polar(a, 55.),
                    p + P::polar(a, 74.),
                    14.,
                    alpha(plate, 32),
                );
            }
        }
        let cam = Camera::at(V(0., 10.3, -6.21), V(0., 0., -0.21), 711.);
        let mut w = World::new(d, cam, bg, 54.);
        w.group(O, 0., -self.tilt.1 * 0.095, -self.tilt.0 * 0.086, |w| {
            w.cuboid(-Y * 0.346, V(10.97, 0.612, 7.07), base);
            w.cuboid(-Y * 0.044, V(10.67, 0.088, 6.72), plate);
            for k in -5..=5 {
                w.cuboid(X * k as f32, V(0.019, 0.015, 6.43), dark(plate, 0.19));
            }
            for k in -3..=3 {
                w.cuboid(Z * k as f32, V(10.45, 0.015, 0.019), dark(plate, 0.19));
            }
            for sign in [-1., 1.] {
                w.cuboid(X * (5.35 * sign) + Y * 0.127, V(0.286, 0.29, 6.999), wall);
                w.cuboid(Z * (3.303 * sign) + Y * 0.127, V(10.666, 0.29, 0.286), wall);
                for side in [-1., 1.] {
                    let p = V(side * 5.337, 0.278, sign * 3.29);
                    w.pillar(p, 0.153, 0.068, GOLD);
                    w.cuboid(p + Y * 0.074, V(0.167, 0.018, 0.032), base);
                }
            }
            w.disc(Y * 0.021, 0.689, 0.689, wall);
            w.disc(
                Y * 0.033,
                0.55,
                0.55,
                if self.mask == 15 { 0x0e2b52 } else { base },
            );
            w.group(Y * 0.043, 0., PI / 2., 0., |w| {
                w.ring(O, 0.56, 0.055, if self.mask == 15 { AQUA } else { GOLD })
            });
            if self.mask != 15 {
                for sign in [-1., 1.] {
                    w.yaw(Y * 0.057, sign * PI / 4., |w| {
                        w.cuboid(O, V(0.421, 0.042, 0.067), GOLD)
                    });
                }
            }
            for (a, b) in self.rails(t) {
                let p = V::at(a, 0.184);
                let q = V::at(b, 0.184);
                w.bar(p, q, 0.149, wall);
                w.bar(p + Y * 0.117, q + Y * 0.117, 0.051, light(wall, 0.31));
                for v in [p, q] {
                    w.pillar(v.flat(0.), 0.181, 0.382, base);
                    w.pillar(v + Y * 0.209, 0.136, 0.045, GOLD);
                }
            }
            for (k, p) in GEMS.iter().enumerate() {
                w.pillar(
                    V::at(*p, 0.021),
                    0.394,
                    0.043,
                    if self.mask & (1 << k) == 0 {
                        dark(plate, 0.27)
                    } else {
                        LEAF
                    },
                );
                if self.mask & (1 << k) == 0 {
                    w.yaw(
                        V::at(*p, 0.501 + 0.067 * (k as f32 + t * 3.).sin()),
                        t * 2.,
                        |w| jewel(w, O, 0.29, 0xe64f72),
                    );
                }
            }
            let q = V::at(self.p, 0.34);
            w.disc(q.flat(0.092), 0.314, 0.312, dark(plate, 0.31));
            w.ball(q, 0.297, 0x149ddb);
            w.cone(q + Y * 0.09, 0.262, 0.396, 0x1eb5e3);
            w.ball(q + V(-0.123, 0.19, -0.155), 0.082, WHITE);
        });
        d.hud(
            &format!("{title}  {} / 3", self.stage + 1),
            &format!(
                "{}  {} / 4",
                s.t("水晶", "Crystals"),
                self.mask.count_ones()
            ),
        );
    }
}

const BUBBLES: [u32; 4] = [0xff5d7d, 0x17c5cf, 0xffbf33, 0x9c7aff];
const SPOKES: usize = 12;
const RADIUS: f32 = 1.896;
const ROT: f32 = TAU / SPOKES as f32;
type Cylinder = [Vec<usize>; SPOKES];
struct Drum {
    stage: usize,
    board: Cylinder,
    aim: usize,
    offset: f32,
    color: usize,
    ball: Option<f32>,
    left: i32,
    cool: f32,
    celebrate: f32,
}
impl Drum {
    fn new(stage: usize) -> Self {
        let board = std::array::from_fn(|k| {
            (0..stage + 3)
                .map(|z| (k / 2 + z * (stage + 1)) % (3 + stage))
                .collect()
        });
        Self {
            stage,
            board,
            aim: 0,
            offset: 0.,
            color: 0,
            ball: None,
            left: if stage == 0 { 27 } else { 35 },
            cool: 0.,
            celebrate: 0.,
        }
    }
    fn y(row: usize) -> f32 {
        2.36 - row as f32 * 0.829
    }
    fn screen(&self, k: usize, row: usize) -> V {
        let angle = (self.aim as f32 - k as f32) * ROT + self.offset;
        V(angle.sin() * RADIUS, Self::y(row), -angle.cos() * RADIUS)
    }
    fn cluster(board: &Cylinder, col: usize) -> Vec<(usize, usize)> {
        let row = board[col].len() - 1;
        let color = board[col][row];
        let mut queue = vec![(col, row)];
        let mut cells = vec![];
        while let Some((x, y)) = queue.pop() {
            if board[x].get(y) != Some(&color) || cells.contains(&(x, y)) {
                continue;
            }
            cells.push((x, y));
            queue.extend([
                ((x + 1) % SPOKES, y),
                ((x + SPOKES - 1) % SPOKES, y),
                (x, y.wrapping_sub(1)),
                (x, y + 1),
            ]);
        }
        cells.sort_unstable_by(|a, b| b.1.cmp(&a.1));
        cells
    }
    fn settle(&mut self, s: &mut State) {
        self.board[self.aim].push(self.color);
        self.ball = None;
        let hit = Self::cluster(&self.board, self.aim);
        if hit.len() >= 3 {
            for (x, y) in &hit {
                self.board[*x].remove(*y);
            }
            s.score += hit.len() as i32;
            s.burst(P(480., 241.), BUBBLES[self.color], hit.len() * 8);
        }
        if self.board.iter().all(Vec::is_empty) {
            self.celebrate = 1.12;
        } else if self.left <= 0 || self.board[self.aim].len() >= 7 {
            s.finish(false, "弹仓已满或发射次数用尽", "Drum full or out of shots");
        }
    }
}
impl Scene for Drum {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "左右旋转 · 数字键或 E 换色 · 空格向上发射 · 连起至少三个同色球，别堆到红线",
            "Left/right rotate · Numbers or E change color · Space shoots · Match three and stay above the red line",
        )
    }
    fn step(&mut self, s: &mut State) {
        self.offset = approach(self.offset, 0., DT * 4.59);
        self.cool -= DT;
        if self.celebrate > 0. {
            self.celebrate -= DT;
            if self.celebrate <= 0. {
                if self.stage == 1 {
                    s.finish(true, "两台星泡转筒已清空", "Both orbit drums cleared");
                } else {
                    *self = Self::new(self.stage + 1);
                }
            }
            return;
        }
        if let Some(y) = &mut self.ball {
            *y += DT * 17.7;
            if *y >= Self::y(self.board[self.aim].len()) {
                self.settle(s);
            }
            return;
        }
        let i = &s.input;
        let n = self.stage + 3;
        let clicked =
            (0..n).find(|k| i.tap && i.origin.dist(P(778. + 46. * *k as f32, 441.)) < 23.);
        if let Some(k) = clicked
            .or_else(|| i.digit().and_then(|k| k.checked_sub(1)))
            .filter(|k| *k < n)
        {
            self.color = k;
        }
        if i.hit(Extra) || i.hit(Up) {
            self.color = (self.color + 1) % n;
        }
        if i.hit(Down) {
            self.color = (self.color + n - 1) % n;
        }
        let dir = if i.tap && i.origin.0 < 313. {
            -1
        } else if i.tap && i.origin.0 > 648. && clicked.is_none() {
            1
        } else {
            i.axis(Left, Right) as i32
        };
        if dir != 0 && (self.cool <= 0. || i.hit(Left) || i.hit(Right) || i.tap) {
            self.aim = (self.aim as i32 + SPOKES as i32 - dir) as usize % SPOKES;
            self.offset += ROT * dir as f32;
            self.cool = 0.168;
        }
        if i.hit(Action) || i.tap && clicked.is_none() && dir == 0 {
            self.ball = Some(-3.37);
            self.left -= 1;
            s.sound(57, 0.147, 0., 0);
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        let t = s.elapsed;
        d.gradient(0x181337, 0x3a397c);
        let mut r = Rng(921);
        for _ in 0..140 {
            d.dot(
                P(r.range(0., 960.), r.range(0., 540.)),
                r.range(0.6, 1.81),
                0xc6beec,
            );
        }
        d.dot(P(751., 126.), 59., 0xb388ee);
        d.oval(P(756., 127.), 119., 10., alpha(0xf1c6ff, 128));
        d.dot(P(177., 312.), 33., 0x547ec1);
        let cam = Camera::at(V(0., 1.52, -11.8), V(0., -0.29, 0.), 638.);
        let mut w = World::new(d, cam, 0x19356b, 47.);
        w.pillar(V(0., -2.85, 0.), 1.335, 5.742, 0x243363);
        for side in [-1., 1.] {
            let q = Y * 3.06 * side;
            w.pillar(q - Y * 0.134, 2.53, 0.246, 0x7677b8);
            w.pillar(
                q - Y * 0.063,
                2.568,
                0.082,
                if side > 0. { AQUA } else { RED },
            );
            w.pillar(q + Y * 0.13, 1.593, 0.128, 0x363474);
        }
        for (k, col) in self.board.iter().enumerate() {
            let p = self.screen(k, 0);
            w.bar(p.flat(-2.9), p.flat(2.95), 0.034, 0x6d77bc);
            for (j, color) in col.iter().enumerate() {
                let q = self.screen(k, j);
                w.ball(q, 0.41, BUBBLES[*color]);
                w.ball(q + V(-0.138, 0.246, -0.273), 0.073, WHITE);
            }
        }
        let launch = V(0., -3.63, -2.997);
        w.pillar(launch, 0.542, 0.419, 0x9299c4);
        w.pillar(launch + Y * 0.286, 0.602, 0.126, GOLD);
        if let Some(y) = self.ball {
            w.ball(
                V(0., y, -RADIUS - (-y - 2.61).max(0.)),
                0.411,
                BUBBLES[self.color],
            );
        } else {
            w.ball(launch + Y * 0.536, 0.411, BUBBLES[self.color]);
        }
        let y = Self::y(self.board[self.aim].len());
        if let Some(p) = cam.project(V(0., y, -RADIUS)) {
            d.ring(p, 25. + 1.9 * (t * 4.).sin(), 2.31, BUBBLES[self.color]);
        }
        // Unroll the hidden side to keep every possible match discoverable.
        d.round(29., 105., 186., 139., 16., alpha(INK, 220));
        d.text(P(122., 127.), s.t("转筒全景", "Drum map"), 16., WHITE);
        for j in 0..SPOKES {
            let col = &self.board[(self.aim + SPOKES + 6 - j) % SPOKES];
            let x = 45. + 14. * j as f32;
            if j == 6 {
                d.round(x - 6.5, 142., 13., 91., 5., alpha(WHITE, 99));
            }
            for (k, c) in col.iter().enumerate() {
                d.dot(P(x, 151. + k as f32 * 13.), 5.77, BUBBLES[*c]);
            }
        }
        d.text(P(840., 397.), s.t("弹珠颜色", "Bubble color"), 18., WHITE);
        for (k, color) in BUBBLES.iter().enumerate().take(3 + self.stage) {
            let p = P(778. + 46. * k as f32, 441.);
            d.dot(p, 17., *color);
            if self.color == k {
                d.ring(p, 20., 2., WHITE);
            }
            d.text(p, &(k + 1).to_string(), 17., INK);
        }
        for side in [-1., 1.] {
            let p = P(480. + side * 241., 274.);
            d.dot(p, 26., alpha(WHITE, 38));
            d.ngon(p, 15., 3, if side < 0. { PI } else { 0. }, WHITE);
        }
        d.hud(
            &format!("{}  {} / 2", s.t("星泡转筒", "Drum"), self.stage + 1),
            &format!("{}  {}", s.t("剩余发射", "Shots left"), self.left),
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn tap(s: &mut State, k: Key) {
        s.input.key(k, true);
        s.input.key(k, false);
    }
    fn run(g: &mut dyn Scene, s: &mut State, n: usize) {
        for _ in 0..n {
            if s.phase != Phase::Running {
                return;
            }
            g.step(s);
            s.input.reset();
            s.elapsed += DT;
        }
    }
    #[test]
    fn water_gardens_click_solutions() {
        let mut s = State::new(false, 0, 11);
        s.phase = Phase::Running;
        let mut g = Garden::new(0);
        for stage in 0..3 {
            assert_eq!(g.stage, stage);
            let start = g.bits;
            assert!(!g.trace().1);
            for j in 0..g.prisms.len() {
                assert_eq!(g.pick(g.point(j)), Some(j));
            }
            let solution = (0..1 << g.prisms.len())
                .find(|k| {
                    g.bits = *k;
                    g.trace().1
                })
                .unwrap();
            g.bits = start;
            for j in 0..g.prisms.len() {
                if g.bits & (1 << j) == solution & (1 << j) {
                    continue;
                }
                let p = g.point(j);
                s.input.position(p.0, p.1);
                assert!(s.input.inside);
                s.input.mouse(true);
                s.input.mouse(false);
                run(&mut g, &mut s, 1);
                if g.delay > 0. {
                    break;
                }
            }
            run(&mut g, &mut s, 90);
        }
        assert_eq!(s.phase, Phase::Won);
    }
    #[test]
    fn marble_laps_and_center() {
        let mut s = State::new(true, 0, 11);
        s.phase = Phase::Running;
        let mut g = Marble::new(0);
        for stage in 0..3 {
            assert_eq!(g.stage, stage);
            for dest in GEMS.into_iter().chain([P(0., -2.35), WELL]) {
                for _ in 0..360 {
                    if stage != g.stage || s.phase != Phase::Running {
                        break;
                    }
                    let diff = dest - g.p;
                    if diff.len() < 0.139 {
                        break;
                    }
                    let d = diff - g.v * 0.361 - g.tilt * 0.308;
                    for (k, a) in [(Left, -d.0), (Right, d.0), (Up, d.1), (Down, -d.1)] {
                        s.input.key(k, a > 0.032);
                    }
                    s.input.key(Action, diff.len() < 0.36);
                    run(&mut g, &mut s, 1);
                }
            }
            assert!(
                g.stage == stage + 1 || s.phase == Phase::Won,
                "stage {stage} mask={} pos={:?}",
                g.mask,
                g.p
            );
        }
    }
    #[test]
    fn matching_pairs_can_clear_both_drums() {
        let mut s = State::new(false, 0, 3);
        s.phase = Phase::Running;
        let mut g = Drum::new(0);
        for _ in 0..60 {
            if s.phase != Phase::Running {
                break;
            }
            if g.celebrate > 0. {
                run(&mut g, &mut s, 85);
                continue;
            }
            let aim = (0..SPOKES)
                .find(|k| !g.board[*k].is_empty() && Drum::cluster(&g.board, *k).len() > 1)
                .unwrap();
            while g.aim != aim {
                tap(&mut s, Left);
                run(&mut g, &mut s, 13);
            }
            let c = *g.board[aim].last().unwrap();
            tap(&mut s, [One, Two, Three, Four][c]);
            tap(&mut s, Action);
            run(&mut g, &mut s, 27);
        }
        assert_eq!(s.phase, Phase::Won);
        let mut board: Cylinder = Default::default();
        board[0] = vec![1, 1];
        board[SPOKES - 1] = vec![1];
        assert_eq!(Drum::cluster(&board, 0).len(), 3);
    }
}
