//! Native media path. No program installation, shell calls or external codecs.
use super::*;
use image::{
    DynamicImage as Img, Rgba, RgbaImage,
    imageops::{self, FilterType},
};
use mp4::{
    AacConfig, AvcConfig, MediaType, Mp4Config, Mp4Reader, Mp4Sample, Mp4Writer, TrackConfig,
    TrackType,
};
use openh264::{
    OpenH264API,
    decoder::{DecodeOptions, DecodedYUV, Decoder, Flush},
    encoder::{BitRate, Encoder, EncoderConfig, FrameRate, IntraFramePeriod, RateControlMode},
    formats::{RgbSliceU8, YUVBuffer, YUVSource},
};
use std::sync::LazyLock;

fn wave(samples: &[i16], rate: u32, channels: u16) -> Vec<u8> {
    let mut out = Vec::with_capacity(44 + samples.len() * 2);
    let length = samples.len() as u32 * 2;
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&(length + 36).to_le_bytes());
    out.extend_from_slice(b"WAVEfmt \x10\x00\x00\x00\x01\x00");
    out.extend_from_slice(&channels.to_le_bytes());
    out.extend_from_slice(&rate.to_le_bytes());
    out.extend_from_slice(&(rate * channels as u32 * 2).to_le_bytes());
    out.extend_from_slice(&(channels * 2).to_le_bytes());
    out.extend_from_slice(b"\x10\x00data");
    out.extend_from_slice(&length.to_le_bytes());
    for s in samples {
        out.extend_from_slice(&s.to_le_bytes())
    }
    out
}
fn seconds(j: &Job, key: &str, default: f64) -> Result<f64> {
    if j.get(key).trim().is_empty() {
        Ok(default)
    } else {
        j.num(key, 0., 86400.)
    }
}
fn audio(j: &Job) -> Result<Product> {
    use symphonia::core::{
        audio::SampleBuffer,
        codecs::CODEC_TYPE_NULL,
        errors::Error as SError,
        io::{MediaSourceStream, MediaSourceStreamOptions},
        probe::Hint,
    };
    use symphonia::default::{get_codecs, get_probe};
    let file = j.first()?;
    let start = seconds(j, "start", 0.)?;
    let end = seconds(j, "end", f64::INFINITY)?;
    ensure!(
        end > start,
        "结束时间应晚于开始时间 / End must follow start"
    );
    let rate = j.int("rate", 8000, 96000)? as u32;
    let mut hint = Hint::new();
    if let Some((_, ext)) = file.name.rsplit_once('.') {
        hint.with_extension(ext);
    }
    let source = MediaSourceStream::new(
        Box::new(Cursor::new(file.bytes.as_ref().clone())),
        MediaSourceStreamOptions::default(),
    );
    let mut fmt = get_probe()
        .format(&hint, source, &Default::default(), &Default::default())?
        .format;
    let track = fmt
        .tracks()
        .iter()
        .find(|t| {
            t.codec_params.codec != CODEC_TYPE_NULL
                && t.codec_params.sample_rate.is_some()
                && get_codecs().get_codec(t.codec_params.codec).is_some()
        })
        .context("未找到支持的音轨 / No decodable audio track")?;
    let mut decoder = get_codecs().make(&track.codec_params, &Default::default())?;
    let track_id = track.id;
    let (mut hz, mut channels) = (0u32, 0usize);
    let mut raw = Vec::<i16>::new();
    let mut cursor = 0usize;
    loop {
        let packet = match fmt.next_packet() {
            Ok(p) => p,
            Err(SError::IoError(e)) if e.kind() == std::io::ErrorKind::UnexpectedEof => break,
            Err(e) => return Err(e.into()),
        };
        if packet.track_id() != track_id {
            continue;
        }
        let buffer = match decoder.decode(&packet) {
            Ok(b) => b,
            Err(SError::DecodeError(_)) => continue,
            Err(e) => return Err(e.into()),
        };
        let spec = *buffer.spec();
        let nc = spec.channels.count();
        ensure!(
            (8000..=384000).contains(&spec.rate) && (1..=8).contains(&nc),
            "Unsupported audio format"
        );
        ensure!(
            hz == 0 || hz == spec.rate && channels == nc,
            "音频参数发生变化 / Stream changed format"
        );
        hz = spec.rate;
        channels = nc;
        let first = (hz as f64 * start).round() as usize;
        let last = (hz as f64 * end).round() as usize;
        let frames = buffer.frames();
        if cursor >= last {
            break;
        }
        if cursor + frames > first {
            let mut data = SampleBuffer::<i16>::new(buffer.capacity() as u64, spec);
            data.copy_interleaved_ref(buffer);
            let a = first.saturating_sub(cursor);
            let b = frames.min(last - cursor);
            ensure!(
                raw.len() + (b - a) * nc < MAX_INPUT / 2,
                "音轨过长，请缩短选段 / Choose a shorter clip"
            );
            raw.extend_from_slice(&data.samples()[a * nc..b * nc]);
        }
        cursor += frames;
    }
    ensure!(
        !raw.is_empty() && channels > 0,
        "所选范围内没有音频 / Empty audio selection"
    );
    let len = raw.len() / channels;
    let size = (len as u64 * rate as u64 / hz as u64) as usize;
    ensure!(
        size > 0 && size * channels <= MAX_INPUT / 2,
        "音频选段过短或过长 / Invalid clip length"
    );
    let samples = if rate == hz {
        raw
    } else {
        let mut out = Vec::with_capacity(size * channels);
        for n in 0..size {
            let pos = n as f64 * hz as f64 / rate as f64;
            let i = pos.floor() as usize;
            let t = pos.fract();
            for ch in 0..channels {
                let a = raw[i * channels + ch];
                let b = raw[(i + 1).min(len - 1) * channels + ch];
                out.push((a as f64 * (1. - t) + b as f64 * t).round() as i16);
            }
        }
        out
    };
    let mut trace = RgbaImage::from_pixel(800, 176, Rgba([247, 247, 245, 255]));
    for x in 0..800 {
        let a = x * size / 800;
        let b = ((x + 1) * size / 800).max(a + 1).min(size);
        let peak = samples[a * channels..b * channels]
            .iter()
            .map(|s| s.unsigned_abs())
            .max()
            .unwrap_or_default() as u32;
        let radius = (peak * 79 / 32768).max(1);
        for y in 88 - radius..=88 + radius {
            trace.put_pixel(x as u32, y, Rgba([219, 91, 37, 255]))
        }
    }
    let summary = format!(
        "{:.3} s · {channels} ch · {rate} Hz · PCM 16-bit",
        size as f64 / rate as f64
    );
    Ok(
        Product::binary("audio.wav", wave(&samples, rate, channels as u16), summary)
            .with_preview(picture::png(&Img::ImageRgba8(trace))?),
    )
}

