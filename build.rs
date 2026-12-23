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
