#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]

mod server;
mod state;

use std::{cell::Cell, env, fs, path::PathBuf, rc::Rc};

use anyhow::{Context as _, Result, anyhow};
use async_channel::Sender;
use gpui_kit::{
    App, AppContext as _, Bounds, Context, Entity, IntoElement, ParentElement as _, QuitMode,
    Render, Styled as _, Window, WindowBounds, WindowOptions, div, px, rgb, size,
};
use gpui_webview::WebView;
use serde::Deserialize;
use server::LocalSite;
use state::Preferences;

const APP_ID: &str = "io.github.ryanwxz178.littleworkshop";
const APP_NAME: &str = "小件工坊";
const EXTERNAL: &[&str] = &[
    "https://videolingo.io/",
    "https://videolingo.io",
    "https://github.com/Huanshere/VideoLingo",
    "https://github.com/HKUDS/Game-Anything",
    "https://agx.cool/",
    "https://github.com/storytold/photocraft",
    "https://github.com/liyupi/daxigua",
    "https://github.com/liyupi/yulegeyu",
];

#[derive(Deserialize)]
#[serde(tag = "action", content = "payload", rename_all = "camelCase")]
enum Message {
    Preferences(Preferences),
    Downloads,
    Website,
    Editor(bool),
    Exit(bool),
    SelfTest(String),
}

