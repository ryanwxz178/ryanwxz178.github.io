//! Grid time puzzles. Recording stores traversed tiles rather than frame
//! snapshots. Every rewind replays earlier walks in the same time direction.
use super::*;
pub(super) fn make(id: &str, _: &mut State) -> Option<Box<dyn Scene>> {
    match id {
        "timeloop" | "echo" => Some(Box::new(Loop::new(id == "timeloop", 0))),
        _ => None,
    }
}
type Map = [&'static str; 7];
const TEMPLES: [Map; 4] = [
    [
        "           ",
        "  ..a   .o ",
        "  .     .  ",
        "  ...A...  ",
        "    .      ",
        "  s..      ",
        "           ",
    ],
    [
        "           ",
        " a...  ..o ",
        "   .   B   ",
        " ...A...   ",
        " .     .   ",
        " s..   ..b ",
        "           ",
    ],
    [
        "      c    ",
        "  b   .  o ",
        "  .  ..  C ",
        "  ...B.  . ",
        "    . .  . ",
        " s..A .... ",
        "  a     .  ",
    ],
    [
        "  .....  o ",
        "  .   b  C ",
        "  .      . ",
        "  . .B.... ",
        "  . .   .  ",
        "  s..A..c  ",
        " a..       ",
    ],
];
const COURTS: [Map; 3] = [
    [
        "           ",
        " a..       ",
        "   .   ..o ",
        "   .   .   ",
        "   ..AA.   ",
        " s..       ",
        "           ",
    ],
    [
        "           ",
        " s.   .a   ",
        "  .   .    ",
        "  .....A.b ",
        "   .       ",
        "   .BB...o ",
        "           ",
    ],
    [
        "           ",
        "  ..c  ..o ",
        "  B    C   ",
        "  ..A...   ",
        "   .  .    ",
        " a.s  ...b ",
        "           ",
    ],
];
const SWITCH: [u32; 3] = [0x38dfcc, 0xffaa45, 0xe377e3];
const STEP: usize = 9;
fn tile(k: usize) -> P {
    P((k % 11) as f32 - 5., 3. - (k / 11) as f32)
}
fn flat(k: usize) -> P {
    let p = tile(k);
    P(480. + p.0 * 69., 276. - p.1 * 62.)
}
fn space(k: usize) -> V {
    V::at(tile(k), 0.)
}
fn adj(k: usize, a: Key) -> Option<usize> {
    match a {
        Left if k % 11 > 0 => Some(k - 1),
        Right if k % 11 < 10 => Some(k + 1),
        Up if k >= 11 => Some(k - 11),
        Down if k < 66 => Some(k + 11),
        _ => None,
    }
}
struct Loop {
    temple: bool,
    stage: usize,
    map: Map,
    path: Vec<usize>,
    shadows: [Vec<usize>; 3],
    age: usize,
    cool: usize,
    buffer: Option<Key>,
    face: f32,
}
impl Loop {
    fn new(temple: bool, stage: usize) -> Self {
        let map = if temple {
            TEMPLES[stage]
        } else {
            COURTS[stage]
        };
        let start = (0..77)
            .find(|k| map[k / 11].as_bytes()[k % 11] == b's')
            .unwrap();
        Self {
            temple,
            stage,
            map,
            path: vec![start],
            shadows: Default::default(),
            age: 0,
            cool: 0,
            buffer: None,
            face: PI,
        }
    }
    fn at(&self, k: usize) -> u8 {
        self.map[k / 11].as_bytes()[k % 11]
    }
    fn pos(&self) -> usize {
        *self.path.last().unwrap()
    }
    fn on(&self, k: usize) -> bool {
        let a = &self.shadows[k];
        !a.is_empty() && self.age >= (a.len() - 1) * STEP
    }
    fn open(&self, k: usize) -> bool {
        match self.at(k) {
            b' ' => false,
            c @ b'A'..=b'C' => self.on((c - b'A') as usize),
            _ => true,
        }
    }
    fn count(&self) -> usize {
        if self.temple && self.stage == 3 {
            3
        } else {
            self.stage + 1
        }
    }
    fn figures(&self) -> Vec<(P, u32, bool)> {
        let mut actors = vec![];
        for (k, a) in self.shadows.iter().enumerate() {
            if a.is_empty() {
                continue;
            }
            let j = (self.age / STEP).min(a.len() - 1);
            let p = tile(a[j]).mix(
                tile(a[(j + 1).min(a.len() - 1)]),
                (self.age % STEP) as f32 / STEP as f32,
            );
            actors.push((p, SWITCH[k], true));
        }
        let p = tile(self.pos()).mix(
            tile(self.path[self.path.len().saturating_sub(2)]),
            self.cool as f32 / STEP as f32,
        );
        actors.push((p, 0xff6655, false));
        actors
    }
    fn draw_temple(&self, d: &mut Board, s: &State) {
        let t = s.elapsed;
        d.gradient(0x171941, 0x805fba);
        let mut rng = Rng(182);
        for _ in 0..243 {
            let p = P(rng.range(0., 960.), rng.range(0., 540.));
            d.dot(p, 0.8 + rng.range(0., 1.2), alpha(0xf6d6ff, 142));
        }
        d.dot(P(159., 114.), 46., 0xffc497);
        d.oval(P(159., 117.), 85., 6., alpha(0xffefd7, 114));
        let cam = Camera::at(V(0., 8.21, -7.64), V(0., 0., -0.36), 679.);
        let mut w = World::new(d, cam, 0x8c72c0, 29.);
        for i in 0..16 {
            let p = V((i as f32 - 8.) * 2., -7., rng.range(0., 12.));
            w.pillar(p, 0.51, rng.range(2., 5.), 0x7367bf);
        }
        for k in 0..77 {
            let p = space(k);
            let c = self.at(k);
            if c == b' ' {
                continue;
            }
            let is_gate = c.is_ascii_uppercase();
            let color = if is_gate {
                SWITCH[(c - b'A') as usize]
            } else {
                0xc7c1eb
            };
            if !self.open(k) {
                for side in [-1., 1.] {
                    w.cuboid(
                        p + X * side * 0.391 - Y * 0.081,
                        V(0.07, 0.044, 0.81),
                        color,
                    );
                }
                w.cuboid(p - Y * 0.22, V(0.78, 0.039, 0.065), color);
                continue;
            }
            if !is_gate {
                w.cuboid(
                    p - Y * (0.658 + (k % 2) as f32 * 0.337),
                    V(0.822, 0.821 + (k % 2) as f32 * 0.674, 0.829),
                    0x544991,
                );
                w.cuboid(p - Y * 0.25, V(0.962, 0.09, 0.964), 0x8e77d5);
            }
            w.cuboid(p - Y * 0.094, V(0.978, 0.169, 0.978), color);
            match c {
                b'a'..=b'c' => {
                    let i = (c - b'a') as usize;
                    w.pillar(p, 0.412, 0.069, 0x302674);
                    w.pillar(p + Y * 0.074, 0.338, 0.039, SWITCH[i]);
                    if !self.on(i) {
                        w.cone(
                            p + Y * (1.04 + 0.087 * (t * 4.).sin()),
                            0.146,
                            -0.25,
                            SWITCH[i],
                        );
                    }
                }
                b'o' => {
                    for x in [-0.492, 0.492] {
                        w.pillar(p + X * x, 0.111, 1.5, 0xc299dd);
                        w.pillar(p + X * x + Y * 1.351, 0.177, 0.19, GOLD);
                    }
                    w.cuboid(p + Y * 1.58, V(1.45, 0.189, 0.471), 0xe7d8f2);
                    w.ring(p + Y * 0.72, 0.478, 0.123, GOLD);
                    w.ball(p + Y * (0.69 + 0.1 * t.sin()), 0.155, WHITE);
                }
                b's' => {
                    w.disc(p + Y * 0.006, 0.402, 0.41, 0xfc8973);
                }
                _ => {}
            }
        }
        for (pos, c, past) in self.figures() {
            let q = V::at(pos, if past { 0.117 } else { 0.055 });
            w.disc(q, 0.24, 0.24, 0x655b97);
            w.yaw(
                q + Y * (0.026 + 0.026 * (t * 5.).sin()),
                if past { PI } else { self.face },
                |w| {
                    w.tube(Y * 0.051, Y * 0.46, 0.283, 0.148, 8, c);
                    w.ball(Y * 0.611, 0.254, if past { light(c, 0.41) } else { WHITE });
                    w.lens(V(0., 0.621, 0.176), V(0.201, 0.147, 0.089), 0x2a2550);
                    for side in [-1., 1.] {
                        w.ball(V(side * 0.071, 0.631, 0.246), 0.038, AQUA);
                    }
                    w.bar(V(0., 0.43, -0.148), V(0.16, 0.39, -0.477), 0.07, c);
                },
            );
        }
    }
    fn draw_court(&self, d: &mut Board, s: &State) {
        let t = s.elapsed;
        d.gradient(0x102c3c, 0x164f62);
        let mut rng = Rng(1532);
        for k in 0..112 {
            let p = P(rng.range(-5., 962.), rng.range(-9., 560.));
            if k % 3 == 0 {
                d.dot(p, rng.range(4., 23.), 0x1d6867);
                if k % 4 == 0 {
                    d.ngon(p, 7., 5, 0., 0xff977c);
                }
            } else {
                d.oval(p + P(8. * (t + p.0).sin(), 0.), 17., 2., 0x216477);
            }
        }
        for k in 0..77 {
            let p = flat(k);
            let c = self.at(k);
            if c == b' ' {
                continue;
            }
            let ink = if c.is_ascii_uppercase() {
                SWITCH[(c - b'A') as usize]
            } else {
                0xdbeadd
            };
            if !self.open(k) {
                d.round(p.0 - 32., p.1 - 27., 64., 54., 9., alpha(ink, 76));
                d.ngon(p, 11., 4, 0., ink);
                continue;
            }
            d.round(p.0 - 34., p.1 - 30., 68., 66., 9., dark(ink, 0.45));
            d.round(p.0 - 34., p.1 - 30., 68., 60., 9., ink);
            match c {
                b'a'..=b'c' => {
                    let j = (c - b'a') as usize;
                    d.dot(p, 23., INK);
                    d.dot(p, 19., SWITCH[j]);
                    d.ngon(p, 11., 4, 0., INK);
                    if !self.on(j) {
                        d.ngon(
                            p - P(0., 41. + 4. * (t * 4.).sin()),
                            10.,
                            3,
                            PI / 2.,
                            SWITCH[j],
                        );
                    }
                }
                b'o' => {
                    d.dot(p, 25., INK);
                    d.star(p, 19., GOLD);
                    d.ring(p, 29. + 2.1 * (t * 3.).sin(), 1.91, WHITE);
                }
                b's' => d.ring(p, 20., 5., 0xff6748),
                _ => d.ngon(p, 5., 4, 0., dark(ink, 0.19)),
            }
        }
        for path in &self.shadows {
            for pair in path.windows(2) {
                d.line(flat(pair[0]), flat(pair[1]), 4., alpha(0x579d96, 106));
            }
        }
        for (a, c, past) in self.figures() {
            let p = P(480. + a.0 * 69., 270. - a.1 * 62. + (t * 5.).sin() * 1.9);
            d.oval(p + P(0., 19.), 19., 6., alpha(INK, 94));
            d.round(p.0 - 15., p.1 - 5., 30., 24., 7., dark(c, 0.21));
            d.round(p.0 - 19., p.1 - 23., 38., 32., 13., c);
            d.round(p.0 - 14., p.1 - 16., 28., 17., 8., INK);
            for side in [-1., 1.] {
                d.dot(p + P(side * 6., -8.), 3., WHITE);
            }
            if past {
                d.oval(p - P(0., 28.), 13., 3., WHITE);
            }
        }
    }
}

impl Scene for Loop {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "方向键移动 · 站在光印上按空格留下分身 · 全部点亮后走到出口 · E 重试本关",
            "Move with arrows · Space on a pad records an echo · Light all pads, then exit · E retries this room",
        )
    }
    fn step(&mut self, s: &mut State) {
        if s.input.hit(Extra) {
            *self = Self::new(self.temple, self.stage);
            return;
        }
        self.age += 1;
        self.cool = self.cool.saturating_sub(1);
        let pos = self.pos();
        let c = self.at(pos);
        if s.input.hit(Action) {
            if (b'a'..=b'c').contains(&c) {
                let k = (c - b'a') as usize;
                if self.shadows[k].is_empty() {
                    let start = self.path[0];
                    self.shadows[k] = std::mem::replace(&mut self.path, vec![start]);
                    self.age = 0;
                    self.cool = 0;
                    self.buffer = None;
                    s.sound(78, 0.44, 0.043, 1);
                    s.note(
                        "时间已回溯，分身正在重走这条路",
                        "Rewound. An echo is retracing your path.",
                    );
                } else {
                    s.note("这里已经有分身了", "This pad already has an echo");
                }
            } else {
                s.note("先走到带箭头的光印上", "Stand on a marked pad first");
            }
            return;
        }
        if c == b'o' && (0..self.count()).all(|k| self.on(k)) {
            if self.stage + 1 == if self.temple { 4 } else { 3 } {
                s.finish(true, "所有时空回廊已连通", "All passages are connected");
            } else {
                *self = Self::new(self.temple, self.stage + 1);
                s.burst(P(480., 260.), GOLD, 31);
                s.note("抵达下一座庭院", "Entering the next courtyard");
            }
            return;
        }
        if let Some(k) = [Up, Down, Left, Right]
            .into_iter()
            .find(|k| s.input.hit(*k))
        {
            self.buffer = Some(k);
        }
        if self.cool > 0 {
            return;
        }
        let Some(key) = self.buffer.take().or_else(|| {
            [Up, Down, Left, Right]
                .into_iter()
                .find(|k| s.input.held(*k))
        }) else {
            return;
        };
        self.face = match key {
            Up => 0.,
            Right => PI * 0.5,
            Left => -PI * 0.5,
            _ => PI,
        };
        if let Some(n) = adj(pos, key) {
            if self.open(n) {
                if self.path.len() >= 600 {
                    s.note(
                        "这段录像满了，按 E 重试本关",
                        "Recording full. Press E to retry this room.",
                    );
                    return;
                }
                self.path.push(n);
                self.cool = STEP - 1;
                s.sound(51 + (n % 6) as u8, 0.06, 0., 2);
                if (b'a'..=b'c').contains(&self.at(n)) {
                    s.note(
                        "按空格，留下分身踩住这里",
                        "Space to leave an echo on this pad",
                    );
                }
            } else if self.at(n).is_ascii_uppercase() {
                s.note("需要分身踩住同色光印", "An echo must hold the matching pad");
            }
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        if self.temple {
            self.draw_temple(d, s)
        } else {
            self.draw_court(d, s)
        }
        let (a, n) = if self.temple {
            (s.t("神殿", "Temple"), 4)
        } else {
            (s.t("庭院", "Court"), 3)
        };
        d.hud(
            &format!("{a}  {} / {n}", self.stage + 1),
            &format!(
                "{}  {} / {}",
                s.t("光印", "Pads"),
                (0..self.count()).filter(|k| self.on(*k)).count(),
                self.count()
            ),
        );
        if self.shadows.iter().any(|p| !p.is_empty()) {
            for (k, path) in self.shadows.iter().enumerate() {
                if !path.is_empty() {
                    d.meter(
                        381.,
                        19. + k as f32 * 10.,
                        198.,
                        7.,
                        self.age as f32 / ((path.len() - 1) * STEP) as f32,
                        SWITCH[k],
                    );
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::VecDeque;
    fn moves(g: &Loop, target: u8) -> Vec<Key> {
        let mut queue = VecDeque::from([(g.pos(), vec![])]);
        let mut seen = [false; 77];
        while let Some((k, route)) = queue.pop_front() {
            if seen[k] {
                continue;
            }
            seen[k] = true;
            if g.at(k) == target {
                return route;
            }
            for d in [Up, Down, Left, Right] {
                if let Some(n) = adj(k, d).filter(|n| g.open(*n)) {
                    let mut p = route.clone();
                    p.push(d);
                    queue.push_back((n, p));
                }
            }
        }
        panic!(
            "{} {:?} unreachable in {:?}",
            g.stage, target as char, g.map
        )
    }
    #[test]
    fn all_seven_echo_routes() {
        for temple in [false, true] {
            let mut g = Loop::new(temple, 0);
            let mut s = State::new(false, 0, 5);
            s.phase = Phase::Running;
            for stage in 0..if temple { 4 } else { 3 } {
                for r in g.map {
                    assert_eq!(r.len(), 11);
                }
                assert_eq!(stage, g.stage);
                for k in 0..=g.count() {
                    let exit = k == g.count();
                    let label = if exit { b'o' } else { b'a' + k as u8 };
                    for act in moves(&g, label) {
                        s.input.key(act, true);
                        s.input.key(act, false);
                        for _ in 0..STEP {
                            g.step(&mut s);
                            s.input.reset();
                        }
                    }
                    if !exit {
                        s.input.key(Action, true);
                        s.input.key(Action, false);
                        g.step(&mut s);
                        s.input.reset();
                        assert!(!g.on(k));
                        for _ in 0..500 {
                            g.step(&mut s);
                        }
                        assert!(g.on(k));
                    }
                }
            }
            assert_eq!(s.phase, Phase::Won);
        }
    }
}
