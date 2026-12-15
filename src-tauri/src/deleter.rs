use std::fs;
use std::path::Path;

use crate::exclusions::is_path_protected;
use crate::models::{DeleteFailure, DeleteRequest, DeleteResult};

pub fn delete_files(request: &DeleteRequest) -> DeleteResult {
    let mut deleted_paths = Vec::new();
    let mut failed = Vec::new();
    let mut freed_bytes = 0u64;

    // Validate & record sizes before deletion
    let mut valid_targets: Vec<(String, u64)> = Vec::new();
    for raw_path in &request.paths {
        let p = Path::new(raw_path);
        if is_path_protected(p) {
            failed.push(DeleteFailure {
                path: raw_path.clone(),
                reason: "Protected system path cannot be deleted".to_string(),
            });
            continue;
        }
        match fs::metadata(p) {
            Ok(meta) if meta.is_file() => {
                valid_targets.push((raw_path.clone(), meta.len()));
            }
            Ok(_) => {
                failed.push(DeleteFailure {
                    path: raw_path.clone(),
                    reason: "Target is not a regular file".to_string(),
                });
            }
            Err(e) => {
                failed.push(DeleteFailure {
                    path: raw_path.clone(),
                    reason: format!("Cannot access file: {e}"),
                });
            }
        }
    }

    if valid_targets.is_empty() {
        return DeleteResult {
            deleted_paths,
            failed,
            freed_bytes,
        };
    }

    if request.permanent {
        for (path_str, size) in valid_targets {
            match fs::remove_file(&path_str) {
                Ok(_) => {
                    freed_bytes = freed_bytes.saturating_add(size);
                    deleted_paths.push(path_str);
                }
                Err(e) => {
                    failed.push(DeleteFailure {
                        path: path_str,
                        reason: e.to_string(),
                    });
                }
            }
        }
    } else {
        // Primary safe path: move batch to Windows Recycle Bin
        let all_paths: Vec<&str> = valid_targets.iter().map(|(p, _)| p.as_str()).collect();
        match trash::delete_all(&all_paths) {
            Ok(_) => {
                for (path_str, size) in valid_targets {
                    freed_bytes = freed_bytes.saturating_add(size);
                    deleted_paths.push(path_str);
                }
            }
            Err(_) => {
                // Fallback to per-file trash so a single locked file doesn't block the rest
                for (path_str, size) in valid_targets {
                    match trash::delete(&path_str) {
                        Ok(_) => {
                            freed_bytes = freed_bytes.saturating_add(size);
                            deleted_paths.push(path_str);
                        }
                        Err(e) => {
                            failed.push(DeleteFailure {
                                path: path_str,
                                reason: e.to_string(),
                            });
                        }
                    }
                }
            }
        }
    }

    DeleteResult {
        deleted_paths,
        failed,
        freed_bytes,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn test_protected_path_rejected() {
        let req = DeleteRequest {
            paths: vec![r"C:\Windows\System32\notepad.exe".to_string()],
            permanent: false,
        };
        let res = delete_files(&req);
        assert!(res.deleted_paths.is_empty());
        assert_eq!(res.failed.len(), 1);
        assert!(res.failed[0].reason.contains("Protected"));
    }

    #[test]
    fn test_permanent_delete_temp_file() {
        let dir = TempDir::new().unwrap();
        let file = dir.path().join("temp_dup.bin");
        fs::write(&file, vec![1u8; 4096]).unwrap();

        let req = DeleteRequest {
            paths: vec![file.to_string_lossy().to_string()],
            permanent: true,
        };
        let res = delete_files(&req);
        assert_eq!(res.deleted_paths.len(), 1);
        assert!(res.failed.is_empty());
        assert_eq!(res.freed_bytes, 4096);
        assert!(!file.exists());
    }
}
