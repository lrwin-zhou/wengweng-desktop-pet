use crate::cats::{upsert_custom_cat, CatSkinConfig};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, WebviewWindow};

const MAX_PHOTO_BYTES: usize = 8 * 1024 * 1024;
static NEXT_PHOTO_ID: AtomicU64 = AtomicU64::new(0);
static PHOTO_PICKER_OPEN: AtomicBool = AtomicBool::new(false);

#[derive(serde::Serialize)]
pub struct CatPhotoDraft {
    skin: CatSkinConfig,
    preview: String,
}

pub fn picker_open() -> bool {
    PHOTO_PICKER_OPEN.load(Ordering::Acquire)
}

#[tauri::command]
pub fn cat_photo_supported() -> bool {
    #[cfg(target_os = "macos")]
    return unsafe { kuro_photo_model_available() };
    #[cfg(not(target_os = "macos"))]
    false
}

#[tauri::command]
pub async fn choose_cat_photo(app: AppHandle, window: WebviewWindow) -> Result<Option<CatPhotoDraft>, String> {
    if window.label() != "menu" || !cat_photo_supported() {
        return Err("unsupported".into());
    }
    let (send, receive) = std::sync::mpsc::sync_channel(1);
    app.run_on_main_thread(move || {
        if PHOTO_PICKER_OPEN.swap(true, Ordering::AcqRel) {
            let _ = send.send(Ok(None));
            return;
        }
        let result = select_photo();
        let _ = window.set_focus();
        PHOTO_PICKER_OPEN.store(false, Ordering::Release);
        let _ = send.send(result);
    }).map_err(|_| "image")?;

    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = receive.recv().map_err(|_| "image")?? else { return Ok(None); };
        let file = std::fs::File::open(path).map_err(|_| "image")?;
        let metadata = file.metadata().map_err(|_| "image")?;
        if !metadata.is_file() || metadata.len() == 0 || metadata.len() > MAX_PHOTO_BYTES as u64 {
            return Err("image");
        }
        use std::io::Read;
        let mut input = Vec::with_capacity(metadata.len() as usize);
        file.take((MAX_PHOTO_BYTES + 1) as u64).read_to_end(&mut input).map_err(|_| "image")?;
        if input.len() > MAX_PHOTO_BYTES { return Err("image"); }
        analyze(&input).map(Some)
    }).await
        .map_err(|_| "model".to_string())?
        .map_err(str::to_string)
}

#[cfg(target_os = "macos")]
fn select_photo() -> Result<Option<std::path::PathBuf>, &'static str> {
    use std::ffi::{CStr, OsStr};
    use std::os::unix::ffi::OsStrExt;
    let mut path = [0_u8; 4096];
    match unsafe { kuro_pick_cat_photo(path.as_mut_ptr().cast(), path.len()) } {
        0 => Ok(None),
        1 => {
            let path = CStr::from_bytes_until_nul(&path).map_err(|_| "image")?;
            Ok(Some(std::path::PathBuf::from(OsStr::from_bytes(path.to_bytes()))))
        }
        _ => Err("image"),
    }
}

#[cfg(not(target_os = "macos"))]
fn select_photo() -> Result<Option<std::path::PathBuf>, &'static str> {
    Err("unsupported")
}

#[tauri::command]
pub fn save_photo_cat(
    app: AppHandle,
    window: WebviewWindow,
    mut draft: CatSkinConfig,
    name: String,
) -> Result<CatSkinConfig, String> {
    if window.label() != "menu" || !cat_photo_supported() {
        return Err("unsupported".into());
    }
    let name = name.trim();
    if name.is_empty() || name.chars().count() > 40 {
        return Err("name".into());
    }
    let time = SystemTime::now().duration_since(UNIX_EPOCH).map_err(|_| "save")?;
    let sequence = NEXT_PHOTO_ID.fetch_add(1, Ordering::Relaxed);
    draft.id = format!("photo-{:x}-{:x}", time.as_millis(), sequence);
    draft.name = name.to_string();
    draft.builtin = false;
    let saved = upsert_custom_cat(draft).map_err(|_| "save")?;
    crate::reload_and_emit_all(&app);
    Ok(saved)
}

