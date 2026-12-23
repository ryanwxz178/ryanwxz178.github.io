use super::*;
use std::f32::consts::TAU;
const W: usize = 1536;
const H: usize = 1728;
const SHIRT: Vec3 = [24., 87., 95.];
pub(super) const EXPRESSIONS: [&str; 7] = [
    "smile", "blinkL", "blinkR", "jaw", "brows", "pucker", "cheeks",
];
pub(super) const PIVOT: Vec3 = [0., -81., -21.];
pub(super) struct Portrait {
    pub verts: Vec<Vec3>,
    pub map: Vec<usize>,
    pub tris: Vec<[usize; 3]>,
    pub uv: Vec<Vec2>,
    pub atlas: RgbImage,
}
#[derive(Copy, Clone, Default)]
pub(super) struct Pose {
    pub yaw: f32,
    pub nod: f32,
    pub face: [f32; 7],
}
pub(super) fn pose(clip: &str, intensity: f32, t: f32) -> Pose {
    let phase = t * TAU;
    let swell = 0.5 - 0.5 * phase.cos();
    let blink = (1. - ((t - 0.29) / 0.044).abs()).max(0.).powf(1.3);
    let mut p = Pose::default();
    let w = &mut p.face;
    w[1] = blink;
    w[2] = blink;
    match clip {
        "spin" => {
            p.yaw = phase;
            w[0] = 0.28 + 0.38 * swell;
        }
        "nod" => {
            p.nod = 0.23 * (phase * 2.).sin() * swell.sqrt();
            w[0] = 0.3 * swell;
        }
        "look" => {
            p.yaw = phase.sin() * 0.77;
            w[4] = swell * 0.45;
        }
        "kiss" => {
            w[5] = swell;
            w[6] = 0.21 * swell;
        }
        "talk" => {
            w[3] = swell * (0.31 + 0.2 * (phase * 6.).sin() + 0.07 * (phase * 9.).cos());
            w[5] = swell * (0.24 + 0.2 * (phase * 3.).cos());
            w[4] = 0.35 * swell;
        }
        _ => {
            p.yaw = 0.26 * phase.sin();
            p.nod = 0.22 * swell * (phase * 2.).sin();
            w[0] = 0.14 + 0.77 * swell;
            w[4] = 0.38 * swell;
            w[3] = 0.065 * swell;
        }
    }
    p.nod *= intensity;
    if clip != "spin" {
        p.yaw *= intensity;
    }
    for x in &mut p.face {
        *x = (*x * intensity).min(1.);
    }
    p
}
fn area([a, b, c]: [Vec2; 3]) -> f32 {
    (c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])
}
fn triangle(w: usize, h: usize, p: [Vec2; 3], mut emit: impl FnMut(usize, Vec3)) {
    let det = area(p);
    if det.abs() < 0.0001 {
        return;
    }
    let [[ax, ay], [bx, by], [cx, cy]] = p;
    let x0 = ax.min(bx).min(cx).floor() as usize;
    let x1 = (ax.max(bx).max(cx).ceil() as usize).min(w);
    let y0 = ay.min(by).min(cy).floor() as usize;
    let y1 = (ay.max(by).max(cy).ceil() as usize).min(h);
    let inv = 1. / det;
    for y in y0..y1 {
        for x in x0..x1 {
            let (u, v) = (x as f32 + 0.5 - ax, y as f32 + 0.5 - ay);
            let k = ((cx - ax) * v - (cy - ay) * u) * inv;
            let m = (u * (by - ay) - v * (bx - ax)) * inv;
            let l = 1. - k - m;
            if l.min(k).min(m) >= -0.0001 {
                emit(y * w + x, [l, k, m]);
            }
        }
    }
}
fn mix([a, b, c]: Vec3, [x, y, z]: Vec3) -> f32 {
    a * x + b * y + c * z
}
fn blend<const N: usize>([a, b, c]: [[f32; N]; 3], [x, y, z]: Vec3) -> [f32; N] {
    std::array::from_fn(|k| a[k] * x + b[k] * y + c[k] * z)
}
fn shifted_eyes(f: &fit::Fit) -> (Vec<Vec2>, Vec<f32>) {
    let mut local = f.source.clone();
    let mut lids = vec![0.; local.len()];
    let m = &f.markers;
    for i in [36, 42] {
        let [x, y] = m[i];
        let span = distance(m[i], m[i + 3]).max(1.);
        let dx = (m[i + 3][0] - x) / span;
        let dy = (m[i + 3][1] - y) / span;
        let transverse = |[a, b]: Vec2| (b - y) * dx - (a - x) * dy;
        let top = transverse(m[i + 1]).min(transverse(m[i + 2]));
        let bottom = transverse(m[i + 4]).max(transverse(m[i + 5]));
        let mid = (bottom + top) * 0.5;
        for (v, &xy) in f.source.iter().enumerate() {
            if f.points[v][2] < 55. {
                continue;
            }
            let u = ((xy[0] - x) * dx + (xy[1] - y) * dy) / span;
            if !(0.0..=1.0).contains(&u) {
                continue;
            }
            let bell = 4. * u * (1. - u);
            let lid = mid * bell;
            let t = transverse(xy);
            let edge = lid + ((if t < lid { top } else { bottom }) - mid) * bell.powf(0.84) * 1.08;
            let shift = if HEAD.parts[v] == 5 {
                -0.48 * f.scale
            } else if HEAD.parts[v] == 0
                && (t - lid).abs() < span * 0.4
                && (t - lid).abs() < (edge - lid).abs()
            {
                lids[v] = smooth(0., 4., (t - edge).abs() / f.scale) * bell;
                edge - t
                    + if t < lid {
                        -1.4 * f.scale
                    } else {
                        1.4 * f.scale
                    }
            } else {
                continue;
            };
            local[v] = [xy[0] - shift * dy, xy[1] + shift * dx];
        }
    }
    (local, lids)
}
impl Portrait {
    pub fn new(f: fit::Fit, photo: &RgbImage) -> Self {
        let markers = &f.markers;
        let patch = |a: usize, b: usize, factor: f32| {
            let [x, y] = interp(markers[a], markers[b], factor);
            let mut sum = [0.; 3];
            for u in -2..=2 {
                for v in -2..=2 {
                    let rgb = sample(
                        photo,
                        x + u as f32 * 2.5 * f.scale,
                        y + v as f32 * 2.5 * f.scale,
                    );
                    for i in 0..3 {
                        sum[i] += rgb[i] / 25.;
                    }
                }
            }
            sum
        };
        let skin = interp(patch(2, 31, 0.58), patch(14, 35, 0.58), 0.5);
        let dark = patch(8, 27, 1.77);
        let hair = if dark[0] < skin[0] * 0.7 {
            interp(dark, [26., 22., 25.], 0.26)
        } else {
            [53., 39., 37.]
        };
        let colors = [
            skin,
            [70., 29., 34.],
            [130., 56., 52.],
            [230., 220., 203.],
            [157., 73., 76.],
            [227., 225., 222.],
            interp(skin, [178., 90., 70.], 0.16),
            SHIRT,
        ];
        let (local, lids) = shifted_eyes(&f);
        let mut scalp = vec![];
        let mut shaded = vec![];
        let mut fade = vec![];
        let mut backing = vec![];
        for (i, &[x, y, z]) in f.points.iter().enumerate() {
            let part = HEAD.parts[i] as usize;
            let az = x.atan2(z + 3.).abs() * smooth(109., 67., y);
            let line = 59.
                - 10. * smooth(0.1, 0.72, az)
                - 22. * smooth(0.66, 1.06, az)
                - 47. * smooth(1.05, 1.54, az)
                - 60. * smooth(1.45, 2.55, az);
            let mask = if part == 0 {
                smooth(-3., 5., y - line)
            } else {
                0.
            };
            scalp.push(mask);
            let depth = mask * (0.084 + 0.01 * (az * 5. + y * 0.03).sin());
            let taper = 1. - 0.68 * smooth(-121., -156., y);
            shaded.push([
                x * (1. + depth) * taper,
                y + (y - 8.) * depth,
                (z * (1. + depth) + 30.) * taper - 30.,
            ]);
            let edge = x.abs() / (1. - 0.003 * (-y - 48.).max(0.)).max(0.25);
            let [u, v] = local[i];
            let bounds = smooth(
                0.,
                7.,
                u.min(photo.width() as f32 - u)
                    .min(v)
                    .min(photo.height() as f32 - v),
            );
            let weight = match part {
                0 => {
                    smooth(23., 55., z)
                        * smooth(72., 53., edge)
                        * smooth(-111., -96., y)
                        * smooth(58., 44., y)
                        * bounds
                }
                5 => 1.,
                _ => 0.,
            };
            fade.push(weight);
            let shade = if part == 0 {
                0.97 - 0.4 * (-(y + 120.).powi(2) / 500.).exp() * smooth(-50., 38., z)
            } else {
                1.
            };
            backing.push(colors[part].map(|k| k * shade));
        }
        let mut atlas = RgbImage::from_pixel(W as u32, H as u32, image::Rgb(skin.map(|v| v as u8)));
        let mut set = vec![false; W * H];
        let mut map = vec![];
        let mut uv = vec![];
        let mut verts = vec![];
        let swatch = |part: usize| [890. + part as f32 * 65., W as f32 + 90.];
        for &(v, coord) in &HEAD.uv {
            map.push(v);
            verts.push(shaded[v]);
            let [x, y, _] = f.points[v];
            uv.push(if v < 12466 {
                coord.map(|a| a * W as f32)
            } else if HEAD.parts[v] == 5 {
                [
                    (if x < 0. {
                        180. + (x + 31.) * 5.
                    } else {
                        560. + (x - 31.) * 5.
                    }),
                    W as f32 + 100. - (y - 3.) * 5.,
                ]
            } else {
                swatch(HEAD.parts[v] as usize)
            });
        }
        for &tri in &HEAD.tris {
            let idx = tri.map(|i| map[i]);
            let eye = HEAD.parts[idx[0]] == 5;
            let chart = tri.map(|i| uv[i]);
            if (idx[0] >= 12466 && !eye) || (eye && area(chart) < 0.) {
                continue;
            }
            let source = idx.map(|v| local[v]);
            let fallbacks = idx.map(|v| backing[v]);
            let tint = idx.map(|v| fade[v]);
            let hair_mask = idx.map(|v| scalp[v]);
            let lid_mask = idx.map(|v| lids[v]);
            triangle(W, H, chart, |pixel, weights| {
                let [u, v] = blend(source, weights);
                let mut t = mix(tint, weights);
                if t > 0.001 && !eye {
                    for (i, step) in [(0, 1), (16, -1)] {
                        for q in 0..8 {
                            let [x, y] = markers[(i + step * q) as usize];
                            let [xx, yy] = markers[(i + step * (q + 1)) as usize];
                            if v >= y && v < yy {
                                let edge = x + (xx - x) * (v - y) / (yy - y);
                                t *= smooth(2., 13., step as f32 * (u - edge) / f.scale);
                                break;
                            }
                        }
                    }
                }
                let mut rgb = blend(fallbacks, weights);
                if t > 0.001 {
                    rgb = interp(rgb, sample(photo, u, v), t);
                }
                rgb = interp(rgb, skin.map(|n| n * 0.76), mix(lid_mask, weights));
                let m = mix(hair_mask, weights);
                if m > 0. {
                    let x = (pixel % W) as f32;
                    let y = (pixel / W) as f32;
                    let line =
                        (x / W as f32 - 0.5) * (y / W as f32 + 0.01).max(0.04).powf(0.54) * 1680.;
                    let diff = 4. * line.sin()
                        + 3. * (line * 2.4).cos()
                        + 4. * (line * 5.3 + y * 0.06).sin()
                        + 3. * (0.19 * line).sin();
                    rgb = interp(rgb, hair.map(|n| n + diff), m);
                }
                atlas.as_mut()[pixel * 3..pixel * 3 + 3]
                    .copy_from_slice(&rgb.map(|v| v.round() as u8));
                set[pixel] = true;
            });
        }
        // Bleed neighbouring texels across UV seams without retaining the original photograph.
        for _ in 0..3 {
            let mut next = set.clone();
            for k in W..W * (H - 1) {
                if !set[k] {
                    if let Some(src) = [k - W, k + W, k - 1, k + 1].into_iter().find(|&i| set[i]) {
                        atlas.as_mut().copy_within(src * 3..src * 3 + 3, k * 3);
                        next[k] = true;
                    }
                }
            }
            set = next;
        }
        for (i, rgb) in colors.into_iter().enumerate() {
            let [u, v] = swatch(i).map(|x| x as u32);
            for x in u - 25..u + 25 {
                for y in v - 25..v + 25 {
                    atlas.put_pixel(x, y, image::Rgb(rgb.map(|c| c as u8)));
                }
            }
        }
        let mut tris = HEAD.tris.clone();
        let rows = [
            (-238, 169, 109),
            (-202, 159, 96),
            (-181, 150, 88),
            (-169, 137, 83),
            (-161, 122, 81),
            (-154, 96, 75),
            (-145, 78, 72),
            (-139, 73, 70),
            (-121, 71, 68),
            (-119, 70, 67),
            (-119, 65, 62),
            (-129, 58, 56),
            (-145, 42, 35),
        ];
        let start = map.len();
        let n = 128;
        for (i, (y, w, d)) in rows.into_iter().enumerate() {
            for k in 0..n {
                let theta = TAU * k as f32 / n as f32;
                let (s, c) = theta.sin_cos();
                let rib = if (6..=10).contains(&i) {
                    0.81 * (theta * 64.).cos()
                } else {
                    0.
                };
                verts.push([
                    (w as f32 + rib) * s,
                    y as f32 - 9. * c.max(0.).powi(3),
                    -30. + (d as f32 + rib) * c,
                ]);
                map.push(usize::MAX);
                uv.push(swatch(7));
                if i > 0 {
                    let a = start + (i - 1) * n + k;
                    let b = start + (i - 1) * n + (k + 1) % n;
                    tris.extend([[a, b, a + n], [a + n, b, b + n]]);
                }
            }
        }
        for p in &mut uv {
            p[0] /= W as f32;
            p[1] /= H as f32;
        }
        Self {
            verts,
            map,
            tris,
            uv,
            atlas,
        }
    }