const SCALE: u32 = 90000;
struct Film {
    encoder: Encoder,
    mux: Option<Mp4Writer<Cursor<Vec<u8>>>>,
    rate: f64,
    count: u32,
    dimensions: (u32, u32),
    audio: Option<TrackConfig>,
    total: usize,
}
impl Film {
    fn new(rate: f64, audio: Option<TrackConfig>) -> Result<Self> {
        ensure!(
            rate.is_finite() && (0.1..=240.).contains(&rate),
            "不支持的帧率 / Unsupported frame rate"
        );
        let cfg = EncoderConfig::new()
            .rate_control_mode(RateControlMode::Off)
            .skip_frames(false)
            .num_threads(1)
            .bitrate(BitRate::from_bps(6_000_000))
            .max_frame_rate(FrameRate::from_hz(rate.clamp(1., 60.) as f32))
            .intra_frame_period(IntraFramePeriod::from_num_frames((rate * 2.).max(1.) as u32));
        Ok(Self {
            encoder: Encoder::with_api_config(OpenH264API::from_source(), cfg)?,
            mux: None,
            rate,
            count: 0,
            dimensions: (0, 0),
            audio,
            total: 0,
        })
    }
    fn push(&mut self, img: &Img) -> Result<()> {
        let (w, h) = (img.width() & !1, img.height() & !1);
        ensure!(
            (16..=4096).contains(&w) && (16..=4096).contains(&h) && w * h <= 4096 * 2304,
            "需要 16 至 4096 像素的视频 / Unsupported frame dimensions"
        );
        if self.count == 0 {
            self.dimensions = (w, h);
        }
        ensure!(
            self.dimensions == (w, h),
            "视频尺寸发生变化 / Resolution changed"
        );
        let rgb = if w == img.width() && h == img.height() {
            img.to_rgb8()
        } else {
            img.crop_imm(0, 0, w, h).to_rgb8()
        };
        let yuv =
            YUVBuffer::from_rgb8_source(RgbSliceU8::new(rgb.as_raw(), (w as usize, h as usize)));
        let stream = self.encoder.encode(&yuv)?;
        let (mut sps, mut pps, mut bytes) = (Vec::new(), Vec::new(), Vec::new());
        let mut sync = false;
        for i in 0..stream.num_layers() {
            let layer = stream.layer(i).context("Invalid encoder layer")?;
            for n in 0..layer.nal_count() {
                let nal = layer.nal_unit(n).context("Invalid NAL unit")?;
                let nal = nal
                    .strip_prefix(&[0, 0, 0, 1])
                    .or_else(|| nal.strip_prefix(&[0, 0, 1]))
                    .context("No start marker")?;
                let kind = *nal.first().context("Empty NAL")? & 31;
                match kind {
                    7 => sps = nal.to_vec(),
                    8 => pps = nal.to_vec(),
                    _ => {
                        sync |= kind == 5;
                        bytes.extend_from_slice(&(nal.len() as u32).to_be_bytes());
                        bytes.extend_from_slice(nal);
                    }
                }
            }
        }
        if self.mux.is_none() {
            ensure!(
                sync && sps.len() >= 4 && !pps.is_empty(),
                "H.264 encoder unavailable"
            );
            let cfg = Mp4Config {
                major_brand: "isom".parse()?,
                minor_version: 512,
                compatible_brands: vec![
                    "isom".parse()?,
                    "iso2".parse()?,
                    "avc1".parse()?,
                    "mp41".parse()?,
                ],
                timescale: SCALE,
            };
            let mut mux = Mp4Writer::write_start(Cursor::new(vec![]), &cfg)?;
            let mut track = TrackConfig::from(AvcConfig {
                width: w as u16,
                height: h as u16,
                seq_param_set: sps,
                pic_param_set: pps,
            });
            track.timescale = SCALE;
            mux.add_track(&track)?;
            if let Some(audio) = &self.audio {
                mux.add_track(audio)?;
            }
            self.mux = Some(mux);
        }
        ensure!(!bytes.is_empty(), "Empty encoded frame");
        self.total += bytes.len();
        ensure!(
            self.total <= MAX_INPUT * 2,
            "视频导出过大 / Output video too large"
        );
        let time = |index: u32| (index as f64 * SCALE as f64 / self.rate).round() as u64;
        self.mux.as_mut().unwrap().write_sample(
            1,
            &Mp4Sample {
                start_time: time(self.count),
                duration: (time(self.count + 1) - time(self.count)) as u32,
                rendering_offset: 0,
                is_sync: sync,
                bytes: bytes.into(),
            },
        )?;
        self.count += 1;
        Ok(())
    }
    fn finish(self) -> Result<Vec<u8>> {
        let mut mux = self.mux.context("没有可用视频帧 / No encoded frames")?;
        mux.write_end()?;
        Ok(mux.into_writer().into_inner())
    }
}
pub fn movie<I>(frames: I, rate: f64) -> Result<Vec<u8>>
where
    I: IntoIterator<Item = Result<Img>>,
{
    let mut film = Film::new(rate, None)?;
    for f in frames {
        film.push(&f?)?
    }
    film.finish()
}

