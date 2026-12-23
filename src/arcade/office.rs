//! First person night shift. A floor plan drives both collision and the
//! visible scene so that the scanner cannot lead through a solid wall.
use super::*;
use std::collections::VecDeque;
pub(super) fn make(id: &str, _: &mut State) -> Option<Box<dyn Scene>> {
    if id != "liminal" {
        return None;
    }
    Some(Box::new(Office::new()))
}
const PLAN: [&str; 11] = [
    "###############",
    "#.#.....#...X.#",
    "#.#.###.#.###.#",
    "#0..#.#...#...#",
    "###.#.###.#.###",
    "#...#...#...2.#",
    "#.###.#.#####.#",
    "#...1.#.......#",
    "#.###.#.#####.#",
    "#.....#S#.....#",
    "###############",
];
const W: usize = 15;
const N: usize = W * 11;
const CELL: f32 = 2.78;
fn code(k: usize) -> u8 {
    PLAN[k / W].as_bytes()[k % W]
}
fn place(k: usize) -> P {
    P((k % W) as f32, (k / W) as f32) * CELL
}
fn locate(p: P) -> usize {
    (p.1 / CELL).round().clamp(0., 10.) as usize * W + (p.0 / CELL).round().clamp(0., 14.) as usize
}
fn clear(p: P) -> bool {
    [-0.31, 0.31].into_iter().all(|x| {
        [-0.31, 0.31]
            .into_iter()
            .all(|y| code(locate(p + P(x, y))) != b'#')
    })
}
struct Office {
    p: P,
    dir: f32,
    walk: f32,
    mask: u8,
    pulse: f32,
    last: i32,
    goal: usize,
    next: usize,
    dist: usize,
    seen: [bool; N],
}
impl Office {
    fn new() -> Self {
        let k = (0..N).find(|j| code(*j) == b'S').unwrap();
        let mut g = Self {
            p: place(k),
            dir: PI,
            mask: 0,
            pulse: 2.71,
            walk: 0.,
            last: -1,
            goal: k,
            next: k,
            dist: 0,
            seen: [false; N],
        };
        g.find_route();
        g
    }
    fn find_route(&mut self) {
        let start = locate(self.p);
        self.last = start as i32;
        let mut visited = [false; N];
        let mut queue = VecDeque::from([(start, start, 0usize)]);
        visited[start] = true;
        while let Some((k, next, d)) = queue.pop_front() {
            let c = code(k);
            if c == b'X' && self.mask == 7
                || c.is_ascii_digit() && self.mask & (1 << (c - b'0')) == 0
            {
                self.goal = k;
                self.next = next;
                self.dist = d;
                break;
            }
            for j in [k - 1, k + 1, k - W, k + W] {
                if !visited[j] && code(j) != b'#' {
                    visited[j] = true;
                    queue.push_back((j, if d == 0 { j } else { next }, d + 1));
                }
            }
        }
        for (j, m) in self.seen.iter_mut().enumerate() {
            if place(j).dist(self.p) < CELL * 2.29 {
                *m = true
            }
        }
    }
    fn interact(&mut self, s: &mut State) {
        if self.p.dist(place(self.goal)) > 1.96 {
            s.note("沿信号箭头走到设备旁", "Follow the signal and get closer");
            self.pulse = 3.2;
            return;
        }
        if self.mask == 7 {
            s.finish(
                true,
                "三台发报机已接通，平安离楼",
                "Three radios online. You made it out.",
            );
            return;
        }
        self.mask |= 1 << (code(self.goal) - b'0');
        self.find_route();
        self.pulse = 3.3;
        for (i, n) in [57, 72, 72, 79].into_iter().enumerate() {
            s.sound(n, 0.133, 0.16 * i as f32, 2);
        }
        if self.mask == 7 {
            s.note(
                "出口已解锁，跟随绿色信号",
                "Exit unlocked. Follow the green signal",
            );
        } else {
            s.note(
                "信号已接通，正在追踪下一台",
                "Connected. Tracking the next radio",
            );
        }
    }
    fn radar(&self, d: &mut Board, s: &State) {
        let center = P(855., 446.);
        let project = |p: P| center + P((p.0 / CELL - 7.) * 10.43, (5. - p.1 / CELL) * 10.43);
        let c = if self.mask == 7 { AQUA } else { GOLD };
        d.round(757., 372., 193., 154., 17., alpha(0x0a1820, 228));
        for (k, known) in self.seen.iter().enumerate() {
            if !known && self.pulse <= 0. {
                continue;
            }
            let p = project(place(k));
            if code(k) != b'#' {
                d.rect(
                    p.0 - 5.,
                    p.1 - 5.,
                    10.,
                    10.,
                    if *known { 0x466779 } else { 0x293c50 },
                );
            }
        }
        let g = project(place(self.goal));
        d.ring(g, 7. + (s.elapsed * 4.).sin() * 1.5, 1.57, c);
        d.dot(g, 3., c);
        let p = project(self.p);
        let a = self.dir - PI * 0.5;
        d.line(p, project(place(self.next)), 1.83, AQUA);
        d.poly(
            &[
                p + P::polar(a, 7.),
                p + P::polar(a + 2.46, 6.),
                p + P::polar(a - 2.46, 6.),
            ],
            WHITE,
        );
        let guide = place(self.next) - self.p;
        if self.p.dist(place(self.goal)) < 1.96 {
            let msg = if self.mask == 7 {
                s.t("空格 · 离开", "Space · Exit")
            } else {
                s.t("空格 · 接通", "Space · Connect")
            };
            d.pill(455. - d.width(msg, 18.) * 0.5, 388., msg, c);
        } else {
            let p = P(479., 61.);
            let a = guide.0.atan2(guide.1) - self.dir - PI * 0.5;
            d.dot(p, 26., alpha(INK, 214));
            d.ring(p, 24., 1., c);
            d.poly(
                &[
                    p + P::polar(a, 18.),
                    p + P::polar(a + 2.35, 15.),
                    p,
                    p + P::polar(a - 2.35, 15.),
                ],
                c,
            );
        }
    }
}
impl Scene for Office {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "上下前进后退 · 左右转向 · E 扫描楼层 · 空格接通三台发报机，再到绿色出口",
            "Up/down walk · Left/right turn · E scans the floor · Space connects radios and opens the green exit",
        )
    }
    fn step(&mut self, s: &mut State) {
        self.pulse = (self.pulse - DT).max(0.);
        self.dir = (self.dir + s.input.axis(Left, Right) * DT * 2.33).rem_euclid(TAU);
        let v = V::head(self.dir).xz() * (s.input.axis(Down, Up) * DT * 3.43);
        for axis in [P(v.0, 0.), P(0., v.1)] {
            if clear(self.p + axis) {
                self.p += axis;
                self.walk += axis.len();
            }
        }
        if self.last != locate(self.p) as i32 {
            self.find_route();
        }
        if s.input.hit(Extra) {
            self.pulse = 4.;
            s.sound(74, 0.39, 0., 0);
        }
        if s.input.hit(Action) {
            self.interact(s);
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        let dark = 0x17202c;
        d.bg(dark);
        let head = V::at(self.p, 1.53 + (self.walk * 3.5).sin() * 0.035);
        let cam = Camera::at(head, head + V::head(self.dir) - Y * 0.034, 516.);
        let mut w = World::new(d, cam, dark, 16.4);
        w.ambient = 0.76;
        w.sun = V(-0.27, 0.96, -0.14);
        let t = s.elapsed;
        for k in 0..N {
            let p = V::at(place(k), 0.);
            let c = code(k);
            if self.p.dist(place(k)) > 18. || !w.visible(p + Y * 1.5, 2.87) {
                continue;
            }
            if c == b'#' {
                if ![k.wrapping_sub(1), k + 1, k.wrapping_sub(W), k + W]
                    .iter()
                    .any(|j| *j < N && code(*j) != b'#')
                {
                    continue;
                }
                let tint = if k % 4 == 1 { 0xe5d5a2 } else { 0xd8ccab };
                w.cuboid(p + Y * 1.525, V(CELL, 3.05, CELL), tint);
                w.cuboid(
                    p + Y * 0.369,
                    V(CELL + 0.033, 0.735, CELL + 0.033),
                    0x6b7d71,
                );
                w.cuboid(p + Y * 0.791, V(CELL + 0.05, 0.109, CELL + 0.05), 0x35464d);
                w.cuboid(
                    p + Y * 0.084,
                    V(CELL + 0.066, 0.162, CELL + 0.066),
                    0x24333c,
                );
                for (j, yaw) in [
                    (k.wrapping_sub(W), 0.),
                    (k + W, PI),
                    (k.wrapping_sub(1), PI * 0.5),
                    (k + 1, -PI * 0.5),
                ] {
                    if j >= N || code(j) == b'#' {
                        continue;
                    }
                    w.yaw(p, yaw, |w| {
                        let wall = -Z * (CELL / 2. + 0.015);
                        for x in [-0.91, 0.91] {
                            w.cuboid(wall + X * x + Y * 1.929, V(0.014, 2.11, 0.014), 0xa59676);
                        }
                        if k % 5 == 0 {
                            w.cuboid(wall + Y * 1.667, V(0.819, 1.059, 0.082), 0x855c45);
                            for pos in [-0.11, 0.157] {
                                w.cuboid(
                                    wall - Z * 0.061 + Y * (1.69 + pos) + X * pos,
                                    V(0.359, 0.45, 0.011),
                                    if pos < 0. { WHITE } else { 0xf8d792 },
                                );
                            }
                        } else if k % 5 == 1 {
                            w.cuboid(wall + Y * 1.328, V(1.24, 2.586, 0.116), 0x4c473f);
                            w.cuboid(
                                wall + Y * 1.277 - Z * 0.066,
                                V(1.063, 2.518, 0.05),
                                0x876249,
                            );
                            w.cuboid(
                                wall + Y * 1.807 - Z * 0.107,
                                V(0.641, 0.312, 0.056),
                                0x233b48,
                            );
                            w.ball(wall + Y * 1.12 - Z * 0.223 + X * 0.351, 0.078, GOLD);
                        }
                    });
                }
                continue;
            }
            w.cuboid(
                p - Y * 0.08,
                V(CELL + 0.004, 0.159, CELL + 0.004),
                if k % 2 == 0 { 0x586270 } else { 0x495460 },
            );
            w.cuboid(p + Y * 3.081, V(CELL, 0.16, CELL), 0xcdc9ac);
            for j in -1..=1 {
                let a = p + X * (j as f32 * CELL / 3.);
                let b = p + Z * (j as f32 * CELL / 3.);
                w.cuboid(a + Y * 2.999, V(0.024, 0.015, CELL), 0x5d6159);
                w.cuboid(b + Y * 2.999, V(CELL, 0.015, 0.024), 0x5d6159);
                w.cuboid(a, V(0.018, 0.015, CELL), 0x3c4a55);
                w.cuboid(b, V(CELL, 0.016, 0.018), 0x3c4a55);
            }
            if k % 2 == 0 || c == b'S' {
                w.cuboid(p + Y * 2.956, V(1.61, 0.099, 0.592), 0x434c53);
                w.unlit = true;
                for x in [-0.118, 0.118] {
                    let color = if k % 8 == 2 && (t * 8.).sin() > 0.96 {
                        0xb6b388
                    } else {
                        0xfffbc9
                    };
                    w.cuboid(p + Y * 2.877 + Z * x, V(1.52, 0.061, 0.135), color);
                }
                w.unlit = false;
            }
            if c.is_ascii_digit() {
                let on = self.mask & (1 << (c - b'0')) != 0;
                let glow = if on { AQUA } else { GOLD };
                w.pillar(p, 0.566, 0.079, glow);
                w.pillar(p, 0.186, 0.805, INK);
                w.cuboid(p + Y * 0.805, V(1.34, 0.12, 1.), 0x8b5b42);
                w.yaw(p, self.dir, |w| {
                    w.cuboid(Y * 1.107, V(0.75, 0.551, 0.551), 0x343947);
                    w.cuboid(Y * 1.216 - Z * 0.285, V(0.602, 0.128, 0.027), glow);
                    for x in [-0.207, 0., 0.207] {
                        w.ball(V(x, 1., -0.285), 0.072, 0xfcc876);
                    }
                    w.bar(V(-0.25, 1.3, 0.), V(-0.393, 2., 0.), 0.026, INK);
                    w.ball(V(-0.393, 2., 0.), 0.079, glow);
                });
                w.ring(p + Y * (2.33 + 0.09 * (t * 3.).sin()), 0.269, 0.045, glow);
            }
            if c == b'X' {
                let signal = if self.mask == 7 { AQUA } else { RED };
                w.pillar(p, 0.991, 0.035, signal);
                w.yaw(p, self.dir, |w| {
                    for x in [-0.69, 0.69] {
                        w.cuboid(X * x + Y * 1.272, V(0.12, 2.53, 0.15), signal);
                    }
                    w.cuboid(Y * 2.41, V(1.45, 0.24, 0.19), signal);
                    w.ring(Y * 1.24, 0.399, 0.072, signal);
                });
            }
        }
        self.radar(d, s);
        d.dot(P(480., 270.), 2.51, WHITE);
        let msg = if self.mask == 7 {
            s.t("出口", "Exit")
        } else {
            s.t("信号", "Signal")
        };
        d.hud(
            &format!(
                "{}  {} / 3",
                s.t("发报机", "Radios"),
                self.mask.count_ones()
            ),
            &format!("{msg}  {} m", (self.dist as f32 * CELL).round() as i32),
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn navigate_the_office() {
        let mut g = Office::new();
        let mut s = State::new(true, 0, 1);
        s.phase = Phase::Running;
        for _ in 0..6_700 {
            let cell = locate(g.p);
            let center = place(cell);
            let q = if (g.p - center).len() > 0.18
                && (g.p - center).dot(place(g.next) - center) < 0.01
            {
                center
            } else {
                place(g.next)
            };
            let dir = q - g.p;
            let turn = angle_diff(g.dir, dir.0.atan2(dir.1));
            s.input.key(Left, turn < -0.031);
            s.input.key(Right, turn > 0.031);
            s.input.key(Up, turn.abs() < 0.216);
            s.input.key(Action, g.p.dist(place(g.goal)) < 1.81);
            g.step(&mut s);
            s.input.reset();
            s.elapsed += DT;
            assert!(clear(g.p));
            if s.phase != Phase::Running {
                break;
            }
        }
        assert_eq!(g.mask, 7, "{:?} {:?}", g.p, g.goal);
        assert_eq!(s.phase, Phase::Won);
    }
}
