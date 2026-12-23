//! End-to-end exercise of the exact forms, fixtures and file bytes used by GPUI.
use crate::{
    catalog,
    tools::{FileData, Job, run},
};
use anyhow::{Result, ensure};
use std::io::{Cursor, Read};

fn verify(file: &FileData) -> Result<()> {
    let b = file.bytes.as_slice();
    ensure!(!b.is_empty(), "empty output");
    let ends = |pat: &str| file.name.ends_with(pat);
    if ends(".zip") {
        let mut z = zip::ZipArchive::new(Cursor::new(b))?;
        ensure!(!z.is_empty(), "empty archive");
        for i in 0..z.len() {
            let mut item = z.by_index(i)?;
            ensure!(item.enclosed_name().is_some(), "bad entry");
            let mut data = vec![];
            item.read_to_end(&mut data)?;
            ensure!(!data.is_empty(), "empty archive member");
            if item.name().ends_with(".json") {
                let _: serde_json::Value = serde_json::from_slice(&data)?;
            }
        }
    } else if ends(".json") {
        let _: serde_json::Value = serde_json::from_slice(b)?;
    } else if ends(".pdf") {
        ensure!(b.starts_with(b"%PDF") && b.windows(5).any(|v| v == b"%%EOF"));
    } else if ends(".mp4") {
        let video = mp4::Mp4Reader::read_header(Cursor::new(b), b.len() as u64)?;
        ensure!(!video.tracks().is_empty());
    } else if ends(".glb") {
        ensure!(
            b.starts_with(b"glTF") && u32::from_le_bytes(b[8..12].try_into()?) as usize == b.len()
        );
    } else if [".png", ".jpg", ".webp", ".gif", ".ico"]
        .into_iter()
        .any(ends)
    {
        let img = image::load_from_memory(b)?;
        ensure!(img.width() > 0 && img.height() > 0);
    }
    Ok(())
}
#[test]
fn all_examples() {
    let mut issues = vec![];
    let mut n = 0;
    let mut count = [0, 0];
    for (l, amount) in count.iter_mut().enumerate() {
        for entry in &catalog::CATALOG.entries {
            if entry.game() || !entry.available(l) || entry.id == "photocraft" {
                continue;
            }
            let test = || -> Result<()> {
                let sample = Job::sample(&entry.id, l)?;
                ensure!(!sample.confirmed);
                let result = run(&sample)?;
                verify(&result.output)?;
                if let Some(bytes) = &result.preview {
                    let image = image::load_from_memory(bytes)?;
                    ensure!(image.width() > 0 && image.height() > 0);
                }
                Ok(())
            };
            match test() {
                Ok(()) => {
                    n += 1;
                    *amount += 1
                }
                Err(e) => issues.push(format!("{} ({l}): {e:#}", entry.id)),
            }
        }
    }
    assert!(
        issues.is_empty(),
        "Passed {n} examples, failed\n{}",
        issues.join("\n")
    );
    assert_eq!(count, [75, 73]);
}

#[test]
fn entire_arcade_has_localized_art_and_playable_frames() {
    use crate::arcade::{Game, HEIGHT, Key, Phase, WIDTH, cover};
    let mut registered = 0;
    for entry in catalog::CATALOG.entries.iter().filter(|a| a.game()) {
        registered += 1;
        for en in [false, true] {
            let id = &entry.id;
            let jpeg = cover(id, en).unwrap_or_else(|| panic!("missing cover for {id}"));
            let cover = image::load_from_memory(jpeg).unwrap();
            assert_eq!((cover.width(), cover.height()), (432, 243));
            let mut g = Game::new(id, en, 0, 7811).unwrap_or_else(|| panic!("unregistered {id}"));
            assert!(!g.controls().is_empty());
            assert_eq!(g.state.phase, Phase::Ready);
            g.start();
            g.state.input.key(Key::Right, true);
            g.advance(0.095);
            g.state.input.position(486., 229.);
            g.state.input.mouse(true);
            g.state.input.mouse(false);
            g.advance(0.047);
            let frame = g.frame();
            assert_eq!(frame.dimensions(), (WIDTH, HEIGHT));
            let first = frame.get_pixel(0, 0);
            assert!(
                frame.pixels().step_by(37).filter(|c| *c != first).count() > 110,
                "blank frame {id}"
            );
            let elapsed = g.state.elapsed;
            g.pause();
            g.advance(0.04);
            assert_eq!(g.state.elapsed, elapsed);
            g.restart(0);
            assert_eq!(g.state.phase, Phase::Ready);
        }
    }
    assert_eq!(registered, 56);
}
