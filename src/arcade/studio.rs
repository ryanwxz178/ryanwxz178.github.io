use super::*;
pub(super) fn make(id: &str, s: &mut State) -> Option<Box<dyn Scene>> {
    Some(match id {
        "kiosk" | "konbini" => Box::new(Store::new(id == "konbini", s)),
        "nocturne" => Box::new(Chorus::new()),
        _ => return None,
    })
}
fn product(d: &mut Board, p: P, k: usize, r: f32) {
    let P(x, y) = p;
    let point = |a: f32, b: f32| p + P(a * r, b * r);
    d.oval(point(0., 0.84), 0.79 * r, 0.16 * r, alpha(INK, 38));
    match k {
        0 => {
            d.round(
                x - 0.46 * r,
                y - 0.62 * r,
                0.92 * r,
                1.48 * r,
                0.11 * r,
                0x388dc6,
            );
            d.round(
                x - 0.41 * r,
                y - 0.84 * r,
                0.82 * r,
                0.25 * r,
                0.05 * r,
                0x23588b,
            );
            d.rect(x - 0.46 * r, y - 0.34 * r, 0.92 * r, 0.77 * r, 0xfff2bf);
            d.poly(
                &[point(-0.24, 0.17), point(-0.06, -0.17), point(0.21, 0.21)],
                0x449cc9,
            );
        }
        1 => {
            d.ngon(p - P(0., 0.13 * r), 1.13 * r, 3, -PI / 2., 0xd8c6a7);
            d.ngon(p - P(0., 0.11 * r), 1.02 * r, 3, -PI / 2., WHITE);
            d.round(
                x - 0.37 * r,
                y - 0.08 * r,
                0.74 * r,
                0.78 * r,
                0.05 * r,
                0x204538,
            );
            for (u, v) in [(-0.24, -0.41), (0.11, -0.6), (0.34, -0.22)] {
                d.dot(point(u, v), 0.044 * r, 0xb29465);
            }
        }
        2 => super::merge::fruit(d, p, r * 0.83, 2, 0.),
        3 => {
            d.oval(p, r * 0.94, r * 0.64, 0xd78238);
            d.oval(point(0., -0.12), r * 0.94, r * 0.58, 0xf6b852);
            for i in -1..=1 {
                let dx = i as f32 * 0.46;
                d.line(
                    point(dx + 0.13, -0.52),
                    point(dx - 0.15, 0.),
                    r * 0.12,
                    0xffdb8c,
                );
            }
        }
        4 => {
            d.poly(
                &[point(-0.52, -0.18), point(0.52, -0.18), point(0., 1.)],
                0xc98a43,
            );
            for (u, v, c) in [
                (-0.28, -0.25, 0xf6a7ba),
                (0.25, -0.24, 0x91c186),
                (0., -0.61, 0xffdb87),
            ] {
                d.dot(point(u, v), 0.41 * r, c);
            }
            d.dot(point(0.06, -0.91), r * 0.16, 0xd44854);
        }
        _ => {
            d.round(
                x - 0.68 * r,
                y - 0.85 * r,
                1.36 * r,
                1.72 * r,
                r * 0.17,
                0xb33944,
            );
            d.round(
                x - 0.61 * r,
                y - 0.78 * r,
                1.22 * r,
                1.36 * r,
                0.11 * r,
                0xe54e53,
            );
            d.rect(x - 0.57 * r, y - 0.62 * r, r * 1.14, r * 0.86, 0xffdf89);
            d.star(point(0., -0.17), r * 0.38, 0xdf7733);
        }
    }
}
struct Store {
    night: bool,
    order: Vec<usize>,
    bag: usize,
    done: usize,
    clock: f32,
    wrong: f32,
    flash: f32,
}
impl Store {
    fn new(night: bool, s: &mut State) -> Self {
        let mut game = Self {
            night,
            order: vec![],
            bag: 0,
            done: 0,
            clock: 0.,
            wrong: 0.,
            flash: 0.,
        };
        game.prepare(s);
        game
    }
    fn goal(&self) -> usize {
        if self.night { 9 } else { 10 }
    }
    fn prepare(&mut self, s: &mut State) {
        self.bag = 0;
        self.order.clear();
        for _ in 0..(2 + self.done / 4 + usize::from(self.night)) {
            self.order.push(s.rng.pick(6));
        }
    }
    fn serve(&mut self, s: &mut State) {
        self.done += 1;
        s.sound(76, 0.26, 0.06, 1);
        s.burst(P(698., 204.), GOLD, 18);
        if self.done == self.goal() {
            s.finish(true, "所有顾客都拿到了订单", "Every customer served");
            return;
        }
        self.prepare(s);
        self.flash = 0.66;
    }
    fn evening(&self, d: &mut Board, s: &State) {
        d.gradient(0x202349, 0x875476);
        let cam = Camera::at(V(0., 3.25, -8.), V(0., 1.6, 1.), 598.);
        let mut w = World::new(d, cam, 0x465379, 47.);
        w.cuboid(V(0., -0.36, 3.), V(25., 0.65, 24.), 0x828c92);
        w.cuboid(V(0., 1.8, 7.4), V(21., 5., 0.23), 0x203e65);
        for i in 0..40 {
            let x = (i * 37 % 170) as f32 * 0.11 - 9.;
            w.cuboid(
                V(x, 0.75 + (i * 73 % 15) as f32 * 0.11, 7.1),
                V(0.14, 0.14, 0.04),
                if i % 2 == 0 { 0xffc176 } else { 0x7693e4 },
            );
        }
        for i in -4..=4 {
            w.cuboid(V(i as f32 * 2.4, 2.1, 6.45), V(0.11, 5., 0.08), 0xbac0b5);
        }
        w.cuboid(V(0., 4.23, 5.96), V(23., 0.22, 0.63), 0x9dd5cd);
        for side in [-1., 1.] {
            let x = side * 5.52;
            w.cuboid(V(x, 1.83, 2.42), V(3.17, 3.7, 1.24), 0x455576);
            w.cuboid(V(x, 3.95, 2.42), V(3.29, 0.44, 1.34), 0x43ac92);
            for k in 0..5 {
                let p = V(x, 0.14 + k as f32 * 0.735, 1.59);
                w.cuboid(p, V(3.14, 0.12, 0.71), 0xe6dcc6);
                for j in 0..8 {
                    let q = p + V((j as f32 - 3.5) * 0.37, 0.29, 0.);
                    w.cuboid(q, V(0.28, 0.44, 0.39), PALETTE[(j / 2 + k + 2) % 9]);
                    w.cuboid(q - Z * 0.21, V(0.19, 0.13, 0.03), WHITE);
                }
            }
        }
        let pos = V(-2.39 - self.flash * 2.2, 0.11, 0.48);
        let skin = [0xf6c69c, 0xbf805e, 0xffd9aa, 0xe1aa7e][self.done % 4];
        let c = PALETTE[(self.done + 1) % 9];
        w.yaw(pos, 0.13, |w| {
            let h = 0.043 * (s.elapsed * 2.9).cos();
            let head = V(0., 2.24 + h, 0.);
            w.lens(V(0., 1.14, 0.), V(0.64, 0.91, 0.49), c);
            w.pillar(V(0., 1.52, 0.), 0.211, 0.34, skin);
            w.lens(head, V(0.67, 0.7, 0.65), skin);
            w.lens(head + Y * 0.4, V(0.71, 0.43, 0.68), 0x433133);
            if self.done % 2 == 0 {
                w.lens(head + V(0., 0.61, 0.), V(0.72, 0.34, 0.76), 0xf79738);
                w.lens(head + V(0., 0.48, -0.43), V(0.74, 0.077, 0.65), 0xffbd4e);
            }
            for side in [-1., 1.] {
                w.ball(head + V(side * 0.22, 0.01, -0.611), 0.071, INK);
                w.ball(head + V(side * 0.64, -0.03, -0.01), 0.13, skin);
                w.bar(
                    V(side * 0.47, 1.44, 0.),
                    V(side * 0.68, 1.04, -0.47),
                    0.19,
                    c,
                );
                w.ball(V(side * 0.64, 1.02, -0.62), 0.175, skin);
            }
            w.bar(
                head + V(-0.095, -0.202, -0.599),
                head + V(0.095, -0.202, -0.599),
                0.022,
                0xb05a48,
            );
        });
        w.cuboid(V(0., 0.58, -2.07), V(14., 1.16, 2.74), 0xb36b48);
        w.cuboid(V(0., 1.17, -2.07), V(14., 0.13, 2.74), 0xf3ca8c);
        w.cuboid(V(2.94, 1.58, -1.4), V(1.66, 0.73, 1.12), 0x48536b);
        w.cuboid(V(2.94, 1.61, -2.015), V(1.21, 0.47, 0.16), 0x224345);
    }
    fn day(&self, d: &mut Board, s: &State) {
        d.gradient(0x56cfed, 0xffe2a5);
        d.dot(P(696., 106.), 73., 0xffefaa);
        d.rect(0., 205., 960., 152., 0x319fbf);
        for i in 0..37 {
            let p = P(
                (i * 371 % 942) as f32 + (s.elapsed + i as f32).cos() * 6.,
                208. + (i * 79 % 98) as f32,
            );
            d.line(p, p + P(28., 0.), 3., alpha(WHITE, 106));
        }
        d.rect(0., 0., 960., 38., 0xe55347);
        for i in 0..16 {
            let c = if i % 2 == 0 { WHITE } else { 0xea644e };
            d.rect(i as f32 * 60., 0., 60., 51., c);
            d.oval(P(30. + i as f32 * 60., 51.), 30., 19., c);
        }
        let x = 235. - self.flash * 130.;
        let h = 182. + 3. * (s.elapsed * 3.).sin();
        d.oval(P(x, 302.), 75., 75., PALETTE[self.done % 9]);
        d.dot(P(x, h), 69., 0xf6cc94);
        d.oval(P(x, h - 51.), 86., 15., 0xf3a84a);
        d.oval(P(x, h - 63.), 54., 34., 0xf8c355);
        d.rect(x - 49., h - 62., 99., 10., 0xe57640);
        for a in [-1., 1.] {
            d.dot(P(x + 25. * a, h + 1.), 8., INK);
            d.dot(P(x + 26. * a, h - 1.), 2., WHITE);
            d.oval(P(x + a * 41., h + 20.), 8., 5., 0xe49974);
            d.oval(P(x + a * 66., 290.), 21., 26., 0xf6cc94);
        }
        d.curve(
            P(x - 11., h + 21.),
            P(x, h + 35.),
            P(x + 11., h + 21.),
            4.,
            0x86433a,
        );
        d.rect(0., 292., 960., 248., 0xbb7343);
        for i in 0..6 {
            d.rect(0., 293. + i as f32 * 45., 960., 41., 0xe19c61);
        }
    }
}
impl Scene for Store {
    fn controls(&self, en: bool) -> &'static str {
        match self.night {
            true => tr(
                en,
                "按清单顺序点击商品或按 1–6 · 配齐后按空格或点击结账",
                "Click items in order or use 1–6 · Space or click Checkout to serve",
            ),
            false => tr(
                en,
                "从左到右按清单拣货 · 点击或按 1–6 · 选错会扣 2 秒",
                "Read each order left to right · Click or use 1–6 · A wrong pick costs two seconds",
            ),
        }
    }
    fn step(&mut self, s: &mut State) {
        self.wrong = (self.wrong - DT).max(0.);
        self.flash = (self.flash - DT).max(0.);
        self.clock += DT;
        if !self.night && self.clock >= 60. {
            s.finish(false, "营业时间结束", "The shop has closed");
            return;
        }
        let i = &s.input;
        if self.bag == self.order.len() {
            if i.hit(Action) || i.tap && i.origin.rect(432., 249., 351., 50.) {
                self.serve(s);
            }
            return;
        }
        let mut selected = i.digit().filter(|k| (1..=6).contains(k)).map(|n| n - 1);
        if i.tap {
            selected = i.origin.grid(41., 337., 147., 165., 6, 1);
        }
        if let Some(k) = selected {
            if k == self.order[self.bag] {
                self.bag += 1;
                s.sound(64 + 2 * self.bag as u8, 0.17, 0., 0);
                if self.bag == self.order.len() && !self.night {
                    self.serve(s);
                }
            } else {
                self.wrong = 0.46;
                if !self.night {
                    self.clock += 2.;
                }
                s.sound(45, 0.17, 0., 2);
            }
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        if self.night {
            self.evening(d, s)
        } else {
            self.day(d, s)
        }
        d.pill(
            20.,
            17.,
            &format!(
                "{}  {} / {}",
                s.t("完成订单", "Served"),
                self.done,
                self.goal()
            ),
            AQUA,
        );
        if !self.night {
            d.pill(
                812.,
                17.,
                &format!("{:02} s", (60. - self.clock).max(0.).ceil()),
                GOLD,
            );
        }
        d.card(
            366.,
            84.,
            487.,
            150.,
            19.,
            if self.wrong > 0. { 0xffc3b5 } else { WHITE },
        );
        d.left(P(394., 111.), s.t("顾客清单", "Order"), 17., INK);
        d.right(
            P(825., 111.),
            &format!("{} / {}", self.bag, self.order.len()),
            17.,
            INK,
        );
        for (k, &item) in self.order.iter().enumerate() {
            let x = 609. + (k as f32 + 0.5 - self.order.len() as f32 * 0.5) * 87.;
            d.round(
                x - 39.,
                136.,
                78.,
                81.,
                11.,
                if k < self.bag {
                    0xd2efd7
                } else if k == self.bag {
                    0xffdc93
                } else {
                    0xe9edf0
                },
            );
            product(d, P(x, 177.), item, 29.);
            if k < self.bag {
                d.dot(P(x + 26., 198.), 11., 0x369861);
                d.stroke(
                    &[P(x + 21., 198.), P(x + 25., 202.), P(x + 32., 193.)],
                    2.,
                    WHITE,
                );
            }
        }
        if self.night {
            d.button(
                432.,
                249.,
                351.,
                48.,
                s.t("结账  Space", "Checkout  Space"),
                if self.bag == self.order.len() {
                    AQUA
                } else {
                    0xbec5c8
                },
            );
        } else if self.wrong > 0. {
            d.pill(552., 245., "−2 s", RED);
        }
        for k in 0..6 {
            let x = 114. + k as f32 * 147.;
            d.card(x - 66., 337., 132., 165., 15., 0xffefd0);
            d.round(x - 58., 345., 116., 117., 12., WHITE);
            product(d, P(x, 404.), k, 43.);
            let name = if s.en {
                ["Milk", "Rice", "Berry", "Bread", "Gelato", "Crisps"][k]
            } else {
                ["牛奶", "饭团", "草莓", "面包", "冰淇淋", "薯片"][k]
            };
            d.text(P(x, 481.), &format!("{}  {name}", k + 1), 16., INK);
        }
    }
}

