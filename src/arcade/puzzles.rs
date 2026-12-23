use super::*;
pub(super) fn make(id: &str, s: &mut State) -> Option<Box<dyn Scene>> {
    Some(match id {
        "gomoku" => Box::new(Gomoku::new(s.mode == 1)),
        "minisudoku" => Box::new(Sudoku::new(s, 1)),
        "memory" => Box::new(Memory::new(s)),
        "cargo" => Box::new(Cargo::new(0)),
        "fuse" => Box::new(Fuse::new(s)),
        "triad" => Box::new(Triad::new(s)),
        _ => return None,
    })
}
fn bamboo(d: &mut Board, x: f32, start: f32, tilt: f32, c: u32) {
    for i in 0..8 {
        let y = start - i as f32 * 94.;
        let p = P(x + y * tilt, y);
        let end = p - P(tilt * 91., 91.);
        d.line(p, end, 13., c);
        d.line(p + P(3., 0.), end + P(3., 0.), 2., light(c, 0.27));
        d.line(p + P(-7., 1.), p + P(7., -1.), 3., dark(c, 0.17));
        if i % 2 == 1 {
            let t = if i % 3 == 1 { 1. } else { -1. };
            d.curve(p, p + P(t * 31., -18.), p + P(t * 76., -15.), 2., c);
            for k in 0..6 {
                let a = p + P(t * (18. + k as f32 * 9.), -12.);
                let u = P(
                    t * (25. + k as f32 * 2.),
                    if k % 2 == 0 { 29. } else { -24. },
                );
                d.poly(
                    &[
                        a,
                        a + u * 0.5 + P(4., -4.),
                        a + u,
                        a + u * 0.45 - P(4., -4.),
                    ],
                    c,
                )
            }
        }
    }
}
struct Gomoku {
    cells: [u8; 225],
    moves: Vec<usize>,
    ai_wait: f32,
    two: bool,
    winning: Option<(usize, usize)>,
}
impl Gomoku {
    fn new(two: bool) -> Self {
        Self {
            cells: [0; 225],
            moves: vec![],
            ai_wait: 0.,
            two,
            winning: None,
        }
    }
    fn turn(&self) -> u8 {
        1 + (self.moves.len() % 2) as u8
    }
    fn at(k: usize) -> P {
        P(93. + (k % 15) as f32 * 32., 46. + (k / 15) as f32 * 32.)
    }
    fn row(&self, i: usize, color: u8, (dx, dy): (i32, i32)) -> (usize, usize, usize, usize) {
        let mut count = 1;
        let mut open = 0;
        let mut ends = [i, i];
        for (idx, dir) in [-1, 1].into_iter().enumerate() {
            let (mut x, mut y) = ((i % 15) as i32, (i / 15) as i32);
            loop {
                x += dir * dx;
                y += dir * dy;
                if !(0..15).contains(&x) || !(0..15).contains(&y) {
                    break;
                }
                let k = (x + 15 * y) as usize;
                if self.cells[k] != color {
                    if self.cells[k] == 0 {
                        open += 1
                    }
                    break;
                }
                ends[idx] = k;
                count += 1;
            }
        }
        (count, open, ends[0], ends[1])
    }
    fn rank(&self, i: usize, color: u8) -> i32 {
        let mut score = 0;
        let mut threes = 0;
        for dir in [(1, 0), (0, 1), (1, 1), (-1, 1)] {
            let (n, open, _, _) = self.row(i, color, dir);
            score += match (n, open) {
                (5.., _) => 500_000,
                (_, 0) => 0,
                (4, 2) => 70_000,
                (4, _) => 9_000,
                (3, 2) => {
                    threes += 1;
                    3_100
                }
                (3, 1) => 390,
                (2, 2) => 165,
                (2, _) => 47,
                _ => 3,
            };
        }
        if threes > 1 {
            score += 18_000
        }
        score
    }
    fn best(&self) -> usize {
        (0..225)
            .filter(|&i| self.cells[i] == 0)
            .max_by_key(|&i| {
                let play = self.rank(i, 2);
                let block = self.rank(i, 1);
                let center = ((i % 15) as i32 - 7).pow(2) + ((i / 15) as i32 - 7).pow(2);
                if play >= 500_000 {
                    100_000_000
                } else {
                    12 * play + 11 * block - center
                }
            })
            .unwrap_or(112)
    }
    fn place(&mut self, k: usize, s: &mut State) {
        if self.cells[k] != 0 {
            return;
        }
        let color = self.turn();
        self.cells[k] = color;
        self.moves.push(k);
        self.ai_wait = 0.36;
        for dir in [(1, 0), (0, 1), (1, 1), (-1, 1)] {
            let (n, _, start, end) = self.row(k, color, dir);
            if n >= 5 {
                self.winning = Some((start, end));
                let (zh, en) = if color == 1 {
                    ("黑棋五子连珠", "Black connects five")
                } else {
                    ("白棋五子连珠", "White connects five")
                };
                s.finish(self.two || color == 1, zh, en);
                return;
            }
        }
        if self.moves.len() == 225 {
            s.finish(false, "棋盘已满，和棋", "Draw. No spaces left.");
        }
    }
    fn stone(d: &mut Board, p: P, col: u8, r: f32) {
        let c = if col == 1 { 0x172838 } else { 0xfffae8 };
        d.dot(p + P(1., 2.6), r + 0.8, alpha(0x301d16, 70));
        d.dot(p, r, dark(c, 0.28));
        d.dot(p - P(0., r * 0.10), r * 0.9, c);
        d.oval(
            p - P(r * 0.28, r * 0.42),
            r * 0.42,
            r * 0.24,
            if col == 1 { 0x344758 } else { 0xffffff },
        );
    }
}
impl Scene for Gomoku {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "点击交叉点落子 · Z 悔棋 · 黑棋先行",
            "Click an intersection to play · Z Undo · Black goes first",
        )
    }
    fn step(&mut self, s: &mut State) {
        let i = &s.input;
        if i.hit(Undo) || i.tap && i.origin.rect(675., 382., 170., 42.) {
            let n = if self.two || self.turn() == 2 { 1 } else { 2 };
            for _ in 0..n {
                if let Some(k) = self.moves.pop() {
                    self.cells[k] = 0;
                }
            }
            return;
        }
        if self.turn() == 2 && !self.two {
            self.ai_wait -= DT;
            if self.ai_wait <= 0. {
                self.place(self.best(), s);
            }
        } else if i.tap
            && let Some(k) = i.origin.grid(77., 30., 32., 32., 15, 15)
        {
            self.place(k, s)
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        d.gradient(0xe6e6c1, 0x7ba693);
        bamboo(d, 9., 630., 0.06, 0x639881);
        bamboo(d, 997., 595., -0.14, 0x568d79);
        bamboo(d, 887., 620., 0.16, 0x80a88c);
        d.dot(P(758., 271.), 152., alpha(0xfff9da, 106));
        d.round(63., 22., 508., 508., 18., 0x936444);
        d.round(63., 16., 508., 508., 18., 0xeabc77);
        for i in 0..38 {
            let y = 31. + i as f32 * 12.9;
            d.curve(
                P(68., y),
                P(340., y + (i as f32 * 7.).cos() * 18.),
                P(565., y + 2.),
                1.4,
                alpha(0xa76a34, 34),
            );
        }
        for i in 0..15 {
            let w = if i == 0 || i == 14 { 2. } else { 1. };
            d.line(Self::at(i), Self::at(i + 210), w, 0x704525);
            d.line(Self::at(i * 15), Self::at(i * 15 + 14), w, 0x704525);
        }
        for k in [48, 56, 112, 168, 176] {
            d.dot(Self::at(k), 3.5, 0x57391d);
        }
        if let Some(k) = s.input.cursor.grid(77., 30., 32., 32., 15, 15)
            && self.cells[k] == 0
            && s.input.inside
            && (self.two || self.turn() == 1)
        {
            d.dot(
                Self::at(k),
                12.,
                alpha(if self.turn() == 1 { INK } else { WHITE }, 106),
            );
        }
        for &k in &self.moves {
            Self::stone(d, Self::at(k), self.cells[k], 14.);
        }
        if let Some(&k) = self.moves.last() {
            d.ring(Self::at(k), 5., 2., RED);
        }
        if let Some((a, b)) = self.winning {
            d.line(Self::at(a), Self::at(b), 4., RED);
        }
        let x = 760.;
        d.text(P(x, 119.), s.t("竹影五子棋", "Bamboo Five"), 29., 0x18473b);
        d.line(P(x - 35., 152.), P(x + 35., 152.), 2., 0x508575);
        Self::stone(d, P(x, 216.), self.turn(), 35.);
        let who = if self.two {
            if self.turn() == 1 {
                s.t("黑棋落子", "Black to play")
            } else {
                s.t("白棋落子", "White to play")
            }
        } else if self.turn() == 1 {
            s.t("轮到你了", "Your turn")
        } else {
            s.t("电脑思考中", "CPU thinking")
        };
        d.text(P(x, 289.), who, 23., INK);
        d.text(
            P(x, 327.),
            &format!("{}  {:02}", s.t("已落子", "Moves"), self.moves.len()),
            17.,
            0x2f5e52,
        );
        d.button(675., 382., 170., 42., s.t("悔棋  Z", "Undo  Z"), WHITE);
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn gomoku_blocks_and_finishes() {
        let mut g = Gomoku::new(false);
        for i in 1..=4 {
            g.cells[i] = 1;
        }
        assert!([0, 5].contains(&g.best()));
        for i in 61..=64 {
            g.cells[i] = 2;
        }
        assert!([60, 65].contains(&g.best()));
        let mut game = Game::new("gomoku", false, 1, 4).unwrap();
        game.start();
        for i in [65, 80, 66, 81, 67, 82, 68, 83, 69] {
            let P(x, y) = Gomoku::at(i);
            let input = &mut game.state.input;
            input.position(x, y);
            input.mouse(true);
            input.mouse(false);
            game.tick();
        }
        assert_eq!(game.state.phase, Phase::Won);
    }
}

struct Sudoku {
    fixed: [u8; 36],
    values: [u8; 36],
    solution: [u8; 36],
    selected: usize,
    round: usize,
    history: Vec<(usize, u8)>,
}
impl Sudoku {
    fn related(a: usize, b: usize) -> bool {
        a / 6 == b / 6 || a % 6 == b % 6 || (a / 12 == b / 12 && a % 6 / 3 == b % 6 / 3)
    }
    fn count(board: &mut [u8; 36]) -> usize {
        let mut best = None;
        let mut few = 7;
        let mut possible = 0;
        for i in 0..36 {
            if board[i] != 0 {
                continue;
            }
            let mut mask = 0b1111110u8;
            for (j, &v) in board.iter().enumerate() {
                if v != 0 && Self::related(i, j) {
                    mask &= !(1 << v);
                }
            }
            let n = mask.count_ones();
            if n == 0 {
                return 0;
            }
            if n < few {
                few = n;
                best = Some(i);
                possible = mask;
            }
        }
        let Some(i) = best else { return 1 };
        let mut count = 0;
        for v in 1..=6 {
            if possible & (1 << v) != 0 {
                board[i] = v;
                count += Self::count(board);
                board[i] = 0;
                if count >= 2 {
                    break;
                }
            }
        }
        count
    }
    fn new(s: &mut State, round: usize) -> Self {
        let mut symbols = [1, 2, 3, 4, 5, 6];
        s.rng.shuffle(&mut symbols);
        let mut rows = [0, 1, 2];
        s.rng.shuffle(&mut rows);
        let mut xs = [0, 1, 2, 3, 4, 5];
        s.rng.shuffle(&mut xs[0..3]);
        s.rng.shuffle(&mut xs[3..6]);
        let solution = std::array::from_fn(|k| {
            let y = k / 6;
            symbols[(xs[k % 6] + rows[y / 2] + (y % 2) * 3) % 6]
        });
        let mut fixed = solution;
        let mut seq: Vec<_> = (0..36).collect();
        s.rng.shuffle(&mut seq);
        let mut empty = 0;
        for k in seq {
            fixed[k] = 0;
            if Self::count(&mut fixed) == 1 {
                empty += 1
            } else {
                fixed[k] = solution[k];
            }
            if empty >= if round == 1 { 18 } else { 23 } {
                break;
            }
        }
        let selected = fixed.iter().position(|&v| v == 0).unwrap();
        Self {
            fixed,
            values: fixed,
            solution,
            selected,
            round,
            history: vec![],
        }
    }
    fn assign(&mut self, v: u8, s: &mut State) {
        let i = self.selected;
        if self.fixed[i] != 0 || v == self.values[i] {
            return;
        }
        self.history.push((i, self.values[i]));
        self.values[i] = v;
        if self.values == self.solution {
            if self.round == 1 {
                *self = Self::new(s, 2);
                s.note(
                    "第一张完成，继续挑战第二张",
                    "Board one solved. Try board two.",
                );
            } else {
                s.finish(true, "两张数独都填好了", "Both puzzles solved");
            }
        }
    }
    fn conflict(&self, i: usize) -> bool {
        self.values[i] != 0
            && (0..36).any(|j| j != i && self.values[i] == self.values[j] && Self::related(i, j))
    }
}
impl Scene for Sudoku {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "点选空格并输入 1–6 · 方向键移动 · 0 擦除 · Z 撤销 · 红色表示冲突",
            "Select a cell and type 1–6 · Arrows to move · 0 Erase · Z Undo · Red marks conflicts",
        )
    }
    fn step(&mut self, s: &mut State) {
        let i = &s.input;
        let p = i.origin;
        if i.tap
            && let Some(k) = p.grid(98., 60., 70., 70., 6, 6)
        {
            self.selected = k;
        }
        if i.hit(Left) {
            self.selected = self.selected.saturating_sub(1);
        }
        if i.hit(Right) {
            self.selected = (self.selected + 1).min(35);
        }
        if i.hit(Up) {
            self.selected = self.selected.saturating_sub(6);
        }
        if i.hit(Down) {
            self.selected = (self.selected + 6).min(35);
        }
        if i.hit(Undo) || i.tap && p.rect(709., 358., 105., 43.) {
            if let Some((k, v)) = self.history.pop() {
                self.selected = k;
                self.values[k] = v;
            }
            return;
        }
        let mut digit = i.digit();
        if i.tap {
            if let Some(k) = p.grid(593., 185., 77., 77., 3, 2) {
                digit = Some(k + 1);
            }
            if p.rect(593., 358., 105., 43.) {
                digit = Some(0);
            }
            if p.rect(593., 414., 221., 40.) {
                if self.fixed[self.selected] != 0
                    || self.values[self.selected] == self.solution[self.selected]
                {
                    if let Some(k) = (0..36).find(|&k| self.values[k] != self.solution[k]) {
                        self.selected = k;
                    }
                }
                digit = Some(self.solution[self.selected] as usize);
            }
        }
        if let Some(v) = digit.filter(|&v| v <= 6) {
            self.assign(v as u8, s);
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        d.gradient(0xf5e6ce, 0xe9c8a3);
        for i in 0..16 {
            let x = i as f32 * 80.;
            d.line(P(x, 0.), P(x - 334., 540.), 1.5, alpha(0xa7734c, 23));
        }
        d.oval(P(854., 81.), 66., 62., alpha(INK, 34));
        d.ring(P(904., 77.), 17., 10., WHITE);
        d.dot(P(850., 73.), 60., 0xe1cdaf);
        d.dot(P(850., 70.), 57., WHITE);
        d.dot(P(850., 70.), 46., 0x874f30);
        d.ring(P(850., 70.), 42., 4., 0xb77941);
        for n in 0..4 {
            d.curve(
                P(823. + n as f32 * 5., 66.),
                P(851., 39. + n as f32 * 9.),
                P(872. - n as f32 * 6., 78.),
                3.,
                0xffdfa7,
            );
        }
        d.card(77., 39., 462., 462., 21., WHITE);
        for i in 0..36 {
            let x = 98. + (i % 6) as f32 * 70.;
            let y = 60. + (i / 6) as f32 * 70.;
            let v = self.values[i];
            let same = v != 0 && self.values[self.selected] == v;
            let danger = self.conflict(i);
            let picked = i == self.selected;
            let tint = if danger {
                0xffd3c5
            } else if picked {
                0x336d8e
            } else if same {
                0xaddef0
            } else if Self::related(self.selected, i) {
                0xe5f0ef
            } else if (i % 6 / 3 + i / 12) % 2 == 1 {
                0xf9f4e6
            } else {
                0xfffcf5
            };
            d.rect(x, y, 70., 70., tint);
            if v != 0 {
                let col = if danger {
                    0x9b3e27
                } else if picked {
                    WHITE
                } else if self.fixed[i] != 0 {
                    INK
                } else {
                    0x197fa5
                };
                d.text(P(x + 35., y + 35.), &v.to_string(), 32., col);
            } else if picked {
                d.ring(P(x + 35., y + 35.), 5., 2., WHITE);
            }
        }
        for i in 0..=6 {
            let a = i as f32 * 70.;
            for (v, thick) in [(true, i % 3 == 0), (false, i % 2 == 0)] {
                let (p, q) = if v {
                    (P(98. + a, 60.), P(98. + a, 480.))
                } else {
                    (P(98., 60. + a), P(518., 60. + a))
                };
                d.line(
                    p,
                    q,
                    if thick { 2.7 } else { 1. },
                    if thick { 0x395266 } else { 0xb4bec0 },
                );
            }
        }
        d.left(
            P(592., 96.),
            &format!("{}  {} / 2", s.t("午后数独", "Sudoku"), self.round),
            23.,
            INK,
        );
        d.left(
            P(592., 140.),
            &format!(
                "{}   {:02} / 36",
                s.t("已填写", "Filled"),
                self.values.iter().filter(|&&v| v != 0).count()
            ),
            16.,
            0x7e5d49,
        );
        for k in 0..6 {
            let (x, y) = (593. + (k % 3) as f32 * 77., 185. + (k / 3) as f32 * 77.);
            let done = self.values.iter().filter(|&&v| v == k + 1).count() >= 6;
            d.card(x, y, 67., 66., 12., if done { 0xccdcd2 } else { WHITE });
            d.text(P(x + 33., y + 32.), &(k + 1).to_string(), 27., INK);
        }
        d.button(593., 358., 105., 43., s.t("擦除", "Erase"), WHITE);
        d.button(709., 358., 105., 43., s.t("撤销", "Undo"), WHITE);
        d.button(
            593.,
            414.,
            221.,
            40.,
            s.t("提示一格", "Reveal a cell"),
            0xf3b559,
        );
    }
}
struct Memory {
    cards: [usize; 16],
    matched: [bool; 16],
    flips: [f32; 16],
    first: Option<usize>,
    second: Option<usize>,
    tries: usize,
    wait: f32,
}
impl Memory {
    fn new(s: &mut State) -> Self {
        let mut cards = std::array::from_fn(|i| i % 8);
        s.rng.shuffle(&mut cards);
        Self {
            cards,
            matched: [false; 16],
            flips: [0.; 16],
            first: None,
            second: None,
            tries: 24,
            wait: 0.,
        }
    }
    fn pos(i: usize) -> P {
        P(251. + (i % 4) as f32 * 120., 99. + (i / 4) as f32 * 114.)
    }
}
impl Scene for Memory {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "点击翻开两张卡片 · 每翻一对消耗一次机会",
            "Click to reveal two cards · Each pair costs one turn",
        )
    }
    fn step(&mut self, s: &mut State) {
        for k in 0..16 {
            let visible = self.matched[k] || self.first == Some(k) || self.second == Some(k);
            self.flips[k] = approach(self.flips[k], if visible { 1. } else { 0. }, DT * 6.);
        }
        if let (Some(a), Some(b)) = (self.first, self.second) {
            self.wait -= DT;
            if self.wait > 0. {
                return;
            }
            if self.cards[a] == self.cards[b] {
                self.matched[a] = true;
                self.matched[b] = true;
                s.burst(Self::pos(b), GOLD, 12);
            }
            self.first = None;
            self.second = None;
            if self.matched.iter().all(|v| *v) {
                s.finish(true, "八对小伙伴都找到了", "All eight pairs are together")
            } else if self.tries == 0 {
                s.finish(false, "翻牌机会用完了", "No turns left")
            }
            return;
        }
        if s.input.tap
            && let Some(i) = s.input.origin.grid(191., 42., 120., 114., 4, 4)
            && self.first != Some(i)
            && !self.matched[i]
        {
            if self.first.is_some() {
                self.second = Some(i);
                self.wait = 0.72;
                self.tries -= 1;
            } else {
                self.first = Some(i);
            }
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        ocean(d, s.elapsed, 0x4abebd, 0x105778);
        for k in 0..16 {
            let p = Self::pos(k);
            let f = self.flips[k];
            let r = 51. * (f * PI).cos().abs().max(0.04);
            d.card(
                p.0 - r,
                p.1 - 49.,
                2. * r,
                98.,
                13.,
                if self.matched[k] {
                    0xbaf1d4
                } else if f > 0.5 {
                    WHITE
                } else {
                    0x123f63
                },
            );
            if r < 13. {
                continue;
            }
            if f > 0.5 {
                sea_icon(d, p, r * 0.68, self.cards[k]);
            } else {
                d.round(p.0 - r + 5., p.1 - 44., 2. * r - 10., 88., 9., 0x1c5d7f);
                d.ring(p, r * 0.6, 1.7, 0x60c7c7);
                d.star(p, r * 0.43, 0x83dbce);
                for x in [-1., 1.] {
                    for y in [-1., 1.] {
                        d.dot(p + P(x * (r - 12.), y * 36.), 2., 0xa2ede2);
                    }
                }
            }
        }
        d.text(P(791., 155.), s.t("剩余机会", "Turns left"), 19., WHITE);
        d.text(P(791., 215.), &format!("{:02}", self.tries), 54., GOLD);
        d.text(P(791., 310.), s.t("已配对", "Matched"), 19., WHITE);
        d.text(
            P(791., 360.),
            &format!("{} / 8", self.matched.iter().filter(|&&v| v).count() / 2),
            33.,
            WHITE,
        );
    }
}

