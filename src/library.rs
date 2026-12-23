const PICKS: &[(&str, &str, &str)] = &[
    ("23962", "西游记", "吴承恩"),
    ("24264", "红楼梦", "曹雪芹"),
    ("25192", "浮生六记", "沈复"),
    ("23950", "三国演义", "罗贯中"),
    ("51828", "聊斋志异", "蒲松龄"),
    ("23863", "水浒传", "施耐庵"),
    ("27166", "呐喊", "鲁迅"),
    ("24032", "儒林外史", "吴敬梓"),
    ("23910", "封神演义", "许仲琳"),
    ("23818", "镜花缘", "李汝珍"),
];
use super::*;
use flate2::read::GzDecoder;
const POEMS: &[(&str, &str, &str, &str)] = &[
    ("tang", "唐诗三百首", "蘅塘退士 编", "唐诗三百首"),
    ("shi", "诗经", "佚名", "shijing"),
    ("lun", "论语", "孔子及其弟子", "lunyu"),
];
struct Book {
    id: String,
    title: String,
    author: String,
    lang: String,
    key: String,
    poem: Option<String>,
}
impl Book {
    fn source(&self) -> &str {
        if self.poem.is_some() {
            "中文诗词库"
        } else {
            "古登堡计划"
        }
    }
}
pub struct Library {
    books: Vec<Book>,
    table: HashMap<char, char>,
    cache: PathBuf,
}
impl Library {
    fn simple(&self, s: &str) -> String {
        s.chars()
            .map(|c| *self.table.get(&c).unwrap_or(&c))
            .collect()
    }
    pub fn new(root: &Path, cache: PathBuf) -> Result<Self> {
        fs::create_dir_all(&cache)?;
        let table = fs::read_to_string(root.join("opencc-TSCharacters.txt"))?
            .lines()
            .filter(|s| !s.starts_with('#'))
            .filter_map(|line| {
                let mut fields = line.split_whitespace();
                Some((
                    fields.next()?.chars().next()?,
                    fields.next()?.chars().next()?,
                ))
            })
            .collect();
        let mut lib = Self {
            books: vec![],
            table,
            cache,
        };
        for &(id, title, author, file) in POEMS {
            let rows: Vec<Value> =
                serde_json::from_slice(&fs::read(root.join(format!("{file}.json")))?)?;
            let mut key = format!("{title}{author}");
            let mut text = vec![];
            for r in rows {
                let name = r["title"]
                    .as_str()
                    .or_else(|| r["chapter"].as_str())
                    .unwrap_or_default();
                let a = r["author"].as_str().unwrap_or_default();
                key.push_str(&format!(" {name}{a}"));
                let paras = r["paragraphs"]
                    .as_array()
                    .or_else(|| r["content"].as_array())
                    .ok_or("诗文格式错误")?
                    .iter()
                    .filter_map(Value::as_str)
                    .collect::<Vec<_>>()
                    .join("\n\n");
                text.push(format!("§ {name}  {a}\n\n{paras}"));
            }
            lib.books.push(Book {
                id: id.into(),
                title: title.into(),
                author: author.into(),
                lang: "zh".into(),
                key: lib.simple(&key).to_lowercase(),
                poem: Some(text.join("\n\n")),
            });
        }
        let mut raw = Vec::new();
        GzDecoder::new(fs::File::open(root.join("catalog.gz"))?).read_to_end(&mut raw)?;
        let rows: Vec<[String; 4]> = serde_json::from_slice(&raw)?;
        for [id, t, a, lang] in rows {
            let (title, author) = PICKS
                .iter()
                .find(|r| r.0 == id)
                .map(|r| (r.1.to_owned(), r.2.to_owned()))
                .unwrap_or_else(|| (lib.simple(&t), a.clone()));
            let key = lib.simple(&format!("{title}{author}{t}{a}")).to_lowercase();
            lib.books.push(Book {
                id,
                title,
                author,
                lang,
                key,
                poem: None,
            });
        }
        lib.books.sort_by_cached_key(|b| {
            PICKS.iter().position(|p| p.0 == b.id).unwrap_or(
                PICKS.len() + usize::from(b.poem.is_none()) + usize::from(b.lang != "zh"),
            )
        });
        Ok(lib)
    }
    fn path(&self, b: &Book) -> PathBuf {
        self.cache.join(format!("{}.txt", b.id))
    }
    fn cached(&self, b: &Book) -> bool {
        b.poem.is_some() || self.path(b).is_file()
    }
    fn meta(&self, b: &Book) -> Value {
        json!({"id":b.id,"title":b.title,"author":if b.author.is_empty(){"佚名"}else{&b.author},"lang":b.lang,"source":b.source(),"cached":self.cached(b)})
    }
    pub fn search(&self, q: &Query) -> Value {
        let key = self.simple(q.get("q").trim()).to_lowercase();
        let src = q.get("src");
        let start = q.get("start").parse::<usize>().unwrap_or(0);
        let mut count = 0;
        let mut rows = vec![];
        let offline = !q.get("offline").is_empty();
        let files: std::collections::HashSet<_> = if offline {
            fs::read_dir(&self.cache)
                .into_iter()
                .flatten()
                .flatten()
                .filter_map(|e| e.path().file_stem()?.to_str().map(String::from))
                .collect()
        } else {
            Default::default()
        };
        for b in &self.books {
            if (src.is_empty() || src == b.source())
                && (!offline || b.poem.is_some() || files.contains(&b.id))
                && b.key.contains(&key)
            {
                if count >= start && rows.len() < 48 {
                    rows.push(self.meta(b))
                }
                count += 1;
            }
        }
        json!({"books":rows,"count":count,"total":self.books.len()})
    }
    fn gutenberg(&self, b: &Book) -> Result<String> {
        let path = self.path(b);
        if let Ok(s) = fs::read_to_string(&path)
            && let Some(text) = extract(&s.replace("\r\n", "\n").replace('\r', "\n"))
        {
            return Ok(text);
        }
        let i = &b.id;
        for url in [
            format!("https://www.gutenberg.org/cache/epub/{i}/pg{i}.txt"),
            format!("https://www.gutenberg.org/files/{i}/{i}-0.txt"),
        ] {
            let output = std::process::Command::new("/usr/bin/curl")
                .args([
                    "-q",
                    "-fsSL",
                    "--proto",
                    "=https",
                    "--max-time",
                    "50",
                    "--max-filesize",
                    "30000000",
                    &url,
                ])
                .output()?;
            if !output.status.success() {
                continue;
            }
            let full = String::from_utf8_lossy(&output.stdout)
                .trim_start_matches('\u{feff}')
                .replace('\r', "");
            if let Some(text) = extract(&full) {
                store(&path, full.as_bytes())?;
                return Ok(text);
            }
        }
        Err("未取得完整的 UTF-8 正文，请稍后再试或打开原站。".into())
    }
    pub fn book(&self, q: &Query) -> Result<Value> {
        let b = self
            .books
            .iter()
            .find(|b| b.id == q.get("id"))
            .ok_or("书目不存在")?;
        let mut text = match &b.poem {
            Some(s) => s.clone(),
            None => self.gutenberg(b)?,
        };
        if q.get("original").is_empty() {
            text = self.simple(&text)
        }
        Ok(json!({"book":self.meta(b),"text":text}))
    }
}
fn extract(s: &str) -> Option<String> {
    let upper = s.to_ascii_uppercase();
    let end = upper
        .rfind("*** END OF")
        .or_else(|| upper.rfind("***END OF"))?;
    if !upper[end..].lines().next()?.contains("PROJECT GUTENBERG") {
        return None;
    }
    let begin = upper[..end]
        .find("*** START OF")
        .or_else(|| upper[..end].find("***START OF"))
        .and_then(|i| upper[i + 3..end].find("***").map(|j| i + 6 + j))
        .unwrap_or(0);
    let mut body = &s[begin..end];
    while body.trim_start().starts_with("Language:") || body.trim_start().starts_with("Produced by")
    {
        body = body.trim_start().split_once('\n')?.1
    }
    Some(body.to_string())
}
#[test]
fn complete_books_only() {
    assert_eq!(extract("*** START OF THE PROJECT GUTENBERG EBOOK X ***正文*** END OF THE PROJECT GUTENBERG EBOOK X ***").as_deref(),Some("正文"));
    assert!(extract("没有结束标记").is_none());
}

#[test]
fn legacy_cache_and_poetry() -> Result<()> {
    let tmp = tempfile::tempdir()?;
    let lib = Library::new(Path::new("data"), tmp.path().to_owned())?;
    let q = |k: &str, v: &str| Query(HashMap::from([(k.into(), v.into())]));
    assert_eq!(lib.search(&q("q", "紅樓夢"))["books"][0]["id"], "24264");
    assert_eq!(lib.search(&q("offline", "1"))["count"], 3);
    fs::write(
        tmp.path().join("23962.txt"),
        "*** START OF THE PROJECT GUTENBERG EBOOK X ***\r\n閱讀\r\n*** END OF THE PROJECT GUTENBERG EBOOK X ***",
    )?;
    assert_eq!(lib.book(&q("id", "23962"))?["text"], "\n阅读\n");
    assert!(
        lib.book(&q("id", "shi"))?["text"]
            .as_str()
            .unwrap()
            .contains("关关雎鸠")
    );
    Ok(())
}
