use super::*;

/// The tilted sticker next to the home headline, matching the public site's `Free` badge.
/// GPUI has no general element rotation, so the plate, tail and label are drawn as one SVG.
struct HeroBadge {
    plate: String,
    text: String,
    width: f32,
    height: f32,
    dx: f32,
    dy: f32,
}

fn hero_badge(
    label: &str,
    text: f32,
    brand: Hsla,
    cx: &Context<Workshop>,
) -> HeroBadge {
    let font_size = (text * 0.30).max(12.0);
    let font = SvgTextFont {
        family: "Helvetica Neue, Arial, PingFang SC, Microsoft YaHei, Noto Sans CJK SC, sans-serif",
        size: font_size,
        weight: "700",
        style: "normal",
    };
    let measured = cx
        .svg_renderer()
        .measure_text_width(label, &font)
        .unwrap_or(font_size * label.chars().count() as f32 * 0.75);
    let width = measured + text * 0.52;
    let height = (font_size * 1.45).round() + text * 0.16;
    let turn = 9f32.to_radians();
    let (sin, cos) = turn.sin_cos();
    let rotated_width = width * cos + height * sin + 2.0;
    let rotated_height = width * sin + height * cos + 2.0;
    let (center_x, center_y) = (rotated_width / 2.0, rotated_height / 2.0);
    let (x, y) = (center_x - width / 2.0, center_y - height / 2.0);
    let (dx, dy) = (
        (rotated_width - width) / 2.0,
        (rotated_height - height) / 2.0,
    );
    let c = brand.to_rgb();
    let fill = format!(
        "#{:02x}{:02x}{:02x}",
        (c.r * 255.0).round() as u8,
        (c.g * 255.0).round() as u8,
        (c.b * 255.0).round() as u8,
    );
    let tail_width = font_size * 0.55;
    let tail_height = font_size * 0.32;
    let tail_left = x + width * 0.18;
    let tail_top = y + height * 0.96;
    let plate = format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" width="{rw:.2}" height="{rh:.2}" viewBox="0 0 {rw:.2} {rh:.2}"><g transform="rotate(-9 {cx:.2} {cy:.2})"><path d="M{tx:.2} {ty:.2}H{tx2:.2}L{tx:.2} {ty2:.2}Z" fill="{fill}"/><rect x="{x:.2}" y="{y:.2}" width="{w:.2}" height="{h:.2}" rx="{r:.2}" fill="{fill}"/></g></svg>"##,
        rw = rotated_width,
        rh = rotated_height,
        cx = center_x,
        cy = center_y,
        tx = tail_left + tail_width * 0.18,
        ty = tail_top,
        tx2 = tail_left + tail_width,
        ty2 = tail_top + tail_height,
        x = x,
        y = y,
        w = width,
        h = height,
        r = text * 0.17,
    );
    let text = format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" width="{rw:.2}" height="{rh:.2}" viewBox="0 0 {rw:.2} {rh:.2}"><g transform="rotate(-9 {cx:.2} {cy:.2})"><text x="{cx:.2}" y="{cy:.2}" text-anchor="middle" dominant-baseline="central" font-family="{family}" font-size="{font_size:.2}" font-weight="700" fill="#ffffff">{label}</text></g></svg>"##,
        rw = rotated_width,
        rh = rotated_height,
        cx = center_x,
        cy = center_y,
        family = font.family,
        font_size = font_size,
        label = label,
    );
    HeroBadge {
        plate,
        text,
        width: rotated_width,
        height: rotated_height,
        dx,
        dy,
    }
}

/// Extra tilt for the sticker's once-per-cycle gust. The 7 second loop is calm for
/// 70% of the time and makes one damped swing back and forth when the wind arrives.
fn badge_sway(delta: f32) -> f32 {
    const GUST: f32 = 0.30;
    if delta >= GUST {
        return 0.0;
    }
    let u = delta / GUST;
    3.8 * (std::f32::consts::TAU * 1.8 * u).sin() * (1.0 - u).powf(1.3)
}

