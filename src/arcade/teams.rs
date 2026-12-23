//! Local six-a-side paint matches. Each bot has its own movement target,
//! reaction delay and aim error. The player and bots share hit detection,
//! cover, spawn protection and movement speed.
use super::*;
pub(super) fn make(id: &str, s: &mut State) -> Option<Box<dyn Scene>> {
    if !matches!(id, "splash" | "paintball") {
        return None;
    }
    Some(Box::new(Match::new(id == "paintball", s)))
}
const SIDES: [u32; 2] = [0x2577f1, 0xf34256];
const PLAYER: f32 = 0.387;
const LIMIT: P = P(11.12, 5.79);
const ZONE: f32 = 2.51;
const LANES: [f32; 6] = [0., 2.15, -2.15, 4.09, -4.09, 1.11];
#[derive(Clone, Copy)]
struct Box2 {
    at: P,
    half: P,
}
impl Box2 {
    fn hit(&self, p: P, r: f32) -> bool {
        let d = p - self.at;
        (d.0.abs() - self.half.0).max(0.).powi(2) + (d.1.abs() - self.half.1).max(0.).powi(2)
            < r * r
    }
}
struct Paint {
    p: P,
    v: P,
    team: usize,
    ttl: f32,
}
struct Stain {
    p: P,
    team: usize,
    size: f32,
}
#[derive(Clone)]
struct Bot {
    p: P,
    face: P,
    health: i32,
    revive: f32,
    shield: f32,
    cool: f32,
    flash: f32,
    wiggle: f32,
    steps: f32,
}
impl Bot {
    fn spawn(id: usize, s: &mut State) -> Self {
        let team = id / 6;
        let f = if team == 0 { 1. } else { -1. };
        Self {
            p: P((-10.35 + (id % 2) as f32 * 1.06) * f, LANES[id % 6] * f),
            face: P(f, 0.),
            health: 3,
            revive: 0.,
            cool: 0.,
            flash: 0.,
            shield: 1.06,
            wiggle: s.rng.range(0., TAU),
            steps: 0.,
        }
    }
    fn alive(&self) -> bool {
        self.health > 0
    }
}
struct Match {
    zone: bool,
    players: [Bot; 12],
    obstacles: Vec<Box2>,
    balls: Vec<Paint>,
    marks: Vec<Stain>,
    points: [f32; 2],
    control: [usize; 2],
    reload: f32,
}
impl Match {
    fn new(zone: bool, s: &mut State) -> Self {
        let mut obstacles = vec![];
        for side in [-1., 1.] {
            for k in [-1., 1.] {
                obstacles.push(Box2 {
                    at: P(side * 4.26, k * 2.62),
                    half: P(0.63, 0.985),
                });
                obstacles.push(Box2 {
                    at: P(side * 7.47, k * 4.58),
                    half: P(0.995, 0.394),
                });
                if !zone {
                    obstacles.push(Box2 {
                        at: P(side * 1.467, k * 0.96),
                        half: P(0.456, 0.657),
                    });
                }
            }
            obstacles.push(Box2 {
                at: P(0., side * 4.611),
                half: P(1.39, 0.47),
            });
        }
        Self {
            zone,
            players: std::array::from_fn(|i| Bot::spawn(i, s)),
            obstacles,
            balls: vec![],
            marks: vec![],
            points: [0., 0.],
            control: [0, 0],
            reload: 0.,
        }
    }
    fn camera() -> Camera {
        Camera::at(V(0., 16.68, -11.78), V(0., 0., -0.69), 681.)
    }
    fn screen(&self, p: P, y: f32) -> P {
        if self.zone {
            Self::camera().project(V::at(p, y)).unwrap_or(P(480., 270.))
        } else {
            P(480. + p.0 * 37.54, 278. - p.1 * 37.54)
        }
    }
    fn ground(&self, p: P) -> P {
        if self.zone {
            Self::camera().floor(p, 0.52).unwrap_or(O).xz()
        } else {
            P((p.0 - 480.) / 37.54, (278. - p.1) / 37.54)
        }
    }
    fn line_of_sight(&self, a: P, b: P) -> bool {
        // Segment vs. expanded wall slabs for bot targeting.
        self.obstacles.iter().all(|o| {
            let p = a - o.at;
            let delta = b - a;
            let mut enter = 0f32;
            let mut leave = 1f32;
            for (x, d, r) in [
                (p.0, delta.0, o.half.0 + 0.095),
                (p.1, delta.1, o.half.1 + 0.095),
            ] {
                if d.abs() < 0.0001 {
                    if x.abs() > r {
                        return true;
                    }
                    continue;
                }
                let lo = (-r - x) / d;
                let hi = (r - x) / d;
                enter = enter.max(lo.min(hi));
                leave = leave.min(lo.max(hi));
                if enter > leave {
                    return true;
                }
            }
            false
        })
    }
    fn target(&self, k: usize) -> Option<P> {
        let p = self.players[k].p;
        let enemy = (1 - k / 6) * 6;
        self.players[enemy..enemy + 6]
            .iter()
            .filter(|b| b.alive() && b.shield <= 0. && self.line_of_sight(p, b.p))
            .min_by(|a, b| a.p.dist(p).total_cmp(&b.p.dist(p)))
            .map(|b| b.p)
    }
    fn bot_move(&self, k: usize, danger: Option<P>, t: f32) -> P {
        let a = &self.players[k];
        let x = a.p.0;
        let slot = k % 6;
        let dir = if k < 6 { 1. } else { -1. };
        let wobble = (t * 2.1 + a.wiggle).sin();
        // Leave through the inside lane, then spread along four angles of attack.
        let mut dest = if x.abs() > 5.3 {
            P(
                dir * -3.2,
                if slot == 3 || slot == 4 {
                    LANES[slot].signum() * 2.35 * dir
                } else {
                    0.61 * (slot as f32 - 1.5)
                },
            )
        } else if self.zone {
            if slot < 4 {
                P(
                    dir * -0.651 + 0.73 * (t + a.wiggle).cos(),
                    (slot as f32 - 1.5) * 0.974 * dir + wobble * 0.475,
                )
            } else {
                P(
                    dir * (-2.748 + 0.4 * wobble),
                    (if slot == 4 { -2.2 } else { 2.2 }) * dir + 1.19 * wobble,
                )
            }
        } else if let Some(q) = danger {
            let diff = a.p - q;
            let away = diff.unit();
            q + away * (3.58 + 0.93 * wobble) + away.rot(PI / 2.) * (1.94 * wobble)
        } else {
            P(
                1.76 * dir,
                if slot % 3 == 1 {
                    2.82 * dir
                } else if slot % 3 == 2 {
                    -2.82 * dir
                } else {
                    0.
                },
            )
        };
        if x.abs() > 3.27 && x.abs() <= 8.47 {
            dest.1 = if a.p.1.abs() > 3.86 {
                4.28 * a.p.1.signum()
            } else {
                dest.1.clamp(-1.05, 1.05)
            };
        }
        let travel = dest - a.p;
        if travel.len() < 0.151 {
            return P::ZERO;
        }
        let test = |v: P| {
            self.obstacles
                .iter()
                .all(|o| !o.hit(a.p + v * 0.298, PLAYER))
        };
        let unit = travel.unit();
        for h in [0., 0.82, -0.82, 1.49, -1.49] {
            let v = unit.rot(h * dir);
            if test(v) {
                return v;
            }
        }
        unit
    }
    fn tick_player(&mut self, k: usize, s: &mut State) {
        if !self.players[k].alive() {
            self.players[k].revive -= DT;
            if self.players[k].revive <= 0. {
                self.players[k] = Bot::spawn(k, s);
            }
            return;
        }
        let user = k == 0;
        let goal = self.target(k);
        let i = &s.input;
        let mut dir = if user {
            let v = i.dir();
            P(v.0, -v.1).unit()
        } else {
            self.bot_move(k, goal, s.elapsed)
        };
        let p = self.players[k].p;
        let (face, shoot) = if user && (i.down || i.tap) {
            ((self.ground(i.cursor) - p).unit(), true)
        } else if let Some(q) = goal {
            let diff = q - p;
            (
                diff.unit(),
                if user {
                    i.held(Action)
                } else {
                    diff.len() < 13.97
                },
            )
        } else if user && i.inside {
            ((self.ground(i.cursor) - p).unit(), i.held(Action))
        } else {
            (self.players[k].face, user && i.held(Action))
        };
        // Keep silhouettes readable in clusters without pushing through cover.
        if !user {
            for (j, b) in self.players.iter().enumerate() {
                if j == k || !b.alive() {
                    continue;
                }
                let apart = p - b.p;
                let distance = apart.len();
                if distance < 1.15 {
                    dir += apart.unit() * ((1.15 - distance) * 2.49);
                }
            }
            dir = dir / dir.len().max(1.);
        }
        let bot = &mut self.players[k];
        bot.shield -= DT;
        bot.flash -= DT;
        bot.cool -= DT;
        if face.len() > 0.2 {
            bot.face = face;
        }
        dir *= DT * 4.73;
        for v in [P(dir.0, 0.), P(0., dir.1)] {
            let dest = (bot.p + v).clamp(-LIMIT.0, -LIMIT.1, LIMIT.0, LIMIT.1);
            if self.obstacles.iter().all(|o| !o.hit(dest, PLAYER)) {
                bot.steps += bot.p.dist(dest);
                bot.p = dest;
            }
        }
        if shoot && bot.cool <= 0. {
            let mut aim = bot.face;
            if !user {
                aim = aim.rot(s.rng.range(-0.169, 0.169));
            }
            bot.cool = if user { 0.19 } else { s.rng.range(0.37, 0.61) };
            self.balls.push(Paint {
                p: bot.p,
                v: aim * 17.2,
                team: k / 6,
                ttl: 1.162,
            });
            if user {
                s.sound(58, 0.063, 0., 2);
            }
        }
    }
    fn impacts(&mut self, s: &mut State) {
        self.balls.retain_mut(|ball| {
            ball.ttl -= DT;
            ball.p += ball.v * DT;
            let p = ball.p;
            if ball.ttl <= 0. || p.0.abs() > 11.51 || p.1.abs() > 6.12 {
                return false;
            }
            let obstacle = self.obstacles.iter().any(|o| o.hit(p, 0.133));
            let mut size = 0.24;
            if !obstacle {
                let other = (1 - ball.team) * 6;
                let Some(target) = self.players[other..other + 6]
                    .iter_mut()
                    .find(|a| a.alive() && a.shield <= 0. && a.p.dist(p) < PLAYER + 0.155)
                else {
                    return true;
                };
                target.health -= 1;
                target.flash = 0.096;
                if target.health <= 0 {
                    target.revive = 2.19;
                    size = 0.777;
                    if !self.zone {
                        if self.points[1 - ball.team] < 15. {
                            self.points[ball.team] += 1.;
                        }
                    }
                    s.sound(if ball.team == 0 { 74 } else { 48 }, 0.116, 0., 0);
                }
            }
            self.marks.push(Stain {
                p,
                team: ball.team,
                size,
            });
            false
        });
        if self.marks.len() > 95 {
            self.marks.drain(..self.marks.len() - 95);
        }
    }
    fn score(&mut self, s: &mut State) {
        let winning = if self.zone { 60. } else { 15. };
        self.control = [0, 0];
        if self.zone {
            for (k, a) in self.players.iter().enumerate() {
                if a.alive() && a.p.len() <= ZONE {
                    self.control[k / 6] += 1;
                }
            }
            let [a, b] = self.control;
            self.reload -= DT;
            if a != b && self.reload <= 0. {
                self.reload = 0.628;
                self.points[usize::from(a < b)] += 1.;
            }
        }
        let [blue, red] = self.points;
        if blue >= winning || red >= winning || self.zone && s.elapsed >= 96. {
            if blue == red {
                s.finish(false, "时间到，双方平分，未分胜负", "Time up, scores tied");
            } else if blue > red {
                s.finish(true, "蓝队胜利", "Blue team wins");
            } else {
                s.finish(false, "红队胜利", "Red team wins");
            }
        }
    }