    pub fn neck(&self, i: usize) -> f32 {
        HEAD.skin.get(self.map[i]).copied().unwrap_or(0) as f32 / 255.
    }
    pub fn normals(&self, verts: &[Vec3]) -> Vec<Vec3> {
        let mut sums = vec![[0.; 3]; HEAD.base.len() + self.map.len() - HEAD.uv.len()];
        let index = |i: usize| {
            if self.map[i] == usize::MAX {
                HEAD.base.len() + i - HEAD.uv.len()
            } else {
                self.map[i]
            }
        };
        for &[a, b, c] in &self.tris {
            let normal = cross(sub(verts[b], verts[a]), sub(verts[c], verts[a]));
            for j in [a, b, c] {
                let sum = &mut sums[index(j)];
                for k in 0..3 {
                    sum[k] += normal[k];
                }
            }
        }
        (0..verts.len())
            .map(|i| {
                let n = normalize(sums[index(i)]);
                if n == [0.; 3] { [0., 1., 0.] } else { n }
            })
            .collect()
    }
    pub fn frame(&self, pose: Pose, size: usize, transparent: bool) -> Img {
        let deltas = EXPRESSIONS.map(|key| HEAD.morph(key));
        let (s, c) = pose.yaw.sin_cos();
        let (sn, cn) = pose.nod.sin_cos();
        let verts = self
            .verts
            .iter()
            .enumerate()
            .map(|(i, &point)| {
                let mut p = point;
                let v = self.map[i];
                if v != usize::MAX {
                    for (array, &w) in deltas.iter().zip(&pose.face) {
                        if w != 0. {
                            for k in 0..3 {
                                p[k] += array[v][k] * w;
                            }
                        }
                    }
                    let [_, y, z] = sub(p, PIVOT);
                    p = interp(
                        p,
                        [p[0], cn * y - sn * z + PIVOT[1], sn * y + cn * z + PIVOT[2]],
                        self.neck(i),
                    );
                }
                [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]
            })
            .collect::<Vec<_>>();
        let normals = self.normals(&verts);
        let shade = normals
            .iter()
            .map(|&n| {
                0.77 + 0.29 * mix(n, [-0.33, 0.46, 0.82]).max(0.)
                    + 0.09 * mix(n, [0.8, 0.42, -0.4]).max(0.)
            })
            .collect::<Vec<_>>();
        let project = |[x, y, _]: Vec3| {
            [
                (0.5 + x / 345.) * size as f32,
                (0.5 - (y + 36.) / 345.) * size as f32,
            ]
        };
        let mut out = RgbaImage::from_pixel(
            size as u32,
            size as u32,
            Rgba(if transparent {
                [0; 4]
            } else {
                [241, 245, 247, 255]
            }),
        );
        let mut depth = vec![f32::NEG_INFINITY; size * size];
        for &tri in &self.tris {
            let screen = tri.map(|i| project(verts[i]));
            let z = tri.map(|i| verts[i][2]);
            let lights = tri.map(|i| shade[i]);
            let uv = tri.map(|i| {
                [
                    self.uv[i][0] * W as f32 - 0.5,
                    self.uv[i][1] * H as f32 - 0.5,
                ]
            });
            triangle(size, size, screen, |k, w| {
                let d = mix(z, w);
                if d <= depth[k] {
                    return;
                }
                depth[k] = d;
                let [x, y] = blend(uv, w);
                let lum = mix(lights, w);
                let [r, g, b] = sample(&self.atlas, x, y).map(|v| (v * lum).round() as u8);
                out.as_mut()[k * 4..k * 4 + 4].copy_from_slice(&[r, g, b, 255]);
            });
        }
        Img::ImageRgba8(out)
    }
}
