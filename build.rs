fn main() {
    let out = std::path::PathBuf::from(std::env::var_os("OUT_DIR").unwrap());
    let mut gallery = String::new();
    println!("cargo:rerun-if-changed=assets/fitting");
    for (name, count) in [("people", 3), ("garments", 27), ("looks", 81)] {
        gallery.push_str(&format!(
            "pub static {}: [&[u8]; {count}] = [",
            name.to_uppercase()
        ));
        for number in 0..count {
            gallery.push_str(&format!(r#"include_bytes!(concat!(env!("CARGO_MANIFEST_DIR"), "/assets/fitting/{name}{number}.webp")),"#));
        }
        gallery.push_str("];\n");
    }
    std::fs::write(out.join("wardrobe.rs"), gallery).unwrap();
    let mut gallery =
        String::from("pub fn cover(id:&str,en:bool)->Option<&'static [u8]>{Some(match (id,en){\n");
    for (folder, en) in [("arcade", false), ("arcade-en", true)] {
        println!("cargo:rerun-if-changed=assets/{folder}");
        let mut names = Vec::new();
        for entry in std::fs::read_dir(format!("assets/{folder}")).unwrap() {
            let name = entry.unwrap().file_name().into_string().unwrap();
            if let Some(id) = name.strip_suffix(".jpg") {
                assert!(
                    id.bytes()
                        .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
                );
                names.push(id.to_owned());
            }
        }
        names.sort();
        for id in names {
            gallery.push_str(&format!(r#"("{id}",{en})=>include_bytes!(concat!(env!("CARGO_MANIFEST_DIR"),"/assets/{folder}/{id}.jpg")),"#));
        }
    }
    gallery.push_str("_=>return None})}\n");
    std::fs::write(out.join("covers.rs"), gallery).unwrap();
    #[cfg(windows)]
    {
        println!("cargo:rerun-if-changed=packaging/app.ico");
        winresource::WindowsResource::new()
            .set_icon("packaging/app.ico")
            .set("ProductName", "Little Workshop")
            .set("FileDescription", "小件工坊 · Little Workshop")
            .set("OriginalFilename", "little-workshop.exe")
            .compile()
            .expect("Windows icon and version information");
    }
}