#[cfg(not(target_os = "macos"))]
fn analyze(_data: &[u8]) -> Result<CatPhotoDraft, &'static str> {
    Err("unsupported")
}

#[cfg(target_os = "macos")]
const SIDE: usize = 256;
#[cfg(target_os = "macos")]
const JOINT_COUNT: usize = 11;

#[cfg(target_os = "macos")]
extern "C" {
    fn kuro_photo_model_available() -> bool;
    fn kuro_pick_cat_photo(path: *mut std::ffi::c_char, capacity: usize) -> i32;
    fn kuro_analyze_cat_photo(input: *const u8, length: usize, pixels: *mut u8, joints: *mut f32,
                              preview: *mut std::ffi::c_char, preview_capacity: usize) -> i32;
}

#[cfg(target_os = "macos")]
fn analyze(data: &[u8]) -> Result<CatPhotoDraft, &'static str> {
    let mut rgba = vec![0_u8; SIDE * SIDE * 4];
    let mut joints = [[0.0_f32; 3]; JOINT_COUNT];
    let mut preview = vec![0_u8; 512 * 1024];
    let status = unsafe {
        kuro_analyze_cat_photo(data.as_ptr(), data.len(), rgba.as_mut_ptr(), joints.as_mut_ptr().cast(),
                               preview.as_mut_ptr().cast(), preview.len())
    };
    match status {
        0 => {
            let skin = palette::derive(&rgba, joints)?;
            let preview = std::ffi::CStr::from_bytes_until_nul(&preview)
                .ok().and_then(|value| value.to_str().ok()).unwrap_or_default().to_string();
            Ok(CatPhotoDraft { skin, preview })
        }
        1 => Err("unsupported"),
        2 => Err("image"),
        3 => Err("no-cat"),
        4 => Err("face"),
        _ => Err("model"),
    }
}

#[cfg(target_os = "macos")]
mod palette {
    use super::{CatSkinConfig, JOINT_COUNT, SIDE};

    #[derive(Clone, Copy)]
    struct Rgb(u8, u8, u8);

    impl Rgb {
        fn light(self) -> f32 {
            0.2126 * f32::from(self.0) + 0.7152 * f32::from(self.1) + 0.0722 * f32::from(self.2)
        }

        fn mix(self, other: Self, amount: f32) -> Self {
            let channel = |a, b| (f32::from(a) * (1.0 - amount) + f32::from(b) * amount).round() as u8;
            Self(channel(self.0, other.0), channel(self.1, other.1), channel(self.2, other.2))
        }

        fn hex(self) -> String {
            format!("#{:02x}{:02x}{:02x}", self.0, self.1, self.2)
        }
    }

    #[derive(Clone, Copy)]
    struct Point(f32, f32);

    struct Face {
        origin: Point,
        horizontal: Point,
        vertical: Point,
        scale: f32,
    }

    impl Face {
        fn new(left: Point, right: Point, nose: Point) -> Option<Self> {
            let (dx, dy) = (right.0 - left.0, right.1 - left.1);
            let scale = dx.hypot(dy);
            if !scale.is_finite() || scale < 0.035 { return None; }
            let origin = Point((left.0 + right.0) / 2.0, (left.1 + right.1) / 2.0);
            let horizontal = Point(dx / scale, dy / scale);
            let mut vertical = Point(-horizontal.1, horizontal.0);
            if (nose.0 - origin.0) * vertical.0 + (nose.1 - origin.1) * vertical.1 < 0.0 {
                vertical = Point(-vertical.0, -vertical.1);
            }
            Some(Self { origin, horizontal, vertical, scale })
        }

