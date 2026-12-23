//! On-device fitting to the reduced GNM OpenXR head. Model credits and
//! modifications are included with the distribution in the native notices.
use super::*;
use image::{DynamicImage as Img, RgbImage, Rgba, RgbaImage};
use serde::Deserialize;
use std::sync::LazyLock;
mod fit;
mod glb;
mod net;
mod render;
type Vec3 = [f32; 3];
type Vec2 = [f32; 2];
fn distance(a: Vec2, b: Vec2) -> f32 {
    (a[0] - b[0]).hypot(a[1] - b[1])
}
fn interp<const N: usize>(a: [f32; N], b: [f32; N], f: f32) -> [f32; N] {
    std::array::from_fn(|i| a[i] + (b[i] - a[i]) * f)
}
fn sub(a: Vec3, b: Vec3) -> Vec3 {
    std::array::from_fn(|i| a[i] - b[i])
}
fn cross([x, y, z]: Vec3, [u, v, w]: Vec3) -> Vec3 {
    [y * w - z * v, z * u - x * w, x * v - y * u]
}
fn normalize(a: Vec3) -> Vec3 {
    let d = (a[0] * a[0] + a[1] * a[1] + a[2] * a[2])
        .sqrt()
        .max(0.000001);
    a.map(|v| v / d)
}
fn smooth(a: f32, b: f32, x: f32) -> f32 {
    let u = ((x - a) / (b - a)).clamp(0., 1.);
    u * u * (3. - 2. * u)
}
fn sample(image: &RgbImage, x: f32, y: f32) -> Vec3 {
    let u = x.clamp(0., image.width() as f32 - 1.);
    let v = y.clamp(0., image.height() as f32 - 1.);
    let i = u as u32;
    let j = v as u32;
    let k = (i + 1).min(image.width() - 1);
    let r = (j + 1).min(image.height() - 1);
    let get = |x, y| image.get_pixel(x, y).0.map(|c| c as f32);
    interp(
        interp(get(i, j), get(k, j), u.fract()),
        interp(get(i, r), get(k, r), u.fract()),
        v.fract(),
    )
}
fn inflate(b: &[u8]) -> Vec<u8> {
    use std::io::Read;
    let mut out = vec![];
    flate2::read::GzDecoder::new(b)
        .read_to_end(&mut out)
        .expect("bundled asset");
    out
}
#[derive(Deserialize)]
struct Meta {
    vertices: usize,
    indices: usize,
    seams: usize,
    pcs: usize,
    names: Vec<String>,
    scales: Vec<f32>,
    landmarks: Vec<[f32; 6]>,
}
struct Head {
    meta: Meta,
    base: Vec<Vec3>,
    tris: Vec<[usize; 3]>,
    uv: Vec<(usize, Vec2)>,
    parts: Vec<u8>,
    skin: Vec<u8>,
    basis: Vec<Vec<Vec3>>,
}
impl Head {
    fn load() -> Self {
        let meta: Meta = serde_json::from_str(include_str!("../../../../assets/face/head.json"))
            .expect("head metadata");
        let bytes = inflate(include_bytes!("../../../../assets/face/head.bin.gz"));
        let mut it = bytes
            .chunks_exact(2)
            .map(|b| u16::from_le_bytes([b[0], b[1]]));
        let base = (0..meta.vertices)
            .map(|_| std::array::from_fn(|_| it.next().unwrap() as i16 as f32 * 0.01))
            .collect();
        let tris = (0..meta.indices / 3)
            .map(|_| std::array::from_fn(|_| it.next().unwrap() as usize))
            .collect();
        let uv = (0..meta.seams)
            .map(|_| {
                (
                    it.next().unwrap() as usize,
                    [
                        it.next().unwrap() as f32 / 65535.,
                        1. - it.next().unwrap() as f32 / 65535.,
                    ],
                )
            })
            .collect();
        let start = 2 * (meta.vertices * 3 + meta.indices + meta.seams * 3);
        let parts = bytes[start..start + meta.vertices].to_owned();
        let skin = bytes[start + meta.vertices..start + 2 * meta.vertices].to_owned();
        let basis = bytes[start + 2 * meta.vertices..]
            .chunks_exact(meta.vertices * 3)
            .zip(&meta.scales)
            .map(|(values, scale)| {
                values
                    .chunks_exact(3)
                    .map(|v| std::array::from_fn(|k| v[k] as i8 as f32 * scale))
                    .collect()
            })
            .collect::<Vec<Vec<_>>>();
        assert_eq!(basis.len(), meta.pcs + meta.names.len());
        Self {
            meta,
            base,
            tris,
            uv,
            parts,
            skin,
            basis,
        }
    }
    fn anchors(&self, points: &[Vec3]) -> Vec<Vec3> {
        self.meta
            .landmarks
            .iter()
            .map(|&[a, wa, b, wb, c, wc]| {
                std::array::from_fn(|i| {
                    (points[a as usize][i] * wa
                        + points[b as usize][i] * wb
                        + points[c as usize][i] * wc)
                        / (wa + wb + wc)
                })
            })
            .collect()
    }
    fn morph(&self, key: &str) -> &[Vec3] {
        &self.basis[self.meta.pcs
            + self
                .meta
                .names
                .iter()
                .position(|s| s == key)
                .expect("morph")]
    }
}
static HEAD: LazyLock<Head> = LazyLock::new(Head::load);

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn bundled_face() -> Result<()> {
        let j = Job::sample("avatar", 0)?;
        let photo = picture::load(&j.first()?.bytes)?.to_rgb8();
        let points = net::landmarks(&photo)?;
        assert_eq!(points.len(), 68);
        assert!(points[8][1] > points[30][1] && points[36][0] < points[45][0]);
        assert_eq!(HEAD.base.len(), 17821);
        assert!(HEAD.tris.iter().flatten().all(|&i| i < HEAD.uv.len()));
        Ok(())
    }
}

