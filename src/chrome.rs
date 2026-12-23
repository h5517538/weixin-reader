// Chrome's debugging pipe is private to this child. No TCP debugging port or user profile.
use super::*;
use std::{
    io::{BufRead, BufReader},
    os::{
        fd::OwnedFd,
        unix::{net::UnixStream, process::CommandExt},
    },
    process::{Child, Command, Stdio},
    time::Instant,
};
struct Chrome {
    child: Child,
    input: BufReader<UnixStream>,
    output: UnixStream,
    seq: u64,
    session: Value,
    deadline: Instant,
    _profile: tempfile::TempDir,
}
impl Drop for Chrome {
    fn drop(&mut self) {
        let _ = self
            .output
            .write_all(b"{\"id\":99999,\"method\":\"Browser.close\"}\0");
        for _ in 0..30 {
            if matches!(self.child.try_wait(), Ok(Some(_))) {
                return;
            }
            std::thread::sleep(Duration::from_millis(20))
        }
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}
impl Chrome {
    fn start() -> Result<Self> {
        let profile = tempfile::tempdir()?;
        let (output, child_in) = UnixStream::pair()?;
        let (input, child_out) = UnixStream::pair()?;
        output.set_write_timeout(Some(Duration::from_secs(3)))?;
        let mut cmd = Command::new("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
        cmd.args([
            "--headless",
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-background-networking",
            "--disable-extensions",
            "--remote-debugging-pipe",
            "--window-size=1280,900",
        ])
        .arg(format!("--user-data-dir={}", profile.path().display()))
        .arg("about:blank")
        .stdin(Stdio::from(OwnedFd::from(child_in)))
        .stdout(Stdio::from(OwnedFd::from(child_out)))
        .stderr(Stdio::null());
        // SAFETY: the child only calls async-signal-safe dup2 before exec.
        unsafe {
            cmd.pre_exec(|| {
                for (old, new) in [(0, 3), (1, 4), (2, 1), (2, 0)] {
                    if libc::dup2(old, new) < 0 {
                        return Err(io::Error::last_os_error());
                    }
                }
                Ok(())
            });
        }
        let child = cmd
            .spawn()
            .map_err(|_| "无法启动 Google Chrome，请确认已安装到应用程序目录。")?;
        Ok(Self {
            child,
            input: BufReader::new(input),
            output,
            seq: 0,
            session: Value::Null,
            deadline: Instant::now() + Duration::from_secs(50),
            _profile: profile,
        })
    }
    fn call(&mut self, method: &str, params: Value) -> Result<Value> {
        self.seq += 1;
        let mut req = json!({"id":self.seq,"method":method,"params":params});
        if !self.session.is_null() {
            req["sessionId"] = self.session.clone()
        }
        let mut data = serde_json::to_vec(&req)?;
        data.push(0);
        self.output.write_all(&data)?;
        loop {
            let left = self
                .deadline
                .checked_duration_since(Instant::now())
                .ok_or("书旗响应超时")?;
            self.input.get_ref().set_read_timeout(Some(left))?;
            data.clear();
            if self
                .input
                .by_ref()
                .take(8_000_000)
                .read_until(0, &mut data)?
                == 0
                || data.pop() != Some(0)
            {
                return Err("Chrome 连接已中断".into());
            }
            let mut msg: Value = serde_json::from_slice(&data)?;
            if msg["id"] != self.seq {
                continue;
            }
            if !msg["error"].is_null() {
                if cfg!(debug_assertions) {
                    eprintln!("{} {}", method, msg["error"])
                }
                return Err("书旗页面暂时无法响应".into());
            }
            return Ok(msg["result"].take());
        }
    }
    fn eval(&mut self, expr: &str) -> Result<Value> {
        let mut response = self.call(
            "Runtime.evaluate",
            json!({"expression":expr,"awaitPromise":true,"returnByValue":true}),
        )?;
        if !response["exceptionDetails"].is_null() {
            let details = response["exceptionDetails"]["exception"]["description"]
                .as_str()
                .unwrap_or("");
            if cfg!(debug_assertions) {
                eprintln!("{}", details.lines().next().unwrap_or(""))
            }
            return Err("书旗页面加载失败，请稍后重试或打开原站。".into());
        }
        Ok(response["result"]["value"].take())
    }
}
pub fn read(args: Value) -> Result<Value> {
    let mut c = Chrome::start()?;
    let target = c.call("Target.createTarget", json!({"url":"about:blank"}))?;
    c.session = c.call(
        "Target.attachToTarget",
        json!({"targetId":target["targetId"],"flatten":true}),
    )?["sessionId"]
        .take();
    let url = if args["q"].is_string() {
        "https://t.shuqi.com/search?history=%2F".to_string()
    } else {
        format!(
            "https://t.shuqi.com/catalog/{}/",
            args["book"].as_str().ok_or("书号错误")?
        )
    };
    c.call("Page.navigate", json!({"url":url}))?;
    let js = include_str!("shuqi.js");
    let mut submitted = None;
    for attempt in 0..180 {
        std::thread::sleep(Duration::from_millis(100));
        if c.eval("location.origin==='https://t.shuqi.com' && document.readyState!=='loading'")
            .unwrap_or(Value::Null)
            != true
        {
            continue;
        }
        if args["q"].is_string() && submitted.is_none() {
            if c.eval("document.readyState==='complete' && !!document.querySelector('input[type=search]')")? != true {continue}
            std::thread::sleep(Duration::from_millis(550));
            let submit = r#"async q => {
                const input = [...document.querySelectorAll('input[type=search]')].find(el=>el.getClientRects().length)
                if (!input) return false
                input.focus()
                input.value=q
                input.dispatchEvent(new Event('input',{bubbles:true}))
                await new Promise(resolve=>setTimeout(resolve,100))
                for (const type of ['keydown','keypress','keyup']) {
                    input.dispatchEvent(new KeyboardEvent(type,{key:'Enter',code:'Enter',keyCode:13,which:13,bubbles:true}))
                }
                return true
            }"#;
            if c.eval(&format!("({submit})({})", args["q"]))? != true {
                continue;
            }
        }
        if args["q"].is_string() {
            let first = *submitted.get_or_insert(attempt);
            if attempt-first>=25 && c.eval("location.pathname==='/search' && document.querySelector('input[type=search]')?.value===''")?==true{
                submitted=None;
                continue
            }
            if c.eval(r#"!!document.querySelector('.search-list .search-item .book-title') || /未找到|暂无搜索结果|没有搜到|没有找到/.test(document.body.innerText)"#).ok()!=Some(Value::Bool(true)){continue}
        }
        let data = c.eval(&format!("({js})({args})"))?;
        if data["navigating"] == true {
            for _ in 0..100 {
                std::thread::sleep(Duration::from_millis(100));
                if let Ok(Value::String(book))=c.eval(r"location.origin==='https://t.shuqi.com' && location.pathname.match(/^\/(?:book|cover)\/(\d+)/)?.[1]") {
                    return Ok(json!({"book":book}))
                }
            }
            return Err("无法确认书号，请重新搜索".into());
        }
        if data.is_null() {
            continue;
        }
        return Ok(data);
    }
    Err("书旗页面响应超时".into())
}
