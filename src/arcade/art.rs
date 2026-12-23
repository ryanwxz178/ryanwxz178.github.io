use super::{HEIGHT, PI, TAU, WIDTH};
use image::RgbaImage;
use resvg::usvg::fontdb;
use std::{
    cell::RefCell,
    collections::HashMap,
    ops::{Add, AddAssign, Div, Mul, MulAssign, Neg, Sub, SubAssign},
    sync::LazyLock,
};
use tiny_skia::{
    FillRule, LineCap, LineJoin, Paint, Path, PathBuilder as PathPen, Pixmap, Rect, Stroke,
    Transform,
};
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct P(pub f32, pub f32);
impl Add for P {
    type Output = P;
    fn add(self, b: P) -> P {
        P(self.0 + b.0, self.1 + b.1)
    }
}
impl Sub for P {
    type Output = P;
    fn sub(self, b: P) -> P {
        P(self.0 - b.0, self.1 - b.1)
    }
}
impl Neg for P {
    type Output = P;
    fn neg(self) -> P {
        P(-self.0, -self.1)
    }
}
impl Mul<f32> for P {
    type Output = P;
    fn mul(self, s: f32) -> P {
        P(self.0 * s, self.1 * s)
    }
}
impl Div<f32> for P {
    type Output = P;
    fn div(self, s: f32) -> P {
        P(self.0 / s, self.1 / s)
    }
}
impl AddAssign for P {
    fn add_assign(&mut self, b: P) {
        *self = *self + b
    }
}
impl SubAssign for P {
    fn sub_assign(&mut self, b: P) {
        *self = *self - b
    }
}
impl MulAssign<f32> for P {
    fn mul_assign(&mut self, b: f32) {
        *self = *self * b
    }
}
impl P {
    pub const ZERO: P = P(0., 0.);
    pub fn polar(angle: f32, r: f32) -> P {
        P(angle.cos() * r, angle.sin() * r)
    }
    pub fn rot(self, a: f32) -> P {
        let (s, c) = a.sin_cos();
        P(c * self.0 - s * self.1, s * self.0 + c * self.1)
    }
    pub fn dot(self, b: P) -> f32 {
        self.0 * b.0 + self.1 * b.1
    }
    pub fn len(self) -> f32 {
        self.dot(self).sqrt()
    }
    pub fn unit(self) -> P {
        self / self.len().max(1e-6)
    }
    pub fn dist(self, b: P) -> f32 {
        (self - b).len()
    }
    pub fn mix(self, b: P, t: f32) -> P {
        self + (b - self) * t
    }
    pub fn polar_angle(self) -> f32 {
        self.1.atan2(self.0)
    }
    pub fn rect(self, x: f32, y: f32, w: f32, h: f32) -> bool {
        self.0 >= x && self.0 < x + w && self.1 >= y && self.1 < y + h
    }
    pub fn grid(self, x: f32, y: f32, dx: f32, dy: f32, w: usize, h: usize) -> Option<usize> {
        self.rect(x, y, dx * w as f32, dy * h as f32).then(|| {
            (((self.1 - y) / dy) as usize).min(h - 1) * w
                + (((self.0 - x) / dx) as usize).min(w - 1)
        })
    }
    pub fn clamp(self, left: f32, top: f32, right: f32, bottom: f32) -> P {
        P(self.0.clamp(left, right), self.1.clamp(top, bottom))
    }
    pub fn to_segment(self, a: P, b: P) -> f32 {
        let u = b - a;
        self.dist(a + u * ((self - a).dot(u) / u.dot(u).max(1e-9)).clamp(0., 1.))
    }
}
/// RGB literals are opaque. The high byte holds the amount of transparency.
pub fn alpha(c: u32, opacity: u8) -> u32 {
    (c & 0xffffff) | (((255 - opacity) as u32) << 24)
}
pub fn rgb(c: u32) -> [u8; 3] {
    [(c >> 16) as u8, (c >> 8) as u8, c as u8]
}
pub fn color([r, g, b]: [u8; 3]) -> u32 {
    ((r as u32) << 16) | ((g as u32) << 8) | b as u32
}
pub fn mix(a: u32, b: u32, t: f32) -> u32 {
    let a = rgb(a);
    let b = rgb(b);
    let t = t.clamp(0., 1.);
    color(std::array::from_fn(|k| {
        (a[k] as f32 + (b[k] as f32 - a[k] as f32) * t) as u8
    }))
}
pub fn dark(c: u32, t: f32) -> u32 {
    mix(c, 0x101a35, t)
}
pub fn light(c: u32, t: f32) -> u32 {
    mix(c, 0xfff9ed, t)
}
fn paint(c: u32) -> Paint<'static> {
    let [r, g, b] = rgb(c);
    let mut p = Paint::default();
    p.set_color_rgba8(r, g, b, 255 - (c >> 24) as u8);
    p
}
pub const INK: u32 = 0x152940;
pub const WHITE: u32 = 0xfffcf1;
pub const GOLD: u32 = 0xffc657;
pub const AQUA: u32 = 0x56e1cd;
pub const RED: u32 = 0xff6552;
pub const BLUE: u32 = 0x3782ee;
pub const LEAF: u32 = 0x48b778;
pub const PALETTE: [u32; 9] = [
    RED, 0x3295ef, GOLD, 0x43c496, 0xa286ef, 0xea659a, 0x28cada, 0xff9240, 0x6d79ae,
];
pub struct Board {
    pub buf: Pixmap,
}
impl Board {
    pub fn new() -> Self {
        Self {
            buf: Pixmap::new(WIDTH, HEIGHT).expect("fixed framebuffer"),
        }
    }
    pub fn finish(self) -> RgbaImage {
        RgbaImage::from_raw(WIDTH, HEIGHT, self.buf.take()).unwrap()
    }
    pub fn bg(&mut self, c: u32) {
        let [r, g, b] = rgb(c);
        self.buf.fill(tiny_skia::Color::from_rgba8(r, g, b, 255));
    }
    pub fn gradient(&mut self, a: u32, b: u32) {
        for (y, line) in self
            .buf
            .data_mut()
            .chunks_exact_mut(WIDTH as usize * 4)
            .enumerate()
        {
            let [r, g, b] = rgb(mix(a, b, y as f32 / HEIGHT as f32));
            for pixel in line.chunks_exact_mut(4) {
                pixel.copy_from_slice(&[r, g, b, 255]);
            }
        }
    }
    fn fill(&mut self, path: Option<Path>, c: u32) {
        if let Some(path) = path {
            self.buf.fill_path(
                &path,
                &paint(c),
                FillRule::Winding,
                Transform::identity(),
                None,
            );
        }
    }
    fn edge(&mut self, path: Option<Path>, width: f32, c: u32) {
        if width <= 0. {
            return;
        }
        let style = Stroke {
            width,
            line_cap: LineCap::Round,
            line_join: LineJoin::Round,
            ..Default::default()
        };
        if let Some(path) = path {
            self.buf
                .stroke_path(&path, &paint(c), &style, Transform::identity(), None);
        }
    }
    pub fn rect(&mut self, x: f32, y: f32, w: f32, h: f32, c: u32) {
        if let Some(rect) = Rect::from_xywh(x, y, w, h) {
            self.buf
                .fill_rect(rect, &paint(c), Transform::identity(), None);
        }
    }
    pub fn round(&mut self, x: f32, y: f32, w: f32, h: f32, r: f32, c: u32) {
        if w <= 0. || h <= 0. {
            return;
        }
        let r = r.min(w * 0.5).min(h * 0.5);
        if r <= 0.1 {
            self.rect(x, y, w, h, c);
            return;
        }
        let (u, v) = (x + w, y + h);
        let k = r * 0.447715;
        let mut p = PathPen::new();
        p.move_to(x + r, y);
        p.line_to(u - r, y);
        p.cubic_to(u - k, y, u, y + k, u, y + r);
        p.line_to(u, v - r);
        p.cubic_to(u, v - k, u - k, v, u - r, v);
        p.line_to(x + r, v);
        p.cubic_to(x + k, v, x, v - k, x, v - r);
        p.line_to(x, y + r);
        p.cubic_to(x, y + k, x + k, y, x + r, y);
        p.close();
        self.fill(p.finish(), c);
    }
    pub fn card(&mut self, x: f32, y: f32, w: f32, h: f32, r: f32, c: u32) {
        self.round(x, y + 4., w, h, r, alpha(INK, 39));
        self.round(x, y, w, h, r, c)
    }
    pub fn dot(&mut self, p: P, r: f32, c: u32) {
        self.fill(PathPen::from_circle(p.0, p.1, r), c)
    }
    pub fn oval(&mut self, p: P, rx: f32, ry: f32, c: u32) {
        self.fill(
            Rect::from_xywh(p.0 - rx, p.1 - ry, rx * 2., ry * 2.).and_then(PathPen::from_oval),
            c,
        )
    }
    pub fn ring(&mut self, p: P, r: f32, w: f32, c: u32) {
        self.edge(PathPen::from_circle(p.0, p.1, r), w, c)
    }
    pub fn line(&mut self, a: P, b: P, width: f32, c: u32) {
        let mut path = PathPen::new();
        path.move_to(a.0, a.1);
        path.line_to(b.0, b.1);
        self.edge(path.finish(), width, c)
    }
    pub fn curve(&mut self, a: P, b: P, z: P, w: f32, c: u32) {
        let mut p = PathPen::new();
        p.move_to(a.0, a.1);
        p.quad_to(b.0, b.1, z.0, z.1);
        self.edge(p.finish(), w, c);
    }
    pub fn poly(&mut self, points: &[P], c: u32) {
        if points.len() < 3 {
            return;
        }
        let mut path = PathPen::new();
        path.move_to(points[0].0, points[0].1);
        for &P(x, y) in &points[1..] {
            path.line_to(x, y);
        }
        path.close();
        self.fill(path.finish(), c)
    }
    pub fn stroke(&mut self, points: &[P], w: f32, c: u32) {
        let Some(&a) = points.first() else { return };
        let mut path = PathPen::new();
        path.move_to(a.0, a.1);
        for &P(x, y) in &points[1..] {
            path.line_to(x, y);
        }
        self.edge(path.finish(), w, c)
    }
    pub fn ngon(&mut self, p: P, r: f32, n: usize, a: f32, c: u32) {
        self.poly(
            &(0..n)
                .map(|i| p + P::polar(a + i as f32 * TAU / n as f32, r))
                .collect::<Vec<_>>(),
            c,
        )
    }
    pub fn star(&mut self, p: P, r: f32, c: u32) {
        let pts: [P; 10] = std::array::from_fn(|i| {
            p + P::polar(
                i as f32 * TAU / 10. - PI / 2.,
                if i % 2 == 0 { r } else { r * 0.51 },
            )
        });
        self.poly(&pts, c);
        self.poly(&[pts[0], pts[9], p, pts[1]], light(c, 0.46));
    }
    pub fn glow(&mut self, p: P, r: f32, c: u32) {
        for i in (1..=5).rev() {
            self.dot(p, r * i as f32 / 5., alpha(c, if i == 1 { 62 } else { 12 }));
        }
    }
    pub fn meter(&mut self, x: f32, y: f32, w: f32, h: f32, level: f32, c: u32) {
        self.round(x, y, w, h, h * 0.5, alpha(INK, 92));
        self.round(x, y, w * level.clamp(0., 1.), h, h * 0.5, c)
    }
    pub fn width(&self, s: &str, size: f32) -> f32 {
        GLYPHS.with_borrow_mut(|cache| s.chars().map(|ch| glyph(cache, ch).advance * size).sum())
    }
    pub fn text(&mut self, p: P, s: &str, size: f32, c: u32) {
        self.label(p, s, size, c, 0.5)
    }
    pub fn left(&mut self, p: P, s: &str, size: f32, c: u32) {
        self.label(p, s, size, c, 0.)
    }
    pub fn right(&mut self, p: P, s: &str, size: f32, c: u32) {
        self.label(p, s, size, c, 1.)
    }
    fn label(&mut self, p: P, s: &str, size: f32, c: u32, align: f32) {
        let mut x = p.0 - self.width(s, size) * align;
        let y = p.1 + size * 0.35;
        let ink = paint(c);
        GLYPHS.with_borrow_mut(|cache| {
            for ch in s.chars() {
                let glyph = glyph(cache, ch);
                if let Some(path) = &glyph.path {
                    let scale = size * glyph.scale;
                    self.buf.fill_path(
                        path,
                        &ink,
                        FillRule::Winding,
                        Transform::from_row(scale, 0., 0., -scale, x, y),
                        None,
                    );
                }
                x += glyph.advance * size;
            }
        });
    }
    pub fn pill(&mut self, x: f32, y: f32, text: &str, c: u32) -> f32 {
        let width = self.width(text, 18.) + 48.;
        self.round(x, y, width, 38., 19., alpha(0x101c34, 222));
        self.dot(P(x + 18., y + 19.), 5., c);
        self.left(P(x + 32., y + 19.), text, 18., WHITE);
        width
    }
    pub fn hud(&mut self, left: &str, right: &str) {
        self.pill(20., 18., left, AQUA);
        self.pill(892. - self.width(right, 18.), 18., right, GOLD);
    }
    pub fn button(&mut self, x: f32, y: f32, w: f32, h: f32, text: &str, c: u32) {
        self.round(x, y + 3., w, h, 10., dark(c, 0.34));
        self.round(x, y, w, h, 10., c);
        self.text(
            P(x + w / 2., y + h / 2.),
            text,
            17f32.min((w - 14.) / self.width(text, 1.).max(1.)),
            if c == INK { WHITE } else { INK },
        );
    }
}
struct Outline(PathPen);
impl ttf_parser::OutlineBuilder for Outline {
    fn move_to(&mut self, x: f32, y: f32) {
        self.0.move_to(x, y);
    }
    fn line_to(&mut self, x: f32, y: f32) {
        self.0.line_to(x, y);
    }
    fn quad_to(&mut self, x1: f32, y1: f32, x: f32, y: f32) {
        self.0.quad_to(x1, y1, x, y);
    }
    fn curve_to(&mut self, x1: f32, y1: f32, x2: f32, y2: f32, x: f32, y: f32) {
        self.0.cubic_to(x1, y1, x2, y2, x, y);
    }
    fn close(&mut self) {
        self.0.close();
    }
}
struct Fonts {
    db: fontdb::Database,
    preferred: Vec<fontdb::ID>,
}
static FONTS: LazyLock<Fonts> = LazyLock::new(|| {
    let mut db = fontdb::Database::new();
    db.load_system_fonts();
    let mut preferred = vec![];
    for family in [
        "Avenir Next",
        "Segoe UI",
        "DejaVu Sans",
        "Arial",
        "PingFang SC",
        "Microsoft YaHei",
        "Noto Sans CJK SC",
        "WenQuanYi Zen Hei",
        "Noto Sans SC",
        "Noto Sans CJK JP",
    ] {
        if let Some(id) = db.query(&fontdb::Query {
            families: &[fontdb::Family::Name(family)],
            weight: fontdb::Weight::SEMIBOLD,
            ..Default::default()
        }) {
            preferred.push(id);
        }
    }
    if preferred.is_empty() {
        preferred.extend(db.faces().take(12).map(|f| f.id));
    }
    Fonts { db, preferred }
});
struct Glyph {
    path: Option<Path>,
    scale: f32,
    advance: f32,
}
thread_local! {static GLYPHS:RefCell<HashMap<char,Glyph>>=RefCell::new(HashMap::new());}
fn glyph(cache: &mut HashMap<char, Glyph>, ch: char) -> &Glyph {
    cache.entry(ch).or_insert_with(|| {
        for &id in &FONTS.preferred {
            if let Some(Some(glyph)) = FONTS.db.with_face_data(id, |data, i| {
                let face = ttf_parser::Face::parse(data, i).ok()?;
                let idx = face.glyph_index(ch)?;
                let scale = 1. / face.units_per_em() as f32;
                let mut outline = Outline(PathPen::new());
                face.outline_glyph(idx, &mut outline);
                let advance = face.glyph_hor_advance(idx)? as f32 * scale;
                Some(Glyph {
                    path: outline.0.finish(),
                    scale,
                    advance,
                })
            }) {
                return glyph;
            }
        }
        Glyph {
            path: None,
            scale: 1.,
            advance: 0.5,
        }
    })
}

