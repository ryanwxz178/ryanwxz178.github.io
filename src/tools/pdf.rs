//! Native PDF processing. Build a fresh page tree when combining documents.
//! Keep page resources, inherited boxes, rotation and vector contents intact.
use super::*;
use image::{DynamicImage as Img, GrayImage, RgbImage};
use lopdf::{
    Bookmark, Dictionary as Dict, Document as Doc, EncryptionState, EncryptionVersion,
    Object as Obj, ObjectId as Id, Permissions, Stream, dictionary,
};
use rand::Rng as _;
use std::collections::{BTreeSet, HashSet};

fn save(doc: &mut Doc) -> Result<Vec<u8>> {
    doc.prune_objects();
    doc.compress();
    let mut bytes = vec![];
    doc.save_to(&mut bytes)?;
    Ok(bytes)
}
fn export(doc: &mut Doc, name: &str, j: &Job) -> Result<Product> {
    let count = doc.get_pages().len();
    ensure!(count > 0, "没有可导出的页面 / No output pages");
    Ok(Product::binary(
        name,
        save(doc)?,
        format!("{} {}", count, j.t("页", "pages")),
    ))
}
fn load(input: &FileData) -> Result<Doc> {
    let doc = Doc::load_mem(&input.bytes)
        .with_context(|| format!("无法打开 PDF / Cannot open {}", input.name))?;
    ensure!(
        !doc.is_encrypted() && doc.encryption_state.is_none(),
        "请先使用正确的文档密码打开受保护的 PDF / Open the protected PDF with its password first"
    );
    ensure!(
        !doc.get_pages().is_empty(),
        "PDF 没有可读页面 / No readable pages in PDF"
    );
    Ok(doc)
}
fn range(text: &str, count: usize) -> Result<Vec<u32>> {
    if text.trim().is_empty() {
        return Ok((1..=count as u32).collect());
    }
    let parse = |s: &str| -> Result<u32> {
        let n = s
            .trim()
            .parse::<u32>()
            .context("页码或范围格式错误 / Use 1,3-5")?;
        ensure!(
            n >= 1 && n <= count as u32,
            "页码 {n} 超出范围 / Page outside 1–{count}"
        );
        Ok(n)
    };
    let mut out = vec![];
    for part in text.split([',', '，', '、']) {
        if let Some((a, b)) = part.split_once('-') {
            let (a, b) = (parse(a)?, parse(b)?);
            ensure!(a.abs_diff(b) < 20_000, "页数过多 / Too many pages");
            if a <= b {
                out.extend(a..=b)
            } else {
                out.extend((b..=a).rev())
            }
        } else {
            out.push(parse(part)?);
        }
        ensure!(out.len() <= 20_000, "页数过多 / Too many pages");
    }
    Ok(out)
}
fn inherited(doc: &Doc, id: Id, key: &[u8]) -> Option<Obj> {
    let mut node = id;
    for _ in 0..64 {
        let dict = doc.get_dictionary(node).ok()?;
        if let Ok(v) = dict.get(key) {
            return Some(v.clone());
        }
        node = dict.get(b"Parent").and_then(Obj::as_reference).ok()?;
    }
    None
}
fn resolve<'a>(doc: &'a Doc, v: &'a Obj) -> Result<&'a Obj> {
    Ok(doc.dereference(v)?.1)
}
fn bounds(doc: &Doc, id: Id) -> Result<[f32; 4]> {
    let Some(v) = inherited(doc, id, b"CropBox").or_else(|| inherited(doc, id, b"MediaBox")) else {
        return Ok([0., 0., 595., 842.]);
    };
    let b = resolve(doc, &v)?.as_array()?;
    ensure!(b.len() >= 4, "PDF MediaBox");
    let mut r = [0.; 4];
    for i in 0..4 {
        r[i] = resolve(doc, &b[i])?.as_float()?;
    }
    ensure!(r[2] > r[0] && r[3] > r[1], "Invalid page dimensions");
    Ok(r)
}
fn resources(doc: &Doc, id: Id) -> Result<Dict> {
    if let Some(obj) = inherited(doc, id, b"Resources") {
        return Ok(resolve(doc, &obj)?.as_dict()?.clone());
    }
    Ok(Dict::new())
}
fn attach(doc: &mut Doc, page: Id, name: &str, object: Id) -> Result<String> {
    let mut r = resources(doc, page)?;
    let mut x = match r.get(b"XObject") {
        Ok(o) => resolve(doc, o)?.as_dict()?.clone(),
        Err(_) => Dict::new(),
    };
    let mut key = name.to_string();
    while x.has(key.as_bytes()) {
        key.push('X');
    }
    x.set(key.as_bytes(), object);
    r.set("XObject", x);
    doc.get_dictionary_mut(page)?.set("Resources", r);
    Ok(key)
}
fn page_root(doc: &mut Doc, parent: Id, kids: &[Id]) -> Id {
    let pages = dictionary! {"Type"=>"Pages","Kids"=>Obj::Array(kids.iter().copied().map(Obj::Reference).collect()),"Count"=>kids.len()as i64};
    doc.objects.insert(parent, Obj::Dictionary(pages));
    let root = doc.add_object(dictionary! {"Type"=>"Catalog","Pages"=>parent});
    doc.trailer.set("Root", root);
    root
}
fn select(mut docs: Vec<(String, Doc, Vec<u32>)>, bookmarks: bool) -> Result<Doc> {
    let mut output = Doc::with_version("1.7");
    let parent = output.new_object_id();
    let mut kids = vec![];
    for (file, mut doc, order) in docs.drain(..) {
        doc.renumber_objects_with(output.max_id + 1);
        let pages = doc.get_pages();
        let mut flat = vec![];
        let mut seen = HashSet::new();
        for n in order {
            let id = *pages.get(&n).context("页码无效 / Invalid page number")?;
            let mut dictionary = doc.get_dictionary(id)?.clone();
            for key in ["Resources", "MediaBox", "CropBox", "Rotate"] {
                if let Some(value) = inherited(&doc, id, key.as_bytes()) {
                    dictionary.set(key, value);
                }
            }
            dictionary.set("Parent", parent);
            flat.push((id, dictionary));
        }
        output.max_id = output.max_id.max(doc.max_id);
        output.objects.extend(doc.objects);
        for (i, (id, dict)) in flat.into_iter().enumerate() {
            let page = if seen.insert(id) {
                output.objects.insert(id, Obj::Dictionary(dict));
                id
            } else {
                output.add_object(dict)
            };
            if bookmarks && i == 0 {
                output.add_bookmark(Bookmark::new(file.clone(), [0., 0., 0.], 0, page), None);
            }
            kids.push(page);
        }
    }
    let root = page_root(&mut output, parent, &kids);
    if bookmarks && let Some(book) = output.build_outline() {
        output.get_dictionary_mut(root)?.set("Outlines", book);
    }
    output.prune_objects();
    Ok(output)
}
fn add_image(doc: &mut Doc, img: &Img, lossless: bool) -> Result<Id> {
    let (w, h) = (img.width() as i64, img.height() as i64);
    let mut d = dictionary! {"Type"=>"XObject","Subtype"=>"Image","Width"=>w,"Height"=>h,"ColorSpace"=>"DeviceRGB","BitsPerComponent"=>8};
    if !lossless {
        d.set("Filter", "DCTDecode");
        return Ok(doc.add_object(Stream::new(d, picture::jpeg(img, 92)?)));
    }
    let pixels = img.to_rgba8();
    let alpha = pixels.pixels().map(|p| p[3]).collect::<Vec<u8>>();
    if alpha.iter().any(|v| *v != 255) {
        let mask=doc.add_object(Stream::new(dictionary!{"Type"=>"XObject","Subtype"=>"Image","Width"=>w,"Height"=>h,"BitsPerComponent"=>8,"ColorSpace"=>"DeviceGray"},alpha));
        d.set("SMask", mask);
    }
    Ok(doc.add_object(Stream::new(d, img.to_rgb8().into_raw())))
}
fn blank_page(doc: &mut Doc, parent: Id, w: f32, h: f32, r: Dict, content: String) -> Id {
    let stream = doc.add_object(Stream::new(Dict::new(), content.into_bytes()));
    doc.add_object(dictionary!{"Type"=>"Page","Parent"=>parent,"MediaBox"=>vec![0.into(),0.into(),w.into(),h.into()],"Resources"=>r,"Contents"=>stream})
}
fn image_doc(files: &[FileData], fit: bool, example: bool) -> Result<Doc> {
    ensure!(!files.is_empty(), "请选择图片 / Select images");
    let mut doc = Doc::with_version("1.7");
    let pages = doc.new_object_id();
    let mut kids = vec![];
    let font=doc.add_object(dictionary!{"Type"=>"Font","Subtype"=>"Type1","BaseFont"=>"Helvetica","Encoding"=>"WinAnsiEncoding"});
    for (i, file) in files.iter().enumerate() {
        let image = picture::load(&file.bytes)?;
        let (iw, ih) = (image.width() as f32, image.height() as f32);
        let (w, h) = if fit {
            (iw * 0.75, ih * 0.75)
        } else if iw > ih {
            (842., 595.)
        } else {
            (595., 842.)
        };
        let margin = if fit { 0. } else { 25. };
        let scale = ((w - margin * 2.) / iw).min((h - margin * 2.) / ih);
        let img = add_image(&mut doc, &image, false)?;
        let mut content = format!(
            "q {:.3} 0 0 {:.3} {:.3} {:.3} cm /Pic Do Q\n",
            iw * scale,
            ih * scale,
            (w - iw * scale) * 0.5,
            (h - ih * scale) * 0.5
        );
        if example {
            content.push_str(&format!(
                "BT /F1 16 Tf 28 7 Td (Little Workshop {}) Tj ET\n",
                i + 1
            ));
        }
        let r = dictionary! {"XObject"=>dictionary!{"Pic"=>img},"Font"=>dictionary!{"F1"=>font}};
        kids.push(blank_page(&mut doc, pages, w, h, r, content));
    }
    page_root(&mut doc, pages, &kids);
    Ok(doc)
}
fn protect(doc: &mut Doc, password: &str) -> Result<()> {
    use lopdf::encryption::crypt_filters::{Aes256CryptFilter, CryptFilter};
    ensure!(
        !password.is_empty() && password.len() <= 127,
        "密码应为 1 至 127 个 UTF-8 字节 / Password must be 1–127 UTF-8 bytes"
    );
    let mut key = [0u8; 32];
    rand::rng().fill(&mut key);
    let cipher: Arc<dyn CryptFilter> = Arc::new(Aes256CryptFilter);
    let mut marker = [0u8; 16];
    rand::rng().fill(&mut marker);
    let id = Obj::String(marker.to_vec(), lopdf::StringFormat::Hexadecimal);
    doc.trailer.set("ID", vec![id.clone(), id]);
    doc.version = "2.0".into();
    let params = EncryptionVersion::V5 {
        encrypt_metadata: true,
        crypt_filters: BTreeMap::from([(b"StdCF".to_vec(), cipher)]),
        file_encryption_key: &key,
        stream_filter: b"StdCF".to_vec(),
        string_filter: b"StdCF".to_vec(),
        owner_password: password,
        user_password: password,
        permissions: Permissions::all(),
    };
    doc.prune_objects();
    doc.compress();
    doc.encrypt(&EncryptionState::try_from(params)?)?;
    Ok(())
}
fn protected(doc: &mut Doc, password: &str) -> Result<Vec<u8>> {
    protect(doc, password)?;
    let mut buf = vec![];
    doc.save_to(&mut buf)?;
    Ok(buf)
}
fn unlock(file: &FileData, j: &Job) -> Result<Product> {
    let pass = j.required("password")?;
    let mut doc = Doc::load_mem_with_password(&file.bytes, pass)
        .context("密码有误或文档不受支持 / Invalid password or unsupported document")?;
    if doc.is_encrypted() {
        doc.decrypt(pass)
            .context("密码不正确 / Incorrect password")?;
    }
    if let Some(state) = &doc.encryption_state {
        ensure!(
            state.permissions().contains(Permissions::MODIFIABLE),
            "该文档不允许修改 / Document does not allow changes"
        );
    }
    doc.encryption_state = None;
    ensure!(!doc.is_encrypted(), "文档未成功打开 / Could not open PDF");
    export(&mut doc, "opened.pdf", j)
}

