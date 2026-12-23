use super::*;
use gpui_kit::component::{ActiveTheme, Theme};
use std::borrow::Cow;

pub struct Art;
impl AssetSource for Art {
    fn load(&self, path: &str) -> Result<Option<Cow<'static, [u8]>>> {
        if let Some(name) = path.strip_prefix("workshop/")
            && let Some(mark) = CATALOG.icons.get(name)
        {
            return Ok(Some(Cow::Owned(format!(r#"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round">{mark}</svg>"#).into_bytes())));
        }
        gpui_kit::assets::Assets.load(path)
    }
    fn list(&self, path: &str) -> Result<Vec<SharedString>> {
        gpui_kit::assets::Assets.list(path)
    }
}

#[derive(Clone, Copy)]
pub struct Skin {
    pub dark: bool,
    pub base: Hsla,
    pub rail: Hsla,
    pub hover: Hsla,
    pub ink: Hsla,
    pub sub: Hsla,
    pub weak: Hsla,
    pub line: Hsla,
    pub action: Hsla,
    pub brand: Hsla,
    pub wash: Hsla,
    pub good: Hsla,
    pub error: Hsla,
}
pub fn hex(c: u32) -> Hsla {
    rgb(c).into()
}
impl Skin {
    pub fn new(cx: &App) -> Self {
        let dark = cx.theme().is_dark();
        let c = |day, night| hex(if dark { night } else { day });
        Self {
            dark,
            base: c(0xffffff, 0x1b1c20),
            rail: c(0xf8f8f7, 0x17181b),
            hover: c(0xf1f1ef, 0x292a30),
            ink: c(0x202124, 0xf1f0ed),
            sub: c(0x62656b, 0xb6bac3),
            weak: c(0x86898e, 0x9498a2),
            line: c(0xe7e7e5, 0x34363c),
            action: c(0xb94a19, 0xff9e70),
            brand: c(0xe8551b, 0xe8652a),
            wash: c(0xffeee4, 0x422a21),
            good: c(0x16805b, 0x60ce99),
            error: c(0xbc2f25, 0xff8282),
        }
    }
    pub fn tint(self, group: i32) -> (Hsla, Hsla) {
        let (day, night, bg) = match group {
            0 => (0xc9553b, 0xfb8e77, 0xffeee9),
            1 | 9 => (0x276f63, 0x74ceb3, 0xe6f5f0),
            2 | 4 | 6 => (0x346eaa, 0x7ab5f1, 0xeaf2fc),
            14 | 3 | 12 => (0x7951b0, 0xb99aea, 0xf2ecfb),
            7 | 13 => (0x53733b, 0xa4cf87, 0xedf4e7),
            _ => (0xbd651c, 0xffb470, 0xfff3df),
        };
        if self.dark {
            (hex(night), hex(night).opacity(0.13))
        } else {
            (hex(day), hex(bg))
        }
    }
}
pub fn accent(cx: &mut App) {
    let c = Skin::new(cx);
    let theme = Theme::global_mut(cx);
    theme.colors.primary = c.brand;
    theme.colors.ring = c.brand;
    theme.colors.background = c.base;
    theme.colors.border = c.line;
    theme.colors.foreground = c.ink;
    theme.colors.accent = c.wash;
    theme.radius = px(7.);
    theme.radius_lg = px(10.);
}
pub fn icon(name: &str, n: f32, col: Hsla) -> impl IntoElement + use<> {
    let path = if CATALOG.icons.contains_key(name) {
        format!("workshop/{name}")
    } else {
        format!("icons/{name}.svg")
    };
    svg().path(path).size(px(n)).flex_shrink_0().text_color(col)
}
pub fn typeface(n: f32, color: Hsla) -> Div {
    div()
        .text_size(px(n))
        .line_height(px((n * 1.45).round()))
        .text_color(color)
}
pub fn medium(n: f32, color: Hsla) -> Div {
    typeface(n, color).font_weight(FontWeight::SEMIBOLD)
}
pub fn cat_icon(entry: &Entry, n: f32, c: Skin) -> Div {
    let (fg, bg) = c.tint(if entry.game() { 12 } else { entry.group });
    h_flex()
        .flex_shrink_0()
        .size(px(n))
        .items_center()
        .justify_center()
        .rounded(px(n * 0.265))
        .bg(bg)
        .child(icon(
            if entry.game() {
                "controller"
            } else {
                &entry.icon
            },
            n * 0.56,
            fg,
        ))
}
pub fn chip(
    id: impl Into<ElementId>,
    label: impl Into<SharedString>,
    on: bool,
    c: Skin,
) -> Stateful<Div> {
    let label: SharedString = label.into();
    h_flex()
        .id(id)
        .flex_shrink_0()
        .h(px(30.))
        .px(px(11.))
        .gap(px(6.))
        .items_center()
        .justify_center()
        .border_1()
        .border_color(if on { c.brand.opacity(0.68) } else { c.line })
        .bg(if on { c.wash } else { c.base })
        .rounded(px(7.))
        .cursor_pointer()
        .hover(move |s| s.border_color(c.brand))
        .child(
            typeface(13., if on { c.action } else { c.ink })
                .whitespace_nowrap()
                .child(label),
        )
}
pub fn action(id: impl Into<ElementId>, label: impl Into<SharedString>, c: Skin) -> Stateful<Div> {
    let label: SharedString = label.into();
    h_flex()
        .id(id)
        .h(px(36.))
        .px(px(15.))
        .gap(px(7.))
        .items_center()
        .justify_center()
        .rounded(px(8.))
        .bg(c.brand)
        .cursor_pointer()
        .hover(|s| s.bg(hex(0xd4440c)))
        .active(|s| s.bg(hex(0xb54214)))
        .child(medium(14., hex(0xffffff)).whitespace_nowrap().child(label))
}
pub fn small_icon(id: impl Into<ElementId>, name: &str, c: Skin) -> Stateful<Div> {
    h_flex()
        .id(id)
        .size(px(30.))
        .items_center()
        .justify_center()
        .rounded(px(7.))
        .flex_shrink_0()
        .cursor_pointer()
        .hover(move |s| s.bg(c.hover))
        .child(icon(name, 17., c.sub))
}
pub fn picture(bytes: &[u8]) -> Option<Arc<Image>> {
    let kind = match ::image::guess_format(bytes).ok()? {
        ::image::ImageFormat::Png => ImageFormat::Png,
        ::image::ImageFormat::Jpeg => ImageFormat::Jpeg,
        ::image::ImageFormat::WebP => ImageFormat::Webp,
        ::image::ImageFormat::Gif => ImageFormat::Gif,
        ::image::ImageFormat::Bmp => ImageFormat::Bmp,
        ::image::ImageFormat::Ico => ImageFormat::Ico,
        ::image::ImageFormat::Tiff => ImageFormat::Tiff,
        _ => return None,
    };
    Some(Arc::new(Image::from_bytes(kind, bytes.to_owned())))
}
pub fn weight(n: usize) -> String {
    if n < 1024 {
        format!("{n} B")
    } else if n < 1024 * 1024 {
        format!("{:.1} KB", n as f64 / 1024.)
    } else {
        format!("{:.1} MB", n as f64 / 1048576.)
    }
}

/// Static files use GPUI's asset cache. Games and 3D previews supply BGRA frames directly.
pub fn render_image(mut rgba: ::image::RgbaImage) -> Arc<RenderImage> {
    for p in rgba.pixels_mut() {
        p.0.swap(0, 2);
    }
    Arc::new(RenderImage::new(vec![::image::Frame::new(rgba)]))
}
