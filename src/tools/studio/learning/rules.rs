// The exported project and GPUI use the same dependency-free rule engine.
#[derive(Clone, Debug)]
pub struct Game {
    pub title: String,
    pub hard: bool,
    pub mode: String,
    pub en: bool,
    pub pairs: Vec<[String; 2]>,
    pub left: usize,
    pub won: bool,
    pub note: String,
    path: Vec<usize>,
    cards: Vec<usize>,
    matched: Vec<usize>,
    picked: Option<usize>,
    target: usize,
    sum: usize,
}
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Style {
    Plain,
    Active,
    Done,
    Goal,
    Blocked,
    Start,
}
#[derive(Debug)]
pub struct Tile {
    pub text: String,
    pub style: Style,
}
impl Game {
    pub fn new(mode: &str, title: &str, hard: bool, en: bool, pairs: Vec<[String; 2]>) -> Self {
        let mut game = Self {
            mode: mode.to_string(),
            title: title.to_string(),
            hard,
            en,
            pairs,
            left: 0,
            won: false,
            note: String::new(),
            path: vec![],
            cards: vec![],
            matched: vec![],
            picked: None,
            target: 0,
            sum: 0,
        };
        game.restart();
        game
    }
    pub fn restart(&mut self) {
        self.left = match self.mode.as_str() {
            "star-route" => {
                if self.hard {
                    18
                } else {
                    14
                }
            }
            "binary-signal" => {
                if self.hard {
                    16
                } else {
                    24
                }
            }
            _ => {
                if self.hard {
                    3
                } else {
                    self.pairs.len() * 3
                }
            }
        };
        self.path = vec![18];
        self.picked = None;
        self.matched.clear();
        self.cards = (0..self.pairs.len()).collect();
        let mut seed = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .subsec_nanos();
        for i in (1..self.cards.len()).rev() {
            seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
            self.cards.swap(i, seed as usize % (i + 1));
        }
        if self.cards.len() > 1 && self.cards.iter().enumerate().all(|(i, &k)| i == k) {
            self.cards.rotate_left(1);
        }
        self.won = false;
        self.target = 0;
        self.sum = 0;
        self.note.clear();
    }
    fn t(&self, a: &'static str, b: &'static str) -> &'static str {
        if self.en { b } else { a }
    }
    fn rocks(&self) -> [usize; 6] {
        if self.hard {
            [2, 6, 10, 14, 19, 22]
        } else {
            [4, 7, 9, 12, 17, 20]
        }
    }
    fn goals(&self) -> &'static [usize] {
        if self.hard { &[0, 9, 20] } else { &[8, 16] }
    }
    fn target_value(&self) -> usize {
        (if self.hard { [23, 42, 53] } else { [5, 10, 13] })[self.target.min(2)]
    }
    fn bits(&self) -> &'static [usize] {
        if self.hard {
            &[32, 16, 8, 4, 2, 1]
        } else {
            &[8, 4, 2, 1]
        }
    }
    fn card(&self, i: usize) -> usize {
        if i % 2 == 0 { i / 2 } else { self.cards[i / 2] }
    }
    pub fn cols(&self) -> usize {
        match self.mode.as_str() {
            "star-route" => 6,
            "binary-signal" => self.bits().len(),
            _ => 2,
        }
    }
    pub fn goal(&self) -> &'static str {
        match self.mode.as_str() {
            "star-route" => self.t(
                "点击相邻的格子，让飞船 ▲ 收集全部星星，再抵达右上角的传送门。",
                "Click an adjacent cell to collect every star, then reach the top-right portal.",
            ),
            "binary-signal" => self.t(
                "点击数字开关，让亮起的数字相加等于目标。连续完成三组信号。",
                "Toggle numbers to match the target sum. Complete all three signals.",
            ),
            _ => self.t(
                "从左右两列各选一张词卡，找出所有配对。",
                "Pick one card from each column to match all pairs.",
            ),
        }
    }
    pub fn status(&self) -> String {
        if self.won {
            return self.t("挑战成功", "Completed").to_owned();
        }
        if self.left == 0 {
            return self
                .t("机会用完了，再试一次", "Out of moves. Try again.")
                .to_owned();
        }
        match self.mode.as_str() {
            "star-route" => format!(
                "★  {} / {}      {}  {}",
                self.goals()
                    .iter()
                    .filter(|x| self.path.contains(x))
                    .count(),
                self.goals().len(),
                self.t("燃料", "Fuel"),
                self.left
            ),
            "binary-signal" => format!(
                "{} {} / 3     {} → {}     {} {}",
                self.t("信号", "Signal"),
                self.target + 1,
                self.sum,
                self.target_value(),
                self.t("剩余步数", "Moves left"),
                self.left
            ),
            _ => format!(
                "{} {} / {}     {} {}",
                self.t("配对", "Matched"),
                self.matched.len(),
                self.cards.len(),
                self.t("剩余机会", "Chances left"),
                self.left
            ),
        }
    }
    pub fn tiles(&self) -> Vec<Tile> {
        use Style::*;
        match self.mode.as_str() {
            "star-route" => (0..24)
                .map(|i| {
                    let (text, style) = if self.path.last() == Some(&i) {
                        ("▲", Start)
                    } else if self.rocks().contains(&i) {
                        ("●", Blocked)
                    } else if i == 5 {
                        ("◎", Done)
                    } else if self.path.contains(&i) {
                        ("·", Active)
                    } else if self.goals().contains(&i) {
                        ("★", Goal)
                    } else {
                        ("", Plain)
                    };
                    Tile {
                        text: text.into(),
                        style,
                    }
                })
                .collect(),
            "binary-signal" => self
                .bits()
                .iter()
                .map(|v| Tile {
                    text: v.to_string(),
                    style: if self.sum & v != 0 { Active } else { Plain },
                })
                .collect(),
            _ => (0..self.cards.len() * 2)
                .map(|i| {
                    let k = self.card(i);
                    let text = self.pairs[k][i % 2].clone();
                    Tile {
                        text,
                        style: if self.matched.contains(&k) {
                            Done
                        } else if self.picked == Some(i) {
                            Active
                        } else {
                            Plain
                        },
                    }
                })
                .collect(),
        }
    }
    pub fn undo(&mut self) {
        if self.path.len() > 1 {
            self.path.pop();
            self.won = false;
            self.left += 1;
            self.note.clear();
        }
    }
    pub fn press(&mut self, i: usize) {
        if self.won || self.left == 0 {
            return;
        }
        self.note.clear();
        match self.mode.as_str() {
            "star-route" => {
                let from = *self.path.last().unwrap();
                if i >= 24
                    || (i / 6).abs_diff(from / 6) + (i % 6).abs_diff(from % 6) != 1
                    || self.rocks().contains(&i)
                {
                    self.note = self
                        .t("请选相邻的无障碍格子", "Choose a free neighbouring tile")
                        .into();
                    return;
                }
                self.path.push(i);
                self.left -= 1;
                if i == 5 {
                    self.won = self.goals().iter().all(|g| self.path.contains(g));
                    if !self.won {
                        self.note = self.t("还有星星没有收集", "Collect all stars first").into();
                    }
                }
            }
            "binary-signal" => {
                let Some(&bit) = self.bits().get(i) else {
                    return;
                };
                self.sum ^= bit;
                self.left -= 1;
                if self.sum == self.target_value() {
                    self.target += 1;
                    self.won = self.target == 3;
                    self.sum = 0;
                    self.note = self.t("信号已锁定", "Signal matched").into();
                }
            }
            _ => {
                if i >= self.pairs.len() * 2 || self.matched.contains(&self.card(i)) {
                    return;
                }
                if let Some(old) = self.picked
                    && i % 2 != old % 2
                {
                    self.picked = None;
                    if self.card(old) == self.card(i) {
                        self.matched.push(self.card(i));
                        self.won = self.matched.len() == self.cards.len();
                    } else {
                        self.left -= 1;
                        self.note = self.t("两张卡不匹配", "These cards do not match").into();
                    }
                } else {
                    self.picked = if self.picked == Some(i) {
                        None
                    } else {
                        Some(i)
                    };
                }
            }
        }
    }
}