pub fn ocean(d: &mut Board, time: f32, sky: u32, deep: u32) {
    d.gradient(sky, deep);
    for i in 0..8 {
        let x = (i as f32 * 179.) - 142. + 12. * (time * 0.48 + i as f32).sin();
        d.poly(
            &[
                P(x, 0.),
                P(x + 87., 0.),
                P(x - 92., 510.),
                P(x - 256., 510.),
            ],
            alpha(0xf5ffe8, 12),
        );
    }
    for i in 0..34 {
        let t = i as f32;
        let x = (i * 233 % 947) as f32 + 9. * (t + time).sin();
        let y = 557. - (t * 61. + time * (19. + t % 13.)).rem_euclid(587.);
        d.ring(P(x, y), 3. + t % 12., 1.5, alpha(WHITE, 59));
        d.dot(P(x - 1., y - 1. - t % 8.), 1.2, alpha(WHITE, 85));
    }
    for i in 0..8 {
        let x = if i < 4 {
            i as f32 * 38.
        } else {
            960. - (i - 4) as f32 * 32.
        };
        for k in -3..4 {
            let shift = k as f32 * 13.;
            let p = P(x, 550.);
            let q = P(
                x + shift + 11. * (time + i as f32).sin(),
                435. + shift.abs() + (i % 3) as f32 * 15.,
            );
            d.curve(
                p,
                P(x + shift - 14., 491.),
                q,
                10.,
                if k % 2 == 0 { 0x186477 } else { 0x247f82 },
            );
        }
        d.oval(P(x - 5., 548.), 41., 26., 0x28536f);
    }
}
/// Small original reef pictograms used in the card games.
pub fn sea_icon(d: &mut Board, p: P, r: f32, kind: usize) {
    let q = |x: f32, y: f32| p + P(x * r, y * r);
    let eye = |d: &mut Board, t: P| {
        d.dot(t, r * 0.107, INK);
        d.dot(t + P(r * 0.023, -r * 0.035), r * 0.034, WHITE);
    };
    match kind % 12 {
        0 => {
            d.poly(&[q(-0.32, 0.), q(-0.91, -0.56), q(-0.91, 0.56)], 0xe15c35);
            d.oval(q(0.09, 0.), r * 0.77, r * 0.57, 0xff8a34);
            for x in [-0.29, 0.14] {
                d.curve(q(x, -0.42), q(x - 0.19, 0.), q(x, 0.42), r * 0.15, WHITE);
            }
            d.oval(q(-0.12, 0.21), 0.28 * r, 0.16 * r, 0xd45231);
            eye(d, q(0.55, -0.08));
        }
        1 => {
            for a in [0.72, 2.42, 3.86, 5.56] {
                d.oval(p + P::polar(a, r * 0.78), r * 0.23, r * 0.22, 0x39ac80);
            }
            d.dot(p, r * 0.64, 0x20755f);
            d.ngon(p, r * 0.48, 6, 0., 0x92ca56);
            for i in 0..6 {
                d.dot(
                    p + P::polar(i as f32 * TAU / 6., r * 0.38),
                    r * 0.07,
                    0x487e4a,
                );
            }
            d.dot(q(0.69, 0.), r * 0.31, 0x4fc695);
            eye(d, q(0.78, -0.09));
        }
        2 => {
            d.star(p, r, 0xe8683b);
            for i in 0..5 {
                d.dot(
                    p + P::polar(i as f32 * TAU / 5. - PI / 2., r * 0.57),
                    0.06 * r,
                    0xffdd84,
                );
            }
            eye(d, q(-0.19, -0.03));
            eye(d, q(0.19, -0.03));
            d.curve(q(-0.11, 0.15), q(0., 0.29), q(0.11, 0.15), r * 0.04, INK);
        }
        3 => {
            for k in -2..=2 {
                let x = k as f32 * 0.32;
                d.curve(
                    q(x * 0.8, 0.),
                    q(x - 0.19, 1.06),
                    q(x + 0.12, 0.55),
                    r * 0.24,
                    0x9454bd,
                );
            }
            d.oval(q(0., -0.24), r * 0.76, r * 0.65, 0xb27edc);
            d.oval(q(-0.2, -0.65), 0.22 * r, 0.089 * r, 0xd6b4ee);
            eye(d, q(-0.27, -0.19));
            eye(d, q(0.27, -0.19));
        }
        4 => {
            for side in [-1., 1.] {
                for i in 0..3 {
                    let y = 0.07 + 0.2 * i as f32;
                    d.line(
                        q(side * 0.27, y),
                        q(side * (0.9 - y * 0.4), y + 0.2),
                        r * 0.13,
                        0xc43830,
                    );
                }
                d.line(
                    q(side * 0.31, 0.19),
                    q(side * 0.73, -0.4),
                    r * 0.13,
                    0xc43830,
                );
                d.dot(q(side * 0.72, -0.37), r * 0.255, 0xf65043);
                d.poly(
                    &[
                        q(side * 0.72, -0.34),
                        q(side * 0.6, -0.76),
                        q(side * 0.87, -0.7),
                    ],
                    WHITE,
                );
            }
            d.oval(q(0., 0.16), r * 0.62, r * 0.45, 0xec4937);
            for x in [-0.25, 0.25] {
                d.dot(q(x, -0.22), 0.19 * r, 0xe63c2f);
                eye(d, q(x, -0.23));
            }
        }
        5 => {
            d.oval(q(0., 0.24), r * 0.85, r * 0.45, 0x3c98ce);
            d.poly(
                &[
                    q(-0.41, 0.35),
                    q(-0.95, -0.29),
                    q(-0.91, 0.16),
                    q(-0.65, 0.38),
                ],
                0x3178ab,
            );
            d.curve(
                q(-0.39, 0.51),
                q(0.22, 0.76),
                q(0.71, 0.4),
                r * 0.14,
                0xbdedee,
            );
            for x in [-1., 1.] {
                d.curve(
                    q(0.15, -0.28),
                    q(0.1, -0.97),
                    q(0.1 + x * 0.36, -0.67),
                    0.11 * r,
                    0x45b7e4,
                );
            }
            eye(d, q(0.49, 0.19));
        }
        6 => {
            for i in 0..8 {
                let a = TAU * i as f32 / 8.;
                d.poly(
                    &[
                        p + P::polar(a, r),
                        p + P::polar(a + 0.4, r * 0.52),
                        p + P::polar(a - 0.4, r * 0.52),
                    ],
                    0xd3881f,
                );
            }
            d.dot(p, r * 0.73, 0xf5bd36);
            d.oval(q(0., 0.28), r * 0.59, r * 0.41, 0xffe8a7);
            eye(d, q(-0.32, -0.09));
            eye(d, q(0.32, -0.09));
            d.ring(q(0., 0.14), 0.12 * r, 0.085 * r, 0xe97433);
        }
        7 => {
            for i in -3..=3 {
                let x = i as f32 * 0.22;
                d.curve(
                    q(0., 0.53),
                    q(x * 0.83, -0.09),
                    q(x, -0.63 + x * x),
                    0.44 * r,
                    0xe25c90,
                );
                d.line(q(0., 0.57), q(x, -0.58 + x * x), 0.07 * r, 0xfca8b6);
            }
            d.oval(q(0., 0.68), 0.43 * r, 0.14 * r, 0xb8487a);
            d.dot(q(0., 0.2), 0.29 * r, 0xffefcb);
            d.dot(q(-0.09, 0.1), 0.095 * r, WHITE);
        }
        8 => {
            d.oval(q(0., -0.13), 0.73 * r, 0.82 * r, INK);
            d.oval(q(0., 0.12), 0.56 * r, 0.58 * r, 0xe5eeec);
            for a in [-0.23, 0.23] {
                d.dot(q(a, -0.22), 0.22 * r, WHITE);
                eye(d, q(a, -0.22));
                d.oval(q(a, 0.73), 0.24 * r, 0.11 * r, 0xf29d26);
            }
            d.ngon(q(0., -0.01), r * 0.19, 3, PI / 2., 0xff992e);
        }
        9 => {
            d.poly(
                &[
                    q(-0.94, 0.),
                    q(-0.13, -0.62),
                    q(0.93, -0.26),
                    q(0.27, 0.47),
                    q(-0.22, 0.56),
                ],
                0x338c9b,
            );
            d.curve(
                q(0.1, 0.3),
                q(-0.2, 0.78),
                q(0.58, 0.93),
                0.10 * r,
                0x135275,
            );
            eye(d, q(-0.21, -0.08));
            eye(d, q(0.16, -0.14));
        }
        10 => {
            for k in -2..=2 {
                let x = k as f32 * 0.26;
                d.curve(
                    q(x, 0.04),
                    q(x + 0.34, 0.56),
                    q(x, 0.83),
                    0.105 * r,
                    0x427ad7,
                );
            }
            d.oval(q(0., -0.31), r * 0.78, r * 0.57, 0x528ee8);
            eye(d, q(-0.32, -0.26));
            eye(d, q(0.32, -0.26));
        }
        _ => {
            d.dot(q(-0.19, 0.), 0.68 * r, 0xd6ae8c);
            d.oval(q(0.06, 0.27), 0.8 * r, 0.39 * r, 0xf5d9ad);
            d.dot(q(0.37, 0.12), 0.16 * r, INK);
            eye(d, q(-0.09, -0.17));
            for i in 0..3 {
                let y = i as f32 * 0.14;
                d.line(q(0.02, y + 0.16), q(-0.83, y + 0.04), 0.036 * r, 0x795543);
            }
        }
    }
}
