fn main() {
    #[cfg(target_os = "macos")]
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        println!("cargo:rerun-if-changed=src/cat_photo_vision.m");
        let mut bridge = cc::Build::new();
        bridge.file("src/cat_photo_vision.m").flag("-fobjc-arc");
        bridge.compile("kurocat_photo_vision");
        // The Objective-C availability checks use Compiler-RT even when Rust
        // links the app with its own builtins and disables default libraries.
        let resource_dir = bridge
            .get_compiler()
            .to_command()
            .arg("-print-resource-dir")
            .output()
            .expect("query Apple clang's runtime directory");
        assert!(resource_dir.status.success(), "could not locate Apple clang's runtime");
        let resource_dir = String::from_utf8(resource_dir.stdout).expect("clang resource directory is UTF-8");
        let runtime = std::path::Path::new(resource_dir.trim()).join("lib/darwin");
        println!("cargo:rustc-link-search=native={}", runtime.display());
        println!("cargo:rustc-link-lib=static=clang_rt.osx");
        for framework in ["AppKit", "Foundation", "Vision", "ImageIO", "CoreGraphics", "CoreVideo", "UniformTypeIdentifiers"] {
            println!("cargo:rustc-link-lib=framework={framework}");
        }
    }
    println!("cargo:rerun-if-env-changed=KUROCAT_YY_THUNKS_OBJ");
    println!("cargo:rerun-if-env-changed=KUROCAT_VC_LTL_LIB");
    println!("cargo:rerun-if-env-changed=KUROCAT_WIN7_OLE32_SHIM_OBJ");
    #[cfg(feature = "win7")]
    {
        if let Ok(vc_ltl) = std::env::var("KUROCAT_VC_LTL_LIB") {
            let trimmed = vc_ltl.trim();
            if !trimmed.is_empty() {
                println!("cargo:rustc-link-search=native={}", trimmed);
            }
        }
        if let Ok(shim) = std::env::var("KUROCAT_WIN7_OLE32_SHIM_OBJ") {
            let trimmed = shim.trim();
            if !trimmed.is_empty() {
                println!("cargo:rustc-link-arg-bin=KuroCat={}", trimmed);
            }
        }
        if let Ok(obj) = std::env::var("KUROCAT_YY_THUNKS_OBJ") {
            let trimmed = obj.trim();
            if !trimmed.is_empty() {
                println!("cargo:rustc-link-arg-bin=KuroCat={}", trimmed);
                println!("cargo:rustc-link-arg-bin=KuroCat=/SUBSYSTEM:WINDOWS,6.01");
            }
        }
    }
    tauri_build::build()
}