enum Signal {
    Page(&'static str),
    TestComplete(String),
    Exit,
}

#[derive(Clone, Default)]
struct ExitGuard {
    editor: Rc<Cell<bool>>,
    requested: Rc<Cell<bool>>,
}

impl ExitGuard {
    fn should_close(&self, sender: &Sender<Signal>) -> bool {
        if !self.editor.get() {
            return true;
        }
        if self.requested.replace(true) {
            return false;
        }
        // A pending WebView acknowledgement can only confirm an OS-initiated request.
        sender.try_send(Signal::Page("request-exit")).is_err()
    }
}

struct Desktop {
    page: Result<Entity<WebView>, String>,
    _site: Option<LocalSite>,
    #[cfg(target_os = "windows")]
    _context: Option<wry::WebContext>,
}

impl Render for Desktop {
    fn render(&mut self, _: &mut Window, _: &mut Context<Self>) -> impl IntoElement {
        let view = div().size_full().bg(rgb(0xf7f8f7));
        match &self.page {
            Ok(page) => view.child(page.clone()),
            Err(text) => view
                .flex()
                .flex_col()
                .justify_center()
                .items_center()
                .gap_3()
                .text_color(rgb(0x292f32))
                .child(APP_NAME)
                .child(text.clone()),
        }
    }
}

#[cfg(target_os = "macos")]
fn install_mac_menu(cx: &mut App, sender: Sender<Signal>, guard: ExitGuard) {
    use gpui_kit::{KeyBinding, Menu, MenuItem, OsAction};
    gpui_kit::actions!(
        workshop,
        [
            Quit, Settings, Search, Library, CloseTab, Cut, Copy, Paste, SelectAll, Undo, Redo
        ]
    );
    let fire = |event| {
        let tx = sender.clone();
        move || {
            let _ = tx.try_send(Signal::Page(event));
        }
    };
    let settings = fire("settings");
    let search = fire("search");
    let home = fire("home");
    let close = fire("close");
    cx.on_action(move |_: &Quit, cx| {
        if guard.should_close(&sender) {
            cx.quit()
        }
    })
    .on_action(move |_: &Settings, _| settings())
    .on_action(move |_: &Search, _| search())
    .on_action(move |_: &Library, _| home())
    .on_action(move |_: &CloseTab, _| close());
    cx.bind_keys([
        KeyBinding::new("cmd-q", Quit, None),
        KeyBinding::new("cmd-,", Settings, None),
        KeyBinding::new("cmd-k", Search, None),
        KeyBinding::new("cmd-0", Library, None),
        KeyBinding::new("cmd-w", CloseTab, None),
        KeyBinding::new("cmd-z", Undo, None),
        KeyBinding::new("cmd-shift-z", Redo, None),
        KeyBinding::new("cmd-x", Cut, None),
        KeyBinding::new("cmd-c", Copy, None),
        KeyBinding::new("cmd-v", Paste, None),
        KeyBinding::new("cmd-a", SelectAll, None),
    ]);
    cx.set_menus([
        Menu::new(APP_NAME).items([
            MenuItem::action("设置…", Settings),
            MenuItem::Separator,
            MenuItem::action("退出小件工坊", Quit),
        ]),
        Menu::new("编辑").items([
            MenuItem::os_action("撤销", Undo, OsAction::Undo),
            MenuItem::os_action("重做", Redo, OsAction::Redo),
            MenuItem::Separator,
            MenuItem::os_action("剪切", Cut, OsAction::Cut),
            MenuItem::os_action("复制", Copy, OsAction::Copy),
            MenuItem::os_action("粘贴", Paste, OsAction::Paste),
            MenuItem::os_action("全选", SelectAll, OsAction::SelectAll),
        ]),
        Menu::new("窗口").items([
            MenuItem::action("搜索工具", Search),
            MenuItem::action("返回目录", Library),
            MenuItem::action("关闭当前标签", CloseTab),
        ]),
    ]);
}

fn new_page(
    window: &mut Window,
    cx: &mut App,
    local: &LocalSite,
    guard: ExitGuard,
    sender: Sender<Signal>,
    test_dir: Option<PathBuf>,
    #[cfg(target_os = "windows")] context: &mut wry::WebContext,
) -> Result<Entity<WebView>> {
    let data = match &test_dir {
        Some(dir) => dir.clone(),
        None => state::app_data()?,
    };
    let preferences = data.join("preferences.json");
    let settings = serde_json::to_string(&Preferences::read(&preferences))?;
    let init = format!(
        "window.workshopPlatform='{}';window.workshopPreferences={settings};",
        env::consts::OS
    );
    #[cfg(not(target_os = "linux"))]
    let scoped = local.root.clone();
    let blob = format!("blob:{}/", local.origin);
    let downloads = test_dir.clone().or_else(state::downloads);
    let desktop = format!("{}desktop.html", local.root);
    let event_url = desktop.clone();
    let test = test_dir.is_some();
    let finished = sender.clone();
    let started = sender.clone();
    #[cfg(target_os = "windows")]
    let builder = wry::WebViewBuilder::new_with_web_context(context)
        // WebView2 asks about the second generated file. Only this app's bundled
        // pages can navigate, and the download handler separately checks each
        // blob origin, destination and file type before writing any bytes.
        .with_permission_handler(|kind| match kind {
            wry::PermissionKind::AutomaticDownloads => wry::PermissionResponse::Allow,
            _ => wry::PermissionResponse::Default,
        });
    #[cfg(not(target_os = "windows"))]
    let builder = wry::WebViewBuilder::new();

    let builder = builder
        .with_initialization_script(init)
        .with_url(&desktop)
        .with_new_window_req_handler(move |url, _| {
            if EXTERNAL.contains(&url.as_str()) && !test {
                let _ = open::that_detached(url);
            }
            wry::NewWindowResponse::Deny
        })
        .with_ipc_handler(move |req| {
            if req.uri().to_string() != event_url || req.body().len() > 16384 {
                return;
            }
            match serde_json::from_str::<Message>(req.body()) {
                Ok(Message::Preferences(value)) => {
                    if value.save(&preferences).is_err() {
                        let _ = sender.try_send(Signal::Page("preferences-error"));
                    }
                }
                Ok(Message::Editor(open)) => guard.editor.set(open),
                Ok(Message::Exit(confirm)) if guard.requested.replace(false) => {
                    if confirm {
                        guard.editor.set(false);
                        let _ = sender.try_send(Signal::Exit);
                    }
                }
                Ok(Message::Website) if !test => {
                    if open::that_detached("https://ryanwxz178.github.io/#desktop").is_err() {
                        let _ = sender.try_send(Signal::Page("website-error"));
                    }
                }
                Ok(Message::Downloads) if !test => {
                    if !state::downloads().is_some_and(|p| {
                        fs::create_dir_all(&p).is_ok() && open::that_detached(&p).is_ok()
                    }) {
                        let _ = sender.try_send(Signal::Page("folder-error"));
                    }
                }
                Ok(Message::SelfTest(report)) if test => {
                    let _ = sender.try_send(Signal::TestComplete(report));
                }
                _ => {}
            }
        })
        .with_download_started_handler(move |url, path| {
            if url.starts_with(&blob)
                && let Some(folder) = &downloads
                && fs::create_dir_all(folder).is_ok()
                && let Some(dest) = state::destination(folder, path)
            {
                *path = dest;
                true
            } else {
                let _ = started.try_send(Signal::Page("download-error"));
                false
            }
        })
        .with_download_completed_handler(move |_, _, success| {
            let _ = finished.try_send(Signal::Page(if success {
                "downloaded"
            } else {
                "download-error"
            }));
        });
    #[cfg(not(target_os = "linux"))]
    let builder = builder.with_navigation_handler(move |url| {
        server::is_internal(&url, &scoped) || url == "about:blank"
    });
    let builder = if test {
        builder.with_initialization_script(include_str!("../tests/native-smoke.js"))
    } else {
        builder
    };
    let view = WebView::build(builder, window, cx)?;
    #[cfg(target_os = "linux")]
    linux_navigation(&view, local);
    Ok(cx.new(|_| view))
}

// WebKitGTK sends a download link through navigation policy first. Wry's
// boolean handler can only show or ignore the document. Choose Download here
// so a generated HTML file can never replace a tool or execute in our origin.
#[cfg(target_os = "linux")]
fn linux_navigation(view: &WebView, local: &LocalSite) {
    use webkit2gtk::{
        NavigationPolicyDecision, NavigationPolicyDecisionExt, PolicyDecisionExt,
        PolicyDecisionType, URIRequestExt, WebViewExt, glib::Cast,
    };
    use wry::WebViewExtUnix;
    let root = local.root.clone();
    let blob = format!("blob:{}/", local.origin);
    view.raw()
        .webview()
        .connect_decide_policy(move |_, decision, kind| {
            if kind != PolicyDecisionType::NavigationAction {
                return false;
            }
            let url = decision
                .dynamic_cast_ref::<NavigationPolicyDecision>()
                .and_then(|policy| policy.navigation_action())
                .and_then(|action| action.request())
                .and_then(|request| request.uri());
            match url.as_deref() {
                Some(url) if url.starts_with(&blob) => decision.download(),
                Some(url) if server::is_internal(url, &root) || url == "about:blank" => {
                    decision.use_()
                }
                _ => decision.ignore(),
            }
            true
        });
}

fn main() -> Result<()> {
    // These backend choices are required by GPUI Kit for the native child WebView.
    // Set them before GPUI, WebKit, or any asset-server thread is initialized.
    #[cfg(target_os = "windows")]
    unsafe {
        env::set_var("GPUI_DISABLE_DIRECT_COMPOSITION", "true");
    }
    #[cfg(target_os = "linux")]
    unsafe {
        env::set_var("GDK_BACKEND", "x11");
    }

    let test_dir = if env::args_os().nth(1).as_deref() == Some(std::ffi::OsStr::new("--self-test"))
    {
        let dir = PathBuf::from(
            env::var_os("WORKSHOP_TEST_DIRECTORY").context("test directory required")?,
        );
        if !dir.is_absolute() {
            return Err(anyhow!("test directory must be absolute"));
        }
        fs::create_dir(&dir).context("use a new temporary test directory")?;
        Some(dir)
    } else {
        None
    };
    let report_dir = test_dir.clone();
    #[cfg(target_os = "linux")]
    let app = gpui_kit::platform::linux(gpui_kit::WindowingModes::X11);
    #[cfg(not(target_os = "linux"))]
    let app = gpui_kit::application();

    app.with_quit_mode(QuitMode::LastWindowClosed).run(move |cx| {
        gpui_kit::init(cx);
        cx.set_app_identity(APP_ID, APP_NAME);
        let (tx, rx) = async_channel::bounded::<Signal>(64);
        let guard = ExitGuard::default();
        #[cfg(target_os = "macos")]
        install_mac_menu(cx, tx.clone(), guard.clone());
        let preferred = size(px(1220.), px(810.));
        let available = cx.primary_display().map(|d| d.visible_bounds().size).unwrap_or(preferred);
        let fitted = size(preferred.width.min(available.width * 0.94), preferred.height.min(available.height * 0.91));
        let bounds = Bounds::centered(None, fitted, cx);
        let options = WindowOptions {
            window_bounds: Some(WindowBounds::Windowed(bounds)),
            window_min_size: Some(size(px(760.), px(525.))),
            app_id: Some(APP_ID.to_owned()),
            ..Default::default()
        };
        let reporting = test_dir.clone();
        let opening = gpui_kit::open_window(options, cx, move |window, cx| {
            window.set_window_title(APP_NAME);
            let quit = guard.clone();
            let exit_sender = tx.clone();
            window.on_window_should_close(cx, move |_, _| quit.should_close(&exit_sender));
            #[cfg(target_os = "windows")]
            let mut context = wry::WebContext::new(test_dir.clone().or_else(|| state::app_data().ok()).map(|p| p.join("WebView2")));
            let site = LocalSite::start();
            let page = match &site {
                Ok(local) => new_page(window, cx, local, guard, tx, test_dir,
                    #[cfg(target_os = "windows")] &mut context),
                Err(e) => Err(anyhow!("Local files unavailable: {e}")),
            };
            let page = page.map_err(|error| {
                eprintln!("Could not open Little Workshop: {error:#}");
                if let Some(dir) = &reporting { let _ = fs::write(dir.join("startup-error.txt"), format!("{error:#}")); }
                match env::consts::OS {
                    "windows" => "未能打开工具箱。请修复 Microsoft Edge WebView2 运行时并重启应用。",
                    "linux" => "未能打开工具箱。请检查 WebKitGTK 和 X11 或 XWayland。",
                    _ => "未能打开工具箱。请检查本机回环网络和可用空间，然后重启应用。",
                }.to_string()
            });
            cx.new(|_| Desktop { page, _site: site.ok(),
                #[cfg(target_os = "windows")] _context: Some(context),
            })
        });
        let dir = report_dir.clone();
        cx.spawn(async move |cx| {
            let (_window, app) = match opening.await {
                Ok(pair) => pair,
                Err(e) => {
                    if let Some(dir) = &dir { let _ = fs::write(dir.join("startup-error.txt"), format!("{e:#}")); }
                    eprintln!("Could not create window: {e:#}");
                    cx.update(|cx| cx.quit());
                    return;
                }
            };
            let weak = app.downgrade();
            drop(app);
            cx.update(|cx| cx.activate(true));
            while let Ok(signal) = rx.recv().await {
                match signal {
                    Signal::Page(event) => {
                        cx.update(|cx| {
                            if let Some(desktop) = weak.upgrade()
                                && let Ok(page) = &desktop.read(cx).page
                            {
                                let _ = page.read(cx).raw().evaluate_script(&format!(
                                    "window.dispatchEvent(new CustomEvent('workshop',{{detail:'{event}'}}))"
                                ));
                            }
                        });
                    }
                    Signal::Exit => {
                        cx.update(|cx| cx.quit());
                        break;
                    }
                    Signal::TestComplete(output) => {
                        if let Some(dir) = &dir {
                            let _ = fs::write(dir.join("native-report.json"), output);
                            cx.update(|cx| cx.quit());
                            break;
                        }
                    }
                }
            }
        }).detach();
    });
    Ok(())
}

#[test]
fn window_close_waits_for_editor_once() {
    let guard = ExitGuard::default();
    let (tx, rx) = async_channel::unbounded();
    assert!(guard.should_close(&tx));
    guard.editor.set(true);
    assert!(!guard.should_close(&tx));
    assert!(!guard.should_close(&tx));
    assert!(matches!(rx.try_recv(), Ok(Signal::Page("request-exit"))));
    assert!(rx.is_empty());
    // Cancelling the first prompt should let the user try again.
    guard.requested.set(false);
    assert!(!guard.should_close(&tx));
    assert!(matches!(rx.try_recv(), Ok(Signal::Page("request-exit"))));
}