pub fn examples(id: &str) -> Result<Vec<FileData>> {
    static BASE: LazyPdf = std::sync::LazyLock::new(|| {
        let files = picture::examples(3)?;
        let mut doc = image_doc(&files, false, true)?;
        save(&mut doc)
    });
    let sample = BASE
        .as_ref()
        .map_err(|e| anyhow::anyhow!(e.to_string()))?
        .clone();
    if id == "pdf-unlock" {
        let mut doc = Doc::load_mem(&sample)?;
        return Ok(vec![FileData::new(
            "protected.pdf",
            protected(&mut doc, "sample")?,
        )]);
    }
    let mut source = vec![FileData::new("workshop.pdf", sample)];
    if id == "pdf-merge" {
        let mut second = source[0].clone();
        second.name = "appendix.pdf".into();
        source.push(second);
    }
    Ok(source)
}
type LazyPdf = std::sync::LazyLock<Result<Vec<u8>>>;

fn split(doc: Doc, j: &Job) -> Result<Product> {
    let n = doc.get_pages().len();
    let mode = j.get("mode");
    let numbers = range(j.get("pages"), n)?;
    if mode == "pages" {
        return export(
            &mut select(vec![("".into(), doc, numbers)], false)?,
            "selected.pdf",
            j,
        );
    }
    let mut groups = vec![];
    let all = (1..=n as u32).collect::<Vec<_>>();
    if mode == "at" {
        let ends = numbers.into_iter().collect::<BTreeSet<_>>();
        let mut start = 0;
        for end in ends.into_iter().chain([n as u32]) {
            if end as usize > start {
                groups.push(all[start..end as usize].to_vec());
                start = end as usize;
            }
        }
    } else {
        let step = if mode == "every" {
            j.int("step", 1, 100000)?
        } else {
            1
        };
        groups = all.chunks(step).map(<[u32]>::to_vec).collect();
    }
    ensure!(groups.len() <= 500, "单次最多拆成 500 份 / Up to 500 files");
    let mut files = vec![];
    let mut size = 0;
    for (i, order) in groups.into_iter().enumerate() {
        let mut sub = select(vec![("".into(), doc.clone(), order)], false)?;
        let data = save(&mut sub)?;
        size += data.len();
        ensure!(size < MAX_INPUT * 2, "拆分结果过大 / Output too large");
        files.push(FileData::new(format!("part-{:03}.pdf", i + 1), data));
    }
    let count = files.len();
    Ok(Product::binary(
        "split.zip",
        archive(files)?,
        format!("{count} PDF"),
    ))
}
fn extract_stream(s: &Stream) -> Option<Img> {
    if s.dict.get(b"Subtype").and_then(Obj::as_name).ok() != Some(b"Image") {
        return None;
    }
    let filters = s.filters().unwrap_or_default();
    if filters.len() == 1 && filters[0] == b"DCTDecode" {
        return picture::load(&s.content).ok();
    }
    let number = |key: &[u8]| u32::try_from(s.dict.get(key).and_then(Obj::as_i64).ok()?).ok();
    let (w, h) = (number(b"Width")?, number(b"Height")?);
    if w == 0 || h == 0 || w as u64 * h as u64 > 40_000_000 || number(b"BitsPerComponent")? != 8 {
        return None;
    }
    let color = s.dict.get(b"ColorSpace").and_then(Obj::as_name).ok()?;
    if s.dict.has(b"DecodeParms") || s.dict.has(b"Decode") {
        return None;
    }
    let length = (w as usize * h as usize)
        * match color {
            b"DeviceRGB" => 3,
            b"DeviceGray" => 1,
            _ => return None,
        };
    let mut raw = Vec::new();
    if filters.is_empty() {
        raw = s.content.clone()
    } else if filters.len() == 1 && filters[0] == b"FlateDecode" {
        use std::io::Read;
        flate2::read::ZlibDecoder::new(&s.content[..])
            .take(length as u64 + 1)
            .read_to_end(&mut raw)
            .ok()?;
    } else {
        return None;
    }
    if raw.len() != length {
        return None;
    }
    if color == b"DeviceGray" {
        GrayImage::from_raw(w, h, raw).map(Img::ImageLuma8)
    } else {
        RgbImage::from_raw(w, h, raw).map(Img::ImageRgb8)
    }
}
fn images(doc: &Doc, j: &Job) -> Result<Product> {
    let mut files = vec![];
    let mut preview = None;
    let mut total = 0;
    for obj in doc.objects.values() {
        if let Ok(stream) = obj.as_stream()
            && let Some(image) = extract_stream(stream)
        {
            if preview.is_none() {
                preview = Some(picture::png(&picture::small(&image, 640))?)
            }
            let jpeg = stream
                .filters()
                .ok()
                .is_some_and(|f| f.len() == 1 && f[0] == b"DCTDecode");
            let (ext, data) = if jpeg {
                ("jpg", stream.content.clone())
            } else {
                ("png", picture::png(&image)?)
            };
            total += data.len();
            ensure!(total < MAX_INPUT * 2, "图片总量超出限制 / Too many images");
            files.push(FileData::new(
                format!("image-{:03}.{ext}", files.len() + 1),
                data,
            ));
        }
    }
    ensure!(
        !files.is_empty(),
        "未找到支持的内嵌图像 / No supported embedded images"
    );
    let count = files.len();
    let mut p = Product::binary(
        "images.zip",
        archive(files)?,
        format!("{count} {}", j.t("张图像", "images")),
    );
    p.preview = preview.map(Arc::new);
    Ok(p)
}
fn compress(doc: &mut Doc, j: &Job) -> Result<Product> {
    let (edge, q) = match j.get("level") {
        "light" => (2200, 86),
        "strong" => (1000, 58),
        _ => (1500, 74),
    };
    let mut count = 0;
    for obj in doc.objects.values_mut() {
        if let Ok(stream) = obj.as_stream_mut()
            && !stream.dict.has(b"SMask")
            && !stream.dict.has(b"Mask")
            && !stream.dict.has(b"Decode")
            && stream.dict.get(b"ColorSpace").and_then(Obj::as_name).ok() == Some(b"DeviceRGB")
            && let Some(img) = extract_stream(stream)
        {
            let small = picture::small(&img, edge);
            let data = picture::jpeg(&small, q)?;
            if data.len() >= stream.content.len() {
                continue;
            }
            stream.dict.set("Filter", "DCTDecode");
            stream.dict.remove(b"DecodeParms");
            stream.dict.set("Width", small.width() as i64);
            stream.dict.set("Height", small.height() as i64);
            stream.set_content(data);
            count += 1;
        }
    }
    let bytes = save(doc)?;
    if bytes.len() >= j.first()?.bytes.len() {
        return Ok(Product::binary(
            "compressed.pdf",
            j.first()?.bytes.as_ref().clone(),
            j.t(
                "原文档已经更小，保留原始内容",
                "Original is smaller, preserved its bytes",
            ),
        ));
    }
    Ok(Product::binary(
        "compressed.pdf",
        bytes,
        format!("{count} {}", j.t("张图片已优化", "images optimized")),
    ))
}

