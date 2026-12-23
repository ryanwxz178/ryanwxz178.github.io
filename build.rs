use std::{env, fs};

fn main() {
    println!("cargo:rerun-if-changed=build/assets.rs");
    println!("cargo:rerun-if-changed=build/embedded");
    println!("cargo:rerun-if-changed=build/version");
    let version =
        fs::read_to_string("build/version").expect("Run npm run frontend before cargo build");
    assert_eq!(
        version.trim(),
        env::var("CARGO_PKG_VERSION").unwrap(),
        "Desktop versions disagree"
    );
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
