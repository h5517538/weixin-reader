use super::*;
use std::{sync::Mutex, time::Instant};
#[derive(Default)]
pub struct Source {
    locks: [Mutex<()>; 19],
    search: Mutex<HashMap<String, (Instant, Value)>>,
    slots: [Mutex<()>; 3],
}
fn digits(s: &str, max: usize) -> bool {
    !s.is_empty() && s.len() <= max && s.bytes().all(|b| b.is_ascii_digit())
}
fn cached(path: &Path) -> Option<Value> {
    serde_json::from_slice(&fs::read(path).ok()?).ok()
}
fn matches_title(a: &Value, b: &Value) -> bool {
    if let (Some(a), Some(b)) = (a.as_str(), b.as_str()) {
        return a.split_whitespace().collect::<String>()
            == b.split_whitespace().collect::<String>();
    }
    false
}
impl Source {
    fn read(&self, args: Value) -> Result<Value> {
        let _slot = self
            .slots
            .iter()
            .find_map(|m| m.try_lock().ok())
            .ok_or("书旗正在加载，请稍后重试")?;
        chrome::read(args)
    }
    pub fn handle(&self, data: &Path, q: &Query) -> Result<Value> {
        let id = q.get("id");
        if matches!(id, "search" | "resolve") {
            let query = q.get("q").trim();
            let title = q.get("title");
            let author = q.get("author");
            if query.is_empty()
                || query.chars().count() > 200
                || title.chars().count() > 500
                || author.chars().count() > 200
            {
                return Err("请输入有效的书名或作者".into());
            }
            let args = json!({"id":id,"q":query,"title":title,"author":author});
            let key = args.to_string();
            if let Some((time, hit)) = self.search.lock().unwrap().get(&key)
                && time.elapsed().as_secs() < 600
            {
                return Ok(hit.clone());
            }
            let result = self.read(args)?;
            let mut search = self.search.lock().unwrap();
            if search.len() >= 128 {
                search.clear()
            }
            search.insert(key, (Instant::now(), result.clone()));
            return Ok(result);
        }
        let book = match q.get("book") {
            "" => "8954616",
            s => s,
        };
        if !digits(book, 14) || (id != "catalog" && !digits(id, 5)) {
            return Err("无效的书号或章节号".into());
        }
        let _guard = self.locks[book.parse::<usize>()? % 19].lock().unwrap();
        let dir = data.join("shuqi").join(book);
        fs::create_dir_all(&dir)?;
        let path = dir.join("catalog.json");
        let old = cached(&path);
        let fresh = path
            .metadata()
            .and_then(|m| m.modified())
            .ok()
            .and_then(|t| t.elapsed().ok())
            .is_some_and(|d| d.as_secs() < 21600);
        let mut catalog = match old {
            Some(v) if fresh => v,
            old => match self.read(json!({"id":"catalog","book":book})) {
                Ok(v) if v["titles"].as_array().is_some_and(|a| !a.is_empty()) => {
                    store(&path, &serde_json::to_vec(&v)?)?;
                    v
                }
                _ => old.ok_or("书旗目录暂时不可用，请稍后再试")?,
            },
        };
        let titles = catalog["titles"].as_array().ok_or("目录格式错误")?;
        if id == "catalog" {
            let mut chapters = json!({});
            for entry in fs::read_dir(&dir)?.flatten() {
                let path = entry.path();
                if path.extension().and_then(|s| s.to_str()) != Some("json") {
                    continue;
                }
                let Some(k) = path.file_stem().and_then(|s| s.to_str()) else {
                    continue;
                };
                if digits(k, 5)
                    && let Some(expected) = titles.get(k.parse::<usize>()?)
                    && let Some(chapter) = cached(&path)
                    && matches_title(expected, &chapter["name"])
                {
                    chapters[k] = chapter
                }
            }
            catalog["cached"] = chapters;
            return Ok(catalog);
        }
        let expected = titles.get(id.parse::<usize>()?).ok_or("章节不存在")?;
        let path = dir.join(format!("{id}.json"));
        if let Some(v) = cached(&path)
            && matches_title(expected, &v["name"])
        {
            return Ok(v);
        }
        let chapter = self.read(json!({"book":book,"id":id}))?;
        if !matches_title(expected, &chapter["name"]) {
            return Err("目录有更新，请刷新书旗目录。".into());
        }
        store(&path, &serde_json::to_vec(&chapter)?)?;
        Ok(chapter)
    }
}
#[test]
fn identifiers() {
    assert!(digits("8954616", 14));
    assert!(!digits("../1", 14));
    assert!(!digits("", 5))
}
