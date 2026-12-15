use std::path::Path;

use crate::models::{FileCategory, MediaKind};

const IMAGE_EXTS: &[&str] = &[
    "jpg", "jpeg", "png", "gif", "bmp", "webp", "heic", "heif", "avif", "tif", "tiff", "ico",
    "svg", "raw", "cr2", "nef", "arw", "dng",
];

const VIDEO_EXTS: &[&str] = &[
    "mp4", "mkv", "mov", "avi", "wmv", "flv", "webm", "m4v", "mpg", "mpeg", "3gp", "ts", "mts",
];

const DOCUMENT_EXTS: &[&str] = &[
    "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "md", "rtf", "csv", "odt", "ods",
    "odp", "epub", "pages", "numbers", "key", "json", "xml",
];

const AUDIO_EXTS: &[&str] = &[
    "mp3", "wav", "flac", "aac", "ogg", "m4a", "wma", "opus", "aiff", "aif", "alac", "mid", "midi",
];

pub fn extract_extension(path: &Path) -> String {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default()
}

pub fn classify_media_kind(ext: &str) -> MediaKind {
    if IMAGE_EXTS.contains(&ext) {
        MediaKind::Image
    } else if VIDEO_EXTS.contains(&ext) {
        MediaKind::Video
    } else if AUDIO_EXTS.contains(&ext) {
        MediaKind::Audio
    } else if DOCUMENT_EXTS.contains(&ext) {
        MediaKind::Document
    } else {
        MediaKind::Other
    }
}

pub fn matches_category(ext: &str, category: FileCategory) -> bool {
    match category {
        FileCategory::All => true,
        FileCategory::Images => IMAGE_EXTS.contains(&ext),
        FileCategory::Videos => VIDEO_EXTS.contains(&ext),
        FileCategory::Documents => DOCUMENT_EXTS.contains(&ext),
        FileCategory::Audio => AUDIO_EXTS.contains(&ext),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_category_matching() {
        assert!(matches_category("jpg", FileCategory::Images));
        assert!(!matches_category("mp4", FileCategory::Images));
        assert!(matches_category("mp4", FileCategory::Videos));
        assert!(matches_category("pdf", FileCategory::Documents));
        assert!(matches_category("flac", FileCategory::Audio));
        assert!(matches_category("bin", FileCategory::All));
    }

    #[test]
    fn test_media_kind() {
        assert_eq!(classify_media_kind("png"), MediaKind::Image);
        assert_eq!(classify_media_kind("mkv"), MediaKind::Video);
        assert_eq!(classify_media_kind("mp3"), MediaKind::Audio);
        assert_eq!(classify_media_kind("docx"), MediaKind::Document);
        assert_eq!(classify_media_kind("exe"), MediaKind::Other);
    }
}