fn rotation(doc: &Doc, page: Id) -> i64 {
    inherited(doc, page, b"Rotate")
        .and_then(|o| resolve(doc, &o).ok()?.as_i64().ok())
        .unwrap_or(0)
        .rem_euclid(360)
}
/// Map original PDF coordinates into the viewed crop, or the inverse for a stamp.
fn viewport(doc: &Doc, page: Id) -> Result<(f32, f32, String, String)> {
    let [x, y, r, t] = bounds(doc, page)?;
    let (w, h) = (r - x, t - y);
    Ok(match rotation(doc, page) {
        90 => (
            h,
            w,
            format!("0 -1 1 0 {} {r}", -y),
            format!("0 1 -1 0 {r} {y}"),
        ),
        180 => (
            w,
            h,
            format!("-1 0 0 -1 {r} {t}"),
            format!("-1 0 0 -1 {r} {t}"),
        ),
        270 => (
            h,
            w,
            format!("0 1 -1 0 {t} {}", -x),
            format!("0 -1 1 0 {x} {t}"),
        ),
        _ => (
            w,
            h,
            format!("1 0 0 1 {} {}", -x, -y),
            format!("1 0 0 1 {x} {y}"),
        ),
    })
}

fn nup(mut doc: Doc, j: &Job) -> Result<Product> {
    let per = j.int("per", 2, 16)?;
    let (mut w, mut h) = match j.get("paper") {
        "letter" => (612.0_f32, 792.0_f32),
        "a3" => (842., 1191.),
        _ => (595., 842.),
    };
    let (mut cols, mut rows) = match per {
        2 => (1, 2),
        4 => (2, 2),
        6 => (2, 3),
        9 => (3, 3),
        16 => (4, 4),
        _ => bail!("Unsupported layout"),
    };
    if j.flag("landscape") {
        std::mem::swap(&mut w, &mut h);
        std::mem::swap(&mut cols, &mut rows);
    }
    let cell_w = (w - 20.) / cols as f32;
    let cell_h = (h - 20.) / rows as f32;
    let pages = doc.get_pages().into_values().collect::<Vec<_>>();
    let root = doc.new_object_id();
    let mut out = Vec::new();
    for batch in pages.chunks(per) {
        let mut objects = Dict::new();
        let mut content = String::new();
        for (i, &page) in batch.iter().enumerate() {
            let bbox = bounds(&doc, page)?.map(Obj::Real).to_vec();
            let (pw, ph, transform, _) = viewport(&doc, page)?;
            let dict = dictionary! {"Type"=>"XObject","Subtype"=>"Form","FormType"=>1,"BBox"=>bbox,"Resources"=>resources(&doc,page)?};
            let stream = Stream::new(dict, doc.get_page_content(page)?);
            let name = format!("P{i}");
            objects.set(name.as_bytes(), doc.add_object(stream));
            let (row, col) = if j.get("direction") == "down" {
                (i % rows, i / rows)
            } else {
                (i / cols, i % cols)
            };
            let scale = ((cell_w - 8.) / pw).min((cell_h - 8.) / ph);
            let x = 10. + cell_w * col as f32 + (cell_w - pw * scale) * 0.5;
            let y = h - 10. - cell_h * (row + 1) as f32 + (cell_h - ph * scale) * 0.5;
            content.push_str(&format!(
                "q {scale:.6} 0 0 {scale:.6} {x:.3} {y:.3} cm {transform} cm /{name} Do Q\n"
            ));
        }
        out.push(blank_page(
            &mut doc,
            root,
            w,
            h,
            dictionary! {"XObject"=>objects},
            content,
        ));
    }
    page_root(&mut doc, root, &out);
    export(&mut doc, "handout.pdf", j)
}