pub struct Avatar {
    mesh: render::Portrait,
    clip: String,
    intensity: f32,
}
impl std::fmt::Debug for Avatar {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Avatar")
            .field("clip", &self.clip)
            .finish_non_exhaustive()
    }
}
impl Avatar {
    pub fn render(&self, phase: f32, angle: f32, size: usize, transparent: bool) -> Img {
        let mut p = render::pose(&self.clip, self.intensity, phase);
        p.yaw += angle;
        self.mesh.frame(p, size.clamp(64, 1536), transparent)
    }
    fn expressions(&self, zip: bool) -> Result<Product> {
        let mut sheet = RgbaImage::new(1536, 1536);
        let mut files = vec![];
        for (k, face) in [
            [0., 0., 0., 0., 0., 0., 0.],
            [0.92, 0., 0., 0.08, 0., 0., 0.],
            [0.48, 1., 0., 0., 0.24, 0., 0.],
            [0., 0., 0., 0.22, 0.64, 0., 0.],
            [0., 0., 0., 0., 0., 1., 0.3],
            [0.45, 1., 1., 0., 0., 0., 0.],
            [0.76, 0., 0., 0.23, 0.31, 0., 0.],
            [0., 0., 0., 0.07, 0., 0.27, 0.88],
            [0.14, 0., 1., 0., 0.33, 0., 0.],
        ]
        .into_iter()
        .enumerate()
        {
            let p = render::Pose {
                face: face.map(|v| (v * self.intensity).min(1.)),
                yaw: ((k % 3) as f32 - 1.) * 0.22,
                nod: 0.,
            };
            let img = self.mesh.frame(p, 512, zip);
            if zip {
                files.push(FileData::new(
                    format!("portrait-{:02}.png", k + 1),
                    picture::png(&img)?,
                ));
            }
            image::imageops::replace(
                &mut sheet,
                &img.to_rgba8(),
                (k % 3) as i64 * 512,
                (k / 3) as i64 * 512,
            );
        }
        let png = picture::png(&Img::ImageRgba8(sheet))?;
        Ok(if zip {
            Product::binary("stickers.zip", archive(files)?, "9 × PNG").with_preview(png)
        } else {
            Product::image("expressions.png", png, "1536 × 1536")
        })
    }
}
pub(super) fn create(j: &Job) -> Result<Product> {
    let intensity = j.num("av-strength", 0., 100.)? as f32 / 65.;
    let clip = j.get("av-clip");
    let photo = picture::load(&j.first()?.bytes)?;
    let photo = if photo.width().max(photo.height()) > 2048 {
        picture::small(&photo, 2048)
    } else {
        photo
    };
    let rgb = photo.into_rgb8();
    let model = Arc::new(Avatar {
        mesh: render::Portrait::new(fit::compute(&rgb, j)?, &rgb),
        clip: clip.to_owned(),
        intensity,
    });
    let mut product = match j.get("av-format") {
        "png" => Product::image(
            "avatar.png",
            picture::png(&model.render(0., 0., 1024, true))?,
            "1024 × 1024",
        ),
        "sheet" | "zip" => model.expressions(j.get("av-format") == "zip")?,
        "gif" => picture::gif(
            (0..36).map(|k| Ok(model.render(k as f32 / 36., 0., 384, false))),
            384,
            384,
            83,
        )?,
        "video" => Product::binary(
            "avatar.mp4",
            media::movie(
                (0..72).map(|k| Ok(model.render(k as f32 / 72., 0., 640, false))),
                24.,
            )?,
            "640 × 640 · 24 fps · 3 s",
        ),
        _ => Product::binary(
            "avatar.glb",
            glb::export(&model.mesh, clip, intensity)?,
            format!(
                "glTF 2.0 · {} {} · 3 s",
                model.mesh.tris.len(),
                j.t("个三角面", "triangles")
            ),
        ),
    };
    if product.preview.is_none() {
        product = product.with_preview(picture::png(&model.render(0., 0., 640, false))?);
    }
    product.avatar = Some(model);
    Ok(product)
}