    fn arena(&self, d: &mut Board, s: &State) {
        d.gradient(0x98cdee, 0xffead2);
        let cam = Self::camera();
        let mut w = World::new(d, cam, 0xffe8e2, 82.);
        w.cuboid(-Y * 0.526, V(24.51, 1., 13.57), 0x456679);
        for j in -6i32..=6 {
            for k in -3..=3 {
                let p = V(j as f32 * 1.832, 0., k as f32 * 1.823);
                let c = if j.abs() == 6 {
                    if j < 0 { 0xb2cdfa } else { 0xffb7c4 }
                } else if (j + k) % 2 == 0 {
                    0xffdfaa
                } else {
                    0xffd798
                };
                w.cuboid(p - Y * 0.033, V(1.821, 0.065, 1.811), c);
            }
        }
        let [a, b] = self.control;
        let flag = if a == b {
            0xfff4bf
        } else {
            light(SIDES[usize::from(b > a)], 0.39)
        };
        w.disc(Y * 0.004, ZONE, ZONE, flag);
        w.group(Y * 0.018, 0., PI / 2., 0., |w| {
            w.ring(O, ZONE, 0.119, WHITE)
        });
        for side in [-1., 1.] {
            w.cuboid(Z * 6.32 * side + Y * 0.132, V(24., 0.325, 0.312), 0xd67c56);
            w.cuboid(
                X * 11.77 * side + Y * 0.132,
                V(0.32, 0.325, 12.91),
                0x8a4d5c,
            );
        }
        for k in -6i32..=6 {
            let q = V(k as f32 * 2.8, 0., 8.01);
            w.cuboid(
                q,
                V(2.72, 1.43, 1.21),
                if k % 2 == 0 { 0xfc8c79 } else { 0xffc34f },
            );
            for j in -1i32..=1 {
                let p = q + V(
                    j as f32 * 0.744,
                    0.83 + (s.elapsed * 4. + (j * k) as f32).sin() * 0.092,
                    0.,
                );
                let c = PALETTE[(k + 8 + j) as usize % 8];
                w.pillar(p, 0.21, 0.44, c);
                w.ball(p + Y * 0.54, 0.311, light(c, 0.23));
            }
        }
        for mark in &self.marks {
            w.disc(
                V::at(mark.p, 0.029),
                mark.size * 1.31,
                mark.size,
                light(SIDES[mark.team], 0.23),
            );
        }
        for o in &self.obstacles {
            let p = V::at(o.at, 0.);
            let size = V(o.half.0 * 2., 1.04, o.half.1 * 2.);
            w.cuboid(p + Y * 0.52, size, 0xbd6c3d);
            w.cuboid(
                p + Y * 0.968,
                V(size.0 + 0.02, 0.161, size.2 + 0.02),
                0xf9a74b,
            );
            w.cuboid(
                p + Y * 1.052,
                V(size.0 * 0.64, 0.03, size.2 * 0.66),
                0xe98230,
            );
        }
        for (k, a) in self.players.iter().enumerate() {
            if !a.alive() {
                continue;
            }
            let team = k / 6;
            let c = if a.flash > 0. { WHITE } else { SIDES[team] };
            let p = V::at(a.p, 0.046);
            w.disc(p, 0.485, 0.396, 0xb99169);
            if a.shield > 0. || k == 0 {
                w.group(p + Y * 0.011, 0., PI * 0.5, 0., |w| {
                    w.ring(O, 0.627, 0.099, if k == 0 { GOLD } else { WHITE })
                });
            }
            w.yaw(p, a.face.0.atan2(a.face.1), |w| {
                for side in [-1., 1.] {
                    w.lens(
                        V(side * 0.154, 0.16, side * (a.steps * 5.).sin() * 0.118),
                        V(0.147, 0.146, 0.196),
                        INK,
                    );
                }
                w.pillar(Y * 0.21, 0.29, 0.346, c);
                w.lens(Y * 0.773, V(0.433, 0.446, 0.436), c);
                w.lens(Y * 0.759 + Z * 0.241, V(0.381, 0.199, 0.245), 0x202d50);
                w.lens(
                    Y * 1.147 - X * 0.117,
                    V(0.143, 0.049, 0.151),
                    light(c, 0.55),
                );
                w.bar(V(0.21, 0.504, 0.1), V(0.21, 0.504, 0.855), 0.118, INK);
                w.ball(V(0.21, 0.504, 0.851), 0.129, light(c, 0.36));
            });
        }
        for ball in &self.balls {
            w.ball(V::at(ball.p, 0.497), 0.164, SIDES[ball.team]);
        }
    }
    fn floor(&self, d: &mut Board) {
        d.gradient(0x182e44, 0x35446a);
        d.round(45., 48., 869., 458., 25., 0xfcebd0);
        for k in 0..12 {
            for j in 0..6 {
                let p = P(51. + k as f32 * 71.57, 54. + j as f32 * 74.3);
                d.round(
                    p.0,
                    p.1,
                    70.,
                    72.65,
                    5.,
                    if (k + j) % 2 == 0 { 0xe6e6da } else { 0xe8ebef },
                );
            }
        }
        for side in [-1., 1.] {
            let c = SIDES[usize::from(side > 0.)];
            let p = P(479. + side * 371., 277.);
            d.round(p.0 - 52., 62., 104., 431., 19., alpha(c, 46));
            d.ring(p, 33., 3., alpha(c, 141));
        }
        d.ring(P(480., 278.), 103., 4., WHITE);
        d.line(P(480., 53.), P(480., 501.), 4., WHITE);
        for stain in &self.marks {
            let p = self.screen(stain.p, 0.);
            let c = SIDES[stain.team];
            d.oval(p, stain.size * 44., stain.size * 37., alpha(c, 137));
            d.dot(p + P(14., -13.), stain.size * 18., alpha(c, 137));
        }
        for o in &self.obstacles {
            let p = self.screen(o.at, 0.);
            let r = o.half * 37.54;
            d.round(p.0 - r.0, p.1 - r.1 + 4., r.0 * 2., r.1 * 2., 7., 0x466575);
            d.round(p.0 - r.0, p.1 - r.1, r.0 * 2., r.1 * 2., 7., 0x67948f);
            d.line(
                p - P(r.0 * 0.68, r.1 * 0.71),
                p + P(r.0 * 0.68, -r.1 * 0.71),
                3.,
                0x97ccc0,
            );
        }
        for (k, a) in self.players.iter().enumerate() {
            if !a.alive() {
                continue;
            }
            let p = self.screen(a.p, 0.);
            let c = if a.flash > 0. { WHITE } else { SIDES[k / 6] };
            let f = P(a.face.0, -a.face.1);
            if a.shield > 0. || k == 0 {
                d.ring(p, 22., 3., if k == 0 { 0xf7ac2e } else { WHITE });
            }
            d.line(p, p + f * 28., 10., INK);
            d.dot(p + f * 28., 4., c);
            d.dot(p + P(0., 3.), 18., INK);
            d.dot(p, 18., c);
            d.line(
                p + f * 10. + f.rot(PI * 0.5) * 7.,
                p + f * 10. - f.rot(PI * 0.5) * 7.,
                10.,
                INK,
            );
            for side in [-1., 1.] {
                d.dot(p + f * 11. + f.rot(PI * 0.5) * (side * 4.), 2., WHITE);
            }
            d.dot(p + P(-5., -6.), 3., alpha(WHITE, 121));
        }
        for ball in &self.balls {
            let p = self.screen(ball.p, 0.);
            d.dot(p, 7., WHITE);
            d.dot(p, 5.76, SIDES[ball.team]);
        }
    }
}
impl Scene for Match {
    fn controls(&self, en: bool) -> &'static str {
        if self.zone {
            tr(
                en,
                "WASD 移动 · 按住鼠标喷涂或按空格自动瞄准 · 中央蓝队人数占优时得分，先得 60 分获胜",
                "WASD moves · Hold mouse to fire or Space to auto-aim · Outnumber red in the circle · First to 60",
            )
        } else {
            tr(
                en,
                "WASD 移动 · 按住鼠标瞄准射击，或按空格自动瞄准 · 每淘汰一名对手得一分，先得 15 分获胜",
                "WASD moves · Hold mouse to aim and fire or Space to auto-aim · One point per elimination · First to 15",
            )
        }
    }
    fn step(&mut self, s: &mut State) {
        for k in 0..12 {
            self.tick_player(k, s);
        }
        self.impacts(s);
        self.score(s);
    }
    fn draw(&self, d: &mut Board, s: &State) {
        if self.zone {
            self.arena(d, s)
        } else {
            self.floor(d)
        }
        for (k, a) in self.players.iter().enumerate() {
            if !a.alive() {
                continue;
            }
            let p = self.screen(a.p, 1.21) - P(0., if self.zone { 8. } else { 24. });
            d.round(p.0 - 14., p.1 - 2., 28., 5., 2., INK);
            for j in 0..a.health {
                d.rect(
                    p.0 - 12. + j as f32 * 8.4,
                    p.1 - 1.,
                    7.,
                    3.,
                    if k == 0 { GOLD } else { WHITE },
                );
            }
            if k == 0 {
                d.ngon(p - P(0., 12.), 7., 3, PI / 2., INK);
                d.ngon(p - P(0., 12.), 5., 3, PI / 2., GOLD);
            }
        }
        if s.input.inside {
            let a = s.input.cursor;
            d.ring(a, 12., 2., INK);
            d.dot(a, 3., WHITE);
        }
        let title = if self.zone {
            format!("{} s", (96. - s.elapsed).ceil().max(0.) as i32)
        } else {
            s.t("目标 15", "To 15").to_owned()
        };
        d.round(347., 8., 266., 41., 18., INK);
        d.round(352., 12., 78., 33., 16., SIDES[0]);
        d.round(530., 12., 78., 33., 16., SIDES[1]);
        d.text(P(391., 28.), &self.points[0].to_string(), 21., WHITE);
        d.text(P(569., 28.), &self.points[1].to_string(), 21., WHITE);
        d.text(P(480., 28.), &title, 17., WHITE);
        if self.zone {
            let a = &self.control;
            d.pill(
                22.,
                18.,
                &format!("{}  {} : {}", s.t("圈内", "On point"), a[0], a[1]),
                AQUA,
            );
        }
        if !self.players[0].alive() {
            let msg = format!(
                "{} {:.1} s",
                s.t("重新入场", "Respawn in"),
                self.players[0].revive
            );
            d.pill(452. - d.width(&msg, 18.) * 0.5, 458., &msg, GOLD);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn both_matches_have_twelve_moving_players_and_finite_score() {
        for zone in [true, false] {
            let mut won = 0;
            for seed in 1..=5 {
                let mut s = State::new(false, 0, seed * 854);
                s.phase = Phase::Running;
                let mut g = Match::new(zone, &mut s);
                let mut active = [false; 12];
                assert!(!g.line_of_sight(P(-6., 2.62), P(-3., 2.62)));
                for _ in 0..60 * 124 {
                    let p = g.players[0].p;
                    s.input.key(Right, p.0 < if zone { -0.65 } else { -3.24 });
                    s.input.key(Action, true);
                    s.elapsed += DT;
                    g.step(&mut s);
                    s.input.reset();
                    for (k, a) in g.players.iter().enumerate() {
                        active[k] |= a.steps > 1.;
                    }
                    if s.phase != Phase::Running {
                        break;
                    }
                }
                assert!(active.iter().all(|v| *v), "{active:?}");
                assert_ne!(s.phase, Phase::Running, "zone={zone} {:?}", g.points);
                if s.phase == Phase::Won {
                    won += 1;
                }
                if !zone {
                    assert!(g.points.into_iter().any(|p| p >= 15.));
                }
                println!("zone {zone} seed {seed} {:.2}s {:?}", s.elapsed, g.points);
            }
            assert!(won > 0, "no winning game in zone={zone}");
        }
    }
}
