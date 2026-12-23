//! Read-only, in-process asset origin. A loopback HTTP origin supplies secure-context
//! Web APIs (including SubtleCrypto) consistently across the three system WebViews.
use std::{io, net::Ipv4Addr, sync::Arc, thread};

use anyhow::{Context, Result, anyhow};
use tiny_http::{Header, Method, Request, Response, Server, StatusCode};
use uuid::Uuid;

type Resource = (&'static str, &'static str, &'static [u8]);
static FILES: &[Resource] = include!("../build/assets.rs");

pub struct LocalSite {
    pub origin: String,
    pub root: String,
    server: Arc<Server>,
}

fn resource(name: &str) -> Option<&'static Resource> {
    let name = name.split('?').next()?;
    FILES
        .binary_search_by_key(&name, |f| f.0)
        .ok()
        .map(|i| &FILES[i])
}

fn path_resource<'a>(url: &'a str, prefix: &str) -> Option<&'static Resource> {
    let path = url.strip_prefix(prefix)?;
    resource(path)
}

fn header(k: &str, v: &str) -> Header {
    Header::from_bytes(k, v).expect("valid constant header")
}

fn answer(request: Request, authority: &str, prefix: &str) -> io::Result<()> {
    let local = request
        .headers()
        .iter()
        .filter(|h| h.field.equiv("Host"))
        .map(|h| h.value.as_str())
        .eq([authority]);
    if !local || !matches!(*request.method(), Method::Get | Method::Head) {
        return request.respond(Response::empty(StatusCode(403)));
    }
    let Some((name, mime, bytes)) = path_resource(request.url(), prefix) else {
        return request.respond(Response::empty(StatusCode(404)));
    };
    let framing = if *name == "desktop.html" {
        "DENY"
    } else {
        "SAMEORIGIN"
    };
    let response = Response::new(
        StatusCode(200),
        vec![
            header("Content-Type", mime),
            header("Content-Encoding", "gzip"),
            header("Cache-Control", "no-store"),
            header("X-Content-Type-Options", "nosniff"),
            header("X-Frame-Options", framing),
            header("Cross-Origin-Resource-Policy", "same-origin"),
            header("Referrer-Policy", "no-referrer"),
        ],
        io::Cursor::new(*bytes),
        Some(bytes.len()),
        None,
    );
    request.respond(response)
}

impl LocalSite {
    pub fn start() -> Result<Self> {
        let server = Arc::new(Server::http((Ipv4Addr::LOCALHOST, 0)).map_err(|e| anyhow!(e))?);
        let address = server
            .server_addr()
            .to_ip()
            .context("local address is missing")?;
        let authority = address.to_string();
        let origin = format!("http://{authority}");
        let prefix = format!("/{}/", Uuid::new_v4().simple());
        let root = format!("{origin}{prefix}");
        let serving = server.clone();
        thread::Builder::new()
            .name("workshop-assets".into())
            .spawn(move || {
                // No filesystem fallback, CORS, uploads or general-purpose request forwarding.
                for req in serving.incoming_requests() {
                    let _ = answer(req, &authority, &prefix);
                }
            })?;
        Ok(Self {
            origin,
            root,
            server,
        })
    }
}

impl Drop for LocalSite {
    fn drop(&mut self) {
        self.server.unblock();
    }
}

pub fn is_internal(url: &str, base: &str) -> bool {
    let Some(name) = url.strip_prefix(base) else {
        return false;
    };
    let name = name.split('#').next().unwrap_or_default();
    resource(name).is_some_and(|(file, _, _)| file.ends_with(".html") || *file == "licenses.txt")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        io::{Read, Write},
        net::TcpStream,
    };

    #[test]
    fn exact_catalog_and_navigation() {
        assert!(FILES.windows(2).all(|pair| pair[0].0 < pair[1].0));
        let base = "http://127.0.0.1:1234/scoped/";
        for name in [
            "desktop.html",
            "en-pdf-merge.html",
            "games.html#3d",
            "licenses.txt",
        ] {
            assert!(is_internal(&format!("{base}{name}"), base));
        }
        for name in [
            "../desktop.html",
            "%2e%2e/a",
            "desktop.js",
            "secret",
            "/etc/passwd",
        ] {
            assert!(!is_internal(&format!("{base}{name}"), base));
        }
        assert!(!is_internal("https://external.example/desktop.html", base));
        assert!(
            FILES
                .iter()
                .all(|(_, _, data)| data.starts_with(&[0x1f, 0x8b]))
        );
    }

    #[test]
    fn only_get_or_head_under_this_session_on_loopback() {
        let site = LocalSite::start().unwrap();
        let authority = site.origin.strip_prefix("http://").unwrap();
        let prefix = site.root.strip_prefix(site.origin.as_str()).unwrap();
        let request = |method: &str, path: &str, host: &str| {
            let mut conn = TcpStream::connect(authority).unwrap();
            write!(
                conn,
                "{method} {path} HTTP/1.1\r\nHost: {host}\r\nConnection: close\r\n\r\n"
            )
            .unwrap();
            let mut received = Vec::new();
            conn.read_to_end(&mut received).unwrap();
            String::from_utf8_lossy(&received).into_owned()
        };
        let path = format!("{prefix}desktop.html");
        let reply = request("GET", &path, authority);
        assert!(reply.starts_with("HTTP/1.1 200"));
        assert!(reply.contains("Content-Encoding: gzip"));
        assert!(reply.contains("X-Frame-Options: DENY"));
        assert!(request("HEAD", &path, authority).ends_with("\r\n\r\n"));
        assert!(request("POST", &path, authority).starts_with("HTTP/1.1 403"));
        assert!(request("GET", &path, "external.example").starts_with("HTTP/1.1 403"));
        assert!(request("GET", "/desktop.html", authority).starts_with("HTTP/1.1 404"));
    }
}
