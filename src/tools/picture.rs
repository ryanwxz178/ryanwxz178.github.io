use super::*;
use image::{
    DynamicImage as Img, GenericImageView, ImageDecoder, ImageFormat, Rgba, RgbaImage,
    imageops::{self, FilterType},
};
use resvg::usvg;
use std::sync::LazyLock;

pub fn load(bytes: &[u8]) -> Result<Img> {
    let mut reader = image::ImageReader::new(Cursor::new(bytes)).with_guessed_format()?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(16384);
    limits.max_image_height = Some(16384);
    limits.max_alloc = Some(320 << 20);
    reader.limits(limits);
    let mut decoder = reader
        .into_decoder()
        .context("无法识别图片 / Unsupported image")?;
    let (w, h) = decoder.dimensions();
    check_size(w, h)?;
    let orient = decoder.orientation()?;
    let mut img = Img::from_decoder(decoder)?;
    img.apply_orientation(orient);
    Ok(img)
}
fn check_size(w: u32, h: u32) -> Result<()> {
    ensure!(
        w > 0 && h > 0 && w <= 20000 && h <= 20000 && (w as u64 * h as u64) <= 48_000_000,
        "图像尺寸过大或无效 / Invalid or oversized image"
    );
    Ok(())
}
pub fn encode(img: &Img, fmt: ImageFormat) -> Result<Vec<u8>> {
    let mut out = Cursor::new(Vec::new());
    img.write_to(&mut out, fmt)?;
    Ok(out.into_inner())
}
pub fn png(img: &Img) -> Result<Vec<u8>> {
    encode(img, ImageFormat::Png)
}
pub fn flatten(img: &Img) -> image::RgbImage {
    if !img.color().has_alpha() {
        return img.to_rgb8();
    }
    let mut bg = RgbaImage::from_pixel(img.width(), img.height(), Rgba([255, 255, 255, 255]));
    imageops::overlay(&mut bg, &img.to_rgba8(), 0, 0);
    Img::ImageRgba8(bg).into_rgb8()
}
pub fn jpeg(img: &Img, quality: u8) -> Result<Vec<u8>> {
    let mut bytes = vec![];
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut bytes, quality)
        .encode_image(&flatten(img))?;
    Ok(bytes)
}
pub fn small(img: &Img, edge: u32) -> Img {
    if img.width().max(img.height()) <= edge {
        img.clone()
    } else {
        img.thumbnail(edge, edge)
    }
}
pub fn result(img: &Img, file: &str) -> Result<Product> {
    let bytes = png(img)?;
    Ok(Product::image(
        file,
        bytes,
        format!("{} × {} px", img.width(), img.height()),
    ))
}

pub fn examples(count: usize) -> Result<Vec<FileData>> {
    let mut output = vec![];
    for k in 0..count {
        let mut image = RgbaImage::new(1024, 720);
        for (x, y, p) in image.enumerate_pixels_mut() {
            let fx = x as f32 / 1024.;
            let fy = y as f32 / 720.;
            let ridge =
                0.53 + 0.124 * (fx * 8.3 + k as f32 * 0.27).sin() + 0.052 * (fx * 12.4).cos();
            let front = 0.72 + 0.11 * (fx * 6. - 0.82).sin();
            let rgb = if fy > front {
                [24, 73, 74]
            } else if fy > ridge {
                [60, 125, 122]
            } else if (fx - 0.70 + k as f32 * 0.1).powi(2) + ((fy - 0.34) * 0.7).powi(2) < 0.009 {
                [255, 248, 201]
            } else {
                [
                    (226. + fy * 36.) as u8,
                    (122. + fy * 137.) as u8,
                    (83. + fy * 68.) as u8,
                ]
            };
            *p = Rgba([rgb[0], rgb[1], rgb[2], 255]);
        }
        output.push(FileData::new(
            format!("landscape-{}.png", k + 1),
            png(&Img::ImageRgba8(image))?,
        ));
    }
    Ok(output)
}