const MUSIC: [usize; 40] = [
    0, 1, 2, 1, 3, 2, 1, 0, 2, 3, 2, 1, 0, 0, 2, 1, 3, 2, 0, 1, 2, 2, 1, 0, 0, 3, 1, 2, 3, 2, 1, 0,
    2, 0, 2, 3, 1, 3, 2, 0,
];
const SWATCH: [u32; 4] = [0xef7c8b, 0x7ddacc, 0xffc358, 0xa997fa];
struct Chorus {
    notes: [u8; 40],
    last: i32,
    hits: usize,
    misses: usize,
    flash: [f32; 4],
    combo: usize,
}
impl Chorus {
    fn new() -> Self {
        Self {
            notes: [0; 40],
            last: -1,
            hits: 0,
            misses: 0,
            flash: [0.; 4],
            combo: 0,
        }
    }
    fn time(k: usize) -> f32 {
        1.8 + k as f32 * 0.435
    }
    fn lane(k: usize) -> f32 {
        231. + 166. * k as f32
    }
    fn concert(&self, d: &mut Board, s: &State) {
        d.gradient(0x151739, 0x2c1b44);
        for i in 0..111 {
            d.dot(
                P((i * 173 % 960) as f32, (i * 137 % 277) as f32),
                0.7 + (i % 3) as f32 * 0.37,
                alpha(WHITE, 130),
            );
        }
        d.dot(P(808., 73.), 45., 0xffeec4);
        d.dot(P(823., 65.), 42., 0x18183a);
        for i in 0..4 {
            let x = Self::lane(i);
            let c = SWATCH[i];
            d.poly(
                &[
                    P(x - 74., 249.),
                    P(x - 8., 20.),
                    P(x + 8., 20.),
                    P(x + 74., 249.),
                ],
                alpha(c, 18),
            );
        }
        let camera = Camera::at(V(0., 1.64, -9.), V(0., 0.18, 0.), 637.);
        let mut w = World::new(d, camera, 0x513c6c, 40.);
        w.cuboid(V(0., -0.22, 0.), V(18., 0.47, 4.2), 0x72435c);
        for k in 0..4 {
            let x = (k as f32 - 1.5) * 2.34;
            let c = SWATCH[k];
            let amount = self.flash[k] * 4.;
            let h = 0.062 * (s.elapsed * 5.2 + k as f32).cos() + amount * 0.19;
            let p = V(x, 0., 0.);
            w.pillar(p, 1.04, 0.16, dark(c, 0.22));
            w.group(
                p + Y * (1.12 + h),
                0.,
                0.,
                0.068 * (k as f32 + s.elapsed * 3.2).cos(),
                |w| {
                    for side in [-1., 1.] {
                        w.group(
                            V(side * 0.46, 0.35, 0.22),
                            -side * (0.27 + 0.23 * (s.elapsed * 6.).sin()),
                            0.,
                            side * (-0.44 + amount * 0.22),
                            |w| {
                                w.lens(Y * 0.36, V(0.44, 0.72, 0.16), c);
                                w.lens(V(0., -0.32, 0.), V(0.4, 0.49, 0.14), dark(c, 0.16));
                                w.ball(V(0., 0.54, -0.11), 0.15, light(c, 0.58));
                            },
                        );
                        w.bar(
                            V(side * 0.14, 0.77, 0.),
                            V(side * 0.32, 1.29, 0.),
                            0.026,
                            GOLD,
                        );
                        w.ball(V(side * 0.32, 1.29, 0.), 0.074, WHITE);
                    }
                    w.lens(-Y * 0.17, V(0.34, 0.61, 0.34), 0xbda9aa);
                    w.ball(Y * 0.56, 0.48, 0xffedc5);
                    for a in [-1., 1.] {
                        w.ball(V(0.18 * a, 0.57, -0.436), 0.081, INK);
                    }
                    w.cuboid(V(0., 0.14, -0.25), V(0.55, 0.14, 0.19), c);
                    match k {
                        0 => {
                            w.pillar(V(0., -0.72, -0.4), 0.45, 0.56, 0xd44b52);
                            w.pillar(V(0., -0.15, -0.4), 0.48, 0.054, WHITE);
                            for side in [-1., 1.] {
                                w.bar(
                                    V(0.56 * side, 0.27, -0.41),
                                    V(0.17 * side, -0.04 + amount * 0.23, -0.55),
                                    0.041,
                                    GOLD,
                                );
                            }
                        }
                        1 => {
                            w.lens(V(0., -0.24, -0.51), V(0.36, 0.47, 0.17), 0xc97437);
                            w.bar(V(0., -0.16, -0.53), V(0.56, 0.62, -0.55), 0.069, 0x65331f);
                            w.bar(
                                V(-0.53, 0.12, -0.73),
                                V(0.42, -0.37 + amount * 0.22, -0.76),
                                0.025,
                                WHITE,
                            );
                        }
                        2 => {
                            w.tube(
                                V(-0.06, 0.29, -0.52),
                                V(-0.42, 0.11, -1.26),
                                0.074,
                                0.33,
                                12,
                                0xffb139,
                            );
                            w.bar(V(0.33, -0.3, -0.51), V(0., 0.17, -0.62), 0.064, GOLD);
                        }
                        _ => {
                            for j in 0..6 {
                                let x = j as f32 * 0.15 - 0.39;
                                w.cuboid(
                                    V(x, -0.26, -0.58),
                                    V(0.14, 0.13, 0.67 - j as f32 * 0.05),
                                    PALETTE[j],
                                );
                            }
                            w.bar(
                                V(-0.42, 0.21, -0.54),
                                V(0.13, -0.14 + amount * 0.3, -0.63),
                                0.036,
                                WHITE,
                            );
                        }
                    }
                },
            );
        }
    }
}
impl Scene for Chorus {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "灯点到达下方圆环时按 1–4 或点对应音轨 · 命中 70% 过关",
            "Use 1–4 or tap a lane when a note meets the ring · Match at least 70%",
        )
    }
    fn step(&mut self, s: &mut State) {
        let beat = ((s.elapsed - 0.06) / 0.435).floor() as i32;
        if beat > self.last {
            self.last = beat;
            s.sound(if beat % 4 == 0 { 42 } else { 49 }, 0.115, 0., 2);
        }
        for t in &mut self.flash {
            *t = (*t - DT).max(0.);
        }
        let mut selected = s
            .input
            .digit()
            .filter(|k| (1..=4).contains(k))
            .map(|k| k - 1);
        if s.input.tap {
            selected = s.input.origin.grid(148., 24., 166., 495., 4, 1);
        }
        if let Some(k) = selected {
            let next = (0..40).find(|&i| {
                self.notes[i] == 0 && MUSIC[i] == k && (Self::time(i) - s.elapsed).abs() <= 0.164
            });
            self.flash[k] = 0.25;
            if let Some(i) = next {
                self.notes[i] = 1;
                self.hits += 1;
                self.combo += 1;
                s.sound([60, 64, 67, 72][k], 0.51, 0., k as u8);
                s.burst(P(Self::lane(k), 435.), SWATCH[k], 9);
            } else {
                self.combo = 0;
                s.sound(43, 0.07, 0., 2);
            }
        }
        for (k, n) in self.notes.iter_mut().enumerate() {
            if *n == 0 && Self::time(k) + 0.164 < s.elapsed {
                self.combo = 0;
                *n = 2;
                self.misses += 1;
            }
        }
        if self.hits + self.misses == 40 {
            let score = self.hits * 100 / 40;
            s.finish(
                score >= 70,
                &format!("命中 {} / 40 · {score}%", self.hits),
                &format!("{} / 40 notes · {score}%", self.hits),
            );
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        self.concert(d, s);
        for (lane, &col) in SWATCH.iter().enumerate() {
            let x = Self::lane(lane);
            d.round(x - 78., 270., 156., 238., 16., alpha(0x130f37, 228));
            d.round(x - 73., 275., 146., 228., 14., alpha(col, 23));
            d.line(P(x, 280.), P(x, 451.), 1.6, alpha(col, 86));
            if self.flash[lane] > 0. {
                d.glow(P(x, 434.), 57., col);
            }
            d.ring(P(x, 434.), 24., 3.1, col);
            d.text(P(x, 482.), &(lane + 1).to_string(), 19., WHITE);
        }
        for (i, &lane) in MUSIC.iter().enumerate() {
            if self.notes[i] != 0 {
                continue;
            }
            let y = 434. - (Self::time(i) - s.elapsed) * 154.;
            if !(277.0..=490.0).contains(&y) {
                continue;
            }
            let p = P(Self::lane(lane), y);
            d.glow(p, 37., SWATCH[lane]);
            d.dot(p, 16., SWATCH[lane]);
            d.star(p, 10., WHITE);
        }
        d.hud(
            &format!("{}   {} / 40", s.t("命中", "Hits"), self.hits),
            &format!("{}   {}", s.t("连击", "Combo"), self.combo),
        );
        d.meter(322., 36., 306., 7., s.elapsed / 18.92, 0xf99b97);
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn play_to_close() {
        for id in ["nocturne", "kiosk", "konbini"] {
            let mut s = State::new(false, 0, 32);
            s.phase = Phase::Running;
            if id == "nocturne" {
                let mut g = Chorus::new();
                for _ in 0..1300 {
                    s.elapsed += DT;
                    for (i, &lane) in MUSIC.iter().enumerate() {
                        if (s.elapsed - Chorus::time(i)).abs() <= DT * 0.5 {
                            let key = [One, Two, Three, Four][lane];
                            s.input.key(key, true);
                            s.input.key(key, false);
                        }
                    }
                    g.step(&mut s);
                    s.input.reset();
                    if s.phase != Phase::Running {
                        break;
                    }
                }
                assert_eq!(g.hits, 40);
            } else {
                let mut g = Store::new(id == "konbini", &mut s);
                while s.phase == Phase::Running {
                    s.input.tap = true;
                    s.input.origin = if g.bag < g.order.len() {
                        P(112. + 147. * g.order[g.bag] as f32, 404.)
                    } else {
                        P(482., 275.)
                    };
                    g.step(&mut s);
                    assert!(g.clock < 10.);
                }
            }
            assert_eq!(s.phase, Phase::Won);
        }
    }
}