fn hero_badge_layer(
    data: &str,
    tint: Hsla,
    id: (&'static str, usize),
    width: f32,
    height: f32,
    top: f32,
    right: f32,
) -> impl IntoElement {
    svg()
        .data(data.as_bytes())
        .text_color(tint)
        .absolute()
        .top(px(top))
        .right(px(right))
        .w(px(width))
        .h(px(height))
        .with_animation(
            id,
            Animation::new(std::time::Duration::from_secs(7)).repeat_synced(),
            |badge, delta| {
                badge.with_transformation(Transformation::rotate(radians(
                    badge_sway(delta).to_radians(),
                )))
            },
        )
}

impl Workshop {
    fn nav(
        &self,
        view: View,
        name: &str,
        glyph: &str,
        n: Option<usize>,
        mini: bool,
        c: Skin,
        cx: &Context<Self>,
    ) -> Stateful<Div> {
        let on = self.current.is_none() && self.query.trim().is_empty() && self.view == view;
        let col = if on { c.action } else { c.sub };
        let text = if on { c.action } else { c.ink };
        h_flex()
            .id(format!("nav-{view:?}"))
            .h(px(34.))
            .flex_shrink_0()
            .px(px(10.))
            .rounded(px(7.))
            .cursor_pointer()
            .gap(px(10.))
            .items_center()
            .when(mini, |d| d.justify_center())
            .when(on, |d| d.bg(c.wash))
            .when(!on, |d| d.hover(move |s| s.bg(c.hover)))
            .child(icon(glyph, 17., col))
            .when(!mini, |d| {
                d.child(
                    typeface(if self.lang() == 0 { 14. } else { 13. }, text)
                        .flex_1()
                        .min_w_0()
                        .truncate()
                        .when(on, |d| d.font_weight(FontWeight::SEMIBOLD))
                        .child(name.to_owned()),
                )
                .when_some(n, |d, num| {
                    d.child(
                        typeface(11.5, if on { c.action } else { c.weak }).child(num.to_string()),
                    )
                })
            })
            .on_click(cx.listener(move |this, _, w, cx| this.go(view, w, cx)))
    }
    pub(super) fn sidebar(&self, width: f32, c: Skin, cx: &Context<Self>) -> Div {
        let l = self.lang();
        let mini = width < 100.;
        let n = |group| {
            CATALOG
                .entries
                .iter()
                .filter(|e| e.group == group && !e.game() && e.available(l))
                .count()
        };
        let count = |ids: &Vec<String>| {
            ids.iter()
                .filter(|id| catalog::find(id).is_some_and(|e| e.available(l)))
                .count()
        };
        let rail = v_flex()
            .px(px(10.))
            .flex_1()
            .min_h_0()
            .py_2()
            .gap(px(2.))
            .child(self.nav(
                View::Home,
                self.t("工具首页", "Home"),
                "layout-dashboard",
                None,
                mini,
                c,
                cx,
            ))
            .child(self.nav(
                View::Favorites,
                self.t("我的收藏", "Favourites"),
                "star",
                Some(count(&self.prefs.favorites)),
                mini,
                c,
                cx,
            ))
            .when(self.prefs.track_recent, |d| {
                d.child(self.nav(
                    View::Recent,
                    self.t("最近使用", "Recent"),
                    "clock",
                    Some(count(&self.prefs.recent)),
                    mini,
                    c,
                    cx,
                ))
            })
            .child(
                self.nav(
                    View::Arcade(0),
                    self.t("游戏厅", "Arcade"),
                    "controller",
                    Some(
                        CATALOG
                            .entries
                            .iter()
                            .filter(|e| e.game() && e.available(l))
                            .count(),
                    ),
                    mini,
                    c,
                    cx,
                ),
            )
            .child(div().h(px(1.)).mx_2().my_2().flex_shrink_0().bg(c.line))
            .when(!mini, |d| {
                d.child(
                    typeface(12., c.weak)
                        .px(px(11.))
                        .pt(px(4.))
                        .pb(px(5.))
                        .flex_shrink_0()
                        .child(self.t("工具分类", "Collections")),
                )
            })
            .children(CATALOG.groups.iter().filter(|g| n(g.id) > 0).map(|g| {
                self.nav(
                    View::Group(g.id),
                    &g.label[l],
                    &g.icon,
                    Some(n(g.id)),
                    mini,
                    c,
                    cx,
                )
            }));
        v_flex()
            .w(px(width))
            .h_full()
            .flex_shrink_0()
            .bg(c.rail)
            .border_r_1()
            .border_color(c.line)
            .child(
                h_flex()
                    .id("brand")
                    .h(px(65.))
                    .items_center()
                    .gap(px(10.))
                    .px(px(if mini { 14. } else { 18. }))
                    .cursor_pointer()
                    .flex_shrink_0()
                    .child(img(self.brand.clone()).size(px(34.)).rounded(px(8.)))
                    .when(!mini, |d| {
                        d.child(
                            medium(
                                if l == 0 {
                                    19.
                                } else if width < 200. {
                                    14.
                                } else {
                                    16.
                                },
                                c.ink,
                            )
                            .whitespace_nowrap()
                            .child(self.t("小件工坊", "Little Workshop")),
                        )
                    })
                    .on_click(cx.listener(|this, _, w, cx| this.go(View::Home, w, cx))),
            )
            .child(rail.overflow_y_scrollbar().id("nav-scroll"))
            .child(
                v_flex()
                    .border_t_1()
                    .border_color(c.line)
                    .p(px(10.))
                    .flex_shrink_0()
                    .child(self.nav(
                        View::Settings,
                        self.t("设置与关于", "Settings & about"),
                        "settings",
                        None,
                        mini,
                        c,
                        cx,
                    )),
            )
    }
    pub(super) fn header(&self, width: f32, c: Skin, cx: &Context<Self>) -> Div {
        let l = self.lang();
        let hint = if cfg!(target_os = "macos") {
            "⌘ K"
        } else {
            "Ctrl K"
        };
        let search = Input::new(&self.search)
            .cleanable(true)
            .h(px(36.))
            .prefix(icon("search", 16., c.sub))
            .when(self.query.is_empty(), |i| {
                i.suffix(
                    typeface(11., c.weak)
                        .px_1()
                        .border_1()
                        .border_color(c.line)
                        .rounded(px(4.))
                        .child(hint),
                )
            });
        h_flex()
            .h(px(62.))
            .px(px(22.))
            .flex_shrink_0()
            .gap(px(12.))
            .items_center()
            .border_b_1()
            .border_color(c.line)
            .when(self.current.is_some(), |d| {
                d.child(
                    small_icon(
                        "collapse",
                        if self.prefs.compact {
                            "panel-left-open"
                        } else {
                            "panel-left-close"
                        },
                        c,
                    )
                    .on_click(cx.listener(|this, _, _, cx| {
                        this.prefs.compact = !this.prefs.compact;
                        this.persist(cx)
                    })),
                )
            })
            .child(div().w(px((width * 0.48).clamp(240., 485.))).child(search))
            .child(div().flex_1())
            .when_some(self.current, |d, i| {
                let e = self.tabs[i].entry;
                let on = self.starred(&e.id);
                d.child(
                    h_flex()
                        .id("mark")
                        .cursor_pointer()
                        .gap_1()
                        .px_2()
                        .py_1()
                        .rounded_md()
                        .hover(move |s| s.bg(c.hover))
                        .child(icon(
                            if on { "star-fill" } else { "star" },
                            16.,
                            if on { c.brand } else { c.sub },
                        ))
                        .when(width > 715., |d| {
                            d.child(typeface(13., c.sub).child(if on {
                                tr(l, "已收藏", "Saved")
                            } else {
                                tr(l, "收藏", "Favourite")
                            }))
                        })
                        .on_click(cx.listener(move |this, _, _, cx| this.favorite(&e.id, cx))),
                )
            })
            .when(self.current.is_none() && self.view != View::Settings, |d| {
                d.child(
                    h_flex().gap(px(3.)).children(
                        [("grid", "tiles"), ("list", "list")]
                            .into_iter()
                            .map(|(mode, glyph)| {
                                let on = self.prefs.view == mode;
                                h_flex()
                                    .id(mode)
                                    .size(px(31.))
                                    .justify_center()
                                    .items_center()
                                    .cursor_pointer()
                                    .rounded(px(7.))
                                    .when(on, |d| d.bg(c.hover))
                                    .hover(move |s| s.bg(c.hover))
                                    .child(icon(glyph, 17., if on { c.ink } else { c.weak }))
                                    .on_click(cx.listener(move |this, _, _, cx| {
                                        this.prefs.view = mode.to_string();
                                        this.persist(cx)
                                    }))
                            }),
                    ),
                )
                .child(div().w(px(1.)).h(px(18.)).bg(c.line))
            })
            .child(
                h_flex()
                    .id("language")
                    .h(px(32.))
                    .px(px(8.))
                    .gap(px(7.))
                    .items_center()
                    .cursor_pointer()
                    .rounded_md()
                    .hover(move |s| s.bg(c.hover))
                    .child(icon("globe", 16., c.sub))
                    .child(typeface(13., c.sub).child(self.t("English", "中文")))
                    .on_click(cx.listener(|this, _, w, cx| this.toggle_language(w, cx))),
            )
    }
    pub(super) fn tabbar(&self, c: Skin, cx: &Context<Self>) -> Div {
        let l = self.lang();
        let active = self.current;
        h_flex()
            .h(px(41.))
            .flex_shrink_0()
            .w_full()
            .border_b_1()
            .border_color(c.line)
            .px(px(10.))
            .gap_1()
            .child(
                small_icon("tab-home", "arrow-left", c).on_click(cx.listener(|this, _, w, cx| {
                    if this.current.is_some() {
                        this.activate(None, w, cx);
                        w.focus(&this.focus, cx)
                    } else {
                        this.go(View::Home, w, cx)
                    }
                })),
            )
            .child(
                h_flex()
                    .id("tabs")
                    .h_full()
                    .min_w_0()
                    .flex_1()
                    .track_scroll(&self.tab_offset)
                    .overflow_x_scroll()
                    .gap(px(5.))
                    .children(self.tabs.iter().enumerate().map(|(i, tab)| {
                        let entry = tab.entry;
                        let on = Some(i) == active;
                        let color = if on { c.action } else { c.sub };
                        h_flex()
                            .id(format!("tab-{}", entry.id))
                            .flex_shrink_0()
                            .items_center()
                            .gap(px(8.))
                            .px(px(9.))
                            .h(px(30.))
                            .rounded(px(7.))
                            .when(on, |d| d.bg(c.wash))
                            .when(!on, |d| d.hover(move |s| s.bg(c.hover)))
                            .cursor_pointer()
                            .child(icon(
                                if entry.game() {
                                    "controller"
                                } else {
                                    &entry.icon
                                },
                                15.,
                                color,
                            ))
                            .child(
                                typeface(13., color)
                                    .max_w(px(150.))
                                    .truncate()
                                    .child(entry.name(l).to_string()),
                            )
                            .child(
                                h_flex()
                                    .id(("tab-close", i))
                                    .rounded_sm()
                                    .size(px(17.))
                                    .items_center()
                                    .justify_center()
                                    .hover(move |s| s.bg(c.weak.opacity(0.2)))
                                    .child(icon("close", 13., color))
                                    .on_click(cx.listener(move |this, _, w, cx| {
                                        cx.stop_propagation();
                                        this.close(i, w, cx)
                                    })),
                            )
                            .on_click(
                                cx.listener(move |this, _, w, cx| this.activate(Some(i), w, cx)),
                            )
                    })),
            )
    }
    fn tile(
        &self,
        e: &'static Entry,
        tag: &str,
        list: bool,
        card_width: f32,
        c: Skin,
        cx: &Context<Self>,
    ) -> Stateful<Div> {
        let on = self.starred(&e.id);
        let l = self.lang();
        let star = h_flex()
            .id(format!("{tag}-star-{}", e.id))
            .flex_shrink_0()
            .size(px(25.))
            .items_center()
            .justify_center()
            .rounded_md()
            .hover(move |s| s.bg(c.wash))
            .cursor_pointer()
            .child(icon(
                if on { "star-fill" } else { "star" },
                15.,
                if on { c.brand } else { c.weak.opacity(0.68) },
            ))
            .on_click(cx.listener(move |this, _, _, cx| {
                cx.stop_propagation();
                this.favorite(&e.id, cx)
            }));
        if !list && e.game() && matches!(self.view, View::Arcade(_)) && self.query.trim().is_empty()
        {
            use std::collections::HashMap;
            use std::sync::LazyLock;
            static COVERS: LazyLock<HashMap<(&'static str, usize), Arc<Image>>> =
                LazyLock::new(|| {
                    let mut covers = HashMap::new();
                    for entry in CATALOG.entries.iter().filter(|a| a.game()) {
                        for lang in 0..2 {
                            if let Some(image) =
                                little_workshop::arcade::cover(&entry.id, lang == 1)
                                    .and_then(picture)
                            {
                                covers.insert((entry.id.as_str(), lang), image);
                            }
                        }
                    }
                    covers
                });
            if let Some(cover) = COVERS.get(&(e.id.as_str(), l)) {
                return v_flex()
                    .id(format!("{tag}-{}", e.id))
                    .min_w_0()
                    .flex_1()
                    .bg(c.base)
                    .border_1()
                    .border_color(c.line)
                    .rounded(px(12.))
                    .overflow_hidden()
                    .hover(move |s| {
                        s.border_color(c.brand.opacity(0.72))
                            .bg(c.wash.opacity(0.36))
                    })
                    .cursor_pointer()
                    .on_click(cx.listener(move |v, _, w, cx| v.open(e, w, cx)))
                    .child(
                        img(cover.clone())
                            .w_full()
                            .h(px((card_width - 2.) * 9. / 16.))
                            .flex_shrink_0()
                            .object_fit(ObjectFit::Cover),
                    )
                    .child(
                        v_flex()
                            .h(px(if l == 1 { 111. } else { 94. }))
                            .flex_shrink_0()
                            .px(px(13.))
                            .pt(px(9.))
                            .gap(px(4.))
                            .child(
                                h_flex()
                                    .items_center()
                                    .gap(px(6.))
                                    .child(
                                        medium(15., c.ink)
                                            .min_w_0()
                                            .flex_1()
                                            .truncate()
                                            .child(e.name(l).to_owned()),
                                    )
                                    .child(medium(11., c.weak).child(format!("{}D", e.dimension)))
                                    .child(star),
                            )
                            .child(
                                typeface(12.5, c.sub)
                                    .line_height(px(18.))
                                    .line_clamp(if l == 1 { 3 } else { 2 })
                                    .child(e.summary[l].clone()),
                            ),
                    );
            }
        }
        let mut cell = h_flex()
            .id(format!("{tag}-{}", e.id))
            .gap(px(12.))
            .min_w_0()
            .flex_1()
            .items_center()
            .bg(c.base)
            .when(list, |d| {
                d.h(px(54.))
                    .px(px(10.))
                    .border_b_1()
                    .border_color(c.line)
                    .hover(move |s| s.bg(c.rail))
            })
            .when(!list, |d| {
                d.h(px(98.))
                    .px(px(15.))
                    .border_1()
                    .border_color(c.line)
                    .rounded(px(12.))
                    .hover(move |s| {
                        s.border_color(c.brand.opacity(0.64))
                            .bg(c.wash.opacity(0.30))
                    })
            })
            .cursor_pointer()
            .on_click(cx.listener(move |this, _, w, cx| this.open(e, w, cx)))
            .child(cat_icon(e, if list { 32. } else { 41. }, c));
        if list {
            cell = cell
                .child(
                    medium(14., c.ink)
                        .w(px(if l == 0 { 180. } else { 205. }))
                        .truncate()
                        .child(e.name(l).to_string()),
                )
                .child(
                    typeface(13., c.sub)
                        .flex_1()
                        .min_w_0()
                        .truncate()
                        .child(e.summary[l].clone()),
                )
                .child(star);
        } else {
            cell = cell.child(
                v_flex()
                    .min_w_0()
                    .flex_1()
                    .gap(px(3.))
                    .child(
                        h_flex()
                            .gap(px(2.))
                            .child(
                                medium(15., c.ink)
                                    .flex_1()
                                    .min_w_0()
                                    .truncate()
                                    .child(e.name(l).to_string()),
                            )
                            .child(star),
                    )
                    .child(
                        typeface(12.5, c.sub)
                            .line_height(px(18.))
                            .line_clamp(2)
                            .child(e.summary[l].clone()),
                    ),
            );
        }
        cell
    }
    fn grid(
        &self,
        entries: &[&'static Entry],
        tag: &str,
        width: f32,
        c: Skin,
        cx: &Context<Self>,
    ) -> Div {
        let list = self.prefs.view == "list";
        let cols = if list {
            1
        } else if width < 810. {
            2
        } else if width < 1340. {
            3
        } else {
            4
        };
        let mut block = v_flex()
            .gap(px(if list { 0. } else { 12. }))
            .flex_shrink_0()
            .w_full();
        for row in entries.chunks(cols) {
            let mut line = h_flex().gap(px(12.)).w_full().flex_shrink_0();
            for e in row {
                line = line.child(self.tile(
                    e,
                    tag,
                    list,
                    (width - 12. * (cols - 1) as f32) / cols as f32,
                    c,
                    cx,
                ))
            }
            for _ in row.len()..cols {
                line = line.child(div().flex_1())
            }
            block = block.child(line);
        }
        block
    }

    fn lead(&self, w: f32, c: Skin, cx: &Context<Self>) -> Div {
        let small = w < 800.;
        let l = self.lang();
        let text: f32 = if l == 1 {
            if small { 25. } else { 31. }
        } else if small {
            29.
        } else {
            36.
        };
        // Match the public site's hand-drawn headline underline and Free badge.
        let underline = if c.dark {
            r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 16" preserveAspectRatio="none"><path fill="#ba5125" d="M3 9Q91-6 211 6q12 2 4 6Q99 5 6 15Q-3 15 3 9Z"/></svg>"##
        } else {
            r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 16" preserveAspectRatio="none"><path fill="#ffb375" d="M3 9Q91-6 211 6q12 2 4 6Q99 5 6 15Q-3 15 3 9Z"/></svg>"##
        };
        let underline = Arc::new(Image::from_bytes(ImageFormat::Svg, underline.as_bytes().to_vec()));
        let badge = hero_badge(self.t("免费", "Free"), text, c.brand, cx);
        let badge_top = -text * 0.40 - badge.dy;
        let badge_right = -text * 0.58 - badge.dx;
        h_flex().w_full().flex_shrink_0().gap_4().items_center().justify_between().pb_2()
            .child(v_flex().flex_1().min_w_0().gap_2()
                .child(h_flex().items_center()
                    .child(medium(text,c.ink).child(self.t("手头小事，","Small tasks, ")))
                    .child(
                        div().relative().flex_shrink_0()
                            .child(img(underline).absolute().left(px(-text * 0.02)).bottom(px(text * 0.06))
                                .w_full().h(px(text * 0.25)).object_fit(ObjectFit::Fill))
                            .child(medium(text,c.action).child(self.t("轻松搞定。","sorted.")))
                            .child(hero_badge_layer(
                                &badge.plate, c.brand, ("hero-badge-plate", l),
                                badge.width, badge.height, badge_top, badge_right,
                            ))
                            .child(hero_badge_layer(
                                &badge.text, hex(0xffffff), ("hero-badge-text", l),
                                badge.width, badge.height, badge_top, badge_right,
                            ))
                    ))
                .child(typeface(if small{13.}else{14.},c.sub).line_height(px(22.)).max_w(px(485.)).child(
                    self.t("整理文档、图片或代码。处理结果另存，原文件不变。","Work with files, images and text on your computer. Your originals stay untouched."))))
            .child(img(self.art.clone()).w(px(if small{188.}else{264.})).h(px(if small{112.}else{156.}))
                .object_fit(ObjectFit::Contain).when(c.dark,|i|i.bg(hex(0xfbf5ea)).rounded(px(13.))))
    }
    fn heading(&self, title: impl Into<SharedString>, count: usize, c: Skin) -> Div {
        let title: SharedString = title.into();
        h_flex()
            .h(px(30.))
            .flex_shrink_0()
            .gap(px(9.))
            .items_center()
            .child(medium(18., c.ink).child(title))
            .when(count > 0, |d| {
                d.child(typeface(13., c.weak).child(count.to_string()))
            })
    }
    fn results(&self) -> Vec<&'static Entry> {
        let l = self.lang();
        if !self.query.trim().is_empty() {
            return catalog::search(&self.query, l);
        }
        let picked = |ids: &[String]| {
            ids.iter()
                .filter_map(|id| catalog::find(id))
                .filter(|e| e.available(l))
                .collect::<Vec<_>>()
        };
        match self.view {
            View::Favorites => picked(&self.prefs.favorites),
            View::Recent => picked(&self.prefs.recent),
            View::Arcade(dim) => CATALOG
                .entries
                .iter()
                .filter(|e| e.available(l) && e.game() && (dim == 0 || e.dimension == dim))
                .collect(),
            View::Group(g) => CATALOG
                .entries
                .iter()
                .filter(|e| e.available(l) && !e.game() && e.group == g)
                .collect(),
            _ => picked(&CATALOG.picks),
        }
    }
    fn settings(&self, c: Skin, cx: &Context<Self>) -> Div {
        let p = &self.prefs;
        let line = |title: &'static str, detail: &'static str| {
            h_flex()
                .items_center()
                .gap_4()
                .py_4()
                .border_b_1()
                .border_color(c.line)
                .child(
                    v_flex()
                        .flex_1()
                        .gap_1()
                        .child(medium(15., c.ink).child(title))
                        .child(typeface(13., c.sub).child(detail)),
                )
        };
        let toggle = |id: &'static str, on| {
            chip(
                id,
                if on {
                    self.t("已开启", "On")
                } else {
                    self.t("已关闭", "Off")
                },
                on,
                c,
            )
        };
        let mut page=v_flex().max_w(px(760.)).w_full().flex_shrink_0()
            .child(self.heading(self.t("设置与关于","Settings & about"),0,c))
            .child(line(self.t("语言","Language"),self.t("切换中英文界面","Switch the interface language"))
                .child(chip("settings-lang",self.t("English","简体中文"),false,c).on_click(cx.listener(|this,_,w,cx|this.toggle_language(w,cx)))))
            .child(line(self.t("最近使用","Recent items"),self.t("只在本机记住最近打开的 20 项。关闭时清空记录。","Keep the last 20 item names on this device. Turning this off clears them."))
                .child(chip("clear-history",self.t("清空记录","Clear history"),false,c).on_click(cx.listener(|this,_,_,cx|{this.prefs.recent.clear();this.persist(cx)})))
                .child(toggle("history",p.track_recent).on_click(cx.listener(|this,_,_,cx|{
                    this.prefs.track_recent=!this.prefs.track_recent;if !this.prefs.track_recent{this.prefs.recent.clear()}this.persist(cx)
                }))))
            .child(line(self.t("游戏音效","Game audio"),self.t("仅在游戏中播放合成音效，可按 M 静音。","Synthesized in-game sound effects. Press M to mute."))
                .child(toggle("game-sound",!p.muted).on_click(cx.listener(|v,_,_,cx|v.toggle_sound(cx)))))
            .child(line(self.t("精简侧栏","Compact sidebar"),self.t("使用工具或玩游戏时只显示分类图标。","Show only the category icons in a workspace."))
                .child(toggle("compact",p.compact).on_click(cx.listener(|this,_,_,cx|{this.prefs.compact=!this.prefs.compact;this.persist(cx)}))))
            .child(h_flex().items_center().gap_4().py_4().border_b_1().border_color(c.line)
                .child(v_flex().flex_1().gap_1()
                    .child(medium(15.,c.ink).child(self.t("软件更新","Software update")))
                    .child(typeface(13.,c.sub).child(self.update_detail())))
                .when(matches!(self.update,UpdateState::Available(_)),|d| d.child(
                    chip("settings-update-download",self.t("下载新版本","Download update"),true,c)
                        .on_click(cx.listener(|this,_,_,cx| this.download_available_update(cx)))))
                .child(chip("check-update",if matches!(self.update,UpdateState::Checking){self.t("检查中…","Checking…")}else{self.t("检查更新","Check for updates")},false,c)
                    .on_click(cx.listener(|this,_,_,cx| this.check_for_update(true,cx)))))
            .child(line(self.t("快捷键","Shortcuts"),if cfg!(target_os="macos"){
                self.t("⌘ K 搜索      ⌘ ↩ 运行      ⌘ S 另存      ⌘ W 关闭标签页","⌘ K Search      ⌘ ↩ Run      ⌘ S Save      ⌘ W Close tab")
            }else{self.t("Ctrl K 搜索     Ctrl Enter 运行     Ctrl S 另存     Ctrl W 关闭标签页","Ctrl K Search     Ctrl Enter Run     Ctrl S Save     Ctrl W Close tab")}))
            .child(line(self.t("数据与网络","Data & network"),self.t(
                "偏好设置和使用记录保存在本机。在线试衣和读取 GitHub 仓库会先请你确认。小件工坊启动时会读取公开更新清单，不上传个人数据。PhotoCraft 默认向 GitHub 检查更新，可在编辑器的常规设置中关闭。",
                "Preferences and recents stay on this device. Online fittings and repository lookups ask first. Little Workshop checks a public update manifest at launch without sending personal data. PhotoCraft checks GitHub for updates by default; turn this off in its General preferences.")))
            .child(h_flex().mt_6().gap_3().child(img(self.brand.clone()).size(px(42.)))
                .child(v_flex().flex_1().child(medium(16.,c.ink).child(format!("{}   {}",self.t("小件工坊","Little Workshop"),env!("CARGO_PKG_VERSION"))))
                    .child(typeface(12.,c.sub).child(format!("GPUI Kit   ·   PhotoCraft 0.24.6   ·   {}",std::env::consts::ARCH)))));
        if let Some(file) = companion::notices() {
            page = page.child(
                h_flex().mt_3().child(
                    chip(
                        "licences",
                        self.t("开源许可", "Open-source notices"),
                        false,
                        c,
                    )
                    .on_click(move |_, _, cx| cx.reveal_path(&file)),
                ),
            );
        }
        page
    }
    pub(super) fn contents(&self, width: f32, c: Skin, cx: &Context<Self>) -> AnyElement {
        let l = self.lang();
        let pad = if width < 800. { 22. } else { 32. };
        let w = width - 2. * pad;
        let hits = self.results();
        let searching = !self.query.trim().is_empty();
        let mut page = v_flex()
            .w_full()
            .px(px(pad))
            .pt(px(22.))
            .pb(px(36.))
            .gap(px(15.))
            .flex_shrink_0();
        if self.view == View::Settings && !searching {
            page = page.child(self.settings(c, cx));
        } else if self.view == View::Home && !searching {
            page = page
                .child(self.lead(w, c, cx))
                .child(self.heading(self.t("常用工具", "Quick picks"), 0, c))
                .child(self.grid(&hits, "picks", w, c, cx));
            for group in &CATALOG.groups {
                let group_entries = CATALOG
                    .entries
                    .iter()
                    .filter(|e| !e.game() && e.group == group.id && e.available(l))
                    .collect::<Vec<_>>();
                if group_entries.is_empty() {
                    continue;
                }
                let id = group.id;
                let n = group_entries.len();
                page = page
                    .child(
                        self.heading(group.label[l].clone(), n, c)
                            .mt_3()
                            .justify_between()
                            .child(div().flex_1())
                            .child(
                                h_flex()
                                    .id(format!("jump-{id}"))
                                    .items_center()
                                    .cursor_pointer()
                                    .gap_1()
                                    .child(
                                        typeface(13., c.sub)
                                            .child(self.t("进入分类", "View collection")),
                                    )
                                    .child(icon("chevron-right", 14., c.sub))
                                    .on_click(cx.listener(move |this, _, w, cx| {
                                        this.go(View::Group(id), w, cx)
                                    })),
                            ),
                    )
                    .child(self.grid(&group_entries, "all", w, c, cx));
            }
        } else {
            let title = if searching {
                self.t("搜索结果", "Search results")
            } else {
                match self.view {
                    View::Favorites => self.t("我的收藏", "Favourites"),
                    View::Recent => self.t("最近使用", "Recent"),
                    View::Arcade(_) => self.t("游戏厅", "Arcade"),
                    View::Group(id) => {
                        &CATALOG.groups.iter().find(|g| g.id == id).unwrap().label[l]
                    }
                    _ => "",
                }
            };
            let mut h = self.heading(title.to_string(), hits.len(), c);
            if !searching && let View::Arcade(dim) = self.view {
                h = h.child(div().flex_1()).children(
                    [(0, self.t("全部", "All")), (2, "2D"), (3, "3D")]
                        .into_iter()
                        .map(|(k, s)| {
                            chip(format!("arcade-{k}"), s, k == dim, c).on_click(
                                cx.listener(move |this, _, w, cx| this.go(View::Arcade(k), w, cx)),
                            )
                        }),
                );
            }
            if searching {
                h = h.child(div().flex_1()).child(
                    chip("clear-search", self.t("清除搜索", "Clear search"), false, c)
                        .on_click(cx.listener(|this, _, w, cx| this.go(this.view, w, cx))),
                )
            }
            page = page.child(h);
            if hits.is_empty() {
                let (glyph, msg) = if searching {
                    (
                        "search",
                        self.t(
                            "没有找到结果，试试更短的关键词。",
                            "No matches. Try a shorter search.",
                        ),
                    )
                } else if self.view == View::Favorites {
                    (
                        "star",
                        self.t(
                            "点击工具或游戏上的星标，在这里快速打开。",
                            "Star a tool or game to keep it here.",
                        ),
                    )
                } else {
                    (
                        "clock",
                        self.t(
                            "最近打开的工具和游戏会显示在这里。",
                            "Recently used tools and games appear here.",
                        ),
                    )
                };
                page = page.child(
                    v_flex()
                        .items_center()
                        .gap_4()
                        .mt(px(90.))
                        .child(icon(glyph, 36., c.weak))
                        .child(typeface(15., c.sub).child(msg))
                        .child(
                            chip("back", self.t("回到首页", "Go home"), false, c)
                                .on_click(cx.listener(|this, _, w, cx| this.go(View::Home, w, cx))),
                        ),
                );
            } else {
                page = page.child(self.grid(&hits, "hits", w, c, cx))
            }
        }
        div()
            .size_full()
            .child(page)
            .overflow_y_scrollbar()
            .id(format!("catalog-{:?}-{searching}", self.view))
            .into_any_element()
    }
}
