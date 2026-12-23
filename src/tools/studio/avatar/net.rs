//! Native inference for the two fixed MediaPipe graphs in assets/face.
//! No model, graph or instruction is ever parsed from a user's photo.
use super::*;
use image::RgbImage;
use serde::Deserialize;
use std::{collections::BTreeMap, sync::LazyLock};
type Layer = (
    String,
    usize,
    Vec<usize>,
    [usize; 3],
    [usize; 3],
    usize,
    usize,
    usize,
);
#[derive(Deserialize)]
struct Model {
    layers: Vec<Layer>,
    constants: BTreeMap<usize, [usize; 2]>,
    outputs: [usize; 2],
}
struct Graph {
    model: Model,
    weights: Vec<f32>,
}
fn half(v: u16) -> f32 {
    let e = (v >> 10) & 31;
    let m = (v & 1023) as f32;
    let n = if e == 0 {
        m * 2.0f32.powi(-24)
    } else {
        (m + 1024.) * 2.0f32.powi(e as i32 - 25)
    };
    if v & 0x8000 != 0 { -n } else { n }
}
fn dot(a: &[f32], b: &[f32]) -> f32 {
    let mut p = [0.; 4];
    let n = a.len() / 4 * 4;
    for (x, y) in a[..n].chunks_exact(4).zip(b[..n].chunks_exact(4)) {
        for i in 0..4 {
            p[i] += x[i] * y[i];
        }
    }
    p.iter().sum::<f32>() + a[n..].iter().zip(&b[n..]).map(|(x, y)| x * y).sum::<f32>()
}
impl Graph {
    fn load(json: &str, data: &[u8]) -> Self {
        let model: Model = serde_json::from_str(json).expect("bundled model graph");
        let bytes = inflate(data);
        let weights = bytes
            .chunks_exact(2)
            .map(|v| half(u16::from_le_bytes([v[0], v[1]])))
            .collect();
        Self { model, weights }
    }
    fn evaluate(&self, input: Vec<f32>) -> (Vec<f32>, Vec<f32>) {
        use std::borrow::Cow;
        let model = &self.model;
        let mut memory: Vec<Cow<'_, [f32]>> = vec![Cow::Borrowed(&[]); 384];
        for (&slot, &[i, n]) in &model.constants {
            memory[slot] = Cow::Borrowed(&self.weights[i..i + n]);
        }
        memory[0] = Cow::Owned(input);
        for (op, target, inputs, [h, w, channels], [oh, ow, depth], filter, stride, pad) in
            &model.layers
        {
            let (h, w, ch, oh, ow, d, k, stride, pad) =
                (*h, *w, *channels, *oh, *ow, *depth, *filter, *stride, *pad);
            let a = memory[inputs[0]].as_ref();
            let b = inputs.get(1).map_or(&[][..], |&i| memory[i].as_ref());
            let c = inputs.get(2).map_or(&[][..], |&i| memory[i].as_ref());
            let mut y = vec![0f32; oh * ow * d];
            match op.as_str() {
                "RESHAPE" => y.copy_from_slice(a),
                "CONCATENATION" => {
                    y[..a.len()].copy_from_slice(a);
                    y[a.len()..].copy_from_slice(b);
                }
                "RELU" => {
                    for (v, x) in y.iter_mut().zip(a) {
                        *v = x.max(0.)
                    }
                }
                "PRELU" => {
                    for (j, (v, &x)) in y.iter_mut().zip(a).enumerate() {
                        *v = if x >= 0. { x } else { x * b[j % ch] }
                    }
                }
                "ADD" => {
                    for ((v, x), r) in y.iter_mut().zip(a).zip(b) {
                        *v = x + r
                    }
                }
                "PAD" => {
                    for (v, x) in y.chunks_exact_mut(d).zip(a.chunks_exact(ch)) {
                        v[..ch].copy_from_slice(x)
                    }
                }
                "MAX_POOL_2D" => {
                    for i in 0..oh * ow {
                        let start = 2 * (i / ow * w + i % ow) * ch;
                        for j in 0..ch {
                            let u = start + j;
                            let v = u + w * ch;
                            y[i * ch + j] = a[u].max(a[u + ch]).max(a[v]).max(a[v + ch]);
                        }
                    }
                }
                "CONV_2D" if k == 1 => {
                    for (dst, src) in y.chunks_exact_mut(d).zip(a.chunks_exact(ch)) {
                        for ((v, weight), bias) in dst.iter_mut().zip(b.chunks_exact(ch)).zip(c) {
                            *v = *bias + dot(src, weight);
                        }
                    }
                }
                "CONV_2D" | "DEPTHWISE_CONV_2D" => {
                    let depthwise = op == "DEPTHWISE_CONV_2D";
                    for i in 0..oh * ow {
                        let output = &mut y[i * d..(i + 1) * d];
                        output.copy_from_slice(c);
                        let top = i / ow * stride;
                        let left = i % ow * stride;
                        for u in 0..k {
                            for v in 0..k {
                                let row = (top + u).wrapping_sub(pad);
                                let col = (left + v).wrapping_sub(pad);
                                if row >= h || col >= w {
                                    continue;
                                }
                                let idx = (row * w + col) * ch;
                                let at = (u * k + v) * ch;
                                let x = &a[idx..idx + ch];
                                if depthwise {
                                    for ((out, p), weight) in
                                        output.iter_mut().zip(x).zip(&b[at..at + ch])
                                    {
                                        *out += p * weight
                                    }
                                } else {
                                    for (j, val) in output.iter_mut().enumerate() {
                                        let wb = j * k * k * ch + at;
                                        *val += dot(x, &b[wb..wb + ch]);
                                    }
                                }
                            }
                        }
                    }
                }
                _ => unreachable!("unsupported bundled operation"),
            }
            memory[*target] = Cow::Owned(y)
        }
        let [a, b] = model.outputs;
        (memory[a].to_vec(), memory[b].to_vec())
    }
}
static DETECTOR: LazyLock<Graph> = LazyLock::new(|| {
    Graph::load(
        include_str!("../../../../assets/face/detector.json"),
        include_bytes!("../../../../assets/face/detector.bin.gz"),
    )
});
static MESH: LazyLock<Graph> = LazyLock::new(|| {
    Graph::load(
        include_str!("../../../../assets/face/mesh.json"),
        include_bytes!("../../../../assets/face/mesh.bin.gz"),
    )
});
fn pixels(
    photo: &RgbImage,
    n: usize,
    center: [f32; 2],
    side: f32,
    angle: f32,
    detector: bool,
) -> Vec<f32> {
    let (s, c) = angle.sin_cos();
    let stride = side / n as f32;
    let mut result = Vec::with_capacity(n * n * 3);
    for y in 0..n {
        for x in 0..n {
            let u = (x as f32 + 0.5 - n as f32 / 2.) * stride;
            let v = (y as f32 + 0.5 - n as f32 / 2.) * stride;
            let fx = center[0] + u * c - v * s;
            let fy = center[1] + u * s + v * c;
            let rgb = if fx >= 0.
                && fy >= 0.
                && fx < photo.width() as f32
                && fy < photo.height() as f32
            {
                sample(photo, fx, fy)
            } else {
                [0.; 3]
            };
            for col in rgb {
                result.push(if detector {
                    col / 127.5 - 1.
                } else {
                    col / 255.
                })
            }
        }
    }
    result
}
#[derive(Clone, Copy)]
struct Box2 {
    x: f32,
    y: f32,
    size: f32,
    angle: f32,
    score: f32,
    total: f32,
}
fn detect(photo: &RgbImage) -> Result<Box2> {
    let w = photo.width() as f32;
    let h = photo.height() as f32;
    let side = w.max(h);
    let scale = side / 128.;
    let (boxes, prob) = DETECTOR.evaluate(pixels(photo, 128, [w / 2., h / 2.], side, 0., true));
    let mut found = vec![];
    for (i, &p) in prob.iter().enumerate() {
        let score = 1. / (1. + (-p).exp());
        if score < 0.57 {
            continue;
        }
        let (stride, cell) = if i < 512 {
            (8, i / 2)
        } else {
            (16, (i - 512) / 6)
        };
        let bx = cell % (128 / stride);
        let by = cell / (128 / stride);
        let b = &boxes[16 * i..];
        let x = (((bx as f32 + 0.5) * stride as f32 - 64.) + b[0]) * scale + w / 2.;
        let y = (((by as f32 + 0.5) * stride as f32 - 64.) + b[1]) * scale + h / 2.;
        let size = b[2] * scale;
        if size < 32. || x < 0. || x > w || y < 0. || y > h {
            continue;
        }
        let angle = (b[7] - b[5]).atan2(b[6] - b[4]);
        found.push(Box2 {
            x,
            y,
            size,
            angle,
            score,
            total: score,
        });
    }
    found.sort_by(|a, b| b.score.total_cmp(&a.score));
    let mut groups: Vec<Box2> = vec![];
    for cand in found {
        if let Some(old) = groups
            .iter_mut()
            .find(|f| (f.x - cand.x).hypot(f.y - cand.y) < 0.45 * (f.size + cand.size))
        {
            old.total += cand.score;
            let f = cand.score / old.total;
            old.x += f * (cand.x - old.x);
            old.y += f * (cand.y - old.y);
            old.size += f * (cand.size - old.size);
            old.angle += f * (cand.angle - old.angle);
        } else {
            groups.push(cand);
        }
    }
    groups.sort_by(|a, b| (b.size * b.score).total_cmp(&(a.size * a.score)));
    ensure!(
        groups.get(1).is_none_or(|b| b.score < 0.7),
        "检测到多张脸，请选择单人照片 / Select a single portrait"
    );
    groups
        .first()
        .copied()
        .context("未检测到人脸，请换一张清晰正脸近照 / Choose a clear, front-facing portrait")
}
pub(super) fn landmarks(photo: &RgbImage) -> Result<Vec<[f32; 2]>> {
    const INDICES: [usize; 68] = [
        234, 93, 132, 58, 172, 136, 150, 176, 152, 400, 379, 365, 397, 288, 361, 323, 454, 70, 63,
        105, 66, 107, 336, 296, 334, 293, 300, 168, 197, 5, 1, 98, 97, 2, 326, 327, 33, 160, 158,
        133, 153, 144, 362, 385, 387, 263, 373, 380, 61, 40, 37, 0, 267, 270, 291, 321, 314, 17,
        84, 91, 78, 81, 13, 311, 308, 402, 14, 178,
    ];
    let primary = detect(photo)?;
    let side = primary.size * 1.5;
    let (s, c) = primary.angle.sin_cos();
    let (coords, score) = MESH.evaluate(pixels(
        photo,
        192,
        [primary.x, primary.y],
        side,
        primary.angle,
        false,
    ));
    ensure!(
        score[0] > 0.35,
        "人脸不够清晰 / Facial features are obscured"
    );
    let points = INDICES
        .iter()
        .map(|&i| {
            let u = (coords[i * 3] / 192. - 0.5) * side;
            let v = (coords[i * 3 + 1] / 192. - 0.5) * side;
            [primary.x + u * c - v * s, primary.y + u * s + v * c]
        })
        .collect::<Vec<_>>();
    ensure!(
        distance(points[36], points[45]) >= 30. && points.iter().flatten().all(|n| n.is_finite()),
        "照片中的人脸过小 / Crop closer to the face"
    );
    Ok(points)
}
