use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use md5::Md5;
use rayon::prelude::*;
use sha2::{Digest, Sha256};
use walkdir::WalkDir;

use crate::exclusions::{
    has_excluded_win32_attributes, is_custom_excluded, is_scan_entry_excluded, is_system_excluded,
};
use crate::filters::{classify_media_kind, extract_extension, matches_category};
use crate::models::{
    DuplicateGroup, FileEntry, HashAlgorithm, ScanConfig, ScanProgress, ScanResult, ScanStats,
};

const PARTIAL_CHUNK_SIZE: usize = 16 * 1024;
const FULL_BUFFER_SIZE: usize = 1024 * 1024;

#[derive(Debug, Clone)]
struct CandidateFile {
    path: PathBuf,
    size: u64,
    created_ms: u64,
    modified_ms: u64,
    extension: String,
}

fn system_time_to_ms(time: std::io::Result<SystemTime>) -> u64 {
    time.ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn compute_partial_hash(path: &Path, size: u64, cancel: &AtomicBool) -> std::io::Result<Option<String>> {
    if cancel.load(Ordering::Relaxed) {
        return Ok(None);
    }

    let mut file = File::open(path)?;
    let mut hasher = blake3::Hasher::new();
    let mut buf = vec![0u8; PARTIAL_CHUNK_SIZE];

    if size <= (PARTIAL_CHUNK_SIZE as u64) * 3 {
        loop {
            if cancel.load(Ordering::Relaxed) {
                return Ok(None);
            }
            let n = file.read(&mut buf)?;
            if n == 0 {
                break;
            }
            hasher.update(&buf[..n]);
        }
    } else {
        // Head 16 KB
        let n = file.read(&mut buf)?;
        hasher.update(&buf[..n]);

        // Middle 16 KB
        let mid_offset = (size / 2).saturating_sub((PARTIAL_CHUNK_SIZE / 2) as u64);
        file.seek(SeekFrom::Start(mid_offset))?;
        let n = file.read(&mut buf)?;
        hasher.update(&buf[..n]);

        // Tail 16 KB
        let tail_offset = size.saturating_sub(PARTIAL_CHUNK_SIZE as u64);
        file.seek(SeekFrom::Start(tail_offset))?;
        let n = file.read(&mut buf)?;
        hasher.update(&buf[..n]);
    }

    Ok(Some(hasher.finalize().to_hex().to_string()))
}

fn compute_full_hash(
    path: &Path,
    algorithm: HashAlgorithm,
    cancel: &AtomicBool,
    bytes_counter: &AtomicU64,
) -> std::io::Result<Option<String>> {
    let mut file = File::open(path)?;
    let mut buf = vec![0u8; FULL_BUFFER_SIZE];

    match algorithm {
        HashAlgorithm::Blake3 => {
            let mut hasher = blake3::Hasher::new();
            loop {
                if cancel.load(Ordering::Relaxed) {
                    return Ok(None);
                }
                let n = file.read(&mut buf)?;
                if n == 0 {
                    break;
                }
                hasher.update(&buf[..n]);
                bytes_counter.fetch_add(n as u64, Ordering::Relaxed);
            }
            Ok(Some(hasher.finalize().to_hex().to_string()))
        }
        HashAlgorithm::Sha256 => {
            let mut hasher = Sha256::new();
            loop {
                if cancel.load(Ordering::Relaxed) {
                    return Ok(None);
                }
                let n = file.read(&mut buf)?;
                if n == 0 {
                    break;
                }
                hasher.update(&buf[..n]);
                bytes_counter.fetch_add(n as u64, Ordering::Relaxed);
            }
            Ok(Some(hex::encode(hasher.finalize())))
        }
        HashAlgorithm::Md5 => {
            let mut hasher = Md5::new();
            loop {
                if cancel.load(Ordering::Relaxed) {
                    return Ok(None);
                }
                let n = file.read(&mut buf)?;
                if n == 0 {
                    break;
                }
                hasher.update(&buf[..n]);
                bytes_counter.fetch_add(n as u64, Ordering::Relaxed);
            }
            Ok(Some(hex::encode(hasher.finalize())))
        }
    }
}

pub fn run_scan<F>(
    config: &ScanConfig,
    cancel: Arc<AtomicBool>,
    on_progress: F,
) -> ScanResult
where
    F: Fn(ScanProgress) + Send + Sync,
{
    let start_time = Instant::now();
    let skipped_errors = AtomicU64::new(0);
    let mut files_scanned = 0u64;
    let mut seen_paths: HashSet<String> = HashSet::new();
    let mut by_size: HashMap<u64, Vec<CandidateFile>> = HashMap::new();
    let last_emit = Mutex::new(Instant::now() - std::time::Duration::from_secs(1));

    let emit_throttled = |progress: ScanProgress, force: bool| {
        if let Ok(mut last) = last_emit.lock() {
            if force || last.elapsed().as_millis() >= 100 {
                *last = Instant::now();
                on_progress(progress);
            }
        }
    };

    // Stage 0 & 1: Walk directories (pruning excluded dirs early) and group by file size
    for root_str in &config.roots {
        if cancel.load(Ordering::Relaxed) {
            break;
        }
        let root_path = PathBuf::from(root_str);
        if !root_path.exists() {
            continue;
        }

        let include_hidden = config.include_hidden;
        let custom_exclusions = &config.custom_exclusions;

        let walker = WalkDir::new(&root_path)
            .follow_links(false)
            .into_iter()
            .filter_entry(|entry| {
                let p = entry.path();
                // Always allow scanning the explicit root directory itself unless it's a protected OS dir
                if entry.depth() == 0 {
                    return !is_system_excluded(p);
                }
                if is_scan_entry_excluded(p, &root_path) || is_custom_excluded(p, custom_exclusions) {
                    return false;
                }
                if has_excluded_win32_attributes(p, include_hidden) {
                    return false;
                }
                true
            });

        for entry_res in walker {
            if cancel.load(Ordering::Relaxed) {
                break;
            }
            let entry = match entry_res {
                Ok(e) => e,
                Err(_) => {
                    skipped_errors.fetch_add(1, Ordering::Relaxed);
                    continue;
                }
            };

            if !entry.file_type().is_file() {
                continue;
            }

            let path = entry.path();
            let ext = extract_extension(path);
            if !matches_category(&ext, config.category) {
                continue;
            }

            let meta = match entry.metadata() {
                Ok(m) => m,
                Err(_) => {
                    skipped_errors.fetch_add(1, Ordering::Relaxed);
                    continue;
                }
            };

            let size = meta.len();
            if size < config.min_size_bytes {
                continue;
            }

            // Deduplicate overlapping scan roots (case-insensitive on Windows)
            let dedup_key = path.to_string_lossy().to_ascii_lowercase();
            if !seen_paths.insert(dedup_key) {
                continue;
            }

            files_scanned += 1;
            let candidate = CandidateFile {
                path: path.to_path_buf(),
                size,
                created_ms: system_time_to_ms(meta.created()),
                modified_ms: system_time_to_ms(meta.modified()),
                extension: ext,
            };
            by_size.entry(size).or_default().push(candidate);

            if files_scanned % 64 == 0 {
                emit_throttled(
                    ScanProgress {
                        phase: "walking".to_string(),
                        files_scanned,
                        candidates_count: 0,
                        hashed_count: 0,
                        total_to_hash: 0,
                        bytes_processed: 0,
                        current_path: path.to_string_lossy().to_string(),
                    },
                    false,
                );
            }
        }
    }

    // Retain only sizes with >= 2 files
    let size_candidates: Vec<CandidateFile> = by_size
        .into_values()
        .filter(|group| group.len() >= 2)
        .flatten()
        .collect();

    let candidates_count = size_candidates.len();
    emit_throttled(
        ScanProgress {
            phase: "partial_hashing".to_string(),
            files_scanned,
            candidates_count,
            hashed_count: 0,
            total_to_hash: candidates_count,
            bytes_processed: 0,
            current_path: String::new(),
        },
        true,
    );

    if cancel.load(Ordering::Relaxed) || size_candidates.is_empty() {
        return build_empty_result(
            files_scanned,
            start_time,
            skipped_errors.load(Ordering::Relaxed),
            cancel.load(Ordering::Relaxed),
        );
    }

    // Stage 2: Partial Hash (head + mid + tail 16 KB) in parallel
    let partial_done = AtomicUsize::new(0);
    let partial_results: Vec<Option<((u64, String), CandidateFile)>> = size_candidates
        .into_par_iter()
        .map(|cand| {
            if cancel.load(Ordering::Relaxed) {
                return None;
            }
            let res = match compute_partial_hash(&cand.path, cand.size, &cancel) {
                Ok(Some(ph)) => Some(((cand.size, ph), cand)),
                Ok(None) => None,
                Err(_) => {
                    skipped_errors.fetch_add(1, Ordering::Relaxed);
                    None
                }
            };
            let done = partial_done.fetch_add(1, Ordering::Relaxed) + 1;
            if done % 16 == 0 || done == candidates_count {
                emit_throttled(
                    ScanProgress {
                        phase: "partial_hashing".to_string(),
                        files_scanned,
                        candidates_count,
                        hashed_count: done,
                        total_to_hash: candidates_count,
                        bytes_processed: 0,
                        current_path: res
                            .as_ref()
                            .map(|(_, c)| c.path.to_string_lossy().to_string())
                            .unwrap_or_default(),
                    },
                    false,
                );
            }
            res
        })
        .collect();

    let mut by_partial: HashMap<(u64, String), Vec<CandidateFile>> = HashMap::new();
    for item in partial_results.into_iter().flatten() {
        by_partial.entry(item.0).or_default().push(item.1);
    }

    let full_candidates: Vec<CandidateFile> = by_partial
        .into_values()
        .filter(|g| g.len() >= 2)
        .flatten()
        .collect();

    let total_to_full_hash = full_candidates.len();
    emit_throttled(
        ScanProgress {
            phase: "full_hashing".to_string(),
            files_scanned,
            candidates_count,
            hashed_count: 0,
            total_to_hash: total_to_full_hash,
            bytes_processed: 0,
            current_path: String::new(),
        },
        true,
    );

    if cancel.load(Ordering::Relaxed) || full_candidates.is_empty() {
        return build_empty_result(
            files_scanned,
            start_time,
            skipped_errors.load(Ordering::Relaxed),
            cancel.load(Ordering::Relaxed),
        );
    }

    // Stage 3: Full Cryptographic Exact Hash
    let full_done = AtomicUsize::new(0);
    let bytes_processed = AtomicU64::new(0);
    let algorithm = config.algorithm;

    let full_results: Vec<Option<((u64, String), CandidateFile)>> = full_candidates
        .into_par_iter()
        .map(|cand| {
            if cancel.load(Ordering::Relaxed) {
                return None;
            }
            let current_str = cand.path.to_string_lossy().to_string();
            let res = match compute_full_hash(&cand.path, algorithm, &cancel, &bytes_processed) {
                Ok(Some(fh)) => Some(((cand.size, fh), cand)),
                Ok(None) => None,
                Err(_) => {
                    skipped_errors.fetch_add(1, Ordering::Relaxed);
                    None
                }
            };
            let done = full_done.fetch_add(1, Ordering::Relaxed) + 1;
            emit_throttled(
                ScanProgress {
                    phase: "full_hashing".to_string(),
                    files_scanned,
                    candidates_count,
                    hashed_count: done,
                    total_to_hash: total_to_full_hash,
                    bytes_processed: bytes_processed.load(Ordering::Relaxed),
                    current_path: current_str,
                },
                done == total_to_full_hash,
            );
            res
        })
        .collect();

    let mut by_full: HashMap<(u64, String), Vec<CandidateFile>> = HashMap::new();
    for item in full_results.into_iter().flatten() {
        by_full.entry(item.0).or_default().push(item.1);
    }

    let mut groups: Vec<DuplicateGroup> = by_full
        .into_iter()
        .filter(|(_, files)| files.len() >= 2)
        .map(|((size, hash), mut files)| {
            // Sort deterministically: oldest created/modified first, then shortest path
            files.sort_by(|a, b| {
                a.created_ms
                    .cmp(&b.created_ms)
                    .then_with(|| a.modified_ms.cmp(&b.modified_ms))
                    .then_with(|| a.path.as_os_str().len().cmp(&b.path.as_os_str().len()))
                    .then_with(|| a.path.cmp(&b.path))
            });

            let wasted_bytes = size.saturating_mul((files.len() - 1) as u64);
            let entries: Vec<FileEntry> = files
                .into_iter()
                .enumerate()
                .map(|(idx, c)| {
                    let path_str = c.path.to_string_lossy().to_string();
                    let file_name = c
                        .path
                        .file_name()
                        .map(|n| n.to_string_lossy().to_string())
                        .unwrap_or_else(|| path_str.clone());
                    let parent_dir = c
                        .path
                        .parent()
                        .map(|p| p.to_string_lossy().to_string())
                        .unwrap_or_default();
                    let media_kind = classify_media_kind(&c.extension);
                    FileEntry {
                        id: format!("{}-{}", &hash[..hash.len().min(12)], idx),
                        path: path_str,
                        file_name,
                        parent_dir,
                        size: c.size,
                        created_ms: c.created_ms,
                        modified_ms: c.modified_ms,
                        extension: c.extension,
                        media_kind,
                    }
                })
                .collect();

            DuplicateGroup {
                group_id: format!("grp-{}", &hash[..hash.len().min(16)]),
                hash,
                size,
                wasted_bytes,
                files: entries,
            }
        })
        .collect();

    // Highest wasted space first
    groups.sort_by(|a, b| {
        b.wasted_bytes
            .cmp(&a.wasted_bytes)
            .then_with(|| b.size.cmp(&a.size))
            .then_with(|| a.hash.cmp(&b.hash))
    });

    let total_groups = groups.len();
    let total_duplicate_files: usize = groups.iter().map(|g| g.files.len()).sum();
    let total_wasted_bytes: u64 = groups.iter().map(|g| g.wasted_bytes).sum();
    let was_cancelled = cancel.load(Ordering::Relaxed);

    emit_throttled(
        ScanProgress {
            phase: if was_cancelled { "cancelled" } else { "done" }.to_string(),
            files_scanned,
            candidates_count,
            hashed_count: total_to_full_hash,
            total_to_hash: total_to_full_hash,
            bytes_processed: bytes_processed.load(Ordering::Relaxed),
            current_path: String::new(),
        },
        true,
    );

    ScanResult {
        groups,
        stats: ScanStats {
            total_files_scanned: files_scanned,
            total_groups,
            total_duplicate_files,
            total_wasted_bytes,
            duration_ms: start_time.elapsed().as_millis() as u64,
            skipped_errors: skipped_errors.load(Ordering::Relaxed),
            cancelled: was_cancelled,
        },
    }
}

fn build_empty_result(
    files_scanned: u64,
    start_time: Instant,
    skipped_errors: u64,
    cancelled: bool,
) -> ScanResult {
    ScanResult {
        groups: Vec::new(),
        stats: ScanStats {
            total_files_scanned: files_scanned,
            total_groups: 0,
            total_duplicate_files: 0,
            total_wasted_bytes: 0,
            duration_ms: start_time.elapsed().as_millis() as u64,
            skipped_errors,
            cancelled,
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::FileCategory;
    use std::fs;
    use tempfile::TempDir;

    #[test]
    fn test_exact_match_and_false_positive_rejection() {
        let dir = TempDir::new().unwrap();
        let root = dir.path();

        // Identical files with different names
        let data_a = vec![42u8; 100_000];
        fs::write(root.join("photo_orig.jpg"), &data_a).unwrap();
        fs::write(root.join("photo_copy.jpg"), &data_a).unwrap();

        // Same size, different content in the middle (tests 3-stage partial+full hash)
        let mut data_b = vec![42u8; 100_000];
        data_b[50_000] = 99;
        fs::write(root.join("photo_edited.jpg"), &data_b).unwrap();

        // Different size file
        fs::write(root.join("small.jpg"), b"hello").unwrap();

        // Excluded system folder name inside test dir
        let appdata = root.join("AppData");
        fs::create_dir(&appdata).unwrap();
        fs::write(appdata.join("photo_ignored.jpg"), &data_a).unwrap();

        let cfg = ScanConfig {
            roots: vec![root.to_string_lossy().to_string()],
            category: FileCategory::Images,
            algorithm: HashAlgorithm::Sha256,
            min_size_bytes: 1,
            include_hidden: true,
            custom_exclusions: vec![],
        };

        let result = run_scan(&cfg, Arc::new(AtomicBool::new(false)), |_| {});
        assert_eq!(result.groups.len(), 1);
        assert_eq!(result.groups[0].files.len(), 2);
        assert_eq!(result.groups[0].wasted_bytes, 100_000);
        assert_eq!(result.stats.total_files_scanned, 4);
    }

    #[test]
    fn test_overlapping_roots_not_duplicated() {
        let dir = TempDir::new().unwrap();
        let sub = dir.path().join("sub");
        fs::create_dir(&sub).unwrap();
        fs::write(sub.join("unique.txt"), b"unique content 12345").unwrap();

        let cfg = ScanConfig {
            roots: vec![
                dir.path().to_string_lossy().to_string(),
                sub.to_string_lossy().to_string(),
            ],
            category: FileCategory::All,
            algorithm: HashAlgorithm::Blake3,
            min_size_bytes: 1,
            include_hidden: true,
            custom_exclusions: vec![],
        };

        let result = run_scan(&cfg, Arc::new(AtomicBool::new(false)), |_| {});
        assert_eq!(result.groups.len(), 0);
        assert_eq!(result.stats.total_files_scanned, 1);
    }
}