        fn point(&self, x: f32, y: f32) -> Point {
            Point(
                self.origin.0 + self.scale * (self.horizontal.0 * x + self.vertical.0 * y),
                self.origin.1 + self.scale * (self.horizontal.1 * x + self.vertical.1 * y),
            )
        }

        fn sample(&self, rgba: &[u8], point: Point, rx: f32, ry: f32) -> Vec<Rgb> {
            let radius = self.scale * rx.max(ry);
            let index = |coordinate: f32| ((coordinate * SIDE as f32) as usize).min(SIDE - 1);
            let mut out = Vec::new();
            for y in index(point.1 - radius)..=index(point.1 + radius) {
                for x in index(point.0 - radius)..=index(point.0 + radius) {
                    let dx = (x as f32 + 0.5) / SIDE as f32 - point.0;
                    let dy = (y as f32 + 0.5) / SIDE as f32 - point.1;
                    let u = (dx * self.horizontal.0 + dy * self.horizontal.1) / (rx * self.scale);
                    let v = (dx * self.vertical.0 + dy * self.vertical.1) / (ry * self.scale);
                    let i = (y * SIDE + x) * 4;
                    if u * u + v * v <= 1.0 && rgba[i + 3] > 245 {
                        out.push(Rgb(rgba[i], rgba[i + 1], rgba[i + 2]));
                    }
                }
            }
            out
        }
    }

    fn swatch(mut colors: Vec<Rgb>, quantile: f32) -> Option<Rgb> {
        if colors.len() < 5 { return None; }
        colors.sort_by(|a, b| a.light().total_cmp(&b.light()));
        let center = ((colors.len() - 1) as f32 * quantile) as usize;
        let radius = (colors.len() / 12).max(1);
        let band = &colors[center.saturating_sub(radius)..(center + radius + 1).min(colors.len())];
        let sum = band.iter().fold([0_u32; 3], |sum, &Rgb(r, g, b)| {
            [sum[0] + u32::from(r), sum[1] + u32::from(g), sum[2] + u32::from(b)]
        });
        let count = band.len() as u32;
        Some(Rgb((sum[0] / count) as u8, (sum[1] / count) as u8, (sum[2] / count) as u8))
    }

    pub fn derive(rgba: &[u8], joints: [[f32; 3]; JOINT_COUNT]) -> Result<CatSkinConfig, &'static str> {
        let point = |index| {
            let [x, y, confidence]: [f32; 3] = joints[index];
            (confidence >= 0.30 && (0.0..=1.0).contains(&x) && (0.0..=1.0).contains(&y)).then_some(Point(x, y))
        };
        let left = point(0).ok_or("face")?;
        let right = point(1).ok_or("face")?;
        let nose = point(2).ok_or("face")?;
        let face = Face::new(left, right, nose).ok_or("face")?;
        let zone = |x, y, width, height| face.sample(rgba, face.point(x, y), width, height);
        let mut body = zone(-1.15, 1.80, 0.85, 1.1);
        body.extend(zone(1.15, 1.80, 0.85, 1.1));
        let mask = swatch(zone(0.0, 0.38, 0.78, 0.67), 0.28).ok_or("face")?;
        let chest = swatch(zone(0.0, 1.52, 0.63, 0.74), 0.75).or_else(|| swatch(body.clone(), 0.75)).ok_or("face")?;
        let fur = swatch(body, 0.43).unwrap_or(chest);
        let ear = swatch([point(4), point(5)].into_iter().flatten()
            .flat_map(|p| face.sample(rgba, p, 0.23, 0.26)).collect(), 0.37).unwrap_or(mask);
        let paws = swatch([point(6), point(7)].into_iter().flatten()
            .flat_map(|p| face.sample(rgba, p, 0.28, 0.28)).collect(), 0.73);
        let tail = point(8).and_then(|p| swatch(face.sample(rgba, p, 0.22, 0.32), 0.42));
        let arm = swatch([point(9), point(10)].into_iter().flatten()
            .flat_map(|p| face.sample(rgba, p, 0.31, 0.31)).collect(), 0.45);

