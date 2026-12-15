mod deleter;
mod discovery;
mod exclusions;
mod filters;
mod models;
mod scanner;
mod thumbnail;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use tauri::{AppHandle, Emitter, State};

use crate::models::{DeleteRequest, DeleteResult, ScanConfig, ScanResult, ScanSources};

struct AppState {
    active_cancel: Mutex<Option<Arc<AtomicBool>>>,
}

#[tauri::command]
fn get_scan_sources() -> ScanSources {
    ScanSources {
        drives: discovery::list_drives(),
        known_folders: discovery::list_known_folders(),
        default_exclusions: exclusions::default_exclusion_descriptions(),
    }
}

#[tauri::command]
async fn start_scan(
    app: AppHandle,
    state: State<'_, AppState>,
    config: ScanConfig,
) -> Result<ScanResult, String> {
    if config.roots.is_empty() {
        return Err("Please select at least one folder or drive to scan".to_string());
    }

    let cancel_token = Arc::new(AtomicBool::new(false));
    {
        let mut guard = state
            .active_cancel
            .lock()
            .map_err(|_| "Failed to lock scan state".to_string())?;
        if let Some(prev) = guard.replace(cancel_token.clone()) {
            prev.store(true, Ordering::Relaxed);
        }
    }

    let app_handle = app.clone();
    let cancel_for_task = cancel_token.clone();

    let result = tokio::task::spawn_blocking(move || {
        scanner::run_scan(&config, cancel_for_task, move |progress| {
            let _ = app_handle.emit("scan-progress", progress);
        })
    })
    .await
    .map_err(|e| format!("Scan task panicked: {e}"))?;

    if let Ok(mut guard) = state.active_cancel.lock() {
        *guard = None;
    }

    Ok(result)
}

#[tauri::command]
fn cancel_scan(state: State<'_, AppState>) -> Result<(), String> {
    let guard = state
        .active_cancel
        .lock()
        .map_err(|_| "Failed to lock scan state".to_string())?;
    if let Some(token) = guard.as_ref() {
        token.store(true, Ordering::Relaxed);
    }
    Ok(())
}

#[tauri::command]
async fn get_thumbnail(path: String, size: Option<i32>) -> Result<String, String> {
    let px = size.unwrap_or(256).clamp(48, 512);
    tokio::task::spawn_blocking(move || thumbnail::extract_thumbnail(&path, px))
        .await
        .map_err(|e| format!("Thumbnail task failed: {e}"))?
}

#[tauri::command]
async fn delete_files(request: DeleteRequest) -> Result<DeleteResult, String> {
    tokio::task::spawn_blocking(move || deleter::delete_files(&request))
        .await
        .map_err(|e| format!("Delete task failed: {e}"))
}

#[tauri::command]
fn reveal_in_explorer(path: String) -> Result<(), String> {
    #[cfg(windows)]
    {
        std::process::Command::new("explorer")
            .args(["/select,", &path])
            .spawn()
            .map_err(|e| format!("Failed to open Explorer: {e}"))?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = path;
        Err("Reveal in Explorer is only supported on Windows".to_string())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState {
            active_cancel: Mutex::new(None),
        })
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            get_scan_sources,
            start_scan,
            cancel_scan,
            get_thumbnail,
            delete_files,
            reveal_in_explorer,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