/// Only internal drawings are parsed. User labels are escaped as text.
pub fn raster(svg: &str) -> Result<Img> {
    static FONTS: LazyLock<Arc<usvg::fontdb::Database>> = LazyLock::new(|| {
        let mut fonts = usvg::fontdb::Database::new();
        fonts.load_system_fonts();
        Arc::new(fonts)
    });
    let opt = usvg::Options {
        fontdb: FONTS.clone(),
        ..Default::default()
    };
    let tree = usvg::Tree::from_str(svg, &opt)?;
    let size = tree.size().to_int_size();
    check_size(size.width(), size.height())?;
    let mut map = tiny_skia::Pixmap::new(size.width(), size.height()).context("Image size")?;
    resvg::render(&tree, tiny_skia::Transform::default(), &mut map.as_mut());
    load(&map.encode_png()?)
}
pub fn label_image(text: &str, sz: u32, color: &str, alpha: f32, angle: f32) -> Result<Img> {
    let rgb = data::rgb(color)?;
    let color = format!("#{:02x}{:02x}{:02x}", rgb[0], rgb[1], rgb[2]);
    ensure!(
        text.chars().count() <= 180 && sz <= 800 && !text.trim().is_empty(),
        "水印内容过长或为空 / Check watermark text"
    );
    let size = sz.max(8);
    let approx = (text.chars().count() as f32 + 1.2) * size as f32;
    let h = size as f32 * 1.8;
    let c = angle.to_radians().cos().abs();
    let s = angle.to_radians().sin().abs();
    let w = (approx * c + h * s).ceil() as u32;
    let h = (approx * s + h * c).ceil() as u32;
    check_size(w, h)?;
    let text = html_escape::encode_text(text);
    let svg = format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}"><text font-family="PingFang SC,Microsoft YaHei,Noto Sans CJK SC,WenQuanYi Zen Hei,Arial,DejaVu Sans,sans-serif" font-size="{size}" fill="{color}" fill-opacity="{alpha}" text-anchor="middle" transform="translate({} {}) rotate({angle})" y="{}">{text}</text></svg>"#,
        w / 2,
        h / 2,
        size as f32 * 0.34
    );
    let img = raster(&svg)?;
    let mut x0 = w;
    let mut y0 = h;
    let mut x1 = 0;
    let mut y1 = 0;
    for (x, y, p) in img.pixels() {
        if p.0[3] > 0 {
            x0 = x0.min(x);
            y0 = y0.min(y);
            x1 = x1.max(x);
            y1 = y1.max(y);
        }
    }
    ensure!(
        x0 <= x1 && y0 <= y1,
        "系统缺少可用字体 / No matching system font"
    );
    Ok(img.crop_imm(x0, y0, x1 - x0 + 1, y1 - y0 + 1))
}
fn watermark(j: &Job, img: &Img) -> Result<Img> {
    let mut canvas = img.to_rgba8();
    let w = img.width() as i64;
    let h = img.height() as i64;
    let tile = j.get("location") == "tile";
    let size = (w.min(h) as f64 * j.num("size", 1., 100.)? / 100.).clamp(8., 540.) as u32;
    let opacity = j.num("opacity", 1., 100.)? as f32 / 100.;
    let overlay = label_image(
        j.required("caption")?,
        size,
        j.get("ink"),
        opacity,
        if tile { -24. } else { 0. },
    )?;
    let inset = (w.min(h) / 24).max(1);
    let overlay =
        if overlay.width() as i64 > w - 2 * inset || overlay.height() as i64 > h - 2 * inset {
            overlay.thumbnail((w - 2 * inset).max(1) as u32, (h - 2 * inset).max(1) as u32)
        } else {
            overlay
        }
        .into_rgba8();
    let (ow, oh) = (overlay.width() as i64, overlay.height() as i64);
    if tile {
        let mut row = 0;
        for y in (0..h).step_by((oh + 2 * inset) as usize) {
            let shift = if row % 2 == 0 { 0 } else { -ow / 2 };
            for x in (shift..w).step_by((ow + 3 * inset) as usize) {
                imageops::overlay(&mut canvas, &overlay, x + inset, y + inset);
            }
            row += 1;
        }
    } else {
        let pos = match j.get("location") {
            "center" => ((w - ow) / 2, (h - oh) / 2),
            "left" => (inset, h - oh - inset),
            _ => (w - ow - inset, h - oh - inset),
        };
        imageops::overlay(&mut canvas, &overlay, pos.0.max(0), pos.1.max(0));
    }
    Ok(Img::ImageRgba8(canvas))
}
fn compress(j: &Job, img: &Img) -> Result<Product> {
    let target = j.int("target", 1, 65536)? * 1024;
    let mut photo = small(img, j.int("max", 16, 16384)? as u32);
    loop {
        let mut best = None;
        let (mut left, mut right) = (18i32, 96i32);
        let rgb = Img::ImageRgb8(flatten(&photo));
        while left <= right {
            let quality = (left + right) / 2;
            let mut bytes = vec![];
            image::codecs::jpeg::JpegEncoder::new_with_quality(&mut bytes, quality as u8)
                .encode_image(&rgb)?;
            if bytes.len() <= target {
                best = Some((quality, bytes));
                left = quality + 1;
            } else {
                right = quality - 1;
            }
        }
        if let Some((quality, bytes)) = best {
            return Ok(Product::image(
                "compressed.jpg",
                bytes,
                format!("{} × {} px · JPEG {quality}", photo.width(), photo.height()),
            ));
        }
        let side = photo.width().max(photo.height());
        ensure!(side > 24, "无法压至目标大小 / Target too small");
        let next = (side * 4 / 5).max(24);
        photo = photo.thumbnail(next, next);
    }
}
fn rotate(img: Img, dir: &str) -> Img {
    match dir {
        "90" => img.rotate90(),
        "180" => img.rotate180(),
        "270" => img.rotate270(),
        _ => img,
    }
}
fn resize(j: &Job, img: &Img) -> Result<Product> {
    let (w, h) = img.dimensions();
    let scale = if j.get("mode") == "percent" {
        j.num("percent", 1., 400.)? / 100.
    } else {
        let ratio = |id, n: u32| -> Result<f64> {
            if j.get(id).trim().is_empty() {
                Ok(f64::INFINITY)
            } else {
                Ok(j.num(id, 1., 8192.)? / n as f64)
            }
        };
        ratio("width", w)?.min(ratio("height", h)?)
    };
    ensure!(
        scale.is_finite(),
        "请填写宽度或高度 / Enter a width or height"
    );
    let w = (w as f64 * scale).round().max(1.) as u32;
    let h = (h as f64 * scale).round().max(1.) as u32;
    check_size(w, h)?;
    let mut out = rotate(
        img.resize_exact(w, h, FilterType::Lanczos3),
        j.get("rotate"),
    );
    if j.flag("flipH") {
        out = out.fliph()
    }
    if j.flag("flipV") {
        out = out.flipv()
    }
    let ext = j.get("format");
    let bytes = match ext {
        "jpg" => jpeg(&out, j.int("quality", 1, 100)? as u8)?,
        "webp" => encode(&out, ImageFormat::WebP)?,
        "png" => png(&out)?,
        _ => bail!("Invalid image format"),
    };
    Ok(Product::image(
        format!("resized.{ext}"),
        bytes,
        format!("{} × {} px", out.width(), out.height()),
    ))
}
fn area(j: &Job, w: u32, h: u32) -> Result<(u32, u32, u32, u32)> {
    let pct = j.id.ends_with("-unwatermark");
    let val = |k, limit: u32, default: u32| -> Result<u32> {
        if j.get(k).trim().is_empty() {
            return Ok(default);
        }
        Ok(if pct {
            (j.num(k, 0., 100.)? * limit as f64 / 100.).round() as u32
        } else {
            j.int(k, 0, limit as usize)? as u32
        })
    };
    let (x, y) = (val("left", w, 0)?, val("top", h, 0)?);
    let (mut width, mut height) = (val("width", w, w - x)?, val("height", h, h - y)?);
    if let Ok(ratio) = j.get("ratio").parse::<f64>()
        && ratio > 0.
    {
        width = width.min((height as f64 * ratio).round() as u32);
        height = (width as f64 / ratio).round() as u32;
    }
    ensure!(
        x < w
            && y < h
            && width > 0
            && height > 0
            && x + width <= w + if pct { 1 } else { 0 }
            && y + height <= h + if pct { 1 } else { 0 },
        "选区超出图片范围 / Selection outside image"
    );
    Ok((x, y, width.min(w - x), height.min(h - y)))
}
fn redact(j: &Job, img: &Img) -> Result<Img> {
    let (x, y, w, h) = area(j, img.width(), img.height())?;
    let mut result = img.to_rgba8();
    let block = if j.get("cover") == "solid" {
        RgbaImage::from_pixel(w, h, Rgba([23, 29, 33, 255]))
    } else {
        let cell = j.int("pixel", 2, 300)? as u32;
        let small = img.crop_imm(x, y, w, h).resize_exact(
            w.div_ceil(cell),
            h.div_ceil(cell),
            FilterType::Triangle,
        );
        small.resize_exact(w, h, FilterType::Nearest).into_rgba8()
    };
    imageops::replace(&mut result, &block, x as i64, y as i64);
    Ok(Img::ImageRgba8(result))
}