        let iris: Vec<Rgb> = [left, right].into_iter()
            .flat_map(|eye| face.sample(rgba, eye, 0.23, 0.19))
            .filter(|&Rgb(r, g, b)| b.max(g) > r.saturating_add(10) && (g.max(b) - r) > 14)
            .collect();
        // Smaller eye samples occasionally yield only a few colored pixels. Keep both eyes in one swatch.
        let eye = swatch(iris, 0.68);
        let point_color = chest.light() - mask.light() > 37.0 && chest.light() - ear.light() > 22.0;
        let dark_bib = chest.light() - fur.light() > 55.0 && !point_color;
        let white = Rgb(246, 239, 231);
        let pattern = if point_color { "siamese" } else if dark_bib { "tuxedo" } else { "solid" };
        let eye = eye.unwrap_or(if point_color { Rgb(78, 157, 208) } else { Rgb(173, 152, 75) });
        let eye = if eye.2 > eye.0.saturating_add(20) { eye.mix(Rgb(81, 170, 225), 0.34) } else { eye };
        let coat = if point_color { fur.mix(chest, 0.28) } else { fur };
        let pale_chest = (point_color || dark_bib) && chest.light() > 145.0;
        let bib = chest.mix(white, if pale_chest { 0.54 } else { 0.12 });
        let paw = paws.unwrap_or(if pale_chest { bib } else { coat });
        Ok(CatSkinConfig {
            pattern: Some(pattern.into()),
            fur_color: coat.hex(),
            fur_secondary_color: Some(coat.mix(white, 0.22).hex()),
            mask_color: Some(mask.hex()),
            flank_color: Some(fur.hex()),
            belly_bib_color: Some(bib.hex()),
            ear_outer_color: Some(ear.hex()),
            ear_tip_color: Some(ear.mix(Rgb(28, 23, 24), 0.20).hex()),
            ear_inner_color: Some(ear.mix(white, 0.36).hex()),
            tail_color: Some(tail.unwrap_or(if point_color { mask } else { coat }).hex()),
            tail_fluffy: Some(point_color),
            arm_color: Some(arm.unwrap_or(if point_color { mask.mix(coat, 0.24) } else { coat }).hex()),
            paw_color: Some(paw.hex()),
            eye_color_top: eye.mix(Rgb(32, 37, 55), 0.18).hex(),
            eye_color_bottom: Some(eye.mix(white, 0.20).hex()),
            nose_color: Some(swatch(face.sample(rgba, nose, 0.15, 0.15), 0.45).unwrap_or(mask).hex()),
            ..Default::default()
        })
    }
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::*;

    #[test]
    fn rejects_non_image_bytes() {
        if cat_photo_supported() {
            assert!(matches!(analyze(b"not an image"), Err("image")));
        }
    }

    // Optional real-photo verification keeps private photos out of the repository.
    #[test]
    fn local_reference_photo() {
        let Ok(path) = std::env::var("KUROCAT_TEST_PHOTO") else { return; };
        let bytes = std::fs::read(path).unwrap();
        let draft = analyze(&bytes).expect("the local pet photo should produce an editable skin");
        let mut skin = draft.skin;
        assert!(!draft.preview.is_empty());
        assert!(!skin.fur_color.is_empty());
        assert!(skin.belly_bib_color.is_some() && skin.paw_color.is_some());
        skin.id = "photo-test".into();
        skin.name = "第一只猫".into();
        crate::cats::sanitize_and_validate_cat(&mut skin).unwrap();
        let stored = serde_json::to_vec(&skin).unwrap();
        let reopened: CatSkinConfig = serde_json::from_slice(&stored).unwrap();
        assert_eq!(reopened.id, "photo-test");
        assert_eq!(reopened.eye_color_top, skin.eye_color_top);
    }
}