fn over(doc: &mut Doc, page: Id, content: String) -> Result<()> {
    // Isolate the original graphics state so a lingering transform cannot move the stamp.
    let old = doc.get_page_contents(page);
    let head = doc.add_object(Stream::new(Dict::new(), b"q\n".to_vec()));
    let tail = doc.add_object(Stream::new(
        Dict::new(),
        format!("\nQ\n{content}\n").into_bytes(),
    ));
    let contents = std::iter::once(head)
        .chain(old)
        .chain([tail])
        .map(Obj::Reference)
        .collect();
    doc.get_dictionary_mut(page)?
        .set("Contents", Obj::Array(contents));
    Ok(())
}
fn stamp(mut doc: Doc, j: &Job) -> Result<Product> {
    let pages = doc.get_pages();
    let total = pages.len();
    let numbers = j.id == "pdf-page-numbers";
    let (skip, start, margin) = if numbers {
        ensure!(
            j.required("format")?.contains(['n', 'N']),
            "请保留页码 n 或总数 N / Include n or N in the number format"
        );
        (
            j.int("skip", 0, 9999)?,
            j.num("start", -99999., 99999.)? as i64,
            j.num("margin", 0., 400.)? as f32,
        )
    } else {
        (0, 1, 0.)
    };
    ensure!(skip < total, "没有需要编号的页面 / No pages left to number");
    let size = j.int("size", 6, 250)? as u32;
    let make = |doc: &mut Doc, text: &str, alpha: f32, angle: f32| -> Result<(Id, f32, f32)> {
        let img = picture::label_image(text, size * 3, j.get("colour"), alpha, angle)?;
        Ok((
            add_image(doc, &img, true)?,
            img.width() as f32 / 3.,
            img.height() as f32 / 3.,
        ))
    };
    let common = if numbers {
        None
    } else {
        Some(make(
            &mut doc,
            j.required("text")?,
            j.num("opacity", 1., 100.)? as f32 / 100.,
            j.num("angle", -360., 360.)? as f32,
        )?)
    };
    let selected = range(j.get("pages"), total)?
        .into_iter()
        .collect::<BTreeSet<_>>();
    for &n in &selected {
        if n as usize <= skip {
            continue;
        }
        let page = pages[&n];
        let (w, h, _, inverse) = viewport(&doc, page)?;
        let (object, sw, sh) = if let Some(c) = common {
            c
        } else {
            let text = j
                .get("format")
                .replace('n', &(n as i64 - 1 - skip as i64 + start).to_string())
                .replace('N', &(total - skip).to_string());
            make(&mut doc, &text, 1., 0.)?
        };
        let key = attach(&mut doc, page, "LW", object)?;
        let mut content = format!("q {inverse} cm\n");
        let scale = (w / sw).min(h / sh).min(1.);
        let (sw, sh) = (sw * scale, sh * scale);
        let mut at = |x: f32, y: f32| {
            content.push_str(&format!(
                "q {sw:.3} 0 0 {sh:.3} {x:.3} {y:.3} cm /{key} Do Q\n"
            ))
        };
        if numbers {
            let pos = j.get("position");
            ensure!(
                margin + sh <= h && margin + sw <= w,
                "页边距过大 / Margin exceeds page bounds"
            );
            let x = if pos.ends_with("left") {
                margin
            } else if pos.ends_with("right") {
                w - margin - sw
            } else {
                (w - sw) * 0.5
            };
            at(
                x,
                if pos.starts_with("top") {
                    h - margin - sh
                } else {
                    margin
                },
            );
        } else if j.get("mode") == "tile" {
            let cols = ((w / (sw + 50.)).round() as usize).clamp(1, 40);
            let rows = ((h / (sh + 45.)).round() as usize).clamp(1, 50);
            for y in 0..rows {
                for x in 0..cols {
                    at(
                        (x as f32 + 0.5) * w / cols as f32 - sw * 0.5,
                        (y as f32 + 0.5) * h / rows as f32 - sh * 0.5,
                    );
                }
            }
        } else {
            at((w - sw) * 0.5, (h - sh) * 0.5);
        }
        content.push_str("Q");
        over(&mut doc, page, content)?;
    }
    export(
        &mut doc,
        if numbers {
            "numbered.pdf"
        } else {
            "watermark.pdf"
        },
        j,
    )
}
fn metadata(mut doc: Doc, j: &Job) -> Result<Product> {
    let mut info = doc
        .trailer
        .get(b"Info")
        .ok()
        .and_then(|v| resolve(&doc, v).ok()?.as_dict().ok())
        .cloned()
        .unwrap_or_default();
    let mut report = String::new();
    for key in [
        "Title",
        "Author",
        "Subject",
        "Keywords",
        "Creator",
        "Producer",
        "CreationDate",
        "ModDate",
    ] {
        if !j.get(key).trim().is_empty() {
            info.set(key, lopdf::text_string(j.get(key).trim()));
        }
        if let Ok(o) = info.get(key.as_bytes())
            && let Ok(s) = lopdf::decode_text_string(o)
        {
            report.push_str(&format!("{key}   {s}\n"));
        }
    }
    let id = doc.add_object(info);
    doc.trailer.set("Info", id);
    for (n, id) in doc.get_pages() {
        let (w, h, _, _) = viewport(&doc, id)?;
        report.push_str(&format!(
            "\n{n}    {w:.1} × {h:.1} pt    {:.1} × {:.1} mm    {}°",
            w * 25.4 / 72.,
            h * 25.4 / 72.,
            rotation(&doc, id)
        ));
    }
    Ok(export(&mut doc, "metadata.pdf", j)?.with_text(report))
}

