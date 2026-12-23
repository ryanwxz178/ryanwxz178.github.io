//! Fixed-step game simulations independent of the GPUI window. Input events are
//! latched until the first tick. Rendering consumes no game randomness.
use image::RgbaImage;
use std::f32::consts::{PI, TAU};
include!(concat!(env!("OUT_DIR"), "/covers.rs"));
mod space;
use space::*;
mod art;
use art::*;
mod bell;
mod defend;
mod explore;
mod flight;
mod heights;
mod impulse;
mod islands;
mod jump;
mod mechanisms;
mod merge;
mod office;
mod precision;
mod puzzles;
mod rail;
mod roads;
mod sailing;
mod studio;
mod teams;
mod time;
pub const WIDTH: u32 = 960;
pub const HEIGHT: u32 = 540;
pub const DT: f32 = 1. / 60.;
#[derive(Debug, Copy, Clone, PartialEq, Eq)]
pub enum Phase {
    Ready,
    Running,
    Paused,
    Won,
    Lost,
}
#[derive(Debug, Copy, Clone, PartialEq, Eq)]
pub enum Key {
    Left,
    Right,
    Up,
    Down,
    Action,
    Extra,
    Undo,
    Zero,
    One,
    Two,
    Three,
    Four,
    Five,
    Six,
    Seven,
    Eight,
    Nine,
}
use Key::*;
impl Key {
    pub fn parse(key: &str) -> Option<Self> {
        Some(match key {
            "a" | "left" => Left,
            "d" | "right" => Right,
            "w" | "up" => Up,
            "s" | "down" => Down,
            "space" | " " => Action,
            "e" | "x" => Extra,
            "z" | "backspace" => Undo,
            "0" => Zero,
            "1" => One,
            "2" => Two,
            "3" => Three,
            "4" => Four,
            "5" => Five,
            "6" => Six,
            "7" => Seven,
            "8" => Eight,
            "9" => Nine,
            _ => return None,
        })
    }
}
#[derive(Clone, Default, Debug)]
pub struct Input {
    keys: u32,
    pressed: u32,
    lifted: u32,
    pub cursor: P,
    pub origin: P,
    pub previous: P,
    pub tap: bool,
    pub down: bool,
    pub release: bool,
    pub inside: bool,
}
impl Input {
    pub fn key(&mut self, k: Key, down: bool) {
        let bit = 1 << k as u32;
        if down {
            if self.keys & bit == 0 {
                self.pressed |= bit
            }
            self.keys |= bit;
        } else {
            if self.keys & bit != 0 {
                self.lifted |= bit
            }
            self.keys &= !bit
        }
    }
    pub fn position(&mut self, x: f32, y: f32) {
        self.inside = (0.0..WIDTH as f32).contains(&x) && (0.0..HEIGHT as f32).contains(&y);
        self.cursor = P(x.clamp(0., 959.99), y.clamp(0., 539.99));
    }
    pub fn mouse(&mut self, down: bool) {
        if down && self.inside {
            self.origin = self.cursor;
            self.previous = self.cursor;
            self.tap = true;
            self.down = true;
        } else if !down && self.down {
            self.release = true;
            self.down = false;
        }
    }
    pub fn clear(&mut self) {
        *self = Self::default();
    }
    fn reset(&mut self) {
        self.pressed = 0;
        self.lifted = 0;
        self.tap = false;
        self.release = false;
        self.previous = self.cursor;
    }
    fn held(&self, k: Key) -> bool {
        (self.keys | self.pressed) & (1 << k as u32) != 0
    }
    fn hit(&self, k: Key) -> bool {
        self.pressed & (1 << k as u32) != 0
    }
    fn up(&self, k: Key) -> bool {
        self.lifted & (1 << k as u32) != 0
    }
    fn axis(&self, lo: Key, hi: Key) -> f32 {
        (self.held(hi) as i8 - self.held(lo) as i8) as f32
    }
    fn dir(&self) -> P {
        P(self.axis(Left, Right), self.axis(Up, Down))
    }
    fn digit(&self) -> Option<usize> {
        [Zero, One, Two, Three, Four, Five, Six, Seven, Eight, Nine]
            .into_iter()
            .position(|k| self.hit(k))
    }
    fn swipe(&self) -> Option<Key> {
        for k in [Left, Right, Up, Down] {
            if self.hit(k) {
                return Some(k);
            }
        }
        if self.release {
            let P(x, y) = self.cursor - self.origin;
            if x.abs().max(y.abs()) > 24. {
                return Some(if x.abs() > y.abs() {
                    if x > 0. { Right } else { Left }
                } else if y > 0. {
                    Down
                } else {
                    Up
                });
            }
        }
        None
    }
}
#[derive(Debug, Clone)]
struct Rng(u32);
impl Rng {
    fn next(&mut self) -> u32 {
        let mut x = self.0.max(1);
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.0 = x;
        x
    }
    fn pick(&mut self, n: usize) -> usize {
        self.next() as usize % n.max(1)
    }
    fn range(&mut self, lo: f32, hi: f32) -> f32 {
        lo + (hi - lo) * (self.next() >> 8) as f32 / 16777216.
    }
    fn shuffle<T>(&mut self, items: &mut [T]) {
        for i in (1..items.len()).rev() {
            let j = self.pick(i + 1);
            items.swap(i, j);
        }
    }
}
fn tr<'a>(en: bool, zh: &'a str, eng: &'a str) -> &'a str {
    if en { eng } else { zh }
}
fn approach(x: f32, target: f32, step: f32) -> f32 {
    x + (target - x).clamp(-step, step)
}
fn angle_diff(from: f32, to: f32) -> f32 {
    (to - from + PI).rem_euclid(TAU) - PI
}
#[derive(Debug, Clone, Copy)]
pub struct Tone {
    pub note: u8,
    pub duration: f32,
    pub delay: f32,
    pub color: u8,
}
struct Spark {
    p: P,
    v: P,
    col: u32,
    time: f32,
}
pub struct State {
    pub input: Input,
    pub phase: Phase,
    pub en: bool,
    pub elapsed: f32,
    pub score: i32,
    pub result: String,
    pub sounds: Vec<Tone>,
    notice: String,
    notice_time: f32,
    rng: Rng,
    sparks: Vec<Spark>,
    mode: usize,
}
impl State {
    fn new(en: bool, mode: usize, seed: u32) -> Self {
        Self {
            input: Input::default(),
            phase: Phase::Ready,
            en,
            elapsed: 0.,
            score: 0,
            result: String::new(),
            sounds: vec![],
            notice: String::new(),
            notice_time: 0.,
            rng: Rng(seed),
            sparks: vec![],
            mode,
        }
    }
    fn t<'a>(&self, zh: &'a str, eng: &'a str) -> &'a str {
        tr(self.en, zh, eng)
    }
    fn sound(&mut self, note: u8, duration: f32, delay: f32, color: u8) {
        if self.sounds.len() < 18 {
            self.sounds.push(Tone {
                note,
                duration,
                delay,
                color,
            });
        }
    }
    fn note(&mut self, zh: &str, en: &str) {
        self.notice = self.t(zh, en).into();
        self.notice_time = 1.42;
    }
    fn finish(&mut self, success: bool, zh: &str, en: &str) {
        if self.phase != Phase::Running {
            return;
        }
        self.phase = if success { Phase::Won } else { Phase::Lost };
        self.result = self.t(zh, en).into();
        self.notice_time = 0.;
        for (k, n) in if success {
            [60, 64, 67, 72]
        } else {
            [58, 55, 51, 48]
        }
        .into_iter()
        .enumerate()
        {
            self.sound(n, 0.32, 0.108 * k as f32, 1);
        }
    }
    fn burst(&mut self, p: P, c: u32, n: usize) {
        self.sound(72 + (n % 8) as u8, 0.15, 0., 0);
        for _ in 0..n.min(260usize.saturating_sub(self.sparks.len())) {
            let v = P::polar(self.rng.range(0., TAU), self.rng.range(35., 165.));
            self.sparks.push(Spark {
                p,
                v,
                col: c,
                time: self.rng.range(0.21, 0.65),
            });
        }
    }
}
trait Scene: Send {
    fn controls(&self, en: bool) -> &'static str;
    fn step(&mut self, s: &mut State);
    fn draw(&self, d: &mut Board, s: &State);
    fn continue_round(&mut self, _s: &mut State) -> bool {
        false
    }
    fn can_continue(&self) -> bool {
        false
    }
}
pub struct Game {
    pub id: String,
    pub state: State,
    scene: Box<dyn Scene>,
    remainder: f32,
}
impl Game {
    pub fn modes(id: &str, en: bool) -> &'static [&'static str] {
        match (id, en) {
            ("gomoku", false) => &["人机", "双人"],
            ("gomoku", true) => &["CPU", "Local 2P"],
            ("yulegeyu", false) => &["闯关", "浅滩", "珊瑚", "深海", "星湾"],
            ("yulegeyu", true) => &["Tour", "Shore", "Reef", "Deep", "Bay"],
            ("yulegeyu-original", false) => &["简单", "中等", "困难", "地狱", "天狱", "羊了个羊"],
            ("yulegeyu-original", true) => &["Easy", "Medium", "Hard", "Hell", "Sky", "Yang"],
            _ => &[],
        }
    }
    pub fn new(id: &str, en: bool, mode: usize, seed: u32) -> Option<Self> {
        let mode = mode.min(Self::modes(id, en).len().saturating_sub(1));
        let mut state = State::new(en, mode, seed);
        let scene = puzzles::make(id, &mut state)
            .or_else(|| merge::make(id, &mut state))
            .or_else(|| heights::make(id, &mut state))
            .or_else(|| islands::make(id, &mut state))
            .or_else(|| studio::make(id, &mut state))
            .or_else(|| sailing::make(id, &mut state))
            .or_else(|| rail::make(id, &mut state))
            .or_else(|| flight::make(id, &mut state))
            .or_else(|| roads::make(id, &mut state))
            .or_else(|| jump::make(id, &mut state))
            .or_else(|| explore::make(id, &mut state))
            .or_else(|| time::make(id, &mut state))
            .or_else(|| mechanisms::make(id, &mut state))
            .or_else(|| office::make(id, &mut state))
            .or_else(|| precision::make(id, &mut state))
            .or_else(|| impulse::make(id, &mut state))
            .or_else(|| teams::make(id, &mut state))
            .or_else(|| defend::make(id, &mut state))
            .or_else(|| bell::make(id, &mut state))?;
        Some(Self {
            id: id.to_owned(),
            state,
            scene,
            remainder: 0.,
        })
    }
    pub fn controls(&self) -> &'static str {
        self.scene.controls(self.state.en)
    }
    pub fn mode(&self) -> usize {
        self.state.mode
    }
    pub fn restart(&mut self, mode: usize) {
        let seed = self.state.rng.next();
        *self = Self::new(&self.id, self.state.en, mode, seed).expect("registered scene");
    }
    pub fn pause(&mut self) {
        if self.state.phase == Phase::Running {
            self.state.phase = Phase::Paused;
        }
        self.state.input.clear();
        self.remainder = 0.;
    }
    pub fn start(&mut self) {
        if matches!(self.state.phase, Phase::Won | Phase::Lost) {
            self.restart(self.mode());
        }
        self.state.phase = Phase::Running;
    }
    pub fn can_continue(&self) -> bool {
        self.state.phase == Phase::Won && self.scene.can_continue()
    }
    pub fn continue_round(&mut self) {
        if self.can_continue() && self.scene.continue_round(&mut self.state) {
            self.state.phase = Phase::Running;
        }
    }
    pub fn tick(&mut self) {
        let s = &mut self.state;
        if s.phase != Phase::Running {
            return;
        }
        s.elapsed += DT;
        s.notice_time -= DT;
        for spark in &mut s.sparks {
            spark.time -= DT;
            spark.v.1 += 268. * DT;
            spark.p += spark.v * DT
        }
        s.sparks.retain(|p| p.time > 0.);
        if self.id != "nocturne" && (s.input.tap || s.input.hit(Action)) {
            s.sound(60, 0.064, 0., 2);
        }
        self.scene.step(s);
        s.input.reset();
    }
    pub fn advance(&mut self, dt: f32) {
        self.remainder += dt.clamp(0., 0.15);
        while self.remainder >= DT {
            self.tick();
            self.remainder -= DT;
        }
    }
    pub fn frame(&self) -> RgbaImage {
        let mut d = Board::new();
        let s = &self.state;
        self.scene.draw(&mut d, s);
        for spark in &s.sparks {
            d.dot(spark.p, (spark.time * 10.).min(4.), spark.col);
        }
        if s.notice_time > 0. {
            let w = (d.width(&s.notice, 17.) + 42.).clamp(140., 920.);
            d.round(480. - w * 0.5, 477., w, 42., 21., alpha(0x0d1d36, 235));
            d.text(P(480., 498.), &s.notice, 17., 0xffffff);
        }
        d.finish()
    }
}
