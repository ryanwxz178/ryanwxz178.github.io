//! Native ballistics. The same launch velocity is used for the aim guide,
//! the sub-stepped collision solver and the actual shot.
use super::*;
pub(super) fn make(id: &str, _: &mut State) -> Option<Box<dyn Scene>> {
    Some(match id {
        "breakwater" => Box::new(Harbor::new(0)),
        "quarry" => Box::new(Mine::new()),
        "prism" => Box::new(Glass::new(0)),
        _ => return None,
    })
}
const MUZZLE: V = V(0., 1.74, -4.47);
const GRAVITY: f32 = 15.7;
#[derive(Clone)]
struct Brick {
    p: V,
    v: V,
    yaw: f32,
    spin: f32,
    color: u32,
    gold: bool,
    hit: bool,
}
struct Harbor {
    stage: usize,
    bricks: Vec<Brick>,
    round: Option<(V, V)>,
    ammo: usize,
    time: f32,
    aim: P,
    delay: f32,
}
impl Harbor {
    fn new(stage: usize) -> Self {
        let mut bricks = vec![];
        for j in 0..3 + stage {
            let h = 3 + (j * 3 + stage * 2) % 4;
            let x = (j as f32 - (2 + stage) as f32 * 0.5) * 3.27;
            let z = 7. + (j % 2) as f32 * 1.38;
            for k in 0..h {
                bricks.push(Brick {
                    p: V(x, k as f32 + 0.5, z),
                    v: O,
                    yaw: 0.,
                    spin: 0.,
                    color: [0x3f8ed2, 0x58bec6, 0xe96751][(j + k) % 3],
                    gold: k == h - 1,
                    hit: false,
                });
            }
        }
        Self {
            stage,
            bricks,
            round: None,
            ammo: 7,
            time: 0.,
            aim: P(478., 200.),
            delay: 0.,
        }
    }
    fn cam() -> Camera {
        Camera::at(V(0., 5.11, -13.), V(0., 2.56, 7.), 711.)
    }
    fn velocity(p: P) -> V {
        let eye = V(0., 5.11, -13.);
        let dir = Self::cam().ray(p);
        let dest = eye + dir * ((7.67 - eye.2) / dir.2);
        let dt = 0.775;
        (dest - MUZZLE) / dt + Y * (GRAVITY * dt * 0.5)
    }
    fn left(&self) -> usize {
        self.bricks.iter().filter(|b| b.gold && !b.hit).count()
    }
    fn impact(&mut self, p: V, v: &mut V, s: &mut State) {
        for b in self.bricks.iter_mut().filter(|b| !b.hit) {
            let d = p - b.p;
            let n = d - V(
                d.0.clamp(-0.742, 0.742),
                d.1.clamp(-0.49, 0.49),
                d.2.clamp(-0.714, 0.714),
            );
            if n.len() > 0.351 {
                continue;
            }
            b.hit = true;
            b.v = *v * 0.44 + Y * 3. + X * s.rng.range(-1.7, 1.7);
            b.spin = s.rng.range(2.7, 6.16);
            if b.gold {
                s.burst(Self::cam().project(b.p).unwrap_or(P(480., 223.)), GOLD, 22);
            } else {
                s.sound(53, 0.12, 0., 2);
            }
            let normal = if n.len() > 0.001 { n.unit() } else { -v.unit() };
            *v -= normal * (1.69 * v.dot(normal).min(0.));
            *v *= 0.76;
            return;
        }
    }
}
impl Scene for Harbor {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "鼠标瞄准，点击或空格发射 · 每场七发，击落所有金色方块 · E 重试本场",
            "Aim with mouse · Click or Space fires · Knock off all gold blocks with seven shots per dock · E retries",
        )
    }
    fn step(&mut self, s: &mut State) {
        if s.input.hit(Extra) {
            *self = Self::new(self.stage);
            return;
        }
        let mut cleared = true;
        // Each column settles on the next remaining support after a hit.
        let mut column = f32::INFINITY;
        let mut height = 0.5;
        for b in &mut self.bricks {
            if b.hit {
                b.v.1 -= GRAVITY * DT;
                b.p += b.v * DT;
                b.yaw += b.spin * DT;
                if b.p.1 < 0.52 && b.p.2 < 13. && b.p.0.abs() < 9. {
                    b.p.1 = 0.52;
                    b.v.1 = b.v.1.abs() * 0.4;
                    b.v.2 *= 0.865;
                    b.spin *= 0.88;
                }
            } else {
                if column != b.p.0 {
                    height = 0.5;
                    column = b.p.0
                }
                b.v.1 -= GRAVITY * DT;
                b.p.1 += b.v.1 * DT;
                if b.p.1 <= height {
                    b.p.1 = height;
                    b.v.1 = 0.;
                }
                height = b.p.1 + 1.;
                if b.gold {
                    cleared = false;
                }
            }
        }
        if cleared {
            self.delay += DT;
            if self.delay >= 0.78 {
                if self.stage == 2 {
                    s.finish(true, "三座试验场全部拆除", "All three test sites cleared");
                } else {
                    *self = Self::new(self.stage + 1);
                }
            }
            return;
        }
        if s.input.inside {
            self.aim = s.input.cursor;
        }
        if let Some((mut p, mut v)) = self.round {
            let h = DT / 3.;
            for _ in 0..3 {
                v.1 -= GRAVITY * h;
                p += v * h;
                self.impact(p, &mut v, s);
                if p.1 < 0.349 && v.1 < 0. {
                    p.1 = 0.349;
                    v.1 *= -0.78;
                }
                if p.0.abs() > 8.93 && p.0 * v.0 > 0. {
                    v.0 *= -0.81;
                }
                if p.2 > 12.76 && v.2 > 0. {
                    v.2 *= -0.736;
                }
            }
            self.time += DT;
            self.round = if self.time > 1.87 || p.2 < -5.8 {
                None
            } else {
                Some((p, v))
            };
        } else if self.ammo == 0 {
            s.finish(
                false,
                "弹药用完，仍有金色方块",
                "Out of ammo with gold blocks remaining",
            );
        } else if s.input.tap || s.input.hit(Action) {
            if s.input.tap {
                self.aim = s.input.origin;
            }
            self.ammo -= 1;
            self.time = 0.;
            self.round = Some((MUZZLE, Self::velocity(self.aim)));
            s.sound(42, 0.14, 0., 2);
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        let t = s.elapsed;
        d.gradient(0x64b8ef, 0xffedc1);
        d.dot(P(728., 86.), 36., 0xfff0be);
        for j in 0..7 {
            let p = P(
                (j as f32 * 184. + t * 3.).rem_euclid(1160.) - 69.,
                49. + (j * 43 % 113) as f32,
            );
            d.oval(p, 61., 9., alpha(WHITE, 161));
            d.oval(p - P(11., 7.), 23., 14., alpha(WHITE, 154));
        }
        let cam = Self::cam();
        let mut w = World::new(d, cam, 0xafddec, 66.);
        w.cuboid(V(0., -0.591, 18.), V(120., 0.279, 93.), 0x218dac);
        for k in -8..=8 {
            let q = V(k as f32 * 4.1, 0., 30. + (k % 2) as f32 * 2.);
            w.cuboid(q, V(4., (7 + k * 73 % 7) as f32, 4.), 0x597da2);
            if k % 3 == 1 || k == -4 {
                w.cuboid(q + Y * 3.9, V(0.351, 7.8, 0.451), 0xee8a42);
                w.cuboid(q + Y * 7.78 - X, V(8., 0.4, 0.34), 0xe67537);
                w.bar(q + Y * 7.79 - X * 3., q + Y * 4.81 - X * 3., 0.06, INK);
            }
        }
        w.cuboid(V(0., -0.436, 4.), V(18.99, 0.858, 19.), 0x815a4e);
        for i in -7..=7 {
            let q = V(i as f32 * 1.251, 0., 4.);
            w.cuboid(
                q,
                V(1.219, 0.036, 18.86),
                if i % 2 == 0 { 0xf1ce96 } else { 0xe5b97c },
            );
        }
        for side in [-1., 1.] {
            w.cuboid(V(side * 9.32, 0.181, 4.), V(0.291, 0.42, 18.79), 0x385878);
            for k in 0..7 {
                w.pillar(
                    V(side * 9.278, 0., -4. + k as f32 * 2.77),
                    0.287,
                    0.86,
                    0x214462,
                );
            }
        }
        for b in &self.bricks {
            if !w.visible(b.p, 1.79) {
                continue;
            }
            let col = if b.gold { GOLD } else { b.color };
            w.group(b.p, b.yaw, 0., b.yaw * 0.6, |w| {
                w.cuboid(O, V(1.494, 0.962, 1.38), col);
                w.cuboid(-Z * 0.704, V(1.197, 0.7, 0.043), dark(col, 0.18));
                if b.gold {
                    w.group(-Z * 0.751, 0., 0., PI / 4., |w| {
                        w.cuboid(O, V(0.469, 0.469, 0.088), 0xfff097)
                    });
                } else {
                    for k in -2..=2 {
                        w.cuboid(
                            -Z * 0.737 + X * (k as f32 * 0.21),
                            V(0.08, 0.625, 0.068),
                            col,
                        );
                    }
                }
            });
        }
        let v = Self::velocity(self.aim);
        w.pillar(MUZZLE.flat(0.), 0.69, 0.991, INK);
        w.ball(MUZZLE - Y * 0.517, 0.54, 0x47688c);
        w.tube(
            MUZZLE - Y * 0.452,
            MUZZLE + v.unit() * 0.46,
            0.362,
            0.41,
            10,
            0x33455b,
        );
        if let Some((p, _)) = self.round {
            w.ball(p, 0.347, RED);
            w.ball(p + V(-0.109, 0.19, -0.226), 0.091, WHITE);
        } else {
            for j in 1..=13 {
                let dt = j as f32 * 0.054;
                let p = MUZZLE + v * dt - Y * (0.5 * GRAVITY * dt * dt);
                w.ball(p, 0.056, WHITE);
            }
            w.ball(MUZZLE + v.unit() * 0.621, 0.347, RED);
        }
        d.ring(self.aim, 13., 2.61, WHITE);
        d.ring(self.aim, 16., 1.44, INK);
        d.dot(self.aim, 3., RED);
        d.hud(
            &format!(
                "{}  {} / 3   {}  {}",
                s.t("试验场", "Dock"),
                self.stage + 1,
                s.t("目标", "Gold"),
                self.left()
            ),
            &format!("{}  {} / 7", s.t("弹力球", "Balls"), self.ammo),
        );
    }
}