/// Interpolate from unselected pixels, or invert the specified light/dark overlay in the region.
pub fn retouch(j: &Job, img: &Img) -> Result<Img> {
    let mut dst = img.to_rgba8();
    let (iw, ih) = dst.dimensions();
    let (x, y, w, h) = area(j, iw, ih)?;
    let strength = j.num("strength", 1., 99.)? as f32 / 100.;
    let tolerance = j.num("tolerance", 0., 255.)? as f32;
    let only_fill = j.get("method") == "fill" || j.flag("whole");
    ensure!(
        !only_fill || w < iw || h < ih,
        "填补模式需要选区外的参考像素 / Leave a border for interpolation"
    );
    for row in y..y + h {
        for col in x..x + w {
            let mut weighted = [0f32; 3];
            let mut total = 0.;
            for (a, b, d, ok) in [
                (x.saturating_sub(1), row, col - x + 1, x > 0),
                (x + w, row, x + w - col, x + w < iw),
                (col, y.saturating_sub(1), row - y + 1, y > 0),
                (col, y + h, y + h - row, y + h < ih),
            ] {
                if ok {
                    let color = img.get_pixel(a, b);
                    let factor = 1. / (d as f32).powi(2);
                    total += factor;
                    for k in 0..3 {
                        weighted[k] += color[k] as f32 * factor;
                    }
                }
            }
            let pixel = dst.get_pixel_mut(col, row);
            for k in 0..3 {
                let source = pixel[k] as f32;
                let expected = if total > 0. {
                    weighted[k] / total
                } else {
                    127.
                };
                let ink = match j.get("side") {
                    "light" => 255.,
                    "dark" => 0.,
                    _ => {
                        if source >= expected {
                            255.
                        } else {
                            0.
                        }
                    }
                };
                let corrected = ((source - strength * ink) / (1. - strength)).clamp(0., 255.);
                let v = if only_fill {
                    expected
                } else if total == 0.
                    || ((source - expected).abs() > 2.
                        && (corrected - expected).abs()
                            < (source - expected).abs() + tolerance * 0.12)
                {
                    corrected * 0.75 + expected * 0.25
                } else {
                    source
                };
                pixel[k] = v.round() as u8;
            }
        }
    }
    Ok(Img::ImageRgba8(dst))
}
fn stitch(j: &Job) -> Result<Product> {
    j.first()?;
    ensure!(j.files.len() <= 60, "最多拼接 60 张 / Up to 60 images");
    let rgb = data::rgb(j.get("paper"))?;
    let mode = j.get("layout");
    let edge = j.int("edge", 16, 5000)? as u32;
    let gap = j.int("gap", 0, 512)? as u32;
    let mut cells = vec![];
    let mut total = 0u64;
    let cols = match mode {
        "down" => 1,
        "across" => j.files.len() as u32,
        "2" => 2,
        _ => 3,
    };
    for f in &j.files {
        let img = load(&f.bytes)?;
        let (iw, ih) = img.dimensions();
        let (w, h) = match mode {
            "down" => (edge, ((edge as u64 * ih as u64 / iw as u64) as u32).max(1)),
            "across" => (((edge as u64 * iw as u64 / ih as u64) as u32).max(1), edge),
            _ => (edge, edge),
        };
        check_size(w, h)?;
        total += w as u64 * h as u64;
        ensure!(total <= 48_000_000, "拼接尺寸过大 / Canvas too large");
        cells.push(img.resize(w, h, FilterType::Triangle).into_rgba8());
    }
    let rows = (cells.len() as u32).div_ceil(cols);
    let mut w = cols * edge + (cols - 1) * gap;
    let mut h = rows * edge + (rows - 1) * gap;
    if mode == "down" {
        h = cells.iter().map(|c| c.height()).sum::<u32>() + gap * (rows - 1);
    }
    if mode == "across" {
        w = cells.iter().map(|c| c.width()).sum::<u32>() + gap * (cols - 1);
    }
    check_size(w, h)?;
    let mut result = RgbaImage::from_pixel(w, h, Rgba([rgb[0], rgb[1], rgb[2], 255]));
    let mut delta = 0;
    for (i, cell) in cells.into_iter().enumerate() {
        let (x, y) = match mode {
            "down" => {
                let pos = (0, delta);
                delta += cell.height() + gap;
                pos
            }
            "across" => {
                let pos = (delta, 0);
                delta += cell.width() + gap;
                pos
            }
            _ => (
                (edge + gap) * (i as u32 % cols) + (edge - cell.width()) / 2,
                (edge + gap) * (i as u32 / cols) + (edge - cell.height()) / 2,
            ),
        };
        imageops::overlay(&mut result, &cell, x as i64, y as i64);
    }
    self::result(&Img::ImageRgba8(result), "stitched.png")
}
fn icon(j: &Job, img: &Img) -> Result<Product> {
    use image::codecs::ico::{IcoEncoder, IcoFrame};
    let mut entries = vec![];
    for edge in [16, 24, 32, 48, 128, 256] {
        let mut square = RgbaImage::new(edge, edge);
        let thumb = if j.get("fit") == "cover" {
            img.resize_to_fill(edge, edge, FilterType::Lanczos3)
        } else {
            img.resize(edge, edge, FilterType::Lanczos3)
        };
        imageops::overlay(
            &mut square,
            &thumb.to_rgba8(),
            ((edge - thumb.width()) / 2) as i64,
            ((edge - thumb.height()) / 2) as i64,
        );
        entries.push(IcoFrame::as_png(
            square.as_raw(),
            edge,
            edge,
            image::ExtendedColorType::Rgba8,
        )?);
    }
    let mut bytes = vec![];
    IcoEncoder::new(&mut bytes).encode_images(&entries)?;
    Ok(
        Product::binary("favicon.ico", bytes, "16 · 24 · 32 · 48 · 128 · 256 px")
            .with_preview(png(&small(img, 256))?),
    )
}
pub fn gif<I>(frames: I, w: u32, h: u32, delay: u32) -> Result<Product>
where
    I: IntoIterator<Item = Result<Img>>,
{
    use image::{
        Delay, Frame,
        codecs::gif::{GifEncoder, Repeat},
    };
    check_size(w, h)?;
    let mut bytes = vec![];
    let mut encoder = GifEncoder::new_with_speed(&mut bytes, 12);
    encoder.set_repeat(Repeat::Infinite)?;
    let mut count = 0;
    for frame in frames {
        ensure!(
            (count + 1) * w as u64 * h as u64 <= 126_000_000,
            "动图过大 / Reduce the GIF size"
        );
        let mut bg = RgbaImage::new(w, h);
        let img = frame?.resize(w, h, FilterType::Triangle).into_rgba8();
        imageops::overlay(
            &mut bg,
            &img,
            ((w - img.width()) / 2) as i64,
            ((h - img.height()) / 2) as i64,
        );
        encoder.encode_frame(Frame::from_parts(
            bg,
            0,
            0,
            Delay::from_numer_denom_ms(delay, 1),
        ))?;
        count += 1;
    }
    drop(encoder);
    ensure!(count > 0, "没有可用帧 / No frames");
    Ok(Product::image(
        "animation.gif",
        bytes,
        format!("{count} × {delay} ms"),
    ))
}
fn frame_check(j: &Job) -> Result<Product> {
    j.first()?;
    let (jump, flash) = (j.num("tolerance", 0., 10000.)?, j.num("flash", 0., 255.)?);
    let mut prev: Option<[f64; 5]> = None;
    let mut csv = csv::Writer::from_writer(Vec::new());
    csv.write_record([
        "file",
        "width",
        "height",
        "center_x",
        "center_y",
        "movement",
        "color_change",
        "notes",
    ])?;
    let mut notes = vec![];
    for f in &j.files {
        let img = load(&f.bytes)?;
        let (w, h) = img.dimensions();
        let mut sums = [0.; 5];
        let mut n = 0f64;
        for (x, y, p) in img.pixels() {
            let alpha = p[3] as f64 / 255.;
            n += alpha;
            for (k, v) in [x as f64, y as f64, p[0] as f64, p[1] as f64, p[2] as f64]
                .iter()
                .enumerate()
            {
                sums[k] += v * alpha;
            }
        }
        let values = sums.map(|v| if n > 0. { v / n } else { 0. });
        let before = prev.unwrap_or(values);
        let movement = (before[0] - values[0]).hypot(before[1] - values[1]);
        let color = (2..5).map(|i| (before[i] - values[i]).abs()).sum::<f64>() / 3.;
        let mut flags = vec![];
        if n < 1. {
            flags.push(j.t("空帧", "Blank"))
        } else {
            if movement > jump {
                flags.push(j.t("跳动", "Jump"))
            }
            if color > flash {
                flags.push(j.t("闪色", "Flash"))
            }
            prev = Some(values);
        }
        let flags = flags.join(" · ");
        if !flags.is_empty() {
            notes.push(format!("{}   {flags}", f.name))
        }
        csv.write_record([
            f.name.clone(),
            w.to_string(),
            h.to_string(),
            format!("{:.1}", values[0]),
            format!("{:.1}", values[1]),
            format!("{movement:.1}"),
            format!("{color:.1}"),
            flags,
        ])?;
    }
    Ok(Product::binary(
        "frames.csv",
        csv.into_inner()?,
        format!(
            "{} / {} {}",
            notes.len(),
            j.files.len(),
            j.t("帧需检查", "frames flagged")
        ),
    )
    .with_text(notes.join("\n")))
}
fn palette(j: &Job, img: &Img) -> Result<Product> {
    let mut colors = std::collections::HashMap::<u16, [u32; 4]>::new();
    for (_, _, p) in small(img, 420).pixels() {
        if p[3] < 100 {
            continue;
        }
        let key = ((p[0] as u16 >> 4) << 8) | ((p[1] as u16 >> 4) << 4) | (p[2] as u16 >> 4);
        let c = colors.entry(key).or_default();
        for k in 0..3 {
            c[k] += p[k] as u32;
        }
        c[3] += 1;
    }
    let mut colors = colors.into_values().collect::<Vec<_>>();
    colors.sort_by_key(|c| std::cmp::Reverse((c[3], c[0], c[1], c[2])));
    let mut shades = vec![];
    let n = j.int("swatches", 1, 32)?;
    if !j.get("x").is_empty() || !j.get("y").is_empty() {
        let p = img.get_pixel(
            j.int("x", 0, img.width() as usize - 1)? as u32,
            j.int("y", 0, img.height() as usize - 1)? as u32,
        );
        shades.push([p[0], p[1], p[2]]);
    }
    for c in colors.iter().take(n) {
        shades.push([
            (c[0] / c[3]) as u8,
            (c[1] / c[3]) as u8,
            (c[2] / c[3]) as u8,
        ]);
    }
    ensure!(!shades.is_empty(), "图片完全透明 / Transparent image");
    let style = shades
        .iter()
        .enumerate()
        .map(|(i, c)| {
            format!(
                "  --swatch-{}: #{:02X}{:02X}{:02X};",
                i + 1,
                c[0],
                c[1],
                c[2]
            )
        })
        .collect::<Vec<_>>()
        .join("\n");
    let preview = RgbaImage::from_fn(720, 112, |x, _| {
        let c = shades[x as usize * shades.len() / 720];
        Rgba([c[0], c[1], c[2], 255])
    });
    Ok(
        Product::text("palette.css", format!(":root {{\n{style}\n}}"))
            .with_preview(png(&Img::ImageRgba8(preview))?),
    )
}
fn generate_qr(j: &Job) -> Result<Product> {
    use qrcode::{EcLevel, QrCode};
    let level = match j.get("ecc") {
        "low" => EcLevel::L,
        "quartile" => EcLevel::Q,
        "high" => EcLevel::H,
        _ => EcLevel::M,
    };
    let code = QrCode::with_error_correction_level(j.required("content")?.as_bytes(), level)
        .context("内容超出二维码容量 / QR content too long")?;
    let size = j.int("size", 128, 2048)? as u32;
    let qr = code
        .render::<image::Luma<u8>>()
        .max_dimensions(size, size)
        .quiet_zone(true)
        .build();
    let mut square = image::GrayImage::from_pixel(size, size, image::Luma([255]));
    imageops::overlay(
        &mut square,
        &qr,
        ((size - qr.width()) / 2) as i64,
        ((size - qr.height()) / 2) as i64,
    );
    result(&Img::ImageLuma8(square), "qr-code.png")
}
fn read_qr(j: &Job, img: &Img) -> Result<Product> {
    let mut prepared = rqrr::PreparedImage::prepare(small(img, 2800).into_luma8());
    let mut out = vec![];
    for grid in prepared.detect_grids() {
        if let Ok((_, content)) = grid.decode() {
            out.push(content);
        }
    }
    ensure!(!out.is_empty(), "未识别到二维码 / No readable QR code");
    Ok(Product::text("qr-content.txt", out.join("\n"))
        .with_summary(j.t("仅读取内容，没有打开链接", "Decoded without opening links")))
}
pub fn run(j: &Job) -> Result<Product> {
    match j.id.as_str() {
        "image-stitch" => return stitch(j),
        "frame-check" => return frame_check(j),
        "qr-generate" => return generate_qr(j),
        _ => {}
    }
    let img = load(&j.first()?.bytes)?;
    match j.id.as_str() {
        "image-resize" => resize(j, &img),
        "image-compress" => compress(j, &img),
        "image-icon" => icon(j, &img),
        "image-gif" => {
            let w = j.int("gifWidth", 20, 1920)? as u32;
            let h = (w as f64 * img.height() as f64 / img.width() as f64)
                .round()
                .max(1.) as u32;
            gif(
                j.files.iter().map(|file| load(&file.bytes)),
                w,
                h,
                j.int("delay", 10, 60000)? as u32,
            )
        }
        "image-crop" => {
            let (x, y, w, h) = area(j, img.width(), img.height())?;
            result(
                &rotate(img.crop_imm(x, y, w, h), j.get("turn")),
                "cropped.png",
            )
        }
        "image-redact" => result(&redact(j, &img)?, "redacted.png"),
        "image-watermark" => result(&watermark(j, &img)?, "watermarked.png"),
        "image-unwatermark" => result(&retouch(j, &img)?, "restored.png"),
        "image-palette" => palette(j, &img),
        "qr-read" => read_qr(j, &img),
        _ => bail!("Unknown image action"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn examples_and_round_trips() {
        let encoded = run(&Job::new("qr-generate", 0, true)).unwrap();
        let mut read = Job::new("qr-read", 0, false);
        read.files = vec![encoded.output];
        assert_eq!(
            run(&read).unwrap().text,
            Job::new("qr-generate", 0, true).get("content")
        );
        let redacted = run(&Job::sample("image-redact", 0).unwrap()).unwrap();
        let pixel = load(&redacted.output.bytes).unwrap().get_pixel(315, 295);
        assert_eq!(pixel.0, [23, 29, 33, 255]);
        let cropped = run(&Job::sample("image-crop", 0).unwrap()).unwrap();
        assert_eq!(
            load(&cropped.output.bytes).unwrap().dimensions(),
            (680, 680)
        );
        let compressed = run(&Job::sample("image-compress", 0).unwrap()).unwrap();
        assert!(compressed.output.bytes.len() <= 200 * 1024);
    }
}
