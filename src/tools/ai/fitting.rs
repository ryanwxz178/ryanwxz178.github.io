//! Built-in previews are precomputed. Only an explicitly confirmed custom
//! request can send the two resized, re-encoded images to a fixed endpoint.
use super::*;
use image::{DynamicImage, Rgba, RgbaImage, imageops};
use serde_json::Value;
use std::time::Duration;
include!(concat!(env!("OUT_DIR"), "/wardrobe.rs"));
static ITEMS: LazyLock<Vec<[String; 3]>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../assets/fitting/items.json")).unwrap()
});
const API: &str = "https://fashn-ai-fashn-vton-1-5.hf.space/gradio_api/";
fn index(person: usize, item: usize) -> usize {
    item / 9 * 27 + person * 9 + item % 9
}
pub fn sample(person: usize, item: usize) -> Option<&'static [u8]> {
    if person >= PEOPLE.len() || item >= GARMENTS.len() {
        None
    } else {
        Some(LOOKS[index(person, item)])
    }
}
fn local(j: &Job, item: usize) -> Result<Product> {
    let person = j.int("person", 0, PEOPLE.len() - 1)?;
    let caption = &ITEMS[item][1 + j.lang];
    let sample = |i: usize| LOOKS[index(person, i)];
    if !j.flag("compare") {
        return Ok(Product::image(
            "fitting.webp",
            sample(item).to_vec(),
            format!("{caption} · {}", j.t("内置样片", "Built-in sample")),
        ));
    }
    let mut board = RgbaImage::from_pixel(1224, 1824, Rgba([250, 249, 247, 255]));
    let mut names = vec![];
    for n in 0..4 {
        let k = (item + n) % GARMENTS.len();
        let img = picture::load(sample(k))?.resize(600, 900, imageops::FilterType::Lanczos3);
        imageops::overlay(
            &mut board,
            &img,
            8 + (n % 2) as i64 * 608 + 300 - img.width() as i64 / 2,
            8 + (n / 2) as i64 * 908 + 450 - img.height() as i64 / 2,
        );
        names.push(ITEMS[k][1 + j.lang].clone());
    }
    Ok(Product::image(
        "outfits.jpg",
        picture::jpeg(&DynamicImage::ImageRgba8(board), 90)?,
        format!(
            "{} · {}",
            j.t("内置样片", "Local samples"),
            names.join(" / ")
        ),
    ))
}
fn file_path(v: &Value) -> Result<&str> {
    static VALID: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"^/tmp/gradio/[a-f0-9]{64}/[A-Za-z0-9_-]{1,80}\.(?:webp|png|jpe?g)$").unwrap()
    });
    v.as_str()
        .filter(|s| VALID.is_match(s))
        .context("试衣服务返回了无效文件名 / Invalid fitting result")
}
fn result_path(text: &str) -> Result<String> {
    let normalized = text.replace("\r\n", "\n");
    for event in normalized.split("\n\n") {
        let field = |key: &str| {
            event
                .lines()
                .find_map(|s| s.strip_prefix(key))
                .map(str::trim)
        };
        match field("event:") {
            Some("error") => bail!(
                "试衣服务繁忙或额度不足，可稍后再试 / Fitting service unavailable or rate limited"
            ),
            Some("complete") => {
                let result: Value =
                    serde_json::from_str(field("data:").context("No fitting result")?)?;
                return Ok(file_path(&result[0]["path"])?.to_owned());
            }
            _ => {}
        }
    }
    bail!("试衣请求未完成 / Incomplete fitting")
}
fn online(j: &Job, item: usize) -> Result<Product> {
    ensure!(j.confirmed, "请先确认本次上传 / Confirm this upload first");
    ensure!(
        j.files.len() <= 2,
        "请按人物、服装的顺序选两张图，或只添加人物 / Add a person, then optionally one garment"
    );
    let kind = match j.get("kind") {
        "Tops" => "tops",
        "Bottoms" => "bottoms",
        "One-pieces" => "one-pieces",
        _ if j.files.len() == 1 => &ITEMS[item][0],
        _ => bail!("请选择自选服装的类型 / Choose the custom garment type"),
    };
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(180)))
        .max_redirects(0)
        .max_redirects_will_error(true)
        .user_agent("LittleWorkshop/1.0")
        .build()
        .into();
    let boundary = format!("LittleWorkshop{}", uuid::Uuid::new_v4().simple());
    let mut body = Vec::new();
    let garment = j
        .files
        .get(1)
        .map_or(GARMENTS[item], |f| f.bytes.as_slice());
    for (role, raw) in [
        ("person", j.first()?.bytes.as_slice()),
        ("garment", garment),
    ] {
        let output = picture::jpeg(&picture::small(&picture::load(raw)?, 1536), 91)?;
        ensure!(
            output.len() <= 5_000_000,
            "单张上传图片过大 / Image too large"
        );
        write!(
            &mut body,
            "--{boundary}\r\nContent-Disposition: form-data; name=\"files\"; filename=\"{role}.jpg\"\r\nContent-Type: image/jpeg\r\n\r\n"
        )?;
        body.extend_from_slice(&output);
        body.extend_from_slice(b"\r\n");
    }
    write!(&mut body, "--{boundary}--\r\n")?;
    let mut upload = agent
        .post(format!("{API}upload"))
        .header(
            "Content-Type",
            format!("multipart/form-data; boundary={boundary}"),
        )
        .send(body.as_slice())?;
    let paths: Value = upload.body_mut().with_config().limit(32768).read_json()?;
    let meta = |v: &Value| -> Result<Value> {
        Ok(json!({"path":file_path(v)?,"meta":{"_type":"gradio.FileData"}}))
    };
    let payload =
        json!({"data":[meta(&paths[0])?,meta(&paths[1])?,kind,"flat-lay",30,1.5,42,false]});
    let ticket: Value = agent
        .post(format!("{API}call/try_on"))
        .send_json(&payload)?
        .body_mut()
        .with_config()
        .limit(32768)
        .read_json()?;
    let token = ticket["event_id"]
        .as_str()
        .filter(|s| s.len() == 32 && s.bytes().all(|c| c.is_ascii_hexdigit()))
        .context("试衣服务未接受请求 / Fitting request rejected")?;
    let stream = agent
        .get(format!("{API}call/try_on/{token}"))
        .call()?
        .body_mut()
        .with_config()
        .limit(256000)
        .read_to_string()?;
    let path = result_path(&stream)?;
    let mut response = agent.get(format!("{API}file={path}")).call()?;
    let typ = response
        .headers()
        .get("Content-Type")
        .and_then(|h| h.to_str().ok())
        .unwrap_or("")
        .split(';')
        .next()
        .unwrap_or("");
    ensure!(
        matches!(typ, "image/webp" | "image/jpeg" | "image/png"),
        "Invalid fitting media type"
    );
    let raw = response
        .body_mut()
        .with_config()
        .limit(8000000)
        .read_to_vec()?;
    let image = picture::load(&raw)?;
    Ok(Product::image(
        "try-on.png",
        picture::png(&image)?,
        j.t("在线试衣结果", "Online fitting"),
    ))
}
pub fn run(j: &Job) -> Result<Product> {
    let item = j.int("look", 0, GARMENTS.len() - 1)?;
    if j.files.is_empty() {
        local(j, item)
    } else {
        online(j, item)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn wardrobe_boundary() -> Result<()> {
        assert_eq!(ITEMS.len(), 27);
        let mut all = std::collections::BTreeSet::new();
        for p in 0..PEOPLE.len() {
            for g in 0..GARMENTS.len() {
                let idx = index(p, g);
                assert!(all.insert(idx));
                assert_eq!(&LOOKS[idx][8..12], b"WEBP");
            }
        }
        assert_eq!(all.len(), 81);
        let mut j = Job::sample("try-on", 0)?;
        j.files.push(FileData::new("no-network", vec![]));
        assert!(run(&j).unwrap_err().to_string().contains("Confirm"));
        assert!(
            result_path("event: complete\ndata: [{\"path\":\"https://example.org/file.png\"}]\n\n")
                .is_err()
        );
        let path = format!("/tmp/gradio/{}/image_1.webp", "a".repeat(64));
        assert_eq!(
            result_path(&format!(
                "event: heartbeat\ndata: null\n\nevent: complete\ndata: [{{\"path\":\"{path}\"}}]\n\n"
            ))?,
            path
        );
        Ok(())
    }
}
