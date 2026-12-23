#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]
extern crate gpui_kit as gpui;

mod ui;
use gpui_kit::*;
use little_workshop::state;
use std::{path::PathBuf, sync::Arc};
use ui::Workshop;

const ID: &str = "io.github.ryanwxz178.littleworkshop";

fn main() {
    let args: Vec<_> = std::env::args_os().skip(1).collect();
    let smoke = args.first().is_some_and(|a| a == "--self-test");
    let report = smoke.then(|| {
        args.get(1)
            .map(PathBuf::from)
            .expect("Specify a new path for the test report")
    });
    let pref = if let Some(path) = report.as_ref() {
        Some(path.with_extension("preferences.json"))
    } else {
        state::app_data().ok().map(|p| p.join("preferences.json"))
    };
    let prefs = pref
        .as_deref()
        .and_then(state::Preferences::read)
        .unwrap_or_default();
    gpui_kit::application()
        .with_assets(ui::Art)
        .with_quit_mode(QuitMode::LastWindowClosed)
        .run(move |cx| {
            gpui_kit::init(cx);
            cx.set_app_identity(ID, "小件工坊");
            ui::menu(prefs.language as usize, cx);
            ui::initialize(cx);
            let mut width = 1220.;
            let mut height = 814.;
            if let Some(display) = cx.primary_display() {
                let area = display.bounds().size;
                width = (f32::from(area.width) - 70.).clamp(846., width);
                height = (f32::from(area.height) - 102.).clamp(545., height);
            }
            #[cfg(feature = "visual-tests")]
            if smoke && std::env::var_os("WORKSHOP_TEST_COMPACT").is_some() {
                width = 834.;
                height = 537.;
            }
            let bounds = Bounds::centered(None, size(px(width), px(height)), cx);
            let options = WindowOptions {
                window_bounds: Some(WindowBounds::Windowed(bounds)),
                window_min_size: Some(size(px(820.), px(520.))),
                app_id: Some(ID.to_string()),
                titlebar: Some(TitlebarOptions {
                    title: Some(
                        ui::tr(prefs.language as usize, "小件工坊", "Little Workshop").into(),
                    ),
                    ..Default::default()
                }),
                icon: ::image::load_from_memory(include_bytes!("../packaging/app.png"))
                    .ok()
                    .map(|i| Arc::new(i.to_rgba8())),
                ..Default::default()
            };
            let task = gpui_kit::open_window(options, cx, move |window, cx| {
                cx.new(|cx| Workshop::new(prefs, pref, report, window, cx))
            });
            cx.spawn(async move |cx| match task.await {
                Ok(_) => {
                    cx.update(|cx| cx.activate(true));
                }
                Err(e) => {
                    eprintln!("Window initialization failed: {e:#}");
                    std::process::exit(2);
                }
            })
            .detach();
        });
}
