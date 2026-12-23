//! Two original Workshop editions: a fruit tumbler and layered reef tiles.
use super::*;
// The `-original` entries are the native editions of the two games also
// published on the site. They reuse the tested scenes with their own catalogue
// copy, bilingual cover art and six-preset board selectors.
pub(super) fn make(id: &str, s: &mut State) -> Option<Box<dyn Scene>> {
    Some(match id {
        "daxigua" | "daxigua-original" => Box::new(Basket::new(s)),
        "yulegeyu" => Box::new(Reef::new(s, s.mode.saturating_sub(1))),
        "yulegeyu-original" => Box::new(Reef::new(s, s.mode.min(3))),
        _ => return None,
    })
}
const RAD: [f32; 11] = [12., 15.2, 19., 23., 28., 34., 41., 49., 59., 71., 85.];
const TONES: [u32; 11] = [
    0xd93c58, 0x8562c7, 0xfb504a, 0xff9f35, 0xffd43e, 0xf06c79, 0x9ecf45, 0xffb291, 0xeeba3f,
    0xb6d96c, 0x3cb475,
];
pub(super) fn fruit(d: &mut Board, p: P, r: f32, k: usize, rot: f32) {
    let c = TONES[k];
    let q = |x: f32, y: f32| p + P(x * r, y * r).rot(rot);
    d.dot(p + P(0., 2.), r, alpha(0x70362e, 57));
    d.dot(p, r, dark(c, 0.24));
    d.dot(p - P(0., r * 0.054), r * 0.94, c);
    if k == 10 {
        for x in [-0.61, 0., 0.61] {
            let h = if x == 0. { 0.91 } else { 0.72 };
            d.curve(
                q(x * 0.56, -h),
                q(x * 1.79, 0.),
                q(x * 0.56, h),
                r * 0.106,
                0x156943,
            );
        }
        d.ring(p, r * 0.955, r * 0.057, 0x9cda71);
    } else if k == 8 {
        for i in -2..=2 {
            let x = i as f32 * 0.26;
            d.line(q(x - 0.32, -0.44), q(x + 0.32, 0.44), r * 0.04, 0xca8331);
            d.line(q(x + 0.32, -0.44), q(x - 0.32, 0.44), r * 0.04, 0xca8331);
        }
        for i in -2..=2 {
            let a = i as f32 * 0.27;
            d.poly(
                &[q(-0.18, -0.67), q(a, -1.22 + a.abs() * 0.4), q(0.18, -0.67)],
                if i % 2 == 0 { 0x39935b } else { 0x8bba40 },
            );
        }
    } else if k == 9 {
        for i in 0..7 {
            let a = i as f32 * TAU / 7.;
            d.ring(
                p + P::polar(a, r * 0.58),
                r * 0.29,
                r * 0.026,
                light(c, 0.37),
            );
        }
    } else {
        if k == 2 || k == 3 || k == 6 {
            for i in 0..10 {
                let a = i as f32 * PI * 0.2 + rot;
                d.dot(
                    p + P::polar(a, r * 0.74),
                    r * 0.049,
                    if k == 2 { 0xffecb3 } else { dark(c, 0.14) },
                );
            }
        }
        if k == 7 {
            d.curve(
                q(0., -0.91),
                q(0.39, -0.66),
                q(0.16, -0.3),
                r * 0.038,
                0xe98a80,
            );
        }
        d.line(q(0., -0.79), q(0.14, -1.09), (r * 0.075).max(1.3), 0x70452a);
        for side in [1., -1.] {
            if k % 2 == 1 && side < 0. {
                continue;
            }
            d.poly(
                &[
                    q(0.04, -0.87),
                    q(0.21 * side, -1.13),
                    q(side * 0.54, -1.12),
                    q(0.28 * side, -0.84),
                ],
                if side > 0. { 0x3b9c59 } else { 0x89b93b },
            );
        }
    }
    d.oval(
        p - P(0.45 * r, 0.55 * r),
        r * 0.21,
        r * 0.13,
        alpha(WHITE, 115),
    );
    for sign in [-1., 1.] {
        let u = q(0.32 * sign, 0.04);
        d.dot(u, 0.107 * r, 0x3e2731);
        d.dot(u - P(0.02 * r, 0.04 * r), 0.034 * r, WHITE);
        d.oval(
            q(0.51 * sign, 0.24),
            0.126 * r,
            0.072 * r,
            alpha(0xe76258, 150),
        );
    }
    d.curve(
        q(-0.13, 0.16),
        q(0., 0.42),
        q(0.13, 0.16),
        (r * 0.043).max(1.1),
        0x602c31,
    );
}
#[derive(Clone, Copy)]
struct Ball {
    p: P,
    v: P,
    k: usize,
    rot: f32,
    omega: f32,
    age: f32,
}
impl Ball {
    fn at(p: P, k: usize) -> Self {
        Self {
            p,
            v: P::ZERO,
            k,
            rot: 0.,
            omega: 0.,
            age: 0.,
        }
    }
    fn radius(&self) -> f32 {
        RAD[self.k]
    }
}
struct Basket {
    balls: Vec<Ball>,
    current: usize,
    next: usize,
    x: f32,
    delay: f32,
    overflow: f32,
    cleared: bool,
    highest: usize,
    mouse: P,
}
const LEFT: f32 = 256.;
const RIGHT: f32 = 683.;
const FLOOR: f32 = 505.;
const TOP: f32 = 113.;
impl Basket {
    fn new(s: &mut State) -> Self {
        Self {
            balls: vec![],
            current: s.rng.pick(4),
            next: s.rng.pick(5),
            x: 470.,
            delay: 0.,
            overflow: 0.,
            cleared: false,
            highest: 0,
            mouse: P::ZERO,
        }
    }
    fn physics(&mut self, s: &mut State) {
        const H: f32 = DT / 3.;
        for _ in 0..3 {
            for b in &mut self.balls {
                b.age += H;
                b.v.1 += 1130. * H;
                b.v *= 0.9993;
                b.p += b.v * H;
                b.rot += b.omega * H;
                b.omega *= 0.992;
            }
            for _ in 0..4 {
                for b in &mut self.balls {
                    let r = b.radius();
                    if b.p.0 < LEFT + r {
                        b.p.0 = LEFT + r;
                        b.v.0 = b.v.0.abs() * 0.19;
                    }
                    if b.p.0 > RIGHT - r {
                        b.p.0 = RIGHT - r;
                        b.v.0 = -b.v.0.abs() * 0.19;
                    }
                    if b.p.1 > FLOOR - r {
                        b.p.1 = FLOOR - r;
                        if b.v.1 > 0. {
                            b.v.1 = if b.v.1 < 25. { 0. } else { -b.v.1 * 0.18 };
                        }
                        b.omega += (b.v.0 / r - b.omega) * 0.22;
                        b.v.0 *= 0.972;
                    }
                }
                let mut joined = None;
                'pairs: for i in 0..self.balls.len() {
                    let (prev, tail) = self.balls.split_at_mut(i);
                    let b = &mut tail[0];
                    for (j, a) in prev.iter_mut().enumerate() {
                        let delta = b.p - a.p;
                        let (r, t) = (a.radius(), b.radius());
                        if delta.dot(delta) > (r + t) * (r + t) {
                            continue;
                        }
                        if a.k == b.k && a.k < RAD.len() - 1 && a.age > 0.07 && b.age > 0.07 {
                            joined = Some((j, i));
                            break 'pairs;
                        }
                        let dist = delta.len();
                        let n = if dist < 0.00001 {
                            P(1., 0.)
                        } else {
                            delta / dist
                        };
                        let overlap = r + t - dist;
                        let ratio = r * r / (r * r + t * t);
                        a.p -= n * (overlap * (1. - ratio));
                        b.p += n * (overlap * ratio);
                        let normal = (b.v - a.v).dot(n);
                        if normal >= 0. {
                            continue;
                        }
                        let tangent = P(-n.1, n.0);
                        let drag = ((b.v - a.v).dot(tangent) - a.omega * r - b.omega * t)
                            .clamp(0.35 * normal, -0.35 * normal);
                        let impulse = n * (normal * 1.135) + tangent * (drag * 0.29);
                        a.v += impulse * (1. - ratio);
                        b.v -= impulse * ratio;
                        a.omega += (1. - ratio) * drag * 0.25 / r;
                        b.omega += ratio * drag * 0.25 / t;
                    }
                }
                if let Some((a, b)) = joined {
                    let b = self.balls.swap_remove(b);
                    let a = self.balls.swap_remove(a);
                    let k = a.k + 1;
                    let p = (a.p + b.p) * 0.5;
                    let mut fresh = Ball::at(p, k);
                    fresh.v = (a.v + b.v) * 0.22 - P(0., 60.);
                    fresh.omega = (a.omega + b.omega) * 0.5;
                    self.balls.push(fresh);
                    s.score += (k * (k + 1)) as i32;
                    self.highest = self.highest.max(k);
                    s.burst(p, TONES[k], 15);
                    if k == 10 && !self.cleared {
                        self.cleared = true;
                        s.finish(
                            true,
                            "合出了大西瓜，可以继续冲分",
                            "Watermelon! Keep playing for a higher score.",
                        );
                        return;
                    }
                }
            }
        }
    }
}
impl Scene for Basket {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "移动鼠标瞄准，点击投放 · 也可用左右键和空格 · 堆过虚线会结束",
            "Aim with the mouse and click to drop · Or use arrows and Space · Stay below the line",
        )
    }
    fn can_continue(&self) -> bool {
        self.cleared
    }
    fn continue_round(&mut self, _: &mut State) -> bool {
        true
    }
    fn step(&mut self, s: &mut State) {
        self.delay -= DT;
        let i = &s.input;
        if i.inside && self.mouse != i.cursor {
            self.x = i.cursor.0;
            self.mouse = i.cursor;
        }
        self.x += i.axis(Left, Right) * 380. * DT;
        self.x = self
            .x
            .clamp(LEFT + RAD[self.current], RIGHT - RAD[self.current]);
        if self.delay <= 0.
            && (i.hit(Action) || i.tap && i.origin.rect(LEFT - 20., 0., RIGHT - LEFT + 40., 520.))
        {
            let k = self.current;
            if i.tap {
                self.x = i.origin.0.clamp(LEFT + RAD[k], RIGHT - RAD[k]);
            }
            self.balls.push(Ball::at(P(self.x, 54.), k));
            self.current = self.next;
            self.next = s.rng.pick(5);
            self.delay = 0.36;
        }
        self.physics(s);
        if self
            .balls
            .iter()
            .any(|b| b.p.1 - b.radius() < TOP && b.age > 0.6 && b.v.1.abs() < 85.)
        {
            self.overflow += DT;
            if self.overflow > 1.45 || self.balls.len() > 260 {
                s.finish(false, "果篮装满了", "Basket full");
            }
        } else {
            self.overflow = (self.overflow - DT * 2.).max(0.);
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        d.gradient(0xffecc1, 0xffc87b);
        d.dot(P(848., 70.), 145., alpha(WHITE, 81));
        for i in 0..12 {
            let x = (i % 2) as f32 * 811. + (i * 79 % 175) as f32;
            d.oval(
                P(x, 540. - (i % 3) as f32 * 17.),
                128.,
                83. + (i * 51 % 122) as f32,
                [0xddac54, 0xb2bc61, 0x89b064][i % 3],
            );
        }
        for i in 0..12 {
            let p = P((i * 257 % 968) as f32, 414. + (i * 37 % 96) as f32);
            d.dot(p, 23., alpha(0x5d994b, 130));
            d.dot(p - P(10., 11.), 5., GOLD);
        }
        d.round(243., 71., 453., 449., 23., 0xc57843);
        d.round(243., 66., 453., 449., 23., 0xfffcee);
        d.round(256., 75., 427., 430., 12., 0xffefce);
        d.rect(256., 70., 427., 45., 0xffefce);
        for k in 0..21 {
            d.line(
                P(265. + k as f32 * 20., TOP),
                P(275. + k as f32 * 20., TOP),
                2.5,
                if self.overflow > 0. { RED } else { 0xe1a377 },
            );
        }
        if self.delay <= 0. {
            let r = RAD[self.current];
            let mut y = FLOOR - r;
            for b in &self.balls {
                let dx = self.x - b.p.0;
                let h = (r + b.radius()).powi(2) - dx * dx;
                if h >= 0. {
                    y = y.min(b.p.1 - h.sqrt());
                }
            }
            if y > 90. {
                d.line(P(self.x, 54.), P(self.x, y), 2., alpha(0xc78149, 81));
                d.ring(P(self.x, y), r, 1.8, alpha(0xd3753a, 120));
            }
            fruit(d, P(self.x, 54.), r, self.current, 0.);
        }
        for b in &self.balls {
            fruit(d, b.p, b.radius(), b.k, b.rot);
        }
        d.card(41., 64., 160., 137., 23., WHITE);
        d.text(P(121., 103.), s.t("得分", "Score"), 19., 0x8c5633);
        d.text(P(121., 154.), &s.score.to_string(), 35., 0xbb492a);
        d.card(41., 226., 160., 146., 23., WHITE);
        d.text(P(121., 262.), s.t("下一颗", "Next"), 18., 0x925430);
        fruit(d, P(121., 317.), 30., self.next, 0.);
        d.card(738., 46., 174., 377., 23., alpha(WHITE, 232));
        d.text(P(825., 83.), s.t("水果图谱", "Fruit chart"), 19., 0x894730);
        for k in 0..10 {
            let x = 792. + (if k / 2 % 2 == 0 { k % 2 } else { 1 - k % 2 }) as f32 * 65.;
            let y = 129. + (k / 2) as f32 * 48.;
            if k % 2 == 0 {
                d.line(P(795., y), P(855., y), 3., 0xf2cd97);
            }
            if k % 2 == 1 && k < 9 {
                d.line(P(x, y), P(x, y + 48.), 3., 0xf2cd97);
            }
            if k == self.highest {
                d.ring(P(x, y), 23., 2., 0xef8f37);
            }
            fruit(d, P(x, y), 18., k, 0.);
        }
        fruit(d, P(825., 381.), 32., 10, 0.);
        if self.overflow > 0. {
            d.meter(266., 86., 407., 8., self.overflow / 1.45, RED);
        }
    }
}

