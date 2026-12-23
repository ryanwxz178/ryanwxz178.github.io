use super::*;
pub(super) struct Play {
    pub lang: usize,
    entry: &'static Entry,
    handle: FocusHandle,
}
impl Play {
    pub fn new(entry: &'static Entry, lang: usize, cx: &mut Context<Self>) -> Self {
        Self {
            entry,
            lang,
            handle: cx.focus_handle(),
        }
    }
    pub fn focus(&mut self, w: &mut Window, cx: &mut Context<Self>) {
        w.focus(&self.handle, cx)
    }
    pub fn pause(&mut self, cx: &mut Context<Self>) {
        cx.notify()
    }
}
impl Render for Play {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let c = Skin::new(cx);
        v_flex()
            .size_full()
            .track_focus(&self.handle)
            .p_6()
            .child(medium(20., c.ink).child(self.entry.name(self.lang).to_owned()))
            .child(typeface(15., c.sub).child(self.entry.summary[self.lang].clone()))
    }
}