const LAUNCH: P = P(475., 459.);
const G: f32 = 446.;
#[derive(Clone)]
struct Glass {
    launch: P,
    stage: usize,
    prisms: Vec<P>,
    pegs: Vec<P>,
    flight: Option<(P, P)>,
    aim: P,
    shots: usize,
    age: f32,
    trail: Vec<P>,
    delay: f32,
}
fn rebound(p: &mut P, v: &mut P, q: P, r: f32) -> bool {
    let n = *p - q;
    if n.len() > r {
        return false;
    }
    let dir = if n.len() < 0.0001 {
        P(1., 0.)
    } else {
        n.unit()
    };
    *p = q + dir * r;
    *v -= dir * (1.915 * dir.dot(*v).min(0.));
    true
}
impl Glass {
    fn new(stage: usize) -> Self {
        let prisms = match stage {
            0 => vec![
                P(211., 142.),
                P(480., 98.),
                P(730., 147.),
                P(334., 298.),
                P(617., 296.),
            ],
            1 => vec![
                P(167., 130.),
                P(768., 131.),
                P(353., 218.),
                P(577., 218.),
                P(163., 319.),
                P(783., 321.),
            ],
            _ => (0..8)
                .map(|i| {
                    let p = P::polar(i as f32 * PI / 4., 1.);
                    P(480. + p.0 * 315., 242. + p.1 * 142.)
                })
                .collect(),
        };
        let pegs = match stage {
            0 => vec![P(351., 176.), P(593., 175.), P(481., 326.)],
            1 => vec![
                P(258., 236.),
                P(694., 236.),
                P(435., 107.),
                P(508., 107.),
                P(481., 307.),
            ],
            _ => vec![
                P(310., 267.),
                P(611., 264.),
                P(479., 185.),
                P(467., 320.),
                P(158., 404.),
                P(781., 405.),
            ],
        };
        Self {
            launch: LAUNCH,
            stage,
            prisms,
            pegs,
            flight: None,
            aim: P(262., 123.),
            shots: 8 + stage * 2,
            age: 0.,
            trail: vec![],
            delay: 0.,
        }
    }
    fn fire(&self, to: P) -> P {
        let mut d = to - self.launch;
        d.1 = d.1.min(-40.);
        let time = (d.len() / 639.).max(0.11);
        d / time - P(0., G * 0.5 * time)
    }
    fn walls(p: &mut P, v: &mut P) {
        if p.0 < 55. || p.0 > 905. {
            p.0 = p.0.clamp(55., 905.);
            v.0 *= -0.928;
        }
        if p.1 < 77. {
            p.1 = 77.;
            v.1 = v.1.abs() * 0.937;
        }
    }
}
impl Scene for Glass {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "左右移动发射座，鼠标瞄准并点击 · 借边墙和圆柱反弹击碎棱镜 · E 重试本关",
            "Left/right slide · Click to shoot · Bank off rails and pegs to shatter the prisms · E retries",
        )
    }
    fn step(&mut self, s: &mut State) {
        if s.input.hit(Extra) {
            *self = Self::new(self.stage);
            return;
        }
        self.launch.0 = (self.launch.0 + s.input.axis(Left, Right) * 321. * DT).clamp(120., 839.);
        if self.prisms.is_empty() {
            self.delay += DT;
            if self.delay > 0.65 {
                if self.stage == 2 {
                    s.finish(true, "三场棱镜全数击碎", "All prisms shattered");
                } else {
                    *self = Self::new(self.stage + 1);
                }
            }
            return;
        }
        if s.input.inside {
            self.aim = s.input.cursor;
        }
        if let Some((mut p, mut v)) = self.flight {
            self.trail.push(p);
            if self.trail.len() > 16 {
                self.trail.remove(0);
            }
            for _ in 0..4 {
                let h = DT * 0.25;
                v.1 += G * h;
                p += v * h;
                Self::walls(&mut p, &mut v);
                for a in &self.pegs {
                    if rebound(&mut p, &mut v, *a, 33.) {
                        s.sound(62, 0.11, 0., 1);
                    }
                }
                self.prisms.retain(|a| {
                    if rebound(&mut p, &mut v, *a, 30.) {
                        s.burst(*a, 0xff71b7, 17);
                        false
                    } else {
                        true
                    }
                });
            }
            self.age += DT;
            self.flight = if p.1 > 541. || self.age > 3.6 {
                self.trail.clear();
                None
            } else {
                Some((p, v))
            };
        } else if self.shots == 0 {
            s.finish(false, "弹珠已用完", "No marbles left");
        } else if s.input.tap || s.input.hit(Action) {
            let aim = if s.input.tap {
                s.input.origin
            } else {
                self.aim
            };
            self.flight = Some((self.launch, self.fire(aim)));
            self.shots -= 1;
            self.age = 0.;
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        d.gradient(0x141838, 0x401e57);
        for j in 0..25 {
            let a = P(37. + j as f32 * 37., 68.);
            d.line(a, a + P(0., 473.), 1., 0x423260);
        }
        for i in 0..14 {
            let p = P(38., 68. + i as f32 * 37.);
            d.line(p, p + P(881., 0.), 1., 0x423260);
        }
        for (a, b) in [
            (P(43., 501.), P(43., 64.)),
            (P(43., 64.), P(917., 64.)),
            (P(917., 64.), P(917., 501.)),
        ] {
            d.line(a, b, 14., 0x246396);
            d.line(a, b, 3., AQUA);
        }
        for p in &self.pegs {
            d.dot(*p, 24., 0x6d57bc);
            d.ring(*p, 21., 4., 0xa298ef);
            d.dot(*p, 15., 0x302660);
            d.ring(*p, 9., 1.35, 0x8771e3);
        }
        for (k, p) in self.prisms.iter().enumerate() {
            let a = 0.21 * (s.elapsed * 1.6 + k as f32).sin();
            d.glow(*p, 42., 0xef5fa1);
            d.ngon(*p, 25., 4, a, 0xf050d2);
            for j in 0..4 {
                let angle = a + j as f32 * PI / 2.;
                d.poly(
                    &[
                        *p,
                        *p + P::polar(angle, 24.),
                        *p + P::polar(angle + PI / 2., 24.),
                    ],
                    [0xc624a1, 0xff72ba, 0xffdae3, 0xff93e6][j],
                );
            }
            d.star(*p + P(-11., -12.), 6., WHITE);
        }
        let v = self.fire(self.aim);
        d.line(P(120., 467.), P(839., 467.), 7., 0x594780);
        let q = self.launch;
        d.dot(q, 29., 0x383071);
        d.ring(q, 29., 3., 0xbe7ce0);
        d.line(q, q + v.unit() * 37., 22., 0x6f69c4);
        if let Some((p, _)) = self.flight {
            for (j, c) in self.trail.iter().enumerate() {
                d.dot(*c, j as f32 * 0.46 + 0.91, alpha(AQUA, 28 + j as u8 * 11));
            }
            d.dot(p, 11., 0x82f5ff);
            d.dot(p - P(2., 2.), 7., WHITE);
        } else {
            let (mut p, mut vel) = (q, v);
            for j in 0..61 {
                for _ in 0..4 {
                    vel.1 += G * DT / 4.;
                    p += vel * DT / 4.;
                    Self::walls(&mut p, &mut vel);
                    for a in &self.pegs {
                        rebound(&mut p, &mut vel, *a, 33.);
                    }
                }
                if self.prisms.iter().any(|a| a.dist(p) < 30.) {
                    break;
                }
                if j % 2 == 0 {
                    d.dot(p, 2.9, alpha(AQUA, 239 - j * 3));
                }
            }
            d.dot(q, 12., GOLD);
            d.ring(self.aim, 15., 1.69, WHITE);
        }
        d.hud(
            &format!(
                "{}  {} / 3    {} {}",
                s.t("弹场", "Arena"),
                self.stage + 1,
                s.t("剩余", "Left"),
                self.prisms.len()
            ),
            &format!("{}  {}", s.t("弹珠", "Balls"), self.shots),
        );
    }
}