const DOCKS: [[&str; 7]; 4] = [
    [
        "#########",
        "#       #",
        "#    .  #",
        "#  $    #",
        "#  @    #",
        "#       #",
        "#########",
    ],
    [
        "#########",
        "#   #   #",
        "# . # . #",
        "# $   $ #",
        "#   @   #",
        "#   #   #",
        "#########",
    ],
    [
        "#########",
        "#  .   .#",
        "# #   # #",
        "#  $ $  #",
        "#   #   #",
        "#@      #",
        "#########",
    ],
    [
        "#########",
        "# .   . #",
        "#  # #  #",
        "# $  $  #",
        "#   $   #",
        "#  @ .  #",
        "#########",
    ],
];
#[derive(Clone, Hash, PartialEq, Eq)]
struct Layout {
    player: usize,
    crates: Vec<usize>,
}
struct Cargo {
    level: usize,
    layout: Layout,
    goals: Vec<usize>,
    history: Vec<Layout>,
}
impl Cargo {
    fn cell(&self, i: usize) -> u8 {
        DOCKS[self.level][i / 9].as_bytes()[i % 9]
    }
    fn new(level: usize) -> Self {
        let mut map = Self {
            level,
            layout: Layout {
                player: 0,
                crates: vec![],
            },
            goals: vec![],
            history: vec![],
        };
        for i in 0..63 {
            match map.cell(i) {
                b'$' => map.layout.crates.push(i),
                b'@' => map.layout.player = i,
                b'.' => map.goals.push(i),
                _ => {}
            }
        }
        map
    }
    fn after(&self, layout: &Layout, dir: isize) -> Option<Layout> {
        let mut next = layout.clone();
        let dest = layout.player.checked_add_signed(dir)?;
        if self.cell(dest) == b'#' {
            return None;
        }
        if let Some(pos) = layout.crates.iter().position(|&i| i == dest) {
            let ahead = dest.checked_add_signed(dir)?;
            if self.cell(ahead) == b'#' || layout.crates.contains(&ahead) {
                return None;
            }
            next.crates[pos] = ahead;
            next.crates.sort_unstable();
        }
        next.player = dest;
        Some(next)
    }
    fn pos(i: usize) -> P {
        P(97. + (i % 9) as f32 * 66., 69. + (i / 9) as f32 * 66.)
    }
}
impl Scene for Cargo {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "方向键或点击身边的格子推箱 · Z 撤销 · E 重置本关",
            "Arrow keys or click adjacent cells · Z Undo · E Reset dock",
        )
    }
    fn step(&mut self, s: &mut State) {
        let i = &s.input;
        let p = i.origin;
        if i.hit(Undo) || i.tap && p.rect(701., 328., 173., 42.) {
            if let Some(layout) = self.history.pop() {
                self.layout = layout;
            }
            return;
        }
        if i.hit(Extra) || i.tap && p.rect(701., 389., 173., 42.) {
            *self = Self::new(self.level);
            return;
        }
        let dir = if i.tap
            && let Some(k) = p.grid(64., 36., 66., 66., 9, 7)
        {
            k as isize - self.layout.player as isize
        } else {
            match i.swipe() {
                Some(Left) => -1,
                Some(Right) => 1,
                Some(Up) => -9,
                Some(Down) => 9,
                _ => 0,
            }
        };
        if matches!(dir, -9 | -1 | 1 | 9)
            && let Some(next) = self.after(&self.layout, dir)
        {
            self.history.push(std::mem::replace(&mut self.layout, next));
            if self.layout.crates == self.goals {
                if self.level == 3 {
                    s.finish(true, "四座码头装卸完毕", "Four docks cleared")
                } else {
                    *self = Self::new(self.level + 1);
                    s.note("装船完成，前往下一座码头", "Loaded. On to the next dock.");
                }
            }
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        d.gradient(0x49b4c3, 0x16638b);
        let t = s.elapsed;
        for i in 0..94 {
            let p = P(
                (i * 139 % 990) as f32 + 8. * (t + i as f32).sin(),
                (i * 83 % 541) as f32,
            );
            d.line(p, p + P(24., 0.), 2., alpha(0xd8fff7, 69));
        }
        d.round(64., 41., 594., 465., 16., 0x103451);
        d.round(64., 36., 594., 462., 16., 0x887059);
        for k in 0..63 {
            let p = Self::pos(k);
            let P(x, y) = p;
            if self.cell(k) == b'#' {
                d.round(x - 32., y - 36., 64., 67., 7., 0x35475c);
                d.round(x - 32., y - 38., 64., 59., 7., 0x718797);
                d.round(x - 27., y - 33., 54., 49., 4., 0x8197a2);
                for j in [-21., 21.] {
                    d.dot(p + P(j, -25.), 2.7, 0x455d6a);
                }
            } else {
                for i in 0..3 {
                    d.round(
                        x - 32.,
                        y - 32. + 22. * i as f32,
                        64.,
                        20.,
                        3.,
                        if (k + i) % 2 == 1 { 0xe4c793 } else { 0xeacf9f },
                    );
                }
                if self.goals.contains(&k) {
                    d.dot(p, 25., 0x218b86);
                    d.ring(p, 18., 2., 0x8ff6e1);
                    d.star(p, 14., WHITE);
                }
            }
        }
        for &k in &self.layout.crates {
            let p = Self::pos(k);
            let P(x, y) = p;
            let c = if self.goals.contains(&k) {
                0x28be9e
            } else {
                0xe8853b
            };
            d.round(x - 28., y - 27., 56., 54., 6., dark(c, 0.48));
            d.round(x - 28., y - 32., 56., 53., 6., c);
            d.round(x - 22., y - 26., 44., 41., 2., dark(c, 0.22));
            for k in [-1., 1.] {
                d.line(
                    p + P(21. * k, -24.),
                    p + P(-21. * k, 13.),
                    5.,
                    light(c, 0.15),
                );
            }
            for a in [-23., 23.] {
                for b in [-27., 16.] {
                    d.dot(p + P(a, b), 2., dark(c, 0.49));
                }
            }
        }
        let p = Self::pos(self.layout.player);
        d.oval(p + P(0., 21.), 22., 7., alpha(INK, 64));
        d.round(p.0 - 17., p.1 - 5., 34., 26., 6., 0x19588b);
        for x in [-12., 12.] {
            d.dot(p + P(x, 20.), 6., INK);
            d.dot(p + P(1.55 * x, 3.), 6., WHITE);
        }
        d.dot(p - P(0., 10.), 19., 0xf2be88);
        d.oval(p - P(0., 18.), 21., 15., GOLD);
        d.round(p.0 - 24., p.1 - 18., 48., 6., 3., 0xf4a02c);
        for x in [-7., 7.] {
            d.dot(p + P(x, -5.), 2.6, INK);
        }
        d.text(
            P(787., 137.),
            &format!("{}  0{}", s.t("码头", "Dock"), self.level + 1),
            29.,
            WHITE,
        );
        d.text(
            P(787., 202.),
            &format!(
                "{}    {} / {}",
                s.t("已就位", "Loaded"),
                self.layout
                    .crates
                    .iter()
                    .filter(|k| self.goals.contains(k))
                    .count(),
                self.goals.len()
            ),
            19.,
            WHITE,
        );
        d.text(
            P(787., 251.),
            &format!("{}     {}", s.t("步数", "Moves"), self.history.len()),
            20.,
            GOLD,
        );
        d.button(701., 328., 173., 42., s.t("撤销  Z", "Undo  Z"), WHITE);
        d.button(
            701.,
            389.,
            173.,
            42.,
            s.t("重置本关  E", "Reset dock  E"),
            GOLD,
        );
    }
}
#[derive(Clone)]
struct Fuse {
    grid: [u16; 16],
    previous: Option<([u16; 16], i32)>,
    last: usize,
    age: f32,
}
impl Fuse {
    fn new(s: &mut State) -> Self {
        let mut board = Self {
            grid: [0; 16],
            last: 0,
            age: 1.,
            previous: None,
        };
        board.add(s);
        board.add(s);
        board
    }
    fn add(&mut self, s: &mut State) {
        let empty = (0..16).filter(|&k| self.grid[k] == 0).collect::<Vec<_>>();
        if !empty.is_empty() {
            self.last = empty[s.rng.pick(empty.len())];
            self.grid[self.last] = if s.rng.pick(7) == 0 { 4 } else { 2 };
            self.age = 0.;
        }
    }
    fn slide(&self, dir: Key) -> ([u16; 16], i32) {
        let mut points = 0;
        let mut out = [0; 16];
        for row in 0..4 {
            let key = |n: usize| -> usize {
                match dir {
                    Left => 4 * row + n,
                    Right => 4 * row + 3 - n,
                    Up => 4 * n + row,
                    _ => 12 + row - 4 * n,
                }
            };
            let values = (0..4)
                .map(|n| self.grid[key(n)])
                .filter(|&v| v != 0)
                .collect::<Vec<_>>();
            let (mut i, mut dst) = (0, 0);
            while i < values.len() {
                let mut v = values[i];
                i += 1;
                if values.get(i) == Some(&v) {
                    v *= 2;
                    points += v as i32;
                    i += 1;
                }
                out[key(dst)] = v;
                dst += 1;
            }
        }
        (out, points)
    }
}
impl Scene for Fuse {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "方向键或拖动整盘滑动 · 相同数字合并一次 · Z 撤销一步",
            "Arrow keys or drag to slide · Equal numbers merge once per move · Z Undo",
        )
    }
    fn step(&mut self, s: &mut State) {
        self.age += DT;
        if s.input.hit(Undo) || s.input.tap && s.input.origin.rect(689., 384., 153., 43.) {
            if let Some((grid, score)) = self.previous.take() {
                self.grid = grid;
                s.score = score;
            }
            return;
        }
        if let Some(dir) = s.input.swipe() {
            let (grid, gain) = self.slide(dir);
            if grid != self.grid {
                self.previous = Some((self.grid, s.score));
                self.grid = grid;
                s.score += gain;
                if grid.contains(&256) {
                    s.finish(true, "256 点饼干刚刚出炉", "Your 256 cookie is ready");
                    return;
                }
                self.add(s);
                if [Up, Down, Left, Right]
                    .iter()
                    .all(|&k| self.slide(k).0 == self.grid)
                {
                    s.finish(
                        false,
                        "烤盘装满了，已无可合并的饼干",
                        "No more merges available",
                    );
                }
            }
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        d.gradient(0xffedce, 0xf6c789);
        for i in 0..60 {
            let p = P((i * 139 % 958) as f32, (i * 71 % 540) as f32);
            d.line(
                p,
                p + P::polar(i as f32 * 4., 9.),
                4.,
                alpha([WHITE, 0xbf7448, 0xa95840][i % 3], 90),
            );
        }
        d.card(81., 25., 490., 490., 31., 0x935944);
        d.round(88., 32., 476., 476., 27., 0xb47153);
        for i in 0..16 {
            let p = P(155. + (i % 4) as f32 * 114., 99. + (i / 4) as f32 * 114.);
            let v = self.grid[i];
            d.round(p.0 - 53., p.1 - 53., 106., 106., 19., 0x965842);
            if v == 0 {
                continue;
            }
            let r = if i == self.last {
                44. + 6. * (self.age * 10.).min(1.)
            } else {
                50.
            };
            let c = [
                0, 0xffe5b3, 0xffca82, 0xf99a42, 0xe5673d, 0xd34a54, 0xae485d, 0x875079, 0x5d4676,
            ][v.ilog2() as usize];
            d.round(p.0 - r, p.1 - r + 4., 2. * r, 2. * r, 20., dark(c, 0.36));
            d.round(p.0 - r, p.1 - r, 2. * r, 2. * r, 20., c);
            for a in [-1., 1.] {
                for b in [-1., 1.] {
                    d.dot(p + P(a * r * 0.69, b * r * 0.68), 3., dark(c, 0.19));
                }
            }
            d.text(
                p,
                &v.to_string(),
                if v < 100 { 39. } else { 33. },
                if v <= 8 { 0x733c31 } else { WHITE },
            );
        }
        let p = P(766., 234.);
        d.text(
            P(766., 99.),
            s.t("今日目标", "Today's batch"),
            23.,
            0x6b382f,
        );
        d.dot(p, 82., 0xc57240);
        d.dot(p - P(0., 6.), 79., 0xf6ad52);
        for i in 0..11 {
            d.ngon(
                p + P::polar(i as f32 * TAU / 11., 61.),
                5. + (i % 3) as f32,
                6,
                i as f32,
                0x874c30,
            );
        }
        d.text(p, "256", 45., 0x713925);
        d.text(
            P(766., 344.),
            &format!("{}   {}", s.t("得分", "Score"), s.score),
            21.,
            0x80422d,
        );
        d.button(689., 384., 153., 43., s.t("撤销  Z", "Undo  Z"), WHITE);
    }
}

