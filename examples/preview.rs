use anyhow::Result;
use little_workshop::tools::{Job, MAX_INPUT, read_files, run};
fn main() -> Result<()> {
    std::fs::create_dir_all("out/sample")?;
    for id in std::env::args().skip(1) {
        let mut args = id.split(':');
        let name = args.next().unwrap();
        let mut j = Job::sample(name, 0)?;
        for item in args {
            if let Some((key, v)) = item.split_once('=') {
                if key == "input" {
                    j.files = read_files(vec![v.into()], MAX_INPUT)?;
                } else {
                    j.set(key, v);
                }
            }
        }
        let p = run(&j)?;
        println!(
            "{} {} {} bytes",
            p.output.name,
            p.summary,
            p.output.bytes.len()
        );
        std::fs::write(format!("out/sample/{}", p.output.name), &*p.output.bytes)?;
        if let Some(file) = p.preview {
            std::fs::write(format!("out/sample/{name}-preview.png"), &*file)?;
        }
        if let Some(model) = p.avatar {
            for (i, (time, angle)) in [(0., 0.), (0.29, 0.45), (0.5, -0.52), (0., 2.1)]
                .into_iter()
                .enumerate()
            {
                model
                    .render(time, angle, 448, false)
                    .save(format!("out/sample/profile-{i}.png"))?;
            }
        }
    }
    Ok(())
}
