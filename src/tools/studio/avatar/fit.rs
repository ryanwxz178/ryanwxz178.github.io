use super::*;

/// Regularized least-squares fit of camera pose and the 28 GNM shape parameters.
fn solve(rows: Vec<(Vec<f32>, f32)>, prior: &[f32]) -> Vec<f32> {
    let n = prior.len();
    let mut m = vec![vec![0f64; n + 1]; n];
    for (row, w) in rows {
        for (i, line) in m.iter_mut().enumerate() {
            let v = row[i] as f64 * w as f64;
            for (value, &x) in line.iter_mut().zip(&row) {
                *value += x as f64 * v
            }
        }
    }
    for i in 0..n {
        m[i][i] += prior[i] as f64;
        let pivot = m[i][i];
        for j in i..=n {
            m[i][j] /= pivot;
        }
        for k in 0..n {
            if k != i {
                let factor = m[k][i];
                for j in i..=n {
                    m[k][j] -= m[i][j] * factor;
                }
            }
        }
    }
    m.into_iter().map(|row| row[n] as f32).collect()
}
fn shape_controls(anchors: &[Vec<Vec3>]) -> [Vec<f32>; 3] {
    let sensitivity = anchors
        .iter()
        .map(|p| {
            [
                p[16][0] - p[0][0],
                p[12][0] - p[4][0],
                p[27][1] - p[8][1],
                p[30][2] - (p[31][2] + p[35][2]) * 0.5,
                p[45][0] - p[36][0],
                p[54][0] - p[48][0],
                p[57][1] - p[8][1],
            ]
        })
        .collect::<Vec<_>>();
    let make = |target: [f32; 7], gain: f32| {
        let rows = target
            .iter()
            .enumerate()
            .map(|(i, &goal)| {
                let mut col = sensitivity.iter().map(|s| s[i]).collect::<Vec<_>>();
                let len = col.iter().map(|x| x * x).sum::<f32>().sqrt().max(1e-7);
                for x in &mut col {
                    *x /= len
                }
                col.push(goal);
                (col, 1.)
            })
            .collect();
        let mut coeff = solve(rows, &vec![0.2; sensitivity.len()]);
        let range = gain / coeff.iter().map(|x| x * x).sum::<f32>().sqrt().max(1e-7);
        for f in &mut coeff {
            *f *= range
        }
        coeff
    };
    [
        make([1., 0.8, 0., 0., 0.1, 0., 0.], 2.5),
        make([0., 0., 0.7, 0., 0., 0., 1.], 2.2),
        make([0., 0., 0., 1., 0., 0., 0.], 2.),
    ]
}