struct Triad {
    cards: [usize; 12],
    selected: Vec<usize>,
    found: usize,
    hint: Option<[usize; 3]>,
}
impl Triad {
    fn new(s: &mut State) -> Self {
        let mut game = Self {
            cards: [0; 12],
            selected: vec![],
            found: 0,
            hint: None,
        };
        game.deal(s);
        game
    }
    fn deal(&mut self, s: &mut State) {
        let mut deck = (0..27).collect::<Vec<_>>();
        loop {
            s.rng.shuffle(&mut deck);
            self.cards.copy_from_slice(&deck[..12]);
            if self.valid().is_some() {
                break;
            }
        }
    }
    fn fits(&self, ids: &[usize]) -> bool {
        [1, 3, 9].iter().all(|power| {
            ids.iter()
                .map(|&i| self.cards[i] / power % 3)
                .sum::<usize>()
                % 3
                == 0
        })
    }
    fn valid(&self) -> Option<[usize; 3]> {
        for a in 0..10 {
            for b in a + 1..11 {
                for c in b + 1..12 {
                    if self.fits(&[a, b, c]) {
                        return Some([a, b, c]);
                    }
                }
            }
        }
        None
    }
}
impl Scene for Triad {
    fn controls(&self, en: bool) -> &'static str {
        tr(
            en,
            "点击三张牌 · 颜色、形状、数量分别需全同或全异 · E 提示",
            "Pick three cards · Each attribute must be all alike or all different · E Hint",
        )
    }
    fn step(&mut self, s: &mut State) {
        let p = s.input.origin;
        if s.input.hit(Extra) || s.input.tap && p.rect(720., 362., 166., 42.) {
            self.hint = self.valid();
            return;
        }
        if s.input.tap
            && let Some(i) = p.grid(48., 50., 154., 147., 4, 3)
        {
            if self.selected.contains(&i) {
                self.selected.retain(|&k| k != i);
            } else {
                self.selected.push(i);
            }
            if self.selected.len() == 3 {
                if self.fits(&self.selected) {
                    self.found += 1;
                    self.hint = None;
                    s.burst(p, GOLD, 17);
                    if self.found == 6 {
                        s.finish(true, "完成六组星纹", "Six constellations formed");
                    } else {
                        self.deal(s);
                        s.note("组合正确", "Good set");
                    }
                } else {
                    s.note(
                        "有一项只有两张牌相同",
                        "One attribute matches only two cards",
                    );
                }
                self.selected.clear();
            }
        }
    }
    fn draw(&self, d: &mut Board, s: &State) {
        d.gradient(0x1e214e, 0x454481);
        for i in 0..145 {
            let p = P((i * 263 % 960) as f32, (i * 79 % 540) as f32);
            d.dot(
                p,
                0.5 + (i as f32 + s.elapsed).cos().abs(),
                alpha(WHITE, 128),
            );
        }
        for (k, &card) in self.cards.iter().enumerate() {
            let p = P(125. + (k % 4) as f32 * 154., 123. + (k / 4) as f32 * 147.);
            let selected = self.selected.contains(&k);
            let hint = self.hint.is_some_and(|h| h[..2].contains(&k));
            if selected || hint {
                d.round(
                    p.0 - 72.,
                    p.1 - 69.,
                    144.,
                    138.,
                    21.,
                    if hint { GOLD } else { AQUA },
                );
            }
            d.card(
                p.0 - 67.,
                p.1 - 64.,
                134.,
                128.,
                17.,
                if selected { 0xdff6e8 } else { WHITE },
            );
            let c = [0xd94354, 0x307ac7, 0x168863][card % 3];
            let n = card / 9 + 1;
            for j in 0..n {
                let center = p + P((j as f32 - (n - 1) as f32 / 2.) * 37., 0.);
                match card / 3 % 3 {
                    0 => d.star(center, 19., c),
                    1 => d.dot(center, 14.5, c),
                    _ => d.poly(
                        &[
                            center - P(0., 21.),
                            center + P(15., 0.),
                            center + P(0., 21.),
                            center - P(15., 0.),
                        ],
                        c,
                    ),
                }
            }
        }
        let x = 803.;
        d.star(P(x, 141.), 46., GOLD);
        d.text(P(x, 225.), s.t("已找到", "Sets found"), 18., WHITE);
        d.text(P(x, 283.), &format!("{} / 6", self.found), 40., AQUA);
        d.button(720., 362., 166., 42., s.t("提示两张  E", "Hint  E"), GOLD);
    }
}
#[cfg(test)]
mod board_tests {
    use super::*;
    fn setup() -> State {
        let mut s = State::new(false, 0, 5);
        s.phase = Phase::Running;
        s
    }
    #[test]
    fn docks_can_be_cleared() {
        use std::collections::{HashSet, VecDeque};
        for level in 0..4 {
            let map = Cargo::new(level);
            let mut visited = HashSet::new();
            let mut queue = VecDeque::from([map.layout.clone()]);
            let mut solved = false;
            while let Some(next) = queue.pop_front() {
                if next.crates == map.goals {
                    solved = true;
                    break;
                }
                if !visited.insert(next.clone()) {
                    continue;
                }
                for delta in [-9, -1, 1, 9] {
                    if let Some(pos) = map.after(&next, delta) {
                        queue.push_back(pos);
                    }
                }
            }
            assert!(solved, "dock {level}");
        }
    }
    #[test]
    fn unique_sudoku_and_reachable_triples() {
        let mut s = setup();
        for _ in 0..20 {
            let mut g = Sudoku::new(&mut s, 1);
            assert_eq!(Sudoku::count(&mut g.fixed), 1);
            for n in 0..36 {
                assert!(
                    !(0..36)
                        .any(|m| n != m && Sudoku::related(n, m) && g.solution[m] == g.solution[n])
                );
            }
        }
        let mut game = Triad::new(&mut s);
        for _ in 0..6 {
            for n in game.valid().unwrap() {
                s.input.tap = true;
                s.input.origin = P(80. + (n % 4) as f32 * 154., 70. + (n / 4) as f32 * 147.);
                game.step(&mut s);
            }
        }
        assert_eq!(s.phase, Phase::Won);
    }
    #[test]
    fn fuse_once_and_card_pairs() {
        let mut s = setup();
        let mut game = Fuse::new(&mut s);
        game.grid = [2, 2, 2, 2, 0, 2, 2, 4, 0, 0, 128, 128, 2, 4, 8, 16];
        assert_eq!(
            game.slide(Left).0,
            [4, 4, 0, 0, 4, 4, 0, 0, 256, 0, 0, 0, 2, 4, 8, 16]
        );
        s.input.key(Left, true);
        game.step(&mut s);
        assert_eq!(s.phase, Phase::Won);
        s = setup();
        let mut m = Memory::new(&mut s);
        for kind in 0..8 {
            for k in 0..16 {
                if m.cards[k] == kind {
                    s.input.origin = Memory::pos(k);
                    s.input.tap = true;
                    m.step(&mut s);
                }
            }
            s.input.tap = false;
            for _ in 0..46 {
                m.step(&mut s);
            }
        }
        assert_eq!(s.phase, Phase::Won);
    }
}
