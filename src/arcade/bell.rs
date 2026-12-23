//! Sword encounters. Telegraphs and strikes share the same footprint.
//! A dodge grants a brief period of invulnerability and has its own cooldown.
use super::*;
pub(super) fn make(id: &str, _: &mut State) -> Option<Box<dyn Scene>> {
    if !matches!(id, "vesper" | "warden") {
        return None;
    }
    Some(Box::new(Bell::new(id == "vesper")))
}
#[derive(Clone, Copy)]
enum Strike {
    Cleave,
    Thrust,
    Ring,
}
struct Spirit {
    p: P,
    hp: i32,
    max: i32,
    attack: f32,
    face: P,
    flash: f32,
    boss: bool,
    pattern: usize,
    next: Strike,
    reach: f32,
}
impl Spirit {
    fn new(p: P, max: i32, boss: bool) -> Self {
        Self {
            p,
            hp: max,
            max,
            attack: 0.,
            face: P(0., -1.),
            flash: 0.,
            boss,
            pattern: 0,
            next: Strike::Cleave,
            reach: 1.52,
        }
    }
    fn attacks(&self, p: P) -> bool {
        match self.next {
            Strike::Thrust => p.to_segment(self.p, self.p + self.face * self.reach) < 0.88,
            Strike::Cleave => self.p.dist(p) < self.reach,
            Strike::Ring => (self.reach * 0.33..self.reach).contains(&self.p.dist(p)),
        }
    }
    fn windup(&mut self, level: usize) {
        self.pattern += 1;
        self.next = if !self.boss {
            Strike::Cleave
        } else if level >= 2 && self.pattern % 3 == 0 {
            Strike::Ring
        } else if level > 0 && self.pattern % 2 == 0 {
            Strike::Thrust
        } else {
            Strike::Cleave
        };
        self.reach = match self.next {
            Strike::Cleave => {
                if self.boss {
                    3.14
                } else {
                    1.39
                }
            }
            Strike::Thrust => 5.29,
            Strike::Ring => 5.24,
        };
        self.attack = if self.boss {
            0.764 - level as f32 * 0.061
        } else {
            0.58
        };
    }
}
struct Bell {
    hall: bool,
    stage: usize,
    pos: P,
    face: P,
    hp: i32,
    dash: f32,
    guard: f32,
    slash: f32,
    combo: i32,
    rest: f32,
    enemies: Vec<Spirit>,
    spawned: usize,
    spawn: f32,
    wave: f32,
    step: f32,
    tower: i32,
}
impl Bell {
    fn new(hall: bool) -> Self {
        let mut g = Self {
            hall,
            stage: 0,
            pos: P(0., -2.85),
            face: P(0., 1.),
            hp: 10,
            dash: 0.,
            guard: 0.,
            slash: 0.,
            combo: 0,
            rest: 0.,
            enemies: vec![],
            spawned: 0,
            spawn: 1.,
            wave: 0.,
            step: 0.,
            tower: 7,
        };
        g.prepare();
        g
    }
    fn boss(&self) -> bool {
        self.hall || self.stage == 3
    }
    fn prepare(&mut self) {
        self.enemies.clear();
        self.spawned = 0;
        self.spawn = 1.57;
        self.wave = 0.;
        self.guard = 0.73;
        self.pos = P(0., -2.85);
        self.face = P(0., 1.);
        self.hp = (self.hp + 3).min(10);
        if self.boss() {
            self.enemies
                .push(Spirit::new(P(0., 3.31), 11 + self.stage as i32 * 5, true));
        } else {
            for _ in 0..3 {
                self.add();
            }
        }
    }
    fn add(&mut self) {
        let p = match self.spawned % 6 {
            0 => P(-6.14, 0.2),
            1 => P(5.71, 2.31),
            2 => P(-2.41, 3.73),
            3 => P(6.23, -2.),
            4 => P(1.2, 3.79),
            _ => P(-7.11, -1.71),
        };
        self.spawned += 1;
        self.enemies
            .push(Spirit::new(p, if self.stage == 2 { 3 } else { 2 }, false));
    }
    fn camera() -> Camera {
        Camera::at(V(0., 8.21, -11.27), V(0., 0., 0.45), 644.)
    }
    fn project(&self, p: P) -> P {
        if self.hall {
            Self::camera().project(V::at(p, 1.)).unwrap()
        } else {
            flat(p)
        }
    }
    fn bounds(&self, p: P) -> P {
        if self.hall {
            p.clamp(-6.543, -4.09, 6.54, 4.17)
        } else {
            p.clamp(-7.36, -3.78, 7.36, 3.66)
        }
    }
    fn slash(&mut self, s: &mut State) {
        self.slash = 0.318;
        self.combo = if self.rest > 0. {
            (self.combo + 1) % 3
        } else {
            0
        };
        self.rest = 0.71;
        if let Some(a) = self
            .enemies
            .iter()
            .min_by(|a, b| a.p.dist(self.pos).total_cmp(&b.p.dist(self.pos)))
        {
            let u = a.p - self.pos;
            if u.len() < 2.863 && u.len() > 0.02 {
                self.face = u.unit();
            }
        }
        let mut hit = false;
        let power = self.combo == 2;
        for enemy in &mut self.enemies {
            let v = enemy.p - self.pos;
            if v.len() < if enemy.boss { 2.53 } else { 2.2 }
                && (v.unit().dot(self.face) > -0.175 || power)
            {
                enemy.hp -= if power { 2 } else { 1 };
                enemy.flash = 0.156;
                hit = true;
                if !enemy.boss {
                    enemy.p = (enemy.p + v.unit() * 0.294).clamp(-7.56, -3.84, 7.56, 3.94);
                    enemy.attack = -0.114;
                }
            }
        }
        s.sound(
            if hit { if power { 80 } else { 67 } } else { 50 },
            0.092,
            0.,
            2,
        );
        let hall = self.hall;
        self.enemies.retain(|e| {
            if e.hp <= 0 {
                s.burst(
                    if hall {
                        Self::camera().project(V::at(e.p, 1.)).unwrap()
                    } else {
                        flat(e.p)
                    },
                    AQUA,
                    24,
                );
                return false;
            }
            true
        });
    }
    fn combat(&mut self, s: &mut State) {
        self.guard -= DT;
        self.dash = (self.dash - DT).max(0.);
        self.slash -= DT;
        self.rest -= DT;
        self.spawn -= DT;
        let v = s.input.dir().unit();
        let mut d = P(v.0, -v.1);
        if s.input.hit(Extra) && self.dash <= 0. {
            self.dash = 1.413;
            self.guard = 0.492;
            if d == P::ZERO {
                d = -self.face;
            }
            self.face = d;
            s.sound(78, 0.133, 0., 1);
        }
        if self.dash > 1.278 {
            d = self.face * 3.11;
        } else if d != P::ZERO && self.slash < 0.121 {
            self.face = d;
        }
        let q = self.bounds(self.pos + d * DT * 4.762);
        self.step += q.dist(self.pos);
        self.pos = q;
        if (s.input.held(Action) || s.input.down || s.input.tap)
            && self.slash <= 0.
            && self.dash <= 1.278
        {
            self.slash(s);
        }
        if !self.boss() && self.spawned < 6 + self.stage * 3 && self.spawn <= 0. {
            self.add();
            self.spawn = 1.6 - self.stage as f32 * 0.24;
        }
        let mut struck = false;
        for e in &mut self.enemies {
            e.flash -= DT;
            if e.attack > 0. {
                e.attack -= DT;
                if e.attack <= 0. {
                    if e.attacks(self.pos) && self.guard <= 0. {
                        self.hp -= if e.boss { 2 } else { 1 };
                        self.guard = 0.796;
                        struck = true;
                        s.sound(38, 0.29, 0., 0);
                    }
                    if matches!(e.next, Strike::Thrust) {
                        e.p = (e.p + e.face * 2.842).clamp(-6.55, -3.66, 6.55, 3.769);
                    }
                    e.attack = if e.boss { -0.786 } else { -0.495 };
                }
                continue;
            }
            e.attack = (e.attack + DT).min(0.);
            let guard = if e.boss || e.p.dist(self.pos) < 4.82 {
                self.pos
            } else {
                P(0., 0.)
            };
            let mut diff = guard - e.p;
            if !e.boss && e.p.len() < 0.594 && self.pos.len() > 3. {
                self.tower -= 1;
                e.hp = 0;
                continue;
            }
            if diff.len() > 0.021 {
                e.face = diff.unit();
            }
            if e.p.dist(self.pos) < if e.boss { 2.371 } else { 1.231 } {
                if e.attack >= 0. {
                    e.windup(self.stage);
                }
            } else if e.attack >= -0.174 {
                let speed = if e.boss {
                    1.85 + self.stage as f32 * 0.32
                } else {
                    1.117 + self.stage as f32 * 0.192
                };
                if diff.len() > 0.05 {
                    if !e.boss {
                        diff = diff.rot(0.154 * (s.elapsed * 3.71 + e.p.0).sin());
                    }
                    e.p += diff.unit() * speed * DT;
                }
            }
        }
        if struck {
            s.burst(self.project(self.pos), RED, 10);
        }
        self.enemies.retain(|e| e.hp > 0);
        if self.hp <= 0 || self.tower <= 0 {
            s.finish(false, "钟声渐远，再试一次", "The bell falls silent");
            return;
        }
        if self.enemies.is_empty() && (self.boss() || self.spawned >= 6 + self.stage * 3) {
            self.wave += DT;
            if self.wave > 0.807 {
                if self.stage == if self.hall { 2 } else { 3 } {
                    s.finish(true, "月钟重新鸣响", "The moon bell rings again");
                } else {
                    self.stage += 1;
                    self.prepare();
                    s.note(
                        "下一场 · 回复三点体力",
                        "Next encounter · Three hearts restored",
                    );
                }
            }
        }
    }
    fn fighter(w: &mut World, at: P, face: P, boss: bool, flash: bool, blade: f32, step: f32) {
        let r = if boss { 1.26 } else { 1. };
        let armor = if flash {
            WHITE
        } else if boss {
            0xc14562
        } else {
            0x5882c6
        };
        let metal = if boss { 0x4a3466 } else { 0xc6e6ff };
        let p = V::at(at, 0.043);
        w.disc(p, 0.556 * r, 0.48 * r, 0x372b61);
        w.yaw(p, face.0.atan2(face.1), |w| {
            w.tube(Y * 0.378 * r, Y * 0.958 * r, 0.289 * r, 0.417 * r, 8, armor);
            w.pillar(Y * 0.501 * r, 0.356 * r, 0.091 * r, GOLD);
            w.tube(
                Y * 0.31 * r - Z * 0.22 * r,
                Y * 0.917 * r,
                0.416 * r,
                0.289 * r,
                6,
                dark(armor, 0.43),
            );
            w.lens(Y * 1.243 * r, V(0.436, 0.471, 0.433) * r, metal);
            w.lens(
                V(0., 1.233, 0.246) * r,
                V(0.377, 0.156, 0.245) * r,
                0x231b43,
            );
            for side in [-1., 1.] {
                w.ball(
                    V(0.161 * side, 1.237, 0.47) * r,
                    0.044 * r,
                    if boss { RED } else { AQUA },
                );
                w.pillar(
                    V(side * 0.174, 0.079, side * step.sin() * 0.132) * r,
                    r * 0.135,
                    r * 0.36,
                    metal,
                );
                w.ball(
                    V(0.373 * side, 0.906, 0.) * r,
                    r * 0.192,
                    light(metal, 0.16),
                );
                if boss {
                    w.cone(V(side * 0.291, 1.459, 0.) * r, r * 0.135, r * 0.417, GOLD);
                }
            }
            if !boss {
                w.lens(V(0., 1.631, -0.092), V(0.128, 0.174, 0.347), 0xff4c48);
            }
            w.yaw(V(0.414, 0.746, 0.196) * r, blade, |w| {
                w.bar(O, V(0., 0.087, 0.527) * r, 0.066 * r, 0x7d4f34);
                w.bar(
                    V(-0.241, 0.057, 0.311) * r,
                    V(0.241, 0.057, 0.311) * r,
                    0.066 * r,
                    GOLD,
                );
                w.tube(
                    V(0., 0.061, 0.342) * r,
                    V(0., 0.292, 1.469) * r,
                    0.104 * r,
                    0.019 * r,
                    4,
                    if boss { 0xfe906b } else { 0xbaffff },
                );
            });
        });
    }