type Reader<'a> = Mp4Reader<Cursor<&'a [u8]>>;
struct MovieInfo {
    track: u32,
    frames: u32,
    seconds: f64,
    fps: f64,
    prefix: Vec<u8>,
    length: usize,
}
fn inspect(reader: &Reader) -> Result<MovieInfo> {
    let (&track, video) = reader
        .tracks()
        .iter()
        .find(|(_, t)| matches!(t.media_type(), Ok(MediaType::H264)))
        .context("请选择 H.264 编码的 MP4 文件 / Choose an MP4 with H.264 video")?;
    let frames = video.sample_count();
    ensure!(
        video.timescale() > 0
            && frames > 0
            && frames <= 750000
            && video.width() as u64 * video.height() as u64 <= 4096 * 2304,
        "视频过长或尺寸无效 / Invalid or oversize video"
    );
    let seconds = video.trak.mdia.mdhd.duration as f64 / video.timescale() as f64;
    ensure!(
        seconds > 0. && seconds < 86400.,
        "无效的视频时长 / Bad video duration"
    );
    let mut prefix = vec![];
    for p in [
        video.sequence_parameter_set()?,
        video.picture_parameter_set()?,
    ] {
        prefix.extend_from_slice(&[0, 0, 0, 1]);
        prefix.extend_from_slice(p);
    }
    let length = video
        .trak
        .mdia
        .minf
        .stbl
        .stsd
        .avc1
        .as_ref()
        .context("Missing AVC metadata")?
        .avcc
        .length_size_minus_one as usize
        + 1;
    ensure!((1..=4).contains(&length), "Malformed AVC length");
    Ok(MovieInfo {
        track,
        frames,
        seconds,
        fps: frames as f64 / seconds,
        prefix,
        length,
    })
}
fn frame(yuv: &DecodedYUV) -> Result<Img> {
    let (w, h) = yuv.dimensions();
    ensure!(
        w >= 2 && h >= 2 && w <= 4096 && h <= 4096 && w * h <= 4096 * 2304,
        "视频分辨率超过限制 / Frame too large"
    );
    let mut data = RgbaImage::new(w as u32, h as u32);
    yuv.write_rgba8(data.as_mut());
    Ok(Img::ImageRgba8(data))
}
fn decode(
    reader: &mut Reader,
    info: &MovieInfo,
    mut use_frame: impl FnMut(u32, &DecodedYUV) -> Result<bool>,
) -> Result<u32> {
    let mut decoder = Decoder::new()?;
    let mut n = 0;
    let mut data = info.prefix.clone();
    for i in 1..=info.frames {
        let sample = reader
            .read_sample(info.track, i)?
            .context("缺少视频数据 / Missing video sample")?;
        let mut chunk = sample.bytes.as_ref();
        while !chunk.is_empty() {
            let raw = chunk.get(..info.length).context("Broken AVC packet")?;
            let sz = raw.iter().fold(0usize, |acc, &v| (acc << 8) + v as usize);
            chunk = &chunk[info.length..];
            ensure!(
                sz > 0 && sz <= chunk.len() && sz <= 32 << 20,
                "Invalid NAL size"
            );
            data.extend_from_slice(&[0, 0, 0, 1]);
            data.extend_from_slice(&chunk[..sz]);
            chunk = &chunk[sz..];
        }
        if let Some(yuv) = decoder.decode_with_options(
            &data,
            DecodeOptions::new().flush_after_decode(Flush::NoFlush),
        )? {
            n += 1;
            if !use_frame(n - 1, &yuv)? {
                return Ok(n);
            }
        }
        data.clear();
    }
    for yuv in decoder.flush_remaining()? {
        n += 1;
        if !use_frame(n - 1, &yuv)? {
            break;
        }
    }
    ensure!(n > 0, "解码失败 / No video frames decoded");
    Ok(n)
}
fn contact_sheet(reader: &mut Reader, info: &MovieInfo, j: &Job) -> Result<Product> {
    let grid = j.int("grid", 1, 4)? as u32;
    let start = seconds(j, "start", 0.)?;
    ensure!(
        start < info.seconds,
        "起点超出视频时长 / Start exceeds duration"
    );
    let wanted = (0..grid * grid)
        .map(|k| {
            let t = start + (info.seconds - start) * k as f64 / (grid * grid) as f64;
            ((t * info.fps) as u32).min(info.frames - 1)
        })
        .collect::<Vec<_>>();
    let mut slot = 0;
    let mut sheet = None;
    decode(reader, info, |i, yuv| {
        if i < wanted[slot] {
            return Ok(true);
        }
        let img = frame(yuv)?;
        let tile = if grid == 1 {
            img
        } else {
            picture::small(&img, 3600 / grid)
        };
        let (w, h) = (tile.width(), tile.height());
        let canvas = sheet.get_or_insert_with(|| RgbaImage::new(w * grid, h * grid));
        while slot < wanted.len() && wanted[slot] <= i {
            imageops::overlay(
                canvas,
                &tile,
                (slot as u32 % grid * w) as i64,
                (slot as u32 / grid * h) as i64,
            );
            slot += 1;
        }
        Ok(slot < wanted.len())
    })?;
    ensure!(slot == wanted.len(), "视频帧缺失 / Missing frames");
    picture::result(
        &Img::ImageRgba8(sheet.context("Empty frame")?),
        "frames.png",
    )
}
fn video_gif(reader: &mut Reader, info: &MovieInfo, j: &Job) -> Result<Product> {
    let start = seconds(j, "start", 0.)?;
    let end = seconds(j, "end", (start + 6.).min(info.seconds))?.min(info.seconds);
    let width = j.int("gifWidth", 16, 1600)? as u32;
    let fps = j.int("fps", 1, 30)? as f64;
    ensure!(
        end > start && end - start <= 60.,
        "请选择 60 秒内的片段 / Choose a clip up to 60 seconds"
    );
    let count = ((end - start) * fps).ceil() as usize;
    ensure!(count <= 600, "动图帧数超过 600 / Select at most 600 frames");
    let mut frames = vec![];
    let mut height = 0;
    decode(reader, info, |i, yuv| {
        if (i as f64 + 1.) / info.fps <= start + frames.len() as f64 / fps {
            return Ok(true);
        }
        let img = frame(yuv)?;
        height = (img.height() as f64 * width as f64 / img.width() as f64)
            .round()
            .max(1.) as u32;
        ensure!(
            height <= 4096 && height as u64 * width as u64 * count as u64 <= 54_000_000,
            "动图过大，请降低帧率或宽度 / Reduce frame rate or width"
        );
        let tile = img.resize_exact(width, height, FilterType::Triangle);
        while frames.len() < count
            && start + frames.len() as f64 / fps < (i + 1) as f64 / info.fps + 1e-8
        {
            frames.push(Ok(tile.clone()));
        }
        Ok(frames.len() < count)
    })?;
    picture::gif(frames, width, height, (1000. / fps).round() as u32)
}
fn restore(reader: &mut Reader, info: &MovieInfo, j: &Job) -> Result<Product> {
    let sound = reader
        .tracks()
        .iter()
        .filter_map(|(id, t)| matches!(t.track_type(), Ok(TrackType::Audio)).then_some(*id))
        .collect::<Vec<_>>();
    ensure!(
        sound.len() <= 1,
        "仅支持单条 AAC 音轨 / Please use a single AAC track"
    );
    let audio = if let Some(id) = sound.first() {
        let a = &reader.tracks()[id];
        ensure!(
            matches!(a.media_type(), Ok(MediaType::AAC)) && a.timescale() > 0,
            "仅支持 AAC 音轨 / AAC audio required"
        );
        let cfg = AacConfig {
            bitrate: a.bitrate(),
            profile: a.audio_profile()?,
            freq_index: a.sample_freq_index()?,
            chan_conf: a.channel_config()?,
        };
        let mut track = TrackConfig::from(cfg);
        track.timescale = a.timescale();
        Some(track)
    } else {
        None
    };
    let mut writer = Film::new(info.fps, audio)?;
    let mut preview = None;
    let n = decode(reader, info, |_, yuv| {
        let processed = picture::retouch(j, &frame(yuv)?)?;
        if preview.is_none() {
            let first = if j.flag("original") {
                frame(yuv)?
            } else {
                processed.clone()
            };
            preview = Some(picture::png(&picture::small(&first, 880))?)
        }
        writer.push(&processed)?;
        Ok(true)
    })?;
    ensure!(
        n == info.frames,
        "解码不完整，已停止导出 / Not all frames decoded"
    );
    if let Some(&id) = sound.first() {
        let m = writer.mux.as_mut().context("No video")?;
        for i in 1..=reader.sample_count(id)? {
            let sample = reader
                .read_sample(id, i)?
                .context("缺少音频帧 / Missing audio sample")?;
            m.write_sample(2, &sample)?;
        }
    }
    let mut p = Product::binary(
        "retouched.mp4",
        writer.finish()?,
        format!(
            "{n} {} · {:.2} s · H.264{}",
            j.t("帧", "frames"),
            info.seconds,
            if sound.is_empty() { "" } else { " + AAC" }
        ),
    );
    p.preview = preview.map(Arc::new);
    Ok(p)
}
pub fn run(j: &Job) -> Result<Product> {
    if j.id == "audio-extract" {
        return audio(j);
    }
    let b = &j.first()?.bytes;
    let mut reader = Mp4Reader::read_header(Cursor::new(b.as_slice()), b.len() as u64)
        .context("请使用 H.264 MP4 / Expected an H.264 MP4")?;
    let info = inspect(&reader)?;
    match j.id.as_str() {
        "video-frame" => contact_sheet(&mut reader, &info, j),
        "video-gif" => video_gif(&mut reader, &info, j),
        "video-unwatermark" => restore(&mut reader, &info, j),
        _ => bail!("Unknown video tool"),
    }
}
pub fn examples(id: &str) -> Result<Vec<FileData>> {
    if id == "audio-extract" {
        let samples = (0..44100)
            .map(|k| {
                let t = k as f64 / 22050.;
                let f = [330., 440., 550., 660.][k / 11025];
                ((f * t * std::f64::consts::TAU).sin() * (-3. * (t % 0.5)).exp() * 14000.) as i16
            })
            .collect::<Vec<_>>();
        return Ok(vec![FileData::new("notes.wav", wave(&samples, 22050, 1))]);
    }
    static VIDEO: LazyLock<Result<Vec<u8>>> = LazyLock::new(|| {
        movie(
            (0..24).map(|i| {
                let x = 40 + i * 10;
                let y = 135 - (88. * (i as f64 * 0.28).sin().abs()) as i32;
                let img = RgbaImage::from_fn(320, 180, |u, v| {
                    let d = (u as i32 - x).pow(2) + (v as i32 - y).pow(2);
                    let mut rgb = if d < 21 * 21 {
                        [252, 118, 33]
                    } else if v > 153 {
                        [54, 118, 108]
                    } else {
                        [55 + (u / 4) as u8, 136 + (v / 3) as u8, 184]
                    };
                    if (118..=305).contains(&u) && (12..=26).contains(&v) && u % 9 < 6 {
                        for c in &mut rgb {
                            *c = (*c as u16 / 2 + 127) as u8
                        }
                    }
                    Rgba([rgb[0], rgb[1], rgb[2], 255])
                });
                Ok(Img::ImageRgba8(img))
            }),
            12.,
        )
    });
    Ok(vec![FileData::new(
        "motion.mp4",
        VIDEO
            .as_ref()
            .map_err(|e| anyhow::anyhow!(e.to_string()))?
            .clone(),
    )])
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn sound_and_motion() -> Result<()> {
        let mut j = Job::sample("audio-extract", 0)?;
        j.set("start", "0.5");
        j.set("end", "1.5");
        let sound = run(&j)?;
        assert_eq!(&sound.output.bytes[..4], b"RIFF");
        assert_eq!(sound.output.bytes.len(), 44 + 44100 * 2);
        let result = run(&Job::sample("video-gif", 0)?)?;
        assert!(result.output.bytes.starts_with(b"GIF"));
        let film = run(&Job::sample("video-unwatermark", 0)?)?;
        let mut sheet = Job::sample("video-frame", 0)?;
        sheet.files = vec![film.output];
        let photo = run(&sheet)?;
        let img = picture::load(&photo.output.bytes)?;
        assert_eq!(img.width(), 640);
        assert_eq!(img.height(), 360);
        Ok(())
    }
}