pub(super) struct Fit {
    pub points: Vec<Vec3>,
    pub source: Vec<Vec2>,
    pub markers: Vec<Vec2>,
    pub scale: f32,
}
pub(super) fn compute(photo: &RgbImage, j: &Job) -> Result<Fit> {
    let markers = net::landmarks(photo)?;
    let eye = |start: usize| -> Vec2 {
        std::array::from_fn(|k| markers[start..start + 6].iter().map(|p| p[k]).sum::<f32>() / 6.)
    };
    let (l, r) = (eye(36), eye(42));
    let center = interp(l, r, 0.5);
    let scale = distance(l, r) / 62.;
    ensure!(scale > 0.15, "请选用正脸照片 / Choose a frontal portrait");
    let c = (r[0] - l[0]) / (scale * 62.);
    let s = (r[1] - l[1]) / (scale * 62.);
    let target = markers
        .iter()
        .map(|&[x, y]| {
            [
                ((x - center[0]) * c + (y - center[1]) * s) / scale,
                ((x - center[0]) * s - (y - center[1]) * c) / scale,
            ]
        })
        .collect::<Vec<_>>();
    let gap = ((distance(markers[62], markers[66]) / scale - 1.8) / 15.).clamp(0., 0.85);
    let head = &*HEAD;
    let mut points = head.base.clone();
    let count = head.meta.pcs;
    let seal = head.morph("seal");
    let jaw = head.morph("jaw");
    for (i, p) in points.iter_mut().enumerate() {
        for k in 0..3 {
            p[k] += seal[i][k] + gap * jaw[i][k];
        }
    }
    let rest = head.anchors(&points);
    let basis = head.basis[..count]
        .iter()
        .map(|v| head.anchors(v))
        .collect::<Vec<_>>();
    let mut rows = vec![];
    for (i, &[x, y, z]) in rest.iter().enumerate() {
        let weight = match i {
            0..=16 => 0.53,
            17..=26 => 0.22,
            27..=30 => 0.6,
            31..=47 => 1.,
            48..=59 => 0.54,
            _ => 0.2,
        };
        for (k, mut cols) in [
            vec![1., 0., x, -y, z - 83., 0.],
            vec![0., 1., y, x, 0., z - 83.],
        ]
        .into_iter()
        .enumerate()
        {
            cols.extend(basis.iter().map(|b| b[i][k]));
            cols.push(target[i][k] - rest[i][k]);
            rows.push((cols, weight));
        }
    }
    let mut prior = vec![0.1, 0.1, 460., 2900., 1900., 4600.];
    prior.resize(count + 6, 36.);
    let solution = solve(rows, &prior);
    let [tx, ty, zoom, roll, yaw, pitch] = std::array::from_fn(|i| solution[i]);
    ensure!(
        solution.iter().all(|n| n.is_finite()),
        "不能拟合人脸 / Face fit failed"
    );
    let project = |[x, y, z]: Vec3| {
        [
            tx + (1. + zoom) * x - roll * y + yaw * (z - 83.),
            ty + (1. + zoom) * y + roll * x + pitch * (z - 83.),
        ]
    };
    for (&coeff, b) in solution[6..].iter().zip(&head.basis) {
        let value = coeff.clamp(-2.4, 2.4);
        for (point, d) in points.iter_mut().zip(b) {
            for k in 0..3 {
                point[k] += d[k] * value
            }
        }
    }
    let fitted = head.anchors(&points);
    let offsets = fitted
        .iter()
        .enumerate()
        .map(|(i, &p)| {
            let [u, v] = project(p);
            let weight = match i {
                0..=16 => 0.16,
                17..=26 => 0.44,
                _ => 1.,
            };
            (
                p,
                [
                    (target[i][0] - u).clamp(-13., 13.),
                    (target[i][1] - v).clamp(-12., 12.),
                ],
                weight,
            )
        })
        .collect::<Vec<_>>();
    let source = points
        .iter()
        .map(|&p| {
            let [mut u, mut v] = project(p);
            if p[2] > 6. && p[1] > -132. {
                let (mut x, mut y, mut w) = (0., 0., 0.000001);
                for &(q, [du, dv], weight) in &offsets {
                    let [dx, dy, dz] = sub(p, q);
                    let d = dx * dx + dy * dy + 0.18 * dz * dz + 5.;
                    let blend = weight / (d * d);
                    x += du * blend;
                    y += dv * blend;
                    w += blend;
                }
                u += x / w;
                v += y / w;
            }
            [
                center[0] + scale * (c * u + s * v),
                center[1] + scale * (s * u - c * v),
            ]
        })
        .collect();
    let values = ["av-width", "av-chin", "av-nose"].map(|k| j.num(k, -100., 100.));
    let controls = shape_controls(&basis);
    for (scale, row) in values.into_iter().zip(&controls) {
        let f = scale? as f32 / 100.;
        if f == 0. {
            continue;
        }
        for (b, &c) in head.basis.iter().zip(row) {
            for (p, d) in points.iter_mut().zip(b) {
                for k in 0..3 {
                    p[k] += c * f * d[k]
                }
            }
        }
    }
    Ok(Fit {
        points,
        source,
        markers,
        scale,
    })
}
