use super::*;
pub(super) fn make(id: &str, s: &mut State) -> Option<Box<dyn Scene>> {
    Some(match id {
        "highrise" => Box::new(Tower::new()),
        "serpent" => Box::new(Dragon::new(s)),
        _ => return None,
    })
}
#[derive(Clone, Copy)]
struct Floor {
    p: V,
    w: f32,
    d: f32,
    trim: u32,
}
const STORY: f32 = 1.42;
struct Tower {
    built: Vec<Floor>,
    clock: f32,
    drop: f32,
    falling: bool,
    view: f32,
    offcuts: Vec<(Floor, V, f32)>,
    streak: usize,
}
impl Tower {
    fn new() -> Self {
        Self {
            built: vec![Floor {
                p: V(0., 0.9, 0.),
                w: 5.,
                d: 5.,
                trim: 0x498082,
            }],
            clock: 0.,
            drop: 0.,
            falling: false,
            view: 0.,
            offcuts: vec![],
            streak: 0,
        }
    }
    fn moving(&self) -> Floor {
        let level = self.built.len();
        let mut f = *self.built.last().unwrap();
        f.p += Y * (STORY + 1.45 - self.drop);
        f.p += if level % 2 == 1 { X } else { Z }
            * ((self.clock * (1.04 + level as f32 * 0.064)).cos() * 6.75);
        f.trim = [0xdb6952, 0x308792, 0xf1ad4c, 0x5284b0, 0x7f82b5][(level - 1) % 5];
        f
    }
    fn place(&mut self, s: &mut State) {
        let along = self.built.len() % 2 == 1;
        let old = *self.built.last().unwrap();
        let mut now = self.moving();
        now.p.1 = old.p.1 + STORY;
        let axis = if along { X } else { Z };
        let delta = (now.p - old.p).dot(axis);
        let span = if along { old.w } else { old.d };
        let tolerance = 0.19_f32.min(span * 0.23);
        if delta.abs() >= span - 0.08 {
            let n = self.built.len() - 1;
            s.finish(
                false,
                &format!("已建好 {n} 层，下一层没有对齐"),
                &format!("{n} floors complete. The next floor missed."),
            );
            return;
        }
        if delta.abs() <= tolerance {
            self.streak += 1;
            now.p = old.p + Y * STORY;
            s.note("对齐得刚刚好", "Perfect alignment");
        } else {
            let mut slice = now;
            slice.p += axis * (delta.signum() * (span - delta.abs()) * 0.5);
            now.p -= axis * (delta * 0.5);
            if along {
                now.w -= delta.abs();
                slice.w = delta.abs();
            } else {
                now.d -= delta.abs();
                slice.d = delta.abs();
            }
            self.offcuts.push((slice, axis * delta.signum() * 1.2, 0.));
            self.streak = 0;
        }
        self.built.push(now);
        self.clock = 0.;
        self.drop = 0.;
        self.falling = false;
        if self.built.len() > 16 {
            s.finish(
                true,
                "十六层空中花园已落成",
                "The 16-storey garden tower is complete",
            );
        }
    }
    fn building(w: &mut World, f: Floor, level: usize) {
        let p = f.p;
        let (width, depth) = (f.w, f.d);
        if !w.visible(p, 4.) {
            return;
        }
        let warm = if level % 3 == 0 { 0xffe4ad } else { 0xffefd2 };
        w.cuboid(p, V(width, 1.19, depth), warm);
        w.cuboid(p + Y * 0.59, V(width + 0.07, 0.22, depth + 0.07), f.trim);
        w.cuboid(p - Y * 0.64, V(width + 0.03, 0.135, depth + 0.03), 0xb9b8a2);
        for (size, z, yaw) in [(width, depth, -0.), (depth, width, PI / 2.)] {
            w.yaw(p, yaw, |w| {
                let n = (size / 0.82).floor() as usize;
                for k in 0..n {
                    let x = size * ((k as f32 + 0.5) / n as f32 - 0.5);
                    let col = if (k + level) % 3 == 0 {
                        0x6196aa
                    } else {
                        0x316281
                    };
                    w.cuboid(V(x, 0., -z / 2.), V(0.49, 0.77, 0.07), col);
                    w.cuboid(V(x, 0.255, -z / 2. - 0.04), V(0.43, 0.055, 0.024), 0x9bc9d5);
                    if (k + level) % 4 == 1 {
                        w.cuboid(V(x, -0.36, -z / 2. - 0.13), V(0.76, 0.23, 0.32), 0xd58154);
                        w.lens(V(x, -0.2, -z / 2. - 0.16), V(0.34, 0.2, 0.18), 0x67b452);
                    }
                }
            });
        }
        w.cuboid(p + Y * 0.712, V(width * 0.95, 0.03, depth * 0.95), 0x8abc64);
    }
}
impl Scene for Tower {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "空格或点击放下楼层 · 吊臂会交替换向 · 越贴齐，可用面积越大",
            "Space or click to drop · The crane changes axis on each floor · Keep edges aligned",
        )
    }
    fn step(&mut self, s: &mut State) {
        self.view += ((self.built.len() - 1) as f32 * STORY - self.view) * 0.11;
        for (piece, velocity, t) in &mut self.offcuts {
            piece.p += *velocity * DT;
            velocity.1 -= 21. * DT;
            *t += DT;
        }
        self.offcuts.retain(|(_, _, t)| *t < 1.7);
        if self.falling {
            self.drop += DT * 10.;
            if self.drop >= 1.45 {
                self.place(s);
            }
        } else {
            self.clock += DT;
            if s.input.hit(Action) || s.input.tap {
                self.falling = true;
            }
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        d.gradient(0x7ecee0, 0xffdfac);
        d.dot(P(782., 142.), 55., 0xffedb2);
        for i in 0..7 {
            let x = (i as f32 * 189. + s.elapsed * 3.).rem_euclid(1220.) - 130.;
            let y = 99. + (i * 49 % 103) as f32;
            d.oval(P(x, y), 94., 12., alpha(WHITE, 101));
            d.oval(P(x + 19., y - 8.), 44., 14., alpha(WHITE, 114));
        }
        let target = V(0., self.view + 2., 0.);
        let camera = Camera::at(target + V(-10., 7.9, -13.), target, 712.);
        let mut w = World::new(d, camera, 0xffe1c6, 69.);
        w.cuboid(V(0., -0.48, 5.), V(90., 0.59, 81.), 0x63bbc7);
        w.cuboid(V(0., -0.08, 17.5), V(49., 0.39, 20.), 0xa9bcb7);
        for k in 0..75 {
            let x = (k * 37 % 41) as f32 - 18.;
            let z = (k * 11 % 63) as f32 * 0.28 - 10.;
            if z.abs() < 6.2 && x.abs() < 7.2 {
                continue;
            }
            w.disc(
                V(x + 0.46 * (s.elapsed + k as f32).sin(), -0.15, z),
                0.65,
                0.065,
                0x95d7d6,
            );
        }
        for i in 0..13 {
            let p = V(-15. + 2.5 * i as f32, 0.13, 8.25);
            w.pine(p, 1.5 + (i % 4) as f32 * 0.41, 0x3b9066, false);
        }
        for i in 0..26 {
            let p = V((i % 9) as f32 * 4.8 - 18., 0., 11. + (i / 9) as f32 * 6.4);
            let h = 1.8 + (i * 139 % 10) as f32 * 0.7;
            w.cuboid(
                p + Y * (h / 2. - 0.15),
                V(3., h, 3.),
                [0xe0bb9b, 0xc4ccc0, 0x91abbf, 0xffe6bf][i % 4],
            );
            w.cuboid(p + Y * h, V(2., 0.6, 2.), 0xb1a6a4);
            for j in 1..h as i32 {
                w.cuboid(p + V(0., j as f32, -1.51), V(2.51, 0.42, 0.08), 0x76a4b4);
            }
        }
        w.cuboid(V(0., -0.45, 0.), V(14., 1.1, 12.), 0xb67c52);
        w.cuboid(V(0., 0.14, 0.), V(14.1, 0.17, 12.1), 0x83ba77);
        w.cuboid(V(0., 0.24, 0.), V(6.4, 0.12, 6.4), 0xe3ceab);
        for i in 0..10 {
            let p = V(
                -5.7 + (i / 5) as f32 * 11.4,
                0.21,
                (i % 5) as f32 * 2.2 - 4.4,
            );
            w.disc(p + Y * 0.034, 0.72, 0.52, 0x5f9a63);
            w.pine(p, 1.7 + (i % 3) as f32 * 0.4, 0x309568, false);
        }
        for (i, &f) in self.built.iter().enumerate() {
            Self::building(&mut w, f, i);
        }
        for (piece, _, time) in &self.offcuts {
            w.group(piece.p, 0., *time * 1.3, *time * 1.2, |w| {
                w.cuboid(O, V(piece.w, 1.3, piece.d), piece.trim)
            });
        }
        if self.built.len() <= 16 {
            let f = self.moving();
            let prev = *self.built.last().unwrap();
            let width = (prev.w - (f.p.0 - prev.p.0).abs()).max(0.);
            let depth = (prev.d - (f.p.2 - prev.p.2).abs()).max(0.);
            if width > 0. && depth > 0. {
                w.cuboid(
                    (f.p + prev.p).flat(0.) * 0.5 + Y * (prev.p.1 + 0.74),
                    V(width, 0.021, depth),
                    0x498568,
                );
            }
            Self::building(&mut w, f, self.built.len());
            let hook = f.p + Y * 2.6;
            for x in [-1., 1.] {
                for z in [-1., 1.] {
                    w.bar(
                        f.p + V(x * f.w * 0.43, 0.71, z * f.d * 0.43),
                        hook,
                        0.031,
                        0x44515a,
                    );
                }
            }
            w.bar(hook, hook + Y * 12., 0.052, 0x4c525c);
            w.cuboid(hook, V(0.51, 0.64, 0.48), 0xffad27);
        }
        let n = self.built.len() - 1;
        d.hud(
            &format!("{}  {n} / 16", s.t("花园公寓", "Floors")),
            &format!("{}  {}", s.t("连续对齐", "Perfects"), self.streak),
        );
        d.meter(335., 36., 290., 7., n as f32 / 16., 0xffca4f);
    }
}

