//! glTF 2.0 binary. A neck joint, a stationary root and facial blend shapes
//! share the pose curves used by the software renderer.
use super::*;
use render::{EXPRESSIONS, PIVOT, Portrait};
use serde_json::{Value, json};

#[derive(Default)]
struct Pack {
    data: Vec<u8>,
    views: Vec<Value>,
    access: Vec<Value>,
}
impl Pack {
    fn view(&mut self, bytes: &[u8], target: u32) -> usize {
        while self.data.len() % 4 != 0 {
            self.data.push(0);
        }
        let mut info = json!({"buffer":0,"byteOffset":self.data.len(),"byteLength":bytes.len()});
        if target != 0 {
            info["target"] = json!(target);
        }
        self.views.push(info);
        self.data.extend_from_slice(bytes);
        self.views.len() - 1
    }
    fn field(&mut self, data: &[u8], kind: &str, ty: u32, n: usize, target: u32) -> usize {
        let id = self.view(data, target);
        self.access
            .push(json!({"bufferView":id,"componentType":ty,"type":kind,"count":n}));
        self.access.len() - 1
    }
    fn floats<const N: usize>(
        &mut self,
        arr: impl IntoIterator<Item = [f32; N]>,
        bounds: bool,
        attribute: bool,
    ) -> usize {
        let mut min = [f32::INFINITY; N];
        let mut max = [f32::NEG_INFINITY; N];
        let mut buf = vec![];
        for row in arr {
            for (k, v) in row.into_iter().enumerate() {
                min[k] = min[k].min(v);
                max[k] = max[k].max(v);
                buf.extend(v.to_le_bytes());
            }
        }
        let ty = match N {
            1 => "SCALAR",
            2 => "VEC2",
            3 => "VEC3",
            4 => "VEC4",
            16 => "MAT4",
            _ => unreachable!(),
        };
        let id = self.field(
            &buf,
            ty,
            5126,
            buf.len() / 4 / N,
            if attribute { 34962 } else { 0 },
        );
        if bounds {
            self.access[id]["min"] = json!(min.as_slice());
            self.access[id]["max"] = json!(max.as_slice());
        }
        id
    }
}
fn meters(p: Vec3) -> Vec3 {
    p.map(|v| v * 0.001)
}
pub(super) fn export(mesh: &Portrait, clip: &str, intensity: f32) -> Result<Vec<u8>> {
    let mut bin = Pack::default();
    let positions = bin.floats(mesh.verts.iter().copied().map(meters), true, true);
    let normals = bin.floats(mesh.normals(&mesh.verts), false, true);
    let mut atlas = RgbImage::new(2048, 2048);
    image::imageops::replace(&mut atlas, &mesh.atlas, 0, 0);
    let uv = bin.floats(
        mesh.uv.iter().map(|&[u, v]| {
            [
                u * mesh.atlas.width() as f32 / 2048.,
                v * mesh.atlas.height() as f32 / 2048.,
            ]
        }),
        false,
        true,
    );
    let indices = mesh
        .tris
        .iter()
        .flatten()
        .flat_map(|&i| (i as u32).to_le_bytes())
        .collect::<Vec<_>>();
    let triangles = bin.field(&indices, "SCALAR", 5125, mesh.tris.len() * 3, 34963);
    let joint_indices = (0..mesh.map.len())
        .flat_map(|i| [0, u8::from(mesh.neck(i) > 0.), 0, 0])
        .collect::<Vec<_>>();
    let joints = bin.field(&joint_indices, "VEC4", 5121, mesh.map.len(), 34962);
    let weights = bin.floats(
        (0..mesh.map.len()).map(|i| {
            let t = mesh.neck(i);
            [1. - t, t, 0., 0.]
        }),
        false,
        true,
    );
    let pivot = meters(PIVOT);
    let matrix = |[x, y, z]: Vec3| {
        [
            1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1., 0., -x, -y, -z, 1.,
        ]
    };
    let matrices = bin.floats([matrix([0.; 3]), matrix(pivot)], false, false);
    let mut targets = vec![];
    for key in EXPRESSIONS {
        let shape = HEAD.morph(key);
        let id = bin.floats(
            mesh.map
                .iter()
                .map(|&v| meters(shape.get(v).copied().unwrap_or_default())),
            true,
            true,
        );
        targets.push(json!({"POSITION":id}));
    }
    let times = bin.floats((0..=72).map(|t| [t as f32 / 24.]), true, false);
    let frames = (0..=72)
        .map(|t| render::pose(clip, intensity, t as f32 / 72.))
        .collect::<Vec<_>>();
    let turn = bin.floats(
        frames.iter().map(|p| {
            let (s, c) = (p.yaw * 0.5).sin_cos();
            [0., s, 0., c]
        }),
        false,
        false,
    );
    let nod = bin.floats(
        frames.iter().map(|p| {
            let (s, c) = (p.nod * 0.5).sin_cos();
            [s, 0., 0., c]
        }),
        false,
        false,
    );
    let blend = bin.floats(
        frames.iter().flat_map(|p| p.face.map(|w| [w])),
        false,
        false,
    );
    let img = bin.view(&picture::png(&Img::ImageRgb8(atlas))?, 0);
    let mut json = serde_json::to_vec(&json!({
        "asset":{"version":"2.0","generator":"Little Workshop","copyright":"GNM v4 OpenXR Head (c) 2026 Google LLC. Modified mesh under Apache-2.0, https://www.apache.org/licenses/LICENSE-2.0",
            "extras":{"attribution":include_str!("../../../../assets/face/NOTICE"),"license":include_str!("../../../../assets/face/LICENSE")}},
        "scene":0,"scenes":[{"nodes":[0,2]}],
        "nodes":[{"name":"Torso","children":[1]},{"name":"Neck","translation":pivot},{"name":"Portrait","mesh":0,"skin":0}],
        "skins":[{"joints":[0,1],"skeleton":0,"inverseBindMatrices":matrices}],
        "meshes":[{"name":"Portrait","extras":{"targetNames":EXPRESSIONS},"weights":frames[0].face,"primitives":[{
            "attributes":{"POSITION":positions,"NORMAL":normals,"TEXCOORD_0":uv,"JOINTS_0":joints,"WEIGHTS_0":weights},
            "indices":triangles,"material":0,"targets":targets
        }]}],
        "images":[{"bufferView":img,"mimeType":"image/png"}],"textures":[{"source":0,"sampler":0}],
        "samplers":[{"magFilter":9729,"minFilter":9729,"wrapS":33071,"wrapT":33071}],
        "materials":[{"doubleSided":true,"pbrMetallicRoughness":{"baseColorTexture":{"index":0},"metallicFactor":0.,"roughnessFactor":0.89}}],
        "animations":[{"name":clip,"channels":[
            {"sampler":0,"target":{"node":0,"path":"rotation"}},{"sampler":1,"target":{"node":1,"path":"rotation"}},
            {"sampler":2,"target":{"node":2,"path":"weights"}}],
            "samplers":[{"input":times,"output":turn},{"input":times,"output":nod},{"input":times,"output":blend}]}],
        "buffers":[{"byteLength":bin.data.len()}],"bufferViews":bin.views,"accessors":bin.access
    }))?;
    while json.len() % 4 != 0 {
        json.push(b' ');
    }
    while bin.data.len() % 4 != 0 {
        bin.data.push(0);
    }
    let mut result = b"glTF".to_vec();
    result.extend(2u32.to_le_bytes());
    result.extend(((28 + json.len() + bin.data.len()) as u32).to_le_bytes());
    for (kind, chunk) in [(b"JSON", json), (b"BIN\0", bin.data)] {
        result.extend((chunk.len() as u32).to_le_bytes());
        result.extend(kind);
        result.extend(chunk);
    }
    Ok(result)
}
