mod chrome;
mod library;
mod shuqi;
use serde_json::{Value, json};
use std::{
    collections::HashMap,
    env, fs,
    io::{self, Read, Write},
    net::{TcpListener, TcpStream},
    path::{Path, PathBuf},
    sync::Arc,
    time::Duration,
};
type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;
struct App {
    root: PathBuf,
    data: PathBuf,
    updates: Option<PathBuf>,
    library: library::Library,
    source: shuqi::Source,
}
struct Query(HashMap<String, String>);
impl Query {
    fn get(&self, k: &str) -> &str {
        self.0.get(k).map(String::as_str).unwrap_or("")
    }
}
fn store(path: &Path, bytes: &[u8]) -> Result<()> {
    let mut tmp = tempfile::NamedTempFile::new_in(path.parent().ok_or("无效路径")?)?;
    tmp.write_all(bytes)?;
    tmp.persist(path)?;
    Ok(())
}
fn serve(mut stream: TcpStream, app: &App) -> Result<()> {
    stream.set_read_timeout(Some(Duration::from_secs(4)))?;
    stream.set_write_timeout(Some(Duration::from_secs(15)))?;
    let mut buf = [0; 16384];
    let mut n = 0;
    let mut headers = [httparse::EMPTY_HEADER; 64];
    let mut req = httparse::Request::new(&mut headers);
    loop {
        let len = stream.read(&mut buf[n..])?;
        if len == 0 {
            return Ok(());
        }
        n += len;
        if buf[..n].windows(4).any(|p| p == b"\r\n\r\n") {
            break;
        }
    }
    if req.parse(&buf[..n])?.is_partial() {
        return Ok(());
    }
    let port = stream.local_addr()?.port();
    let mut send = |code: u16, ty: &str, body: &[u8]| -> io::Result<()> {
        let reason = match code {
            200 => "OK",
            403 => "Forbidden",
            404 => "Not Found",
            _ => "Bad Gateway",
        };
        write!(
            stream,
            "HTTP/1.1 {code} {reason}\r\nContent-Type: {ty}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\nX-Content-Type-Options: nosniff\r\n\r\n",
            body.len()
        )?;
        stream.write_all(body)
    };
    let header = |k: &str| {
        req.headers
            .iter()
            .find(|h| h.name.eq_ignore_ascii_case(k))
            .map(|h| h.value)
            .unwrap_or_default()
    };
    if req.method != Some("GET")
        || ![format!("127.0.0.1:{port}"), format!("localhost:{port}")]
            .iter()
            .any(|h| h.as_bytes() == header("Host"))
    {
        send(403, "text/plain", b"Forbidden")?;
        return Ok(());
    }
    let url = req.path.unwrap_or("/");
    let (path, params) = url.split_once('?').unwrap_or((url, ""));
    let q = Query(
        form_urlencoded::parse(params.as_bytes())
            .into_owned()
            .collect(),
    );
    let result: Result<Value> = match path {
        "/api/search" => Ok(app.library.search(&q)),
        "/api/book" => app.library.book(&q),
        "/api/shuqi" if header("X-Songjian") == b"reader" => app.source.handle(&app.data, &q),
        "/api/shuqi" => {
            send(403, "text/plain", b"Forbidden")?;
            return Ok(());
        }
        _ => {
            let name = if path == "/" {
                "index.html"
            } else {
                path.strip_prefix('/').unwrap_or("")
            };
            let mime = match name.rsplit('.').next().unwrap_or("") {
                "html" => "text/html; charset=utf-8",
                "css" => "text/css",
                "js" => "text/javascript",
                "svg" => "image/svg+xml",
                "png" => "image/png",
                _ => "",
            };
            if !mime.is_empty()
                && name
                    .bytes()
                    .all(|c| c.is_ascii_alphanumeric() || b"._-".contains(&c))
            {
                let root = app
                    .updates
                    .as_ref()
                    .filter(|p| p.join("index.html").is_file())
                    .cloned()
                    .unwrap_or_else(|| app.root.join("web"));
                if let Ok(data) = fs::read(root.join(name)) {
                    send(200, mime, &data)?;
                    return Ok(());
                }
            }
            send(404, "text/plain", b"Not Found")?;
            return Ok(());
        }
    };
    let (code, v) = match result {
        Ok(v) => (200, v),
        Err(e) => (502, json!({"error":e.to_string()})),
    };
    send(
        code,
        "application/json; charset=utf-8",
        &serde_json::to_vec(&v)?,
    )?;
    Ok(())
}
fn main() -> Result<()> {
    let root = env::var_os("WX_RESOURCES")
        .map(PathBuf::from)
        .unwrap_or(env::current_dir()?);
    let data = env::var_os("WX_DATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| root.join("data"));
    let updates = env::var_os("WX_UPDATES").map(|p| PathBuf::from(p).join("active"));
    let port = env::var("WX_PORT")
        .unwrap_or_else(|_| "18763".into())
        .parse::<u16>()?;
    let listener = TcpListener::bind(("127.0.0.1", port))?;
    let library = library::Library::new(&root.join("data"), data.join("books"))?;
    let app = Arc::new(App {
        root,
        data,
        updates,
        library,
        source: Default::default(),
    });
    if !env::args().any(|a| a == "--quiet") {
        let _ = std::process::Command::new("/usr/bin/open")
            .arg(format!("http://127.0.0.1:{port}/"))
            .spawn();
    }
    for _ in 0..8 {
        let app = Arc::clone(&app);
        let socket = listener.try_clone()?;
        std::thread::spawn(move || {
            for stream in socket.incoming().flatten() {
                let _ = serve(stream, &app);
            }
        });
    }
    loop {
        std::thread::park()
    }
}