struct Mine {
    y: f32,
    blocks: Vec<(P, u32)>,
    initial: usize,
    ammo: usize,
    charge: f32,
    round: Option<(P, P)>,
    aim: P,
    waves: Vec<(P, f32)>,
}
impl Mine {
    fn new() -> Self {
        let mut blocks = vec![];
        for j in 0..10 {
            let n = [5, 8, 6, 7, 9, 6, 8, 8, 6, 4][j];
            for i in 0..n {
                blocks.push((
                    P(462. + 46. * j as f32, 455. - i as f32 * 41.),
                    PALETTE[(j + i) % 6],
                ));
            }
        }
        Self {
            y: 253.,
            initial: blocks.len(),
            blocks,
            ammo: 11,
            charge: 0.,
            round: None,
            aim: P(520., 239.),
            waves: vec![],
        }
    }
    fn destroyed(&self) -> usize {
        100 * (self.initial - self.blocks.len()) / self.initial
    }
    fn muzzle(&self) -> P {
        P(147., self.y)
    }
    fn dir(&self) -> P {
        P((self.aim.0 - 147.).max(83.), self.aim.1 - self.y).unit()
    }
}
impl Scene for Mine {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "上下移动飞船 · 鼠标瞄准，点击或空格发射 · 利用冲击波清除 85% 的积木",
            "Up/down move the ship · Aim with mouse · Click or Space launches a shockwave · Clear 85% of the blocks",
        )
    }
    fn step(&mut self, s: &mut State) {
        self.y = (self.y + s.input.axis(Up, Down) * 341. * DT).clamp(99., 444.);
        if s.input.inside {
            self.aim = s.input.cursor;
        }
        self.charge -= DT;
        for w in &mut self.waves {
            w.1 += DT;
        }
        self.waves.retain(|w| w.1 < 0.51);
        if let Some((mut p, mut v)) = self.round {
            for _ in 0..3 {
                p += v * DT / 3.;
                if p.1 < 73. || p.1 > 472. {
                    v.1 *= -1.;
                    p.1 = p.1.clamp(73., 472.);
                }
                if p.0 > 921.
                    || self
                        .blocks
                        .iter()
                        .any(|(b, _)| p.rect(b.0 - 29., b.1 - 27., 58., 54.))
                {
                    let center = p + v.unit() * 47.;
                    self.waves.push((center, 0.));
                    self.blocks.retain(|(b, c)| {
                        if b.dist(center) < 111. {
                            s.burst(*b, *c, 6);
                            return false;
                        }
                        true
                    });
                    self.round = None;
                    self.charge = 0.11;
                    if self.destroyed() >= 85 {
                        s.finish(true, "已达到清场目标", "Demolition target achieved");
                    }
                    return;
                }
            }
            self.round = Some((p, v));
        } else if self.ammo == 0 {
            s.finish(false, "冲击球用完了", "Out of shock balls");
        } else if (s.input.tap || s.input.held(Action)) && self.charge <= 0. {
            if s.input.tap {
                self.aim = s.input.origin;
            }
            self.round = Some((self.muzzle(), self.dir() * 831.));
            self.ammo -= 1;
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        let t = s.elapsed;
        d.gradient(0x102844, 0x304471);
        for i in 0..12 {
            let p = P(i as f32 * 91., 489.);
            let q = p - P(0., 91. + (i * 89 % 271) as f32);
            d.line(p, q, 12., 0x183455);
            d.line(q - P(26., 0.), q + P(26., 0.), 8., 0x223555);
            for j in 0..8 {
                d.line(
                    q + P(-23., 6. + j as f32 * 23.),
                    q + P(23., 29. + j as f32 * 23.),
                    4.,
                    0x223555,
                );
            }
        }
        for y in [59., 486.] {
            d.rect(32., y, 901., 9., 0x517797);
            for i in 0..36 {
                d.line(
                    P(38. + i as f32 * 25., y + 9.),
                    P(45. + i as f32 * 25., y),
                    7.,
                    GOLD,
                );
            }
        }
        for (p, c) in &self.blocks {
            d.round(p.0 - 22., p.1 - 19., 45., 43., 5., dark(*c, 0.57));
            d.round(p.0 - 22., p.1 - 19., 44., 38., 5., *c);
            d.line(*p - P(16., 14.), *p + P(14., -14.), 3., light(*c, 0.32));
            for x in [-12., 12.] {
                d.dot(*p + P(x, 7.), 2.71, dark(*c, 0.31));
            }
        }
        let p = P(95., self.y);
        d.poly(
            &[
                p - P(25., 12.),
                p - P(63. + (t * 57.).sin() * 11., 0.),
                p - P(25., -12.),
            ],
            0x50cfda,
        );
        for side in [-1., 1.] {
            d.poly(
                &[
                    p,
                    p + P(-38., side * 41.),
                    p + P(11., side * 28.),
                    p + P(34., 0.),
                ],
                0xfe7553,
            );
        }
        d.oval(p, 41., 18., 0xffe6c4);
        d.oval(p + P(3., -7.), 21., 14., 0x6bdfff);
        let muzzle = self.muzzle();
        d.line(p + P(24., 0.), muzzle, 16., 0xcd774b);
        d.line(muzzle, muzzle + self.dir() * 29., 13., GOLD);
        if let Some((p, v)) = self.round {
            d.line(p - v.unit() * 46., p, 7., 0x88ecff);
            d.dot(p, 12., WHITE);
        } else {
            for j in 2..31 {
                let p = muzzle + self.dir() * j as f32 * 24.;
                if p.1 < 74. || p.1 > 476. || self.blocks.iter().any(|(b, _)| p.dist(*b) < 37.) {
                    break;
                }
                d.dot(p, 2.7, AQUA);
            }
        }
        for (p, age) in &self.waves {
            let f = age / 0.51;
            d.ring(*p, f * 119., 5., alpha(WHITE, (255. * (1. - f)) as u8));
            d.ring(*p, f * 96., 4., alpha(GOLD, (245. * (1. - f)) as u8));
        }
        d.ring(self.aim, 13., 2., WHITE);
        d.dot(self.aim, 3., RED);
        d.hud(
            &format!("{}  {}% / 85%", s.t("清除", "Cleared"), self.destroyed()),
            &format!("{}  {}", s.t("冲击球", "Ammo"), self.ammo),
        );
        d.meter(234., 512., 490., 8., self.destroyed() as f32 / 85., AQUA);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn state() -> State {
        let mut s = State::new(false, 0, 273);
        s.phase = Phase::Running;
        s
    }
    fn fire(g: &mut dyn Scene, s: &mut State, p: P, n: usize) {
        s.input.position(p.0, p.1);
        assert!(s.input.inside);
        s.input.mouse(true);
        s.input.mouse(false);
        for _ in 0..n {
            if s.phase != Phase::Running {
                break;
            }
            s.elapsed += DT;
            g.step(s);
            s.input.reset();
        }
    }
    #[test]
    fn harbor_hit_all_gold_and_settle_supports() {
        let mut s = state();
        let mut g = Harbor::new(0);
        let q = g.bricks[0].p;
        g.impact(q, &mut Z.clone(), &mut s);
        for _ in 0..60 {
            g.step(&mut s);
        }
        assert_eq!(g.bricks[1].p.1, 0.5);
        for _ in 0..21 {
            if s.phase != Phase::Running {
                break;
            }
            let aim = g.bricks.iter().find(|b| b.gold && !b.hit).unwrap();
            if g.left() == 1 {
                g.ammo = 1;
            }
            let p = Harbor::cam().project(aim.p).unwrap();
            fire(&mut g, &mut s, p, 151);
        }
        assert_eq!(s.phase, Phase::Won, "stage {} left {}", g.stage, g.left());
    }
    #[test]
    fn prism_bank_shots() {
        let (mut x, mut v) = (P(53., 205.), P(-233., -29.));
        Glass::walls(&mut x, &mut v);
        assert!(v.0 > 0. && v.1 < 0.);
        let mut g = Glass::new(0);
        let mut s = state();
        for _ in 0..30 {
            if s.phase != Phase::Running {
                break;
            }
            let n = g.prisms.len();
            let mut attempts = g.prisms.clone();
            attempts.extend(
                (0..60).map(|i| P(63. + (i * 137 % 834) as f32, 95. + (i * 31 % 333) as f32)),
            );
            let mut lanes = [475., 247., 716., 129., 819., 356., 591.].into_iter();
            let p = loop {
                let lane: P = P(lanes.next().expect("reachable prism"), 459.);
                for _ in 0..152 {
                    let dx = lane.0 - g.launch.0;
                    if dx.abs() < 4. {
                        break;
                    }
                    s.input.key(Left, dx < 0.);
                    s.input.key(Right, dx > 0.);
                    g.step(&mut s);
                    s.input.reset();
                }
                s.input.clear();
                if let Some(p) = attempts.iter().copied().find(|p| {
                    let mut a = g.clone();
                    let mut st = state();
                    fire(&mut a, &mut st, *p, 268);
                    a.prisms.len() < n || a.stage != g.stage || st.phase == Phase::Won
                }) {
                    break p;
                }
            };
            fire(&mut g, &mut s, p, 268);
        }
        assert_eq!(s.phase, Phase::Won);
    }
    #[test]
    fn ship_and_blast_radius() {
        let mut g = Mine::new();
        let mut s = state();
        for _ in 0..11 {
            let p = g
                .blocks
                .iter()
                .map(|(p, _)| *p)
                .filter(|p| {
                    g.blocks
                        .iter()
                        .all(|(q, _)| (p.1 - q.1).abs() > 1. || q.0 >= p.0)
                })
                .max_by_key(|p| {
                    g.blocks
                        .iter()
                        .filter(|(q, _)| q.dist(*p + P(14., 0.)) < 107.)
                        .count()
                })
                .unwrap();
            for _ in 0..90 {
                let dy = p.1 - g.y;
                if dy.abs() < 6. || g.y == 444. && dy > 0. {
                    break;
                }
                s.input.key(Down, dy > 0.);
                s.input.key(Up, dy < 0.);
                g.step(&mut s);
                s.input.reset();
            }
            s.input.clear();
            fire(&mut g, &mut s, p, 83);
            if s.phase != Phase::Running {
                break;
            }
        }
        assert_eq!(s.phase, Phase::Won);
    }
}