fn repair(input: &FileData, j: &Job) -> Result<Product> {
    // A damaged startxref pointer is common after transport. Keep the original
    // trailer (including security settings) and point it at the final classic table.
    let mut doc = match load(input) {
        Ok(d) => d,
        Err(first) => {
            let bytes = input.bytes.as_slice();
            let Some(head) = bytes.windows(9).rposition(|w| w == b"startxref") else {
                return Err(first);
            };
            let Some(pos) = bytes[..head]
                .windows(5)
                .rposition(|w| w == b"\nxref" || w == b"\rxref")
            else {
                return Err(first);
            };
            let mut repaired = bytes[..head].to_vec();
            repaired.extend_from_slice(format!("startxref\n{}\n%%EOF\n", pos + 1).as_bytes());
            load(&FileData::new("rebuilt.pdf", repaired))?
        }
    };
    doc.renumber_objects();
    let result = export(&mut doc, "repaired.pdf", j)?;
    let reloaded = load(&result.output)?;
    ensure!(
        reloaded.get_pages().len() == doc.get_pages().len(),
        "输出验证失败 / Could not verify repaired copy"
    );
    Ok(result)
}
pub fn run(j: &Job) -> Result<Product> {
    match j.id.as_str() {
        "image-pdf" => {
            return export(
                &mut image_doc(&j.files, j.get("paper") == "fit", false)?,
                "images.pdf",
                j,
            );
        }
        "pdf-merge" => {
            ensure!(
                j.files.len() >= 2,
                "请选择至少两份 PDF / Choose at least two PDFs"
            );
            let mut sources = vec![];
            for f in &j.files {
                let doc = load(f)?;
                let order = range("", doc.get_pages().len())?;
                sources.push((f.name.clone(), doc, order));
            }
            return export(&mut select(sources, j.flag("bookmarks"))?, "merged.pdf", j);
        }
        "pdf-unlock" => return unlock(j.first()?, j),
        "pdf-repair" => return repair(j.first()?, j),
        _ => {}
    }
    let mut doc = load(j.first()?)?;
    let pages = doc.get_pages();
    match j.id.as_str() {
        "pdf-split" => split(doc, j),
        "pdf-organize" => {
            let order = range(j.required("pages")?, pages.len())?;
            export(
                &mut select(vec![("".into(), doc, order)], false)?,
                "organized.pdf",
                j,
            )
        }
        "pdf-rotate" => {
            let delta = j.int("degrees", 90, 270)? as i64;
            ensure!(delta % 90 == 0, "Expected 90°, 180° or 270°");
            for n in range(j.get("pages"), pages.len())?
                .into_iter()
                .collect::<BTreeSet<_>>()
            {
                let id = pages[&n];
                let angle = (rotation(&doc, id) + delta) % 360;
                doc.get_dictionary_mut(id)?.set("Rotate", angle);
            }
            export(&mut doc, "rotated.pdf", j)
        }
        "pdf-compress" => compress(&mut doc, j),
        "pdf-text" => {
            let order = range(j.get("pages"), pages.len())?;
            let text = doc.extract_text(&order)?;
            ensure!(
                !text.trim().is_empty(),
                "未找到可选文字，扫描件需要 OCR / No selectable text in these pages"
            );
            Ok(Product::text("extracted.txt", text))
        }
        "pdf-images" => images(&doc, j),
        "pdf-watermark" | "pdf-page-numbers" => stamp(doc, j),
        "pdf-meta" => metadata(doc, j),
        "pdf-nup" => nup(doc, j),
        "pdf-protect" => {
            let password = j.required("password")?;
            ensure!(
                password == j.get("again"),
                "两次密码不一致 / Passwords must match"
            );
            Ok(Product::binary(
                "protected.pdf",
                protected(&mut doc, password)?,
                j.t("已设置打开密码", "Open password applied"),
            ))
        }
        _ => bail!("Unknown PDF operation"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn pages_and_passwords() -> Result<()> {
        for (id, count) in [
            ("pdf-merge", 6),
            ("pdf-organize", 4),
            ("pdf-rotate", 3),
            ("image-pdf", 3),
            ("pdf-nup", 2),
            ("pdf-watermark", 3),
            ("pdf-page-numbers", 3),
            ("pdf-compress", 3),
            ("pdf-meta", 3),
            ("pdf-repair", 3),
            ("pdf-unlock", 3),
        ] {
            let job = Job::sample(id, 0)?;
            let p = run(&job).with_context(|| id)?;
            let doc = load(&p.output)?;
            let pages = doc.get_pages();
            assert_eq!(pages.len(), count, "{id}");
            if id == "pdf-rotate" {
                assert_eq!(rotation(&doc, pages[&2]), 90);
                assert_eq!(rotation(&doc, pages[&1]), 0);
            }
            if id == "pdf-organize" {
                assert!(doc.extract_text(&[1])?.contains("Workshop 3"));
                assert!(doc.extract_text(&[4])?.contains("Workshop 1"));
            }
            if id == "pdf-meta" {
                assert!(p.text.contains("Quarterly report"))
            }
            if id == "pdf-page-numbers" {
                assert_eq!(doc.get_page_contents(pages[&1]).len(), 1);
                assert_eq!(doc.get_page_contents(pages[&3]).len(), 3);
            }
        }
        assert_eq!(range("3-1,2", 3)?, [3, 2, 1, 2]);
        assert!(range("0", 3).is_err());
        let mut open = Job::sample("pdf-unlock", 0)?;
        open.set("password", "wrong");
        assert!(run(&open).is_err());
        let protect = Job::sample("pdf-protect", 1)?;
        open.files = vec![run(&protect)?.output];
        assert!(run(&open).is_err());
        open.set("password", protect.get("password"));
        let doc = load(&run(&open)?.output)?;
        assert!(doc.extract_text(&[1])?.contains("Workshop 1"));
        Ok(())
    }
    #[test]
    fn extracted_outputs() -> Result<()> {
        let p = run(&Job::sample("pdf-text", 0)?)?;
        assert!(p.text.contains("Workshop 1") && !p.text.contains("Workshop 3"));
        for (id, n) in [("pdf-images", 3), ("pdf-split", 2)] {
            let p = run(&Job::sample(id, 0)?)?;
            let z = zip::ZipArchive::new(Cursor::new(p.output.bytes.as_slice()))?;
            assert_eq!(z.len(), n);
        }
        Ok(())
    }
}
