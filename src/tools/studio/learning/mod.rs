use super::*;
use serde_json::{Value, json};
use std::io::Read;
mod rules;
pub use rules::{Game, Style};
fn build(j: &Job) -> Result<Game> {
    let mode = j.required("gaMode")?;
    let name = match mode {
        "star-route" => j.t("星际寻路", "Star route"),
        "binary-signal" => j.t("信号校准", "Signal lock"),
        "match-pairs" => j.t("知识配对", "Match pairs"),
        _ => bail!("玩法无效 / Unknown game"),
    };
    ensure!(
        matches!(j.get("level"), "hard" | "easy"),
        "难度无效 / Unknown level"
    );
    let title = match j.get("gaTitle").trim() {
        "" => name,
        s => s,
    };
    ensure!(
        title.chars().count() <= 48 && !title.chars().any(char::is_control),
        "游戏名称最多 48 字 / Use a title of up to 48 characters"
    );
    let mut pairs: Vec<[String; 2]> = vec![];
    if mode == "match-pairs" {
        for row in j
            .get("gaPairs")
            .lines()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            let sides = row
                .split(['=', '＝', '\t'])
                .map(str::trim)
                .collect::<Vec<_>>();
            ensure!(
                sides.len() == 2
                    && sides.iter().all(|v| (1..=20).contains(&v.chars().count())
                        && !v.chars().any(char::is_control)),
                "每行填写一组，每项 1 到 20 字 / Use term = answer, up to 20 characters per side"
            );
            ensure!(
                !pairs.iter().any(|p| p[0] == sides[0] || p[1] == sides[1]),
                "同一列的词不能重复 / Duplicate terms"
            );
            pairs.push([sides[0].to_owned(), sides[1].to_owned()]);
            ensure!(pairs.len() <= 6, "最多 6 组词卡 / Up to six pairs");
        }
        ensure!(pairs.len() >= 2, "至少 2 组词卡 / At least two pairs");
    }
    Ok(Game::new(
        mode,
        title,
        j.get("level") == "hard",
        j.lang == 1,
        pairs,
    ))
}
fn standalone(g: &Game) -> String {
    let mut source = include_str!("rules.rs").to_owned();
    source.push_str("\nfn main(){\n");
    let pairs = g
        .pairs
        .iter()
        .map(|[a, b]| format!("[{a:?}.to_owned(),{b:?}.to_owned()]"))
        .collect::<Vec<_>>()
        .join(", ");
    source.push_str(&format!(
        "    let mut g=Game::new({:?},{:?},{},{},vec![{}]);\n",
        g.mode, g.title, g.hard, g.en, pairs
    ));
    source.push_str(r#"    loop{
        println!("\n{}    {}\n{}",g.title,g.status(),g.goal());
        for (i,t) in g.tiles().iter().enumerate(){
            let mark=match t.style{Style::Active=>"*",Style::Done=>"+",_=>" "};
            print!("{:>2} {}{:<7} ",i+1,mark,t.text);
            if (i+1)%g.cols()==0{println!();}
        }
        println!("{}",g.note);
        if g.won{break}
        println!("{}",if g.en{"Number to play, u undo, r reset, q quit"}else{"输入编号操作，u 撤销，r 重来，q 退出"});
        let mut input=String::new();
        if std::io::stdin().read_line(&mut input).unwrap_or(0)==0{break}
        match input.trim(){
            "q"=>break,"u"=>g.undo(),"r"=>g.restart(),
            value=>if let Ok(n)=value.parse::<usize>(){if n>0{g.press(n-1)}}
        }
    }
}
"#);
    source
}
pub fn reopen(file: &FileData, lang: usize) -> Result<Job> {
    ensure!(
        file.bytes.len() <= 4_000_000,
        "项目过大 / Project too large"
    );
    let mut z = zip::ZipArchive::new(Cursor::new(file.bytes.as_slice()))
        .context("请选择小件工坊导出的游戏 ZIP / Select an exported project")?;
    let mut config = Vec::new();
    z.by_name("game/project.json")
        .context("未找到游戏配置 / Missing game configuration")?
        .take(65537)
        .read_to_end(&mut config)?;
    ensure!(
        config.len() <= 65536,
        "项目配置太大 / Configuration too large"
    );
    let v: Value = serde_json::from_slice(&config)?;
    let mut j = Job::new("game-anything", lang, false);
    ensure!(v["version"] == 1, "不支持的项目版本 / Unsupported version");
    for name in ["gaMode", "gaTitle", "gaPairs", "level"] {
        if let Some(s) = v[name].as_str() {
            j.set(name, s);
        }
    }
    build(&j)?;
    Ok(j)
}
pub(super) fn create(j: &Job) -> Result<Product> {
    let game = build(j)?;
    let lang = j.t("zh-CN", "en");
    let mut manifest = json!({"id":game.mode,"title":game.title,"version":"1.0.0","entry":"game/main.rs",
        "genre":j.t("益智","Puzzle"),"knowledgeGoal":game.goal(),"i18n":{"locales":[lang],"default":lang}});
    if game.mode != "star-route" {
        manifest["world"] = json!({"layout":"non-spatial"});
    }
    let (topic, goals) = match game.mode.as_str() {
        "star-route" => (
            j.t("路径规划", "Path planning"),
            [
                j.t("避开障碍", "Avoid rocks"),
                j.t("收集星星", "Collect the stars"),
                j.t("到达终点", "Reach the portal"),
            ],
        ),
        "binary-signal" => (
            j.t("二进制", "Binary numbers"),
            [
                j.t("开启第一个开关", "Flip the first bit"),
                j.t("组合位权", "Combine bit values"),
                j.t("锁定全部信号", "Lock all signals"),
            ],
        ),
        _ => (
            j.t("词卡", "Flashcards"),
            [
                j.t("选择一个词", "Choose a term"),
                j.t("找出同义卡", "Match its partner"),
                j.t("配对所有词卡", "Match all pairs"),
            ],
        ),
    };
    let beats=(0..3).map(|i|json!({"id":(["start","practice","finish"][i]),"kind":(["teach","practise","test"][i]),
        "intendedDifficulty":i+if game.hard{2}else{1},"rules":[],"newConcepts":if i==0{vec![topic]}else{vec![]},"goal":goals[i]})).collect::<Vec<_>>();
    let project = json!({"version":1,"gaMode":game.mode,"gaTitle":game.title,"level":j.get("level"),
        "gaPairs":if game.mode=="match-pairs"{j.get("gaPairs")}else{""}});
    let manual=j.t("# 小件工坊学习游戏\n\n在「Game-Anything 游戏创作」中选择这个 ZIP，直接试玩或编辑游戏。\n\n项目的核心规则和命令行版位于 `game/main.rs`。如果已安装 Rust 1.88 或以上，解压后在目录中执行以下命令。数字键选择格子，输入 r 重来，输入 q 退出。\n",
        "# Little Workshop learning game\n\nOpen this ZIP in Game-Anything studio to play or edit the project.\n\nThe same rules and a standalone command-line player are in `game/main.rs`. With Rust 1.88 or newer, extract the ZIP and run the following commands. Enter a tile number to play, r to restart or q to exit.\n");
    let guide =
        format!("{manual}\n```sh\nrustc --edition 2024 game/main.rs -o play\n./play\n```\n");
    let data = archive(vec![
        FileData::new("ga.json", serde_json::to_vec_pretty(&manifest)?),
        FileData::new(
            "design/levels.json",
            serde_json::to_vec_pretty(&json!({"version":1,"beats":beats}))?,
        ),
        FileData::new("game/main.rs", standalone(&game)),
        FileData::new("game/project.json", serde_json::to_vec_pretty(&project)?),
        FileData::new("RUN.md", guide),
    ])?;
    let mut out = Product::binary(
        format!("{}.zip", game.mode),
        data,
        j.t(
            "可在此试玩，也可重新打开 ZIP 继续编辑。",
            "Play here or reopen the ZIP to edit.",
        ),
    );
    out.game = Some(game);
    Ok(out)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn export_and_play_all_modes() -> Result<()> {
        for hard in [false, true] {
            for mode in ["star-route", "binary-signal", "match-pairs"] {
                let mut j = Job::sample("game-anything", 0)?;
                j.set("gaMode", mode);
                j.set("level", if hard { "hard" } else { "easy" });
                j.set("gaTitle", "Play \"hello\"!");
                let result = create(&j)?;
                let same = reopen(&result.output, 0)?;
                let mut g = build(&same)?;
                assert_eq!(g.title, "Play \"hello\"!");
                assert_eq!(g.mode, mode);
                assert_eq!(g.hard, hard);
                match mode {
                    "star-route" => {
                        let route: &[usize] = if hard {
                            &[12, 13, 7, 1, 0, 1, 7, 8, 9, 15, 21, 20, 21, 15, 9, 3, 4, 5]
                        } else {
                            &[19, 13, 14, 8, 14, 15, 16, 10, 11, 5]
                        };
                        for &n in route {
                            g.press(n);
                        }
                    }
                    "binary-signal" => {
                        for goal in if hard { [23, 42, 53] } else { [5, 10, 13] } {
                            for (n, t) in g.tiles().iter().enumerate() {
                                if t.text.parse::<usize>()? & goal != 0 {
                                    g.press(n)
                                }
                            }
                        }
                    }
                    _ => {
                        for (i, pair) in g.pairs.clone().iter().enumerate() {
                            g.press(i * 2);
                            let pos = g.tiles().iter().position(|t| t.text == pair[1]).unwrap();
                            g.press(pos);
                        }
                    }
                }
                assert!(g.won, "{g:?}");
                g.restart();
                assert!(!g.won);
            }
        }
        Ok(())
    }
}
