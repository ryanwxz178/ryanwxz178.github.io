//! Native GPUI application. Each open workspace owns its own editable state.
use gpui_kit::component::{
    h_flex,
    input::{Input, InputEvent, InputState, Textarea, TextareaState},
    scroll::ScrollableElement as _,
    v_flex,
};
use gpui_kit::{prelude::FluentBuilder as _, *};
use little_workshop::{
    catalog::{self, CATALOG, Entry},
    state::{self, Preferences},
    tools::{self, Job, Product},
};
use std::{
    path::{Path, PathBuf},
    sync::Arc,
};
mod avatar;
mod companion;
mod consent;
mod editor;
mod home;
mod play;
mod skin;
mod smoke;
mod sound;
mod update;
use update::UpdateState;
use editor::Editor;
use play::Play;
pub use skin::Art;
use skin::*;

pub fn tr(lang: usize, zh: &'static str, en: &'static str) -> &'static str {
    if lang == 1 { en } else { zh }
}

actions!(
    little_workshop,
    [
        Quit,
        OpenSearch,
        CloseTab,
        ShowHome,
        ShowSettings,
        SaveCopy,
        ToggleSound,
        CheckUpdate,
        Process
    ]
);
pub fn menu(l: usize, cx: &mut App) {
    gpui_kit::component::set_locale(tr(l, "zh-CN", "en"));
    cx.set_menus([
        Menu::new("小件工坊").items([
            MenuItem::action(tr(l, "设置", "Settings"), ShowSettings),
            MenuItem::action(tr(l, "检查更新…", "Check for updates…"), CheckUpdate),
            MenuItem::separator(),
            MenuItem::action(tr(l, "退出小件工坊", "Quit Little Workshop"), Quit),
        ]),
        Menu::new(tr(l, "工作区", "Workspace")).items([
            MenuItem::action(tr(l, "首页", "Home"), ShowHome),
            MenuItem::action(tr(l, "搜索", "Find"), OpenSearch),
            MenuItem::action(tr(l, "关闭标签页", "Close tab"), CloseTab),
            MenuItem::separator(),
            MenuItem::action(tr(l, "运行工具", "Run tool"), Process),
            MenuItem::action(tr(l, "另存为…", "Save a copy…"), SaveCopy),
        ]),
    ]);
}
pub fn initialize(cx: &mut App) {
    consent::init(cx);
    cx.on_action(|_: &Quit, cx| cx.quit());
    cx.bind_keys([
        KeyBinding::new(
            if cfg!(target_os = "macos") {
                "cmd-q"
            } else {
                "ctrl-q"
            },
            Quit,
            None,
        ),
        KeyBinding::new(
            if cfg!(target_os = "macos") {
                "cmd-w"
            } else {
                "ctrl-w"
            },
            CloseTab,
            None,
        ),
        KeyBinding::new(
            if cfg!(target_os = "macos") {
                "cmd-k"
            } else {
                "ctrl-k"
            },
            OpenSearch,
            None,
        ),
        KeyBinding::new(
            if cfg!(target_os = "macos") {
                "cmd-0"
            } else {
                "ctrl-0"
            },
            ShowHome,
            None,
        ),
        KeyBinding::new(
            if cfg!(target_os = "macos") {
                "cmd-,"
            } else {
                "ctrl-,"
            },
            ShowSettings,
            None,
        ),
        KeyBinding::new(
            if cfg!(target_os = "macos") {
                "cmd-s"
            } else {
                "ctrl-s"
            },
            SaveCopy,
            None,
        ),
        KeyBinding::new(
            if cfg!(target_os = "macos") {
                "cmd-enter"
            } else {
                "ctrl-enter"
            },
            Process,
            None,
        ),
    ]);
}
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum View {
    Home,
    Favorites,
    Recent,
    Arcade(u8),
    Group(i32),
    Settings,
}
enum Workspace {
    Tool(Entity<Editor>),
    Arcade(Entity<Play>),
    Photo(Entity<companion::Photo>),
}
impl Workspace {
    fn element(&self) -> AnyElement {
        match self {
            Self::Tool(x) => x.clone().into_any_element(),
            Self::Arcade(x) => x.clone().into_any_element(),
            Self::Photo(x) => x.clone().into_any_element(),
        }
    }
    fn locale(&self, l: usize, cx: &mut App) {
        match self {
            Self::Tool(x) => x.update(cx, |v, cx| v.locale(l, cx)),
            Self::Arcade(x) => x.update(cx, |v, cx| {
                v.lang = l;
                cx.notify()
            }),
            Self::Photo(x) => x.update(cx, |v, cx| {
                v.lang = l;
                cx.notify()
            }),
        }
    }
    fn focus(&self, window: &mut Window, cx: &mut App) {
        if let Self::Arcade(x) = self {
            x.update(cx, |v, cx| v.focus(window, cx));
        }
    }
    fn blur(&self, cx: &mut App) {
        if let Self::Arcade(x) = self {
            x.update(cx, |v, cx| v.pause(cx));
        }
        if let Self::Tool(x) = self {
            x.update(cx, |v, cx| v.pause(cx));
        }
    }
}
struct Tab {
    entry: &'static Entry,
    body: Workspace,
}
pub struct Workshop {
    prefs: Preferences,
    path: Option<PathBuf>,
    focus: FocusHandle,
    search: Entity<InputState>,
    query: String,
    view: View,
    tabs: Vec<Tab>,
    current: Option<usize>,
    notice: String,
    tab_offset: ScrollHandle,
    art: Arc<Image>,
    brand: Arc<Image>,
    update: UpdateState,
}
impl Workshop {
    pub fn new(
        prefs: Preferences,
        path: Option<PathBuf>,
        report: Option<PathBuf>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Self {
        gpui_kit::component::Theme::sync_system_appearance(Some(window), cx);
        accent(cx);
        cx.observe_window_appearance(window, |_, window, cx| {
            gpui_kit::component::Theme::sync_system_appearance(Some(window), cx);
            accent(cx);
            cx.notify();
        })
        .detach();
        let l = prefs.language as usize;
        let search = cx.new(|cx| {
            InputState::new(window, cx).placeholder(tr(
                l,
                "搜索工具或游戏",
                "Search tools or games",
            ))
        });
        Self::watch(&search, window, cx);
        let focus = cx.focus_handle();
        window.focus(&focus, cx);
        let auto_update = report.is_none();
        if let Some(report) = report {
            Self::check(report, window, cx)
        }
        let mut this = Self {
            prefs,
            path,
            focus,
            search,
            query: String::new(),
            view: View::Home,
            tabs: vec![],
            current: None,
            notice: String::new(),
            tab_offset: ScrollHandle::new(),
            art: Arc::new(Image::from_bytes(
                ImageFormat::Svg,
                include_bytes!("../../assets/toolbox.svg").to_vec(),
            )),
            brand: Arc::new(Image::from_bytes(
                ImageFormat::Png,
                include_bytes!("../../packaging/app.png").to_vec(),
            )),
            update: UpdateState::Idle,
        };
        if auto_update {
            this.check_for_update(false, cx);
        }
        this
    }
    fn watch(input: &Entity<InputState>, window: &mut Window, cx: &mut Context<Self>) {
        cx.subscribe_in(
            input,
            window,
            |this, input, event: &InputEvent, window, cx| match event {
                InputEvent::Change => {
                    this.activate(None, window, cx);
                    this.query = input.read(cx).value().to_string();
                    this.notice.clear();
                    cx.notify();
                }
                InputEvent::PressEnter { .. } => {
                    if let Some(e) = catalog::search(&this.query, this.lang()).first() {
                        this.open(e, window, cx)
                    }
                }
                _ => {}
            },
        )
        .detach();
    }
    fn lang(&self) -> usize {
        self.prefs.language as usize
    }
    fn t(&self, a: &'static str, b: &'static str) -> &'static str {
        tr(self.lang(), a, b)
    }
    fn persist(&mut self, cx: &mut Context<Self>) {
        if self
            .path
            .as_ref()
            .is_none_or(|p| self.prefs.save(p).is_err())
        {
            self.notice = self
                .t("无法保存偏好设置", "Could not save preferences")
                .into();
        }
        cx.notify();
    }
    fn favorite(&mut self, id: &str, cx: &mut Context<Self>) {
        if self.starred(id) {
            self.prefs.favorites.retain(|s| s != id);
        } else {
            self.prefs.favorites.insert(0, id.into());
        }
        self.persist(cx);
    }
    fn starred(&self, id: &str) -> bool {
        self.prefs.favorites.iter().any(|s| s == id)
    }
    fn toggle_sound(&mut self, cx: &mut Context<Self>) {
        self.prefs.muted = !self.prefs.muted;
        if self.prefs.muted {
            sound::silence();
        }
        for tab in &self.tabs {
            if let Workspace::Arcade(play) = &tab.body {
                play.update(cx, |v, cx| {
                    v.muted = self.prefs.muted;
                    cx.notify();
                });
            }
        }
        self.persist(cx);
    }
    fn toggle_language(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.prefs.language ^= 1;
        let l = self.lang();
        menu(l, cx);
        window.set_window_title(self.t("小件工坊", "Little Workshop"));
        let input = cx.new(|cx| {
            InputState::new(window, cx)
                .placeholder(tr(l, "搜索工具或游戏", "Search tools or games"))
                .default_value(self.query.clone())
        });
        Self::watch(&input, window, cx);
        self.search = input;
        for tab in &self.tabs {
            tab.body.locale(l, cx)
        }
        self.persist(cx);
    }
    fn activate(&mut self, index: Option<usize>, window: &mut Window, cx: &mut Context<Self>) {
        if self.current != index
            && let Some(old) = self.current
            && let Some(tab) = self.tabs.get(old)
        {
            tab.body.blur(cx)
        }
        self.current = index;
        self.notice.clear();
        if let Some(i) = index {
            window.focus(&self.focus, cx);
            self.tabs[i].body.focus(window, cx);
            self.tab_offset.scroll_to_item(i);
        }
        cx.notify();
    }
    fn go(&mut self, view: View, window: &mut Window, cx: &mut Context<Self>) {
        self.activate(None, window, cx);
        self.view = view;
        self.query.clear();
        self.search.update(cx, |s, cx| s.set_value("", window, cx));
        window.focus(&self.focus, cx);
        cx.notify();
    }
    fn open(&mut self, e: &'static Entry, window: &mut Window, cx: &mut Context<Self>) {
        let id = &e.id;
        let index = if let Some(i) = self.tabs.iter().position(|tab| tab.entry.id == *id) {
            i
        } else {
            if self.tabs.len() >= 12 {
                self.notice = self
                    .t(
                        "最多同时打开 12 项，请先关闭不需要的标签页。",
                        "Up to 12 tabs. Close one to continue.",
                    )
                    .into();
                cx.notify();
                return;
            }
            let lang = self.lang();
            let body = if e.game() {
                Workspace::Arcade(cx.new(|cx| Play::new(e, lang, self.prefs.muted, cx)))
            } else if id == "photocraft" {
                Workspace::Photo(cx.new(|cx| companion::Photo::new(lang, cx)))
            } else {
                Workspace::Tool(cx.new(|cx| Editor::new(e, lang, window, cx)))
            };
            self.tabs.push(Tab { entry: e, body });
            self.tabs.len() - 1
        };
        self.activate(Some(index), window, cx);
        if self.prefs.track_recent {
            self.prefs.recent.retain(|s| s != id);
            self.prefs.recent.insert(0, id.clone());
            self.prefs.recent.truncate(20);
            self.persist(cx);
        }
    }
    fn close(&mut self, i: usize, window: &mut Window, cx: &mut Context<Self>) {
        if i >= self.tabs.len() {
            return;
        }
        let was = self.current;
        if was == Some(i) {
            self.activate(None, window, cx);
            window.focus(&self.focus, cx);
        }
        self.tabs.remove(i);
        if let Some(idx) = was
            && idx > i
        {
            self.current = Some(idx - 1);
        }
        self.notice.clear();
        cx.notify();
    }
    fn current_editor(&self) -> Option<Entity<Editor>> {
        if let Workspace::Tool(v) = &self.tabs.get(self.current?)?.body {
            Some(v.clone())
        } else {
            None
        }
    }
    fn shortcut(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.search.update(cx, |s, cx| {
            s.focus(window, cx);
            s.select_all(window, cx)
        });
        cx.notify();
    }
}
impl Focusable for Workshop {
    fn focus_handle(&self, _: &App) -> FocusHandle {
        self.focus.clone()
    }
}
impl Render for Workshop {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let c = Skin::new(cx);
        let w = f32::from(window.viewport_size().width);
        let side = if self.prefs.compact && self.current.is_some() {
            62.
        } else if w < 1020. {
            182.
        } else {
            207.
        };
        let active = self.current;
        let body = match active {
            Some(n) => self.tabs[n].body.element(),
            None => self.contents(w - side, c, cx),
        };
        h_flex()
            .size_full()
            .track_focus(&self.focus)
            .items_stretch()
            .bg(c.base)
            .text_color(c.ink)
            .text_size(px(14.))
            .on_action(cx.listener(|this, _: &OpenSearch, w, cx| this.shortcut(w, cx)))
            .on_action(cx.listener(|this, _: &ShowHome, w, cx| this.go(View::Home, w, cx)))
            .on_action(cx.listener(|this, _: &ShowSettings, w, cx| this.go(View::Settings, w, cx)))
            .on_action(cx.listener(|this, _: &CloseTab, w, cx| {
                if let Some(i) = this.current {
                    this.close(i, w, cx)
                } else {
                    w.remove_window()
                }
            }))
            .on_action(cx.listener(|v, _: &ToggleSound, _, cx| v.toggle_sound(cx)))
            .on_action(cx.listener(|this, _: &CheckUpdate, _, cx| {
                this.check_for_update(true, cx)
            }))
            .on_action(cx.listener(|this, _: &Process, w, cx| {
                if let Some(e) = this.current_editor() {
                    e.update(cx, |v, cx| v.process(false, w, cx))
                }
            }))
            .on_action(cx.listener(|this, _: &SaveCopy, w, cx| {
                if let Some(e) = this.current_editor() {
                    e.update(cx, |v, cx| v.save(w, cx))
                }
            }))
            .on_key_down(cx.listener(|this, ev: &KeyDownEvent, w, cx| {
                if ev.keystroke.key == "escape" {
                    if let Some(i) = this.current
                        && let Workspace::Arcade(g) = &this.tabs[i].body
                    {
                        g.update(cx, |v, cx| v.pause(cx));
                        return;
                    }
                    this.go(this.view, w, cx)
                }
            }))
            .child(self.sidebar(side, c, cx))
            .child(
                v_flex()
                    .flex_1()
                    .h_full()
                    .min_w_0()
                    .overflow_hidden()
                    .child(self.header(w - side, c, cx))
                    .when(!self.tabs.is_empty(), |d| d.child(self.tabbar(c, cx)))
                    .when_some(self.update_banner(c, cx), |d, banner| d.child(banner))
                    .when(!self.notice.is_empty(), |d| {
                        d.child(
                            typeface(13., c.action)
                                .px_5()
                                .py_2()
                                .bg(c.wash)
                                .child(self.notice.clone()),
                        )
                    })
                    .child(
                        div()
                            .flex_1()
                            .min_h_0()
                            .w_full()
                            .overflow_hidden()
                            .child(body),
                    ),
            )
    }
}