struct Dragon {
    body: Vec<(i32, i32)>,
    dir: (i32, i32),
    pending: (i32, i32),
    food: (i32, i32),
    taken: usize,
    wait: f32,
}
impl Dragon {
    fn new(_s: &mut State) -> Self {
        Self {
            body: vec![(6, 5), (5, 5), (4, 5), (3, 5)],
            dir: (1, 0),
            pending: (1, 0),
            food: (9, 5),
            taken: 0,
            wait: 0.54,
        }
    }
    fn loc((x, y): (i32, i32)) -> V {
        V(x as f32 - 7., 0.3, 5. - y as f32)
    }
    fn lantern(w: &mut World, p: V) {
        w.bar(p, p + Y * 1.63, 0.063, 0x713947);
        w.lens(p + Y * 1.67, V(0.32, 0.44, 0.32), 0xff4939);
        w.pillar(p + Y * 2.07, 0.22, 0.14, 0xfbc14b);
        w.pillar(p + Y * 1.3, 0.23, 0.12, 0xff9d47);
    }
}
impl Scene for Dragon {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "方向键或滑动转向 · 吃到 14 颗汤圆 · 避开围栏和龙尾",
            "Arrows or swipe to turn · Collect 14 dumplings · Avoid fences and your tail",
        )
    }
    fn step(&mut self, s: &mut State) {
        if let Some(k) = s.input.swipe() {
            let dir = match k {
                Up => (0, -1),
                Down => (0, 1),
                Left => (-1, 0),
                _ => (1, 0),
            };
            if dir.0 + self.dir.0 != 0 || dir.1 + self.dir.1 != 0 {
                self.pending = dir;
            }
        }
        self.wait -= DT;
        if self.wait > 0. {
            return;
        }
        self.wait = 0.32 - self.taken as f32 * 0.008;
        self.dir = self.pending;
        let pos = (self.body[0].0 + self.dir.0, self.body[0].1 + self.dir.1);
        if !(0..15).contains(&pos.0) || !(0..11).contains(&pos.1) {
            s.finish(false, "撞到了灯市围栏", "Outside the lantern square");
            return;
        }
        if self.body[..self.body.len() - 1].contains(&pos) {
            s.finish(false, "小龙碰到了自己的尾巴", "Mind the dragon's tail");
            return;
        }
        self.body.insert(0, pos);
        if pos == self.food {
            self.taken += 1;
            if self.taken >= 14 {
                s.finish(
                    true,
                    "灯会团圆，收齐了十四颗汤圆",
                    "All fourteen dumplings collected",
                );
                return;
            }
            let empty = (0..165)
                .map(|k| (k % 15, k / 15))
                .filter(|p| !self.body.contains(p))
                .collect::<Vec<_>>();
            self.food = empty[s.rng.pick(empty.len())];
        } else {
            self.body.pop();
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        d.gradient(0x142049, 0x512345);
        let cam = Camera::at(V(0., 18., -9.), V(0., 0., 0.6), 718.);
        let mut w = World::new(d, cam, 0x563854, 67.);
        w.cuboid(V(0., -0.86, 0.), V(38., 0.42, 29.), 0x1c3451);
        for i in 0..20 {
            let p = V(i as f32 * 1.2 - 11., -0.61, 7.4 + (i * 13 % 5) as f32 * 0.6);
            w.disc(p, 0.52, 0.18, 0x934059);
            w.disc(p + Y * 0.03, 0.28, 0.12, 0xe68846);
            w.lens(p + V(0., 0.38, 0.), V(0.32, 0.39, 0.32), 0xff8747);
        }
        for x in [-1., 1.] {
            w.pillar(V(x * 1.6, -0.22, 6.25), 0.17, 2.5, 0xdf3930);
        }
        w.cuboid(V(0., 2., 6.25), V(4.1, 0.19, 0.18), 0xdf4130);
        w.cuboid(V(0., 2.4, 6.25), V(4.94, 0.21, 0.43), 0xf19c3d);
        w.cuboid(V(0., 2.55, 6.25), V(5.15, 0.17, 0.52), 0x812b37);
        w.cuboid(V(0., -0.49, 0.), V(15.8, 0.95, 11.8), 0x8e4941);
        for y in 0..11 {
            for x in 0..15 {
                w.cuboid(
                    Self::loc((x, y)).flat(0.),
                    V(0.982, 0.095, 0.982),
                    if (x + y) % 2 == 0 { 0x2d4960 } else { 0x335369 },
                );
            }
        }
        for x in [-7.68, 7.68] {
            w.cuboid(V(x, 0.21, 0.), V(0.18, 0.44, 11.7), 0xc24835);
            for j in -3..=3 {
                Self::lantern(&mut w, V(x, 0., j as f32 * 1.85));
            }
            for j in -2..=2 {
                w.house(
                    V(x * 1.32, -0.36, j as f32 * 2.66),
                    1.57,
                    0x853342,
                    0xd57147,
                    true,
                );
            }
        }
        for z in [-5.66, 5.66] {
            w.cuboid(V(0., 0.17, z), V(15.6, 0.35, 0.22), 0xd44a2e);
        }
        let food = Self::loc(self.food);
        w.disc(food.flat(0.069), 0.42, 0.42, 0xff5b3a);
        w.ball(
            food + Y * (0.22 + 0.1 * (s.elapsed * 5.).sin()),
            0.34,
            WHITE,
        );
        w.ball(food + V(0., 0.56, 0.), 0.109, 0xe04a36);
        for (j, &pos) in self.body.iter().enumerate().rev() {
            let p = Self::loc(pos) + Y * (0.1 + 0.062 * (s.elapsed * 5. + j as f32).sin());
            w.disc(p.flat(0.067), 0.47, 0.47, 0x172c41);
            if j == 0 {
                let angle = (self.dir.0 as f32).atan2(-self.dir.1 as f32);
                w.yaw(p, angle, |w| {
                    w.lens(O, V(0.51, 0.46, 0.52), 0x3adea7);
                    w.lens(V(0., 0.1, 0.39), V(0.43, 0.3, 0.36), 0xffcc6c);
                    for side in [-1., 1.] {
                        let q = V(side * 0.27, 0.36, 0.19);
                        w.ball(q, 0.176, WHITE);
                        w.ball(q + V(0., 0.13, 0.06), 0.09, INK);
                        w.tube(
                            V(side * 0.24, 0.26, -0.22),
                            V(side * 0.47, 0.65, -0.52),
                            0.135,
                            0.,
                            7,
                            GOLD,
                        );
                    }
                })
            } else {
                w.ball(
                    p,
                    if j + 1 == self.body.len() { 0.29 } else { 0.43 },
                    if j % 2 == 0 { 0x41c594 } else { 0x65e4ae },
                );
                w.cone(p + Y * 0.27, 0.18, 0.34, GOLD);
                w.bar(p, Self::loc(self.body[j - 1]) + Y * 0.1, 0.245, 0xffc95a);
            }
        }
        d.pill(
            16.,
            16.,
            &format!("{}   {} / 14", s.t("汤圆", "Dumplings"), self.taken),
            GOLD,
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn centered_drops_build_all_floors() {
        let mut s = State::new(false, 0, 91);
        s.phase = Phase::Running;
        let mut t = Tower::new();
        for _ in 0..3000 {
            if (t.moving().p - *t.built.last().map(|f| &f.p).unwrap())
                .xz()
                .len()
                < 0.17
            {
                s.input.tap = true;
            }
            t.step(&mut s);
            s.input.reset();
            if s.phase != Phase::Running {
                break;
            }
        }
        assert_eq!(s.phase, Phase::Won);
        assert_eq!(t.built.len(), 17);
    }
    #[test]
    fn camera_and_occlusion() {
        let camera = Camera::at(V(-4., 12., -12.), O, 630.);
        for p in [O, V(2., 0., 3.), V(-3., 0., -4.)] {
            let screen = camera.project(p).unwrap();
            assert!(camera.floor(screen, 0.).unwrap().dist(p) < 0.0001);
        }
        let mut d = Board::new();
        let mut w = World::new(&mut d, Camera::at(-Z * 8., O, 640.), WHITE, 80.);
        w.cuboid(-Z, V(3., 3., 3.), RED);
        w.cuboid(Z, V(4., 4., 4.), BLUE);
        let [r, _, b, _] = d.finish().get_pixel(480, 270).0;
        assert!(r > b);
    }
    #[test]
    fn lanterns_allow_a_complete_route() {
        use std::collections::{HashSet, VecDeque};
        let mut s = State::new(false, 0, 91);
        s.phase = Phase::Running;
        let mut g = Dragon::new(&mut s);
        for _ in 0..600 {
            let mut queue = VecDeque::from([(g.body[0], None)]);
            let mut visited = HashSet::new();
            let mut key = None;
            while let Some(((x, y), first)) = queue.pop_front() {
                if (x, y) == g.food {
                    key = first;
                    break;
                }
                if !visited.insert((x, y)) {
                    continue;
                }
                for (delta, k) in [
                    ((1, 0), Right),
                    ((0, 1), Down),
                    ((-1, 0), Left),
                    ((0, -1), Up),
                ] {
                    let p = (x + delta.0, y + delta.1);
                    if (0..15).contains(&p.0)
                        && (0..11).contains(&p.1)
                        && !g.body[..g.body.len() - 1].contains(&p)
                    {
                        queue.push_back((p, first.or(Some(k))));
                    }
                }
            }
            let k = key.expect("clear path to next dumpling");
            s.input.key(k, true);
            s.input.key(k, false);
            let prev = g.body[0];
            while prev == g.body[0] && s.phase == Phase::Running {
                g.step(&mut s);
                s.input.reset();
            }
            if s.phase != Phase::Running {
                break;
            }
        }
        assert_eq!(s.phase, Phase::Won);
    }
}
