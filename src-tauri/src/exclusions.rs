use std::path::{Component, Path};

/// Root-level Windows system directories (e.g., C:\Windows, D:\$Recycle.Bin).
const ROOT_SYSTEM_DIRS: &[&str] = &[
    "windows",
    "program files",
    "program files (x86)",
    "programdata",
    "$recycle.bin",
    "system volume information",
    "recovery",
    "boot",
    "perflogs",
    "$winreagent",
    "config.msi",
    "msocache",
    "documents and settings",
    // macOS root system folders (if scanning external drives)
    "system",
    "library",
    ".trashes",
    ".spotlight-v100",
    ".fseventsd",
];

/// Hard-protected OS directories excluded anywhere in the path (never scan, never delete).
const ANYWHERE_HARD_SYSTEM_DIRS: &[&str] = &[
    "$recycle.bin",
    "system volume information",
    ".trashes",
    ".spotlight-v100",
    ".fseventsd",
    ".android_secure",
    "winsxs",
];

/// Cache/app-data directories skipped when encountered inside a scan root.
const RELATIVE_SKIP_DIRS: &[&str] = &["appdata", ".thumbnails"];

/// Relative two-segment patterns (e.g. Android/data, Android/obb).
const TWO_SEGMENT_SYSTEM_DIRS: &[(&str, &str)] = &[("android", "data"), ("android", "obb")];

pub fn default_exclusion_descriptions() -> Vec<String> {
    vec![
        r"Windows (C:\Windows, WinSxS)".to_string(),
        r"Program Files & Program Files (x86)".to_string(),
        r"ProgramData & AppData".to_string(),
        r"$Recycle.Bin & System Volume Information".to_string(),
        r"Recovery, Boot, PerfLogs, $WinREAgent".to_string(),
        r"macOS (.Trashes, .Spotlight-V100, System, Library)".to_string(),
        r"Android (Android/data, Android/obb, .android_secure)".to_string(),
    ]
}

fn normal_components_lower(path: &Path) -> Vec<String> {
    path.components()
        .filter_map(|c| match c {
            Component::Normal(os) => Some(os.to_string_lossy().to_ascii_lowercase()),
            _ => None,
        })
        .collect()
}

/// Returns true if the path resides inside a hard-protected OS/system folder.
pub fn is_system_excluded(path: &Path) -> bool {
    let parts = normal_components_lower(path);
    if parts.is_empty() {
        return false;
    }

    // Check first normal component under drive root (e.g., C:\Windows -> "windows")
    if let Some(first) = parts.first() {
        if ROOT_SYSTEM_DIRS.contains(&first.as_str()) {
            return true;
        }
    }

    // Check hard-protected anywhere-excluded folder names
    for seg in &parts {
        if ANYWHERE_HARD_SYSTEM_DIRS.contains(&seg.as_str()) {
            return true;
        }
    }

    // Check 2-segment patterns like Android/data
    for window in parts.windows(2) {
        let pair = (window[0].as_str(), window[1].as_str());
        if TWO_SEGMENT_SYSTEM_DIRS.contains(&pair) {
            return true;
        }
    }

    false
}

/// Checks whether an entry should be skipped during directory traversal,
/// including relative cache/AppData folders under `scan_root`.
pub fn is_scan_entry_excluded(path: &Path, scan_root: &Path) -> bool {
    if is_system_excluded(path) {
        return true;
    }
    if let Ok(rel) = path.strip_prefix(scan_root) {
        for seg in normal_components_lower(rel) {
            if RELATIVE_SKIP_DIRS.contains(&seg.as_str()) {
                return true;
            }
        }
    }
    false
}

/// Checks user-configured custom exclusion prefixes (case-insensitive on Windows).
pub fn is_custom_excluded(path: &Path, custom_exclusions: &[String]) -> bool {
    if custom_exclusions.is_empty() {
        return false;
    }
    let normalized_path = path.to_string_lossy().replace('/', "\\").to_ascii_lowercase();
    for rule in custom_exclusions {
        let trimmed = rule.trim();
        if trimmed.is_empty() {
            continue;
        }
        let norm_rule = trimmed
            .replace('/', "\\")
            .trim_end_matches('\\')
            .to_ascii_lowercase();
        if normalized_path == norm_rule
            || normalized_path.starts_with(&format!("{}\\", norm_rule))
        {
            return true;
        }
    }
    false
}

/// Win32 file attribute check: skips system files, reparse points (symlinks/junctions),
/// and optionally hidden files.
#[cfg(windows)]
pub fn has_excluded_win32_attributes(path: &Path, include_hidden: bool) -> bool {
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::{
        GetFileAttributesW, FILE_ATTRIBUTE_HIDDEN, FILE_ATTRIBUTE_REPARSE_POINT,
        FILE_ATTRIBUTE_SYSTEM, INVALID_FILE_ATTRIBUTES,
    };

    let wide: Vec<u16> = path
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let attrs = unsafe { GetFileAttributesW(PCWSTR(wide.as_ptr())) };
    if attrs == INVALID_FILE_ATTRIBUTES {
        return false;
    }
    if (attrs & FILE_ATTRIBUTE_SYSTEM.0) != 0 {
        return true;
    }
    if (attrs & FILE_ATTRIBUTE_REPARSE_POINT.0) != 0 {
        return true;
    }
    if !include_hidden && (attrs & FILE_ATTRIBUTE_HIDDEN.0) != 0 {
        return true;
    }
    false
}

#[cfg(not(windows))]
pub fn has_excluded_win32_attributes(path: &Path, include_hidden: bool) -> bool {
    if !include_hidden {
        if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
            if name.starts_with('.') {
                return true;
            }
        }
    }
    false
}

/// Combined safety check used by both scanner and deleter.
pub fn is_path_protected(path: &Path) -> bool {
    is_system_excluded(path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    #[test]
    fn test_windows_system_exclusions() {
        assert!(is_system_excluded(&PathBuf::from(r"C:\Windows\System32\cmd.exe")));
        assert!(is_system_excluded(&PathBuf::from(r"C:\Program Files\App\foo.dll")));
        assert!(is_scan_entry_excluded(
            &PathBuf::from(r"C:\Users\meilyn\AppData\Local\Temp\a.tmp"),
            &PathBuf::from(r"C:\Users\meilyn")
        ));
        assert!(is_system_excluded(&PathBuf::from(r"D:\$Recycle.Bin\S-1-5-21\file.jpg")));
        assert!(is_system_excluded(&PathBuf::from(r"E:\Android\data\com.app\cache.jpg")));
        assert!(is_system_excluded(&PathBuf::from(r"E:\.Trashes\501\img.png")));
    }

    #[test]
    fn test_user_folders_not_falsely_excluded() {
        assert!(!is_system_excluded(&PathBuf::from(r"D:\My Windows Wallpapers\bg.jpg")));
        assert!(!is_system_excluded(&PathBuf::from(r"C:\Users\meilyn\Pictures\Vacation\photo.jpg")));
        assert!(!is_system_excluded(&PathBuf::from(r"E:\Photos\Android_Backup\img.jpg")));
    }

    #[test]
    fn test_custom_exclusion_matching() {
        let rules = vec![r"D:\Backups\Raw".to_string()];
        assert!(is_custom_excluded(&PathBuf::from(r"D:\Backups\Raw\img1.cr2"), &rules));
        assert!(!is_custom_excluded(&PathBuf::from(r"D:\Backups\RawEdited\img1.jpg"), &rules));
    }
}
