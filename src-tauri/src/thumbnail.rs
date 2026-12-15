use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

fn thumb_cache_dir() -> PathBuf {
    let base = std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir);
    let dir = base.join("rs-duplicated-finder").join("thumbs");
    let _ = fs::create_dir_all(&dir);
    dir
}

fn cache_key(path: &Path) -> String {
    let meta = fs::metadata(path).ok();
    let size = meta.as_ref().map(|m| m.len()).unwrap_or(0);
    let mtime = meta
        .and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs())
        .unwrap_or(0);

    let mut hasher = blake3::Hasher::new();
    hasher.update(path.to_string_lossy().to_ascii_lowercase().as_bytes());
    hasher.update(&size.to_le_bytes());
    hasher.update(&mtime.to_le_bytes());
    hasher.finalize().to_hex()[..24].to_string()
}

/// Extracts a native Windows 11 Shell thumbnail (works for images, videos, PDFs, etc.)
/// and returns the cached PNG file path.
#[cfg(windows)]
pub fn extract_thumbnail(file_path: &str, size_px: i32) -> Result<String, String> {
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{HWND, SIZE};
    use windows::Win32::Graphics::Gdi::{
        DeleteObject, GetDC, GetDIBits, GetObjectW, ReleaseDC, BITMAP, BITMAPINFO,
        BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HBITMAP, HGDIOBJ,
    };
    use windows::Win32::System::Com::{
        CoInitializeEx, CoUninitialize, IBindCtx, COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::{
        IShellItemImageFactory, SHCreateItemFromParsingName, SIIGBF_RESIZETOFIT,
    };

    let path = Path::new(file_path);
    if !path.exists() {
        return Err("File does not exist".to_string());
    }

    let cache_path = thumb_cache_dir().join(format!("{}_{}.png", cache_key(path), size_px));
    if cache_path.exists() {
        return Ok(cache_path.to_string_lossy().to_string());
    }

    struct ComGuard(bool);
    impl Drop for ComGuard {
        fn drop(&mut self) {
            if self.0 {
                unsafe { CoUninitialize() };
            }
        }
    }

    struct BitmapGuard(HBITMAP);
    impl Drop for BitmapGuard {
        fn drop(&mut self) {
            if !self.0 .0.is_null() {
                unsafe {
                    let _ = DeleteObject(HGDIOBJ(self.0 .0));
                }
            }
        }
    }

    let co_init_ok = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) }.is_ok();
    let _com_guard = ComGuard(co_init_ok);

    let wide_path: Vec<u16> = path
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();

    let factory: IShellItemImageFactory = unsafe {
        SHCreateItemFromParsingName(PCWSTR(wide_path.as_ptr()), None::<&IBindCtx>)
            .map_err(|e| format!("SHCreateItemFromParsingName failed: {e}"))?
    };

    let size = SIZE {
        cx: size_px,
        cy: size_px,
    };

    let hbitmap = unsafe {
        factory
            .GetImage(size, SIIGBF_RESIZETOFIT)
            .map_err(|e| format!("GetImage failed: {e}"))?
    };
    let _bmp_guard = BitmapGuard(hbitmap);

    let mut bmp = BITMAP::default();
    let obj_bytes = unsafe {
        GetObjectW(
            HGDIOBJ(hbitmap.0),
            std::mem::size_of::<BITMAP>() as i32,
            Some(&mut bmp as *mut _ as *mut core::ffi::c_void),
        )
    };
    if obj_bytes == 0 || bmp.bmWidth <= 0 || bmp.bmHeight <= 0 {
        return Err("Invalid HBITMAP dimensions".to_string());
    }

    let width = bmp.bmWidth as u32;
    let height = bmp.bmHeight as u32;

    let mut bmi = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: bmp.bmWidth,
            biHeight: -bmp.bmHeight, // Negative = top-down DIB
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB.0,
            ..Default::default()
        },
        ..Default::default()
    };

    let mut pixels = vec![0u8; (width * height * 4) as usize];
    let hdc = unsafe { GetDC(HWND::default()) };
    let scan_lines = unsafe {
        GetDIBits(
            hdc,
            hbitmap,
            0,
            height,
            Some(pixels.as_mut_ptr() as *mut core::ffi::c_void),
            &mut bmi,
            DIB_RGB_COLORS,
        )
    };
    unsafe {
        ReleaseDC(HWND::default(), hdc);
    }

    if scan_lines == 0 {
        return Err("GetDIBits returned 0 scan lines".to_string());
    }

    // Check if alpha channel is all zero (common for opaque 32-bit GDI bitmaps)
    let all_alpha_zero = pixels.chunks_exact(4).all(|px| px[3] == 0);
    for px in pixels.chunks_exact_mut(4) {
        px.swap(0, 2); // BGRA -> RGBA
        if all_alpha_zero {
            px[3] = 255;
        }
    }

    image::save_buffer_with_format(
        &cache_path,
        &pixels,
        width,
        height,
        image::ColorType::Rgba8,
        image::ImageFormat::Png,
    )
    .map_err(|e| format!("Failed to encode thumbnail PNG: {e}"))?;

    Ok(cache_path.to_string_lossy().to_string())
}

#[cfg(not(windows))]
pub fn extract_thumbnail(_file_path: &str, _size_px: i32) -> Result<String, String> {
    Err("Native shell thumbnails are only supported on Windows".to_string())
}
