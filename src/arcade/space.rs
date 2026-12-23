//! Native low-poly 3D renderer for the Workshop worlds. A camera-space near
//! plane and reciprocal depth buffer handle tunnels, overpasses and crossings.
use super::*;
use std::ops::{Add, AddAssign, Div, Mul, MulAssign, Neg, Sub, SubAssign};
#[derive(Default, Clone, Copy, PartialEq, Debug)]
pub struct V(pub f32, pub f32, pub f32);
impl Add for V {
    type Output = V;
    fn add(self, b: V) -> V {
        V(self.0 + b.0, self.1 + b.1, self.2 + b.2)
    }
}
impl Sub for V {
    type Output = V;
    fn sub(self, b: V) -> V {
        V(self.0 - b.0, self.1 - b.1, self.2 - b.2)
    }
}
impl Neg for V {
    type Output = V;
    fn neg(self) -> V {
        V(-self.0, -self.1, -self.2)
    }
}
impl Mul<f32> for V {
    type Output = V;
    fn mul(self, s: f32) -> V {
        V(self.0 * s, self.1 * s, self.2 * s)
    }
}
impl Div<f32> for V {
    type Output = V;
    fn div(self, s: f32) -> V {
        V(self.0 / s, self.1 / s, self.2 / s)
    }
}
impl AddAssign for V {
    fn add_assign(&mut self, b: V) {
        *self = *self + b
    }
}
impl SubAssign for V {
    fn sub_assign(&mut self, b: V) {
        *self = *self - b
    }
}
impl MulAssign<f32> for V {
    fn mul_assign(&mut self, s: f32) {
        *self = *self * s
    }
}
pub const X: V = V(1., 0., 0.);
pub const Y: V = V(0., 1., 0.);
pub const Z: V = V(0., 0., 1.);
pub const O: V = V(0., 0., 0.);
impl V {
    #[inline]
    pub fn dot(self, b: V) -> f32 {
        self.0 * b.0 + self.1 * b.1 + self.2 * b.2
    }
    #[inline]
    pub fn cross(self, b: V) -> V {
        V(
            self.1 * b.2 - self.2 * b.1,
            self.2 * b.0 - self.0 * b.2,
            self.0 * b.1 - self.1 * b.0,
        )
    }
    #[inline]
    pub fn len(self) -> f32 {
        self.dot(self).sqrt()
    }
    #[inline]
    pub fn unit(self) -> V {
        self / self.len().max(1e-6)
    }
    #[inline]
    pub fn dist(self, b: V) -> f32 {
        (self - b).len()
    }
    pub fn xz(self) -> P {
        P(self.0, self.2)
    }
    pub fn at(p: P, y: f32) -> V {
        V(p.0, y, p.1)
    }
    pub fn flat(self, y: f32) -> V {
        V(self.0, y, self.2)
    }
    pub fn mix(self, b: V, t: f32) -> V {
        self + (b - self) * t
    }
    pub fn turn(self, yaw: f32) -> V {
        let (s, c) = yaw.sin_cos();
        V(self.0 * c + self.2 * s, self.1, self.2 * c - self.0 * s)
    }
    pub fn head(yaw: f32) -> V {
        V(yaw.sin(), 0., yaw.cos())
    }
}
#[derive(Copy, Clone)]
pub struct Camera {
    eye: V,
    right: V,
    up: V,
    dir: V,
    lens: f32,
}
const NEAR: f32 = 0.095;
impl Camera {
    pub fn at(eye: V, target: V, lens: f32) -> Self {
        let dir = (target - eye).unit();
        let side = Y.cross(dir);
        let right = if side.len() < 1e-5 { X } else { side.unit() };
        let up = dir.cross(right).unit();
        Self {
            eye,
            right,
            up,
            dir,
            lens,
        }
    }
    #[inline]
    fn local(&self, v: V) -> V {
        let p = v - self.eye;
        V(self.right.dot(p), self.up.dot(p), self.dir.dot(p))
    }
    #[inline]
    fn screen(&self, v: V) -> V {
        let q = 1. / v.2;
        V(480. + v.0 * q * self.lens, 270. - v.1 * q * self.lens, q)
    }
    pub fn project(&self, p: V) -> Option<P> {
        let v = self.local(p);
        if v.2 < NEAR {
            return None;
        }
        let V(x, y, _) = self.screen(v);
        Some(P(x, y))
    }
    pub fn ray(&self, p: P) -> V {
        (self.dir * self.lens + self.right * (p.0 - 480.) - self.up * (p.1 - 270.)).unit()
    }
    pub fn floor(&self, p: P, y: f32) -> Option<V> {
        let ray = self.ray(p);
        if ray.1.abs() < 1e-5 {
            return None;
        }
        let t = (y - self.eye.1) / ray.1;
        (t > NEAR).then_some(self.eye + ray * t)
    }
}
#[derive(Clone, Copy)]
struct Frame {
    p: V,
    x: V,
    y: V,
    z: V,
}
impl Frame {
    const DEFAULT: Self = Self {
        p: O,
        x: X,
        y: Y,
        z: Z,
    };
    #[inline]
    fn apply(&self, p: V) -> V {
        self.p + self.x * p.0 + self.y * p.1 + self.z * p.2
    }
    fn child(&self, p: V, yaw: f32, pitch: f32, roll: f32) -> Self {
        let (sa, ca) = yaw.sin_cos();
        let (sb, cb) = pitch.sin_cos();
        let (sc, cc) = roll.sin_cos();
        let forward = self.z * ca + self.x * sa;
        let right = self.x * ca - self.z * sa;
        let up = self.y * cb - forward * sb;
        Self {
            p: self.apply(p),
            x: right * cc + up * sc,
            y: up * cc - right * sc,
            z: forward * cb + self.y * sb,
        }
    }
}
pub struct World<'a> {
    board: &'a mut Board,
    depth: Vec<f32>,
    basis: Frame,
    pub cam: Camera,
    pub fog: u32,
    pub reach: f32,
    pub sun: V,
    pub ambient: f32,
    pub unlit: bool,
}
impl<'a> World<'a> {
    pub fn new(d: &'a mut Board, cam: Camera, fog: u32, reach: f32) -> Self {
        Self {
            board: d,
            depth: vec![0.; (WIDTH * HEIGHT) as usize],
            basis: Frame::DEFAULT,
            cam,
            fog,
            reach,
            sun: V(-0.39, 0.79, -0.47).unit(),
            ambient: 0.68,
            unlit: false,
        }
    }
    pub fn group(&mut self, p: V, yaw: f32, pitch: f32, roll: f32, draw: impl FnOnce(&mut Self)) {
        let old = self.basis;
        self.basis = old.child(p, yaw, pitch, roll);
        draw(self);
        self.basis = old;
    }
    pub fn yaw(&mut self, p: V, a: f32, draw: impl FnOnce(&mut Self)) {
        self.group(p, a, 0., 0., draw)
    }
    pub fn visible(&self, p: V, r: f32) -> bool {
        let v = self.cam.local(self.basis.apply(p));
        v.2 + r >= NEAR
            && v.2 - r < self.reach * 1.3
            && v.0.abs() < r * 1.6 + v.2 * 480. / self.cam.lens
            && v.1.abs() < r * 1.6 + v.2 * 270. / self.cam.lens
    }
    /// Two-sided lighting permits thin surfaces such as sails and leaves.
    #[inline]
    fn tint(&self, c: u32, n: V, center: V, z: f32) -> u32 {
        let n = if n.dot(self.cam.eye - center) < 0. {
            -n
        } else {
            n
        };
        let direct = n.dot(self.sun).max(0.);
        let lum = if self.unlit {
            1.
        } else {
            self.ambient + 0.38 * direct + 0.07 * n.1
        };
        let fog = (z / self.reach - 0.1).clamp(0., 1.);
        let mut base = rgb(c);
        for v in &mut base {
            *v = (*v as f32 * lum) as u8;
        }
        mix(color(base), self.fog, fog * fog)
    }
    pub fn tri(&mut self, a: V, b: V, c: V, ink: u32) {
        let v = [a, b, c].map(|p| self.basis.apply(p));
        let camera = v.map(|p| self.cam.local(p));
        if camera.iter().all(|v| v.2 < NEAR) {
            return;
        }
        let normal = (v[1] - v[0]).cross(v[2] - v[0]).unit();
        let col = self.tint(
            ink,
            normal,
            v[0],
            (camera[0].2 + camera[1].2 + camera[2].2) / 3.,
        );
        self.clip(camera, col);
    }
    pub fn quad(&mut self, a: V, b: V, c: V, d: V, ink: u32) {
        let v = [a, b, c, d].map(|p| self.basis.apply(p));
        let [a, b, c, d] = v.map(|p| self.cam.local(p));
        if a.2.max(b.2).max(c.2).max(d.2) < NEAR {
            return;
        }
        let normal = (v[1] - v[0]).cross(v[3] - v[0]).unit();
        let col = self.tint(ink, normal, v[0], (a.2 + b.2 + c.2 + d.2) * 0.25);
        self.clip([a, b, c], col);
        self.clip([a, c, d], col)
    }
    fn clip(&mut self, v: [V; 3], ink: u32) {
        if v[0].2.min(v[1].2).min(v[2].2) >= NEAR {
            self.raster(v.map(|p| self.cam.screen(p)), ink);
            return;
        }
        let mut p = [O; 4];
        let mut count = 0;
        let mut a = v[2];
        for b in v {
            if (a.2 < NEAR) != (b.2 < NEAR) {
                p[count] = self.cam.screen(a.mix(b, (NEAR - a.2) / (b.2 - a.2)));
                count += 1;
            }
            if b.2 >= NEAR {
                p[count] = self.cam.screen(b);
                count += 1;
            }
            a = b;
        }
        for k in 2..count {
            self.raster([p[0], p[k - 1], p[k]], ink);
        }
    }
    fn raster(&mut self, [V(ax, ay, az), V(bx, by, bz), V(cx, cy, cz)]: [V; 3], ink: u32) {
        let x0 = ax.min(bx).min(cx) as usize;
        let x1 = (ax.max(bx).max(cx).ceil() as usize).min(WIDTH as usize);
        let y0 = ay.min(by).min(cy) as usize;
        let y1 = (ay.max(by).max(cy).ceil() as usize).min(HEIGHT as usize);
        if x1 <= x0 || y1 <= y0 {
            return;
        }
        let det = (cx - ax) * (by - ay) - (cy - ay) * (bx - ax);
        if det.abs() < 0.0001 {
            return;
        }
        let inv = 1. / det;
        let dx = (ay - cy) * inv;
        let dy = (cx - ax) * inv;
        let ex = (by - ay) * inv;
        let ey = (ax - bx) * inv;
        let [r, g, b] = rgb(ink);
        let rgba = [r, g, b, 255];
        let data = self.board.buf.data_mut();
        let x = x0 as f32 + 0.5 - ax;
        for yi in y0..y1 {
            let y = yi as f32 + 0.5 - ay;
            let mut k = x * dx + y * dy;
            let mut m = x * ex + y * ey;
            let off = yi * WIDTH as usize;
            for index in off + x0..off + x1 {
                if k >= -0.00006 && m >= -0.00006 && k + m <= 1.00006 {
                    let z = az + (bz - az) * k + (cz - az) * m;
                    if z > self.depth[index] {
                        self.depth[index] = z;
                        data[4 * index..4 * index + 4].copy_from_slice(&rgba);
                    }
                }
                k += dx;
                m += ex;
            }
        }
    }
    pub fn cuboid(&mut self, center: V, size: V, c: u32) {
        let p = self.basis.apply(center);
        let x = self.basis.x * (size.0 * 0.5);
        let y = self.basis.y * (size.1 * 0.5);
        let z = self.basis.z * (size.2 * 0.5);
        let points = [
            p - x - y - z,
            p + x - y - z,
            p + x + y - z,
            p - x + y - z,
            p - x - y + z,
            p + x - y + z,
            p + x + y + z,
            p - x + y + z,
        ];
        let lens = points.map(|v| self.cam.local(v));
        let eye = self.cam.eye - p;
        for ([a, b, c1, d], axis) in [
            ([0, 1, 2, 3], -z),
            ([4, 5, 6, 7], z),
            ([0, 3, 7, 4], -x),
            ([1, 2, 6, 5], x),
            ([0, 1, 5, 4], -y),
            ([2, 3, 7, 6], y),
        ] {
            if axis.dot(eye - axis) <= 0. {
                continue;
            }
            let col = self.tint(c, axis.unit(), p + axis, (lens[a].2 + lens[c1].2) * 0.5);
            self.clip([lens[a], lens[b], lens[c1]], col);
            self.clip([lens[a], lens[c1], lens[d]], col);
        }
    }
    pub fn tube(&mut self, a: V, b: V, r: f32, t: f32, n: usize, c: u32) {
        let dir = (b - a).unit();
        let side = dir.cross(if dir.1.abs() > 0.99 { X } else { Y }).unit();
        let top = side.cross(dir).unit();
        let mut prev = side;
        for i in 1..=n {
            let (s, u) = (i as f32 * TAU / n as f32).sin_cos();
            let v = side * u + top * s;
            if t <= 0. {
                self.tri(a + prev * r, a + v * r, b, c);
            } else {
                self.quad(a + prev * r, a + v * r, b + v * t, b + prev * t, c);
                self.tri(b, b + prev * t, b + v * t, c);
            }
            if r > 0. {
                self.tri(a, a + prev * r, a + v * r, c);
            }
            prev = v;
        }
    }
    pub fn bar(&mut self, a: V, b: V, r: f32, c: u32) {
        self.tube(a, b, r, r, 6, c)
    }
    pub fn pillar(&mut self, p: V, r: f32, h: f32, c: u32) {
        self.tube(p, p + Y * h, r, r, 10, c)
    }
    pub fn cone(&mut self, p: V, r: f32, h: f32, c: u32) {
        self.tube(p, p + Y * h, r, 0., 9, c)
    }
    pub fn lens(&mut self, p: V, axes: V, c: u32) {
        let (n, rows) = if self.cam.local(self.basis.apply(p)).2 > axes.len() * 24. {
            (7, 4)
        } else {
            (12, 7)
        };
        let mut prev = [O; 13];
        let mut now = [O; 13];
        for i in 0..=rows {
            let (v, r) = (PI * (i as f32 / rows as f32 - 0.5)).sin_cos();
            for k in 0..=n {
                let (s, t) = (TAU * k as f32 / n as f32).sin_cos();
                now[k] = p + V(axes.0 * r * s, axes.1 * v, axes.2 * r * t);
                if i > 0 && k > 0 {
                    if i == 1 {
                        self.tri(prev[k], now[k - 1], now[k], c);
                    } else if i == rows {
                        self.tri(prev[k - 1], prev[k], now[k], c);
                    } else {
                        self.quad(prev[k - 1], prev[k], now[k], now[k - 1], c);
                    }
                }
            }
            std::mem::swap(&mut now, &mut prev);
        }
    }
    pub fn ball(&mut self, p: V, r: f32, c: u32) {
        self.lens(p, V(r, r, r), c)
    }
    pub fn disc(&mut self, p: V, rx: f32, rz: f32, c: u32) {
        let mut last = p + X * rx;
        for i in 1..=18 {
            let (s, t) = (i as f32 * TAU / 18.).sin_cos();
            let next = p + V(t * rx, 0., s * rz);
            self.tri(p, last, next, c);
            last = next;
        }
    }
    pub fn ring(&mut self, p: V, r: f32, width: f32, c: u32) {
        let mut a = X;
        for i in 1..=32 {
            let (s, t) = (TAU * i as f32 / 32.).sin_cos();
            let b = V(t, s, 0.);
            self.quad(
                p + a * r,
                p + b * r,
                p + b * (r - width),
                p + a * (r - width),
                c,
            );
            a = b;
        }
    }
    pub fn pine(&mut self, p: V, h: f32, c: u32, snow: bool) {
        if !self.visible(p + Y * (0.5 * h), h * 0.64) {
            return;
        }
        self.cuboid(p + Y * (h * 0.26), V(0.072, 0.52, 0.072) * h, 0x80543a);
        for k in 0..3 {
            let base = p + Y * (h * (0.21 + 0.207 * k as f32));
            let r = h * (0.237 - k as f32 * 0.04);
            let height = h * (0.46 - 0.036 * k as f32);
            self.cone(base, r, height, light(c, 0.058 * k as f32));
            if snow {
                self.cone(
                    base + Y * (height * 0.29),
                    r * 0.824,
                    height * 0.76,
                    0xe3f4ff,
                );
            }
        }
    }
    pub fn house(&mut self, p: V, size: f32, roof: u32, wall: u32, lit: bool) {
        let s = size;
        self.cuboid(p + Y * 0.49 * s, V(1.48, 0.98, 1.15) * s, wall);
        let [a, b, c, d, e, f] = [
            V(-0.91, 0.89, -0.7),
            V(0.91, 0.89, -0.7),
            V(0.91, 0.89, 0.7),
            V(-0.91, 0.89, 0.7),
            V(-0.91, 1.54, 0.),
            V(0.91, 1.54, 0.),
        ]
        .map(|v| p + v * s);
        self.quad(a, b, f, e, roof);
        self.quad(d, c, f, e, roof);
        self.tri(a, d, e, wall);
        self.tri(b, c, f, wall);
        self.cuboid(
            p + V(0.45, 1.34, 0.27) * s,
            V(0.17, 0.74, 0.19) * s,
            dark(roof, 0.38),
        );
        self.cuboid(p + V(0., 0.3, -0.58) * s, V(0.3, 0.6, 0.06) * s, 0x70472d);
        for x in [-0.45, 0.45] {
            self.cuboid(
                p + V(x, 0.55, -0.58) * s,
                V(0.29, 0.32, 0.06) * s,
                if lit { 0xffd673 } else { 0x487a94 },
            );
        }
    }
}