    fn hall(&self, d: &mut Board, s: &State) {
        d.gradient(0x13112f, 0x936cbb);
        let t = s.elapsed;
        let cam = Self::camera();
        let mut w = World::new(d, cam, 0x8f79c9, 46.);
        let accent = [0x368bbb, 0xb24ba7, 0xc55855][self.stage];
        let gold = 0xeab56d;
        for k in -5..=5 {
            for j in -3..=3 {
                let p = V(k as f32 * 1.38, -0.125, j as f32 * 1.379);
                w.cuboid(
                    p,
                    V(1.366, 0.246, 1.365),
                    if (k + j) % 2 == 0 { 0x67609a } else { 0x746baa },
                );
            }
        }
        w.cuboid(O, V(3.748, 0.03, 9.69), dark(accent, 0.371));
        for side in [-1., 1.] {
            w.cuboid(X * 1.789 * side, V(0.063, 0.047, 9.67), gold);
        }
        w.group(Y * 0.038, 0., PI / 2., 0., |w| {
            w.ring(O, 2.78, 0.061, gold);
            w.ring(O, 2.619, 0.03, gold);
            for j in 0..12 {
                let a = j as f32 * TAU / 12.;
                w.group(O, 0., 0., a, |w| {
                    w.cuboid(Y * 2.392, V(0.067, 0.257, 0.012), gold)
                });
            }
        });
        for k in -3..=3 {
            let p = V(k as f32 * 2.594, 0., 5.356);
            w.cuboid(p + Y * 3.51, V(2.68, 7.1, 0.31), 0x322757);
            w.cuboid(p + Y * 2.763 - Z * 0.17, V(1.943, 4.2, 0.043), accent);
            w.ring(p + Y * 4.384 - Z * 0.207, 1.06, 0.167, gold);
            for h in 0..4 {
                let center = p + Y * (1.103 + h as f32 * 1.063) - Z * 0.217;
                let mut pts = [O; 4];
                for (j, pt) in pts.iter_mut().enumerate() {
                    *pt = center + [Y * 0.485, X * 0.787, -Y * 0.485, -X * 0.787][j];
                }
                for j in 0..4 {
                    w.tri(
                        center,
                        pts[j],
                        pts[(j + 1) % 4],
                        [0x57dee1, 0x907ae9, 0xf798a0, 0xffda94][(j + h + self.stage) % 4],
                    );
                }
            }
            for side in [-1., 1.] {
                let base = p + X * 1.274 * side - Z * 0.416;
                w.pillar(base, 0.275, 6., 0x494075);
                w.pillar(base, 0.419, 0.681, 0x3c325e);
                w.pillar(base + Y * 0.652, 0.449, 0.153, gold);
            }
            for j in 0..3 {
                w.cuboid(
                    p - Z * (j as f32 * 0.256 + 0.314),
                    V(2.57, 0.788 - j as f32 * 0.242, 0.253),
                    0x8374af,
                );
            }
        }
        let bell = V(0., 3.163, 4.341);
        w.tube(bell, bell + Y * 1.15, 0.877, 0.43, 12, 0xd37d39);
        w.pillar(bell, 0.947, 0.164, GOLD);
        w.ball(bell, 0.272, 0xffdd8c);
        w.pillar(bell + Y * 1.1, 0.206, 0.57, GOLD);
        for side in [-1., 1.] {
            for j in 0..4 {
                let p = V(side * 7.434, 0., 3.9 - j as f32 * 2.397);
                w.pillar(p, 0.433, 0.677, 0x47396a);
                w.pillar(p + Y * 0.677, 0.451, 0.169, gold);
                w.cone(
                    p + Y * 0.837,
                    0.237,
                    0.739 + 0.18 * (j as f32 + t * 8.).sin(),
                    0xff9568,
                );
            }
        }
        for e in &self.enemies {
            if e.attack > 0. {
                let p = V::at(e.p, 0.064);
                if matches!(e.next, Strike::Thrust) {
                    let v = V::at(e.face, 0.);
                    let u = v.cross(Y) * 0.88;
                    let end = p + v * e.reach;
                    w.quad(p - u, p + u, end + u, end - u, RED);
                    for a in [p, end] {
                        w.disc(a, 0.88, 0.88, RED);
                    }
                } else {
                    w.group(p, 0., PI / 2., 0., |w| {
                        w.ring(O, e.reach, 0.121, RED);
                        if matches!(e.next, Strike::Ring) {
                            w.ring(O, e.reach * 0.33, 0.121, RED);
                        }
                    });
                }
            }
            Self::fighter(
                &mut w,
                e.p,
                e.face,
                true,
                e.flash > 0.,
                if e.attack > 0. {
                    -1.121
                } else if e.attack < -0.56 {
                    1.26
                } else {
                    0.257
                },
                t * 6.,
            );
        }
        let swing = if self.slash > 0. {
            self.slash * 8.81 - 1.427
        } else {
            0.412
        };
        Self::fighter(
            &mut w,
            self.pos,
            self.face,
            false,
            self.guard > 0.,
            swing,
            self.step * 5.,
        );
        if self.slash > 0.11 {
            let p = V::at(self.pos, 0.861);
            w.yaw(p, self.face.0.atan2(self.face.1) + swing, |w| {
                for j in 0..10 {
                    let a = j as f32 * 0.103;
                    w.bar(
                        V::head(a) * 1.941,
                        V::head(a + 0.118) * 1.941,
                        (10 - j) as f32 * 0.009,
                        if self.combo == 2 { GOLD } else { AQUA },
                    );
                }
            });
        }
    }
    fn yard(&self, d: &mut Board, s: &State) {
        d.gradient(0x161942, 0x75528c);
        let t = s.elapsed;
        d.dot(P(690., 85.), 58., 0xffe2aa);
        d.glow(P(690., 85.), 91., GOLD);
        let mut rng = Rng(1925);
        for _ in 0..83 {
            d.dot(P(rng.range(0., 960.), rng.range(0., 141.)), 1.41, 0xfdf2bd);
        }
        for j in 0..38 {
            let x = j as f32 * 27.;
            let h = rng.range(21., 101.);
            d.rect(x, 172. - h, 26., 127., 0x29204b);
            d.poly(
                &[
                    P(x - 4., 175. - h),
                    P(x + 13., 157. - h),
                    P(x + 31., 175. - h),
                ],
                0x241a44,
            );
            for y in 0..(h / 16.) as i32 {
                d.rect(
                    x + 8.,
                    185. - h + y as f32 * 14.,
                    6.,
                    7.,
                    if j % 4 == 0 { 0xf99371 } else { 0x70447c },
                );
            }
        }
        d.round(61., 128., 838., 395., 42., 0x231d3a);
        for k in 0..13 {
            for j in 0..8 {
                d.round(
                    68. + k as f32 * 63.56,
                    137. + j as f32 * 46.5,
                    61.86,
                    45.,
                    5.,
                    if (k + j) % 2 == 0 { 0x594a7b } else { 0x524472 },
                );
            }
        }
        let center = flat(P::ZERO);
        d.dot(center, 63., 0x211d42);
        d.ring(center, 59., 3., 0xf8c489);
        for i in 0..12 {
            let v = P::polar(i as f32 * TAU / 12., 1.);
            d.line(center + v * 47., center + v * 54., 3., GOLD);
        }
        d.line(center, center + P::polar(t * 0.21, 41.), 3., WHITE);
        d.line(center, center + P::polar(t * 0.037, 28.), 4., WHITE);
        d.dot(center, 6., GOLD);
        for k in 0..4 {
            let base = P(
                if k % 2 == 0 { 82. } else { 871. },
                if k < 2 { 127. } else { 491. },
            );
            d.round(base.0 - 14., base.1 - 32., 29., 48., 5., 0x382748);
            d.glow(base - P(0., 27.), 31., 0xff8656);
            d.oval(base - P(0., 33.), 11., 17. + (t * 6.).sin() * 5., GOLD);
        }
        for a in &self.enemies {
            let p = flat(a.p);
            let r = if a.boss { 33. } else { 19. };
            d.oval(p + P(0., r * 0.664), r * 1.21, r * 0.45, 0x403059);
            if a.attack > 0. {
                match a.next {
                    Strike::Thrust => d.line(p, flat(a.p + a.face * a.reach), 86., alpha(RED, 121)),
                    Strike::Cleave => {
                        d.ring(p, a.reach * 49., 3., RED);
                        d.dot(p, a.reach * 49., alpha(RED, 41));
                    }
                    Strike::Ring => d.ring(
                        p,
                        a.reach * 49. * 0.665,
                        a.reach * 49. * 0.67,
                        alpha(RED, 104),
                    ),
                }
            }
            let p = p - P(0., 10. + (t * 3. + a.p.0).sin() * 3.);
            let c = if a.flash > 0. {
                WHITE
            } else if a.boss {
                0xe978aa
            } else {
                0xa38ce8
            };
            d.dot(p, r, c);
            d.rect(p.0 - r, p.1, r * 2., r, c);
            for j in -1..=1 {
                d.dot(p + P(j as f32 * r * 0.667, r), r * 0.333, c);
            }
            for side in [-1., 1.] {
                d.oval(p + P(r * 0.38 * side, 0.), r * 0.148, r * 0.278, 0x3d2250);
                if a.boss {
                    d.ngon(p + P(side * r * 0.59, -r * 0.91), 14., 3, -PI / 2., GOLD);
                }
            }
        }
        let p = flat(self.pos);
        d.oval(p + P(0., 14.), 23., 9., 0x262344);
        d.round(p.0 - 14., p.1 - 2., 28., 21., 7., 0x64bae9);
        d.dot(
            p - P(0., 10.),
            18.,
            if self.guard > 0. { GOLD } else { WHITE },
        );
        d.round(p.0 - 15., p.1 - 16., 30., 14., 6., 0x1b2c54);
        for sign in [-1., 1.] {
            d.dot(p + P(sign * 6., -9.), 2.738, AQUA);
        }
        d.line(p - P(6., 24.), p - P(17., 34.), 7., RED);
        let forward = P(self.face.0, -self.face.1);
        if self.slash > 0. {
            let angle = self.slash * 9. - 1.55;
            for j in 0..18 {
                let a = angle + j as f32 * 0.101;
                let r = if self.combo == 2 { 101. } else { 86. };
                d.line(
                    p + forward.rot(a) * r,
                    p + forward.rot(a + 0.11) * r,
                    10. - 0.48 * j as f32,
                    if self.combo == 2 { GOLD } else { AQUA },
                );
            }
            d.line(
                p + forward.rot(angle) * 14.,
                p + forward.rot(angle) * 89.,
                6.,
                WHITE,
            );
        } else {
            d.line(p + forward * 16., p + forward * 45., 5., WHITE);
        }
    }
}
fn flat(p: P) -> P {
    P(480. + 49. * p.0, 319. - 49. * p.1)
}
impl Scene for Bell {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "方向键或 WASD 移动 · 按住空格连击 · E 闪避红色预警，无方向时向后撤步",
            "WASD or arrows move · Hold Space to slash · E dodges red attacks, or backsteps without movement",
        )
    }
    fn step(&mut self, s: &mut State) {
        self.combat(s)
    }
    fn draw(&self, d: &mut Board, s: &State) {
        if self.hall {
            self.hall(d, s);
        } else {
            self.yard(d, s);
        }
        let label = if self.hall {
            s.t("守护者", "Guardian")
        } else if self.boss() {
            s.t("最终守卫", "Final guard")
        } else {
            s.t("幽灵", "Ghosts")
        };
        let left = if self.hall {
            format!("{label}  {} / 3", self.stage + 1)
        } else if self.boss() {
            label.to_owned()
        } else {
            format!(
                "{label}  {} / 3   {}  {}",
                self.stage + 1,
                s.t("钟楼", "Tower"),
                self.tower.max(0)
            )
        };
        d.hud(
            &left,
            &format!("{}  {} / 10", s.t("体力", "Health"), self.hp.max(0)),
        );
        d.meter(805., 65., 124., 6., self.hp as f32 / 10., AQUA);
        if let Some(a) = self.enemies.first().filter(|a| a.boss) {
            d.meter(321., 29., 318., 11., a.hp as f32 / a.max as f32, 0xff5372);
        }
        let ready = if self.dash <= 0. {
            s.t("闪避就绪", "Dodge ready").to_owned()
        } else {
            format!("{:.1} s", self.dash)
        };
        d.pill(
            16.,
            486.,
            &format!("E   {ready}"),
            if self.dash <= 0. { AQUA } else { GOLD },
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn fight_the_guardians() {
        for hall in [false, true] {
            for fight in [true, false] {
                let mut g = Bell::new(hall);
                let mut s = State::new(false, 0, 11);
                s.phase = Phase::Running;
                for _ in 0..60 * 115 {
                    if fight {
                        let q = g
                            .enemies
                            .iter()
                            .min_by(|a, b| a.p.dist(g.pos).total_cmp(&b.p.dist(g.pos)));
                        let diff = q.map_or(-g.pos, |a| a.p - g.pos);
                        let dodge = q.is_some_and(|a| {
                            a.boss && a.attack > 0. && a.attack < 0.171 && a.attacks(g.pos)
                        });
                        for (k, v) in [
                            (Left, -diff.0),
                            (Right, diff.0),
                            (Down, -diff.1),
                            (Up, diff.1),
                        ] {
                            s.input.key(k, v > 0.32 && diff.len() > 0.716 && !dodge);
                        }
                        s.input.key(Extra, dodge);
                        s.input.key(Action, diff.len() < 2.184);
                    }
                    g.step(&mut s);
                    s.input.reset();
                    s.elapsed += DT;
                    if s.phase != Phase::Running {
                        break;
                    }
                }
                assert_eq!(
                    s.phase,
                    if fight { Phase::Won } else { Phase::Lost },
                    "hall={hall} fight={fight} stage={} hp={} tower={}",
                    g.stage,
                    g.hp,
                    g.tower
                );
            }
        }
    }
}