struct Tile {
    p: P,
    layer: usize,
    kind: usize,
    covered_by: u64,
}
struct Reef {
    level: usize,
    tiles: Vec<Tile>,
    live: u64,
    tray: Vec<usize>,
    history: Vec<(u64, Vec<usize>, i32)>,
    solution: Vec<usize>,
    hint: Option<usize>,
}
impl Reef {
    fn new(s: &mut State, level: usize) -> Self {
        let rows: &[(usize, usize)] = match level {
            0 => &[(6, 3), (3, 2)],
            1 => &[(7, 4), (4, 2)],
            2 => &[(7, 4), (5, 3), (5, 1)],
            _ => &[(8, 4), (6, 3), (4, 2), (2, 1)],
        };
        let mut tiles: Vec<Tile> = vec![];
        for (layer, &(cols, lines)) in rows.iter().enumerate() {
            for y in 0..lines {
                for x in 0..cols {
                    let p = P(
                        477. + (x as f32 + 0.5 - cols as f32 * 0.5) * 75. + layer as f32 * 10.,
                        226. + (y as f32 + 0.5 - lines as f32 * 0.5) * 78. - layer as f32 * 13.,
                    );
                    let bit = 1u64 << tiles.len();
                    for t in &mut tiles {
                        if t.layer < layer && (t.p.0 - p.0).abs() < 67. && (t.p.1 - p.1).abs() < 69.
                        {
                            t.covered_by |= bit;
                        }
                    }
                    tiles.push(Tile {
                        layer,
                        kind: 0,
                        p,
                        covered_by: 0,
                    });
                }
            }
        }
        // Build one legal route before distributing the faces. Every six
        // consecutive selections clear two trios without overflowing seven slots.
        let live = (1u64 << tiles.len()) - 1;
        let mut remain = live;
        let mut solution = vec![];
        let mut types = vec![];
        let mut bag = (0..8 + level).collect::<Vec<_>>();
        s.rng.shuffle(&mut bag);
        while types.len() < tiles.len() {
            let mut six = vec![];
            for _ in 0..2 {
                let k = bag[0];
                six.extend([k; 3]);
                bag.rotate_left(1);
            }
            s.rng.shuffle(&mut six);
            types.extend(six);
        }
        while remain != 0 {
            let options = (0..tiles.len())
                .filter(|&i| remain & (1 << i) != 0 && tiles[i].covered_by & remain == 0)
                .collect::<Vec<_>>();
            let k = options[s.rng.pick(options.len())];
            remain &= !(1 << k);
            tiles[k].kind = types[solution.len()];
            solution.push(k);
        }
        Self {
            level,
            tiles,
            live,
            tray: vec![],
            history: vec![],
            solution,
            hint: None,
        }
    }
    fn free(&self, k: usize) -> bool {
        self.live & (1 << k) != 0 && self.tiles[k].covered_by & self.live == 0
    }
    fn take(&mut self, i: usize, s: &mut State) {
        if !self.free(i) {
            s.note("先取走上方的牌", "Uncover this tile first");
            return;
        }
        self.history.push((self.live, self.tray.clone(), s.score));
        self.hint = None;
        self.live &= !(1 << i);
        let k = self.tiles[i].kind;
        if let Some(pos) = self.tray.iter().position(|&v| v == k) {
            self.tray.insert(pos, k);
        } else {
            self.tray.push(k);
        }
        if self.tray.iter().filter(|&&v| v == k).count() == 3 {
            self.tray.retain(|&v| v != k);
            s.score += 3;
            s.burst(self.tiles[i].p, AQUA, 14);
        }
        if self.live == 0 {
            if s.mode != 0 || self.level == 3 {
                s.finish(true, "海洋牌已全部消除", "The reef is clear");
            } else {
                *self = Self::new(s, self.level + 1);
                s.note("海域已清空，进入下一片海域", "Reef clear. Dive deeper.");
            }
        } else if self.tray.len() >= 7 {
            s.finish(false, "收集槽已满", "All seven slots are full");
        }
    }
    fn undo(&mut self, s: &mut State) {
        if let Some((mask, tray, score)) = self.history.pop() {
            self.live = mask;
            self.tray = tray;
            s.score = score;
            self.hint = None;
        }
    }
}
impl Scene for Reef {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "点选未被遮挡的牌 · 三张同类自动消除 · Z 撤销 · E 提示",
            "Choose an exposed tile · Three matching tiles clear · Z Undo · E Hint",
        )
    }
    fn step(&mut self, s: &mut State) {
        let i = &s.input;
        let p = i.origin;
        if i.hit(Undo) || i.tap && p.rect(788., 401., 126., 41.) {
            self.undo(s);
            return;
        }
        if i.hit(Extra) || i.tap && p.rect(788., 460., 126., 41.) {
            self.hint = self
                .solution
                .iter()
                .copied()
                .filter(|&n| self.free(n))
                .max_by_key(|&n| {
                    let matching = self
                        .tray
                        .iter()
                        .filter(|&&v| v == self.tiles[n].kind)
                        .count();
                    let idx = self.solution.iter().position(|&j| j == n).unwrap();
                    matching * 100 + 64 - idx
                });
            return;
        }
        if i.tap {
            let picked = (0..self.tiles.len()).rev().find(|&k| {
                let t = &self.tiles[k];
                self.live & (1 << k) != 0 && p.rect(t.p.0 - 34., t.p.1 - 34., 68., 72.)
            });
            if let Some(k) = picked {
                self.take(k, s);
            }
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        ocean(d, s.elapsed, 0x4cbec6, 0x163964);
        let level = if s.en {
            ["Shore", "Reef", "Deep", "Star Bay"][self.level]
        } else {
            ["浅滩", "珊瑚", "深海", "星湾"][self.level]
        };
        d.pill(22., 21., &format!("{:02}  {level}", self.level + 1), GOLD);
        d.pill(
            790.,
            21.,
            &format!("{}  {:02}", s.t("剩余", "Left"), self.live.count_ones()),
            AQUA,
        );
        for (k, tile) in self.tiles.iter().enumerate() {
            if self.live & (1 << k) == 0 {
                continue;
            }
            let p = tile.p;
            let open = self.free(k);
            let hover =
                open && s.input.inside && s.input.cursor.rect(p.0 - 34., p.1 - 34., 68., 68.);
            if self.hint == Some(k) || hover {
                d.round(
                    p.0 - 37.,
                    p.1 - 38.,
                    74.,
                    79.,
                    14.,
                    if hover { AQUA } else { GOLD },
                );
            }
            d.round(
                p.0 - 33.,
                p.1 - 29.,
                66.,
                66.,
                11.,
                if open { 0xd2bd8d } else { 0x44738b },
            );
            d.round(
                p.0 - 33.,
                p.1 - 34.,
                66.,
                66.,
                11.,
                if open { WHITE } else { 0x75a8b2 },
            );
            sea_icon(d, p - P(0., 2.), 26., tile.kind);
            if !open {
                d.round(p.0 - 33., p.1 - 34., 66., 66., 11., alpha(0x15465e, 112));
            }
        }
        d.round(192., 402., 569., 104., 23., alpha(0x0b2a49, 230));
        for k in 0..7 {
            let p = P(249. + k as f32 * 76., 454.);
            d.round(
                p.0 - 33.,
                p.1 - 34.,
                66.,
                68.,
                11.,
                if self.tray.len() > k { WHITE } else { 0x27526a },
            );
            if let Some(&kind) = self.tray.get(k) {
                sea_icon(d, p, 26., kind);
            } else {
                d.dot(p, 4., 0x548392);
            }
        }
        d.button(788., 401., 126., 41., s.t("撤销  Z", "Undo  Z"), WHITE);
        d.button(788., 460., 126., 41., s.t("提示  E", "Hint  E"), GOLD);
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn fruit_gravity_merges_and_continues() {
        let mut s = State::new(false, 0, 27);
        s.phase = Phase::Running;
        let mut g = Basket::new(&mut s);
        for k in 0..10 {
            g.balls.clear();
            g.balls.extend([
                Ball::at(P(433., FLOOR - RAD[k]), k),
                Ball::at(P(433., FLOOR - 2. * RAD[k] - 144.), k),
            ]);
            for _ in 0..90 {
                g.step(&mut s);
                if g.balls.len() == 1 {
                    break;
                }
            }
            assert_eq!(g.balls.len(), 1);
            assert_eq!(g.balls[0].k, k + 1);
        }
        assert_eq!(s.phase, Phase::Won);
        assert!(g.can_continue());
        assert!(g.continue_round(&mut s));
        assert_eq!(g.balls[0].k, 10);
    }
    #[test]
    fn every_reef_solvable() {
        for seed in 1..36 {
            for mode in 0..=4 {
                let mut s = State::new(false, mode, seed);
                s.phase = Phase::Running;
                let mut r = Reef::new(&mut s, mode.saturating_sub(1));
                for _ in 0..if mode == 0 { 4 } else { 1 } {
                    let first = r.solution[0];
                    let initial = r.live;
                    r.take(first, &mut s);
                    r.undo(&mut s);
                    assert_eq!(r.live, initial);
                    for k in r.solution.clone() {
                        assert!(r.free(k));
                        r.take(k, &mut s);
                        assert!(r.tray.len() < 7);
                    }
                }
                assert_eq!(s.phase, Phase::Won);
            }
        }
    }
}
