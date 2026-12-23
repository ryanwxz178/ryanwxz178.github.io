//! Deterministic screenshots of the native simulations. Optional --covers
//! refreshes the compact thumbnails included with the arcade catalog.
use anyhow::Result;
use image::{
    codecs::jpeg::JpegEncoder,
    imageops::{FilterType, resize},
};
use little_workshop::{
    arcade::{Game, Key},
    catalog::CATALOG,
};
use std::{
    fs::{File, create_dir_all},
    time::Instant,
};
fn main() -> Result<()> {
    let mut args = std::env::args().skip(1).collect::<Vec<_>>();
    let covers = args.iter().any(|a| a == "--covers");
    let strict = args.iter().any(|a| a == "--all");
    let en = args.iter().any(|a| a == "--en");
    let bench = args.iter().any(|a| a == "--bench");
    args.retain(|s| !s.starts_with("--"));
    create_dir_all("out/gameframes")?;
    let cover_dir = if en {
        "assets/arcade-en"
    } else {
        "assets/arcade"
    };
    if covers {
        create_dir_all(cover_dir)?;
    }
    let mut total = 0;
    for entry in CATALOG.entries.iter().filter(|e| e.game()) {
        let id = &entry.id;
        if !args.is_empty() && !args.contains(id) {
            continue;
        }
        let Some(mut g) = Game::new(id, en, 0, 8195) else {
            anyhow::ensure!(!strict, "unregistered game {id}");
            continue;
        };
        g.start();
        let duration = match id.as_str() {
            "nocturne" => 86,
            "gomoku" => 148,
            "daxigua" => 450,
            "yulegeyu" => 4,
            _ => 36,
        };
        for k in 0..duration {
            let input = &mut g.state.input;
            if (id == "harvest" || id == "town") && k % 3 == 0 {
                let steps = [
                    Key::One,
                    Key::One,
                    Key::Three,
                    Key::Action,
                    Key::Action,
                    Key::Two,
                    Key::Action,
                    Key::Two,
                    Key::Action,
                    Key::Two,
                    Key::Action,
                    Key::Two,
                ];
                let key = steps[k / 3];
                input.key(key, true);
                input.key(key, false);
                if key != Key::Action {
                    let tile = [6, 7, 8, 0, 0, 11, 0, 13, 0, 17, 0, 18][k / 3];
                    let x = (tile % 5) as f32;
                    let y = (tile / 5) as f32;
                    if id == "town" {
                        input.position(470. + (x - y) * 74., 115. + (x + y) * 39.);
                    } else {
                        let row = [
                            (0., 0.),
                            (0., 0.),
                            (0., 0.),
                            (0., 0.),
                            (0., 0.),
                            (0., 0.),
                            (387., 249.),
                            (443., 221.),
                            (504., 189.),
                            (0., 0.),
                            (0., 0.),
                            (417., 296.),
                            (0., 0.),
                            (542., 247.),
                            (0., 0.),
                            (0., 0.),
                            (0., 0.),
                            (517., 318.),
                            (585., 289.),
                        ];
                        input.position(row[tile].0, row[tile].1);
                    }
                    input.mouse(true);
                    input.mouse(false);
                }
            }
            if id == "gomoku" && k % 40 == 0 {
                let i = [112, 113, 97, 128, 96, 82][k / 40];
                input.position(93. + (i % 15) as f32 * 32., 46. + (i / 15) as f32 * 32.);
                input.mouse(true);
                input.mouse(false);
            }
            if id == "daxigua" && k % 41 == 0 {
                input.position(235. + (k % 200) as f32, 280.);
                input.mouse(true);
                input.mouse(false);
            }
            if id == "fuse" && k % 4 == 0 {
                let key = [Key::Up, Key::Left, Key::Down, Key::Left][k / 4 % 4];
                input.key(key, true);
                input.key(key, false);
            }
            g.tick();
        }
        let frame = g.frame();
        frame.save(format!("out/gameframes/{id}.png"))?;
        if covers {
            let pixels = resize(&frame, 432, 243, FilterType::Lanczos3);
            let img = image::DynamicImage::ImageRgba8(pixels).into_rgb8();
            JpegEncoder::new_with_quality(File::create(format!("{cover_dir}/{id}.jpg"))?, 91)
                .encode_image(&img)?;
        }
        if bench {
            let start = Instant::now();
            for _ in 0..24 {
                g.tick();
                std::hint::black_box(g.frame());
            }
            println!("{id} {:.2}ms", start.elapsed().as_secs_f32() * 1000. / 24.);
        }
        total += 1;
    }
    println!("Inspected {total} scenes");
    Ok(())
}
