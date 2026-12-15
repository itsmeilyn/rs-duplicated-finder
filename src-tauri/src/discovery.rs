use crate::models::{DriveInfo, KnownFolderInfo};

#[cfg(windows)]
pub fn list_drives() -> Vec<DriveInfo> {
    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::{
        GetDiskFreeSpaceExW, GetDriveTypeW, GetLogicalDriveStringsW, GetVolumeInformationW,
    };

    // Win32 drive type constants
    const DRIVE_REMOVABLE: u32 = 2;
    const DRIVE_FIXED: u32 = 3;
    const DRIVE_REMOTE: u32 = 4;
    const DRIVE_CDROM: u32 = 5;
    const DRIVE_RAMDISK: u32 = 6;

    let mut buffer = vec![0u16; 512];
    let len = unsafe { GetLogicalDriveStringsW(Some(&mut buffer)) } as usize;
    if len == 0 {
        return Vec::new();
    }

    let mut drives = Vec::new();
    let slice = &buffer[..len.min(buffer.len())];
    for chunk in slice.split(|&c| c == 0) {
        if chunk.is_empty() {
            continue;
        }
        let path = String::from_utf16_lossy(chunk);
        let mut wide: Vec<u16> = chunk.to_vec();
        wide.push(0);

        let dtype_code = unsafe { GetDriveTypeW(PCWSTR(wide.as_ptr())) };
        let drive_type = match dtype_code {
            DRIVE_FIXED => "Fixed",
            DRIVE_REMOVABLE => "Removable",
            DRIVE_REMOTE => "Network",
            DRIVE_CDROM => "Optical",
            DRIVE_RAMDISK => "RAM Disk",
            _ => continue,
        };

        // Skip empty optical drives that report 0 space
        let mut total_bytes = 0u64;
        let mut free_bytes = 0u64;
        let mut avail_bytes = 0u64;
        let space_ok = unsafe {
            GetDiskFreeSpaceExW(
                PCWSTR(wide.as_ptr()),
                Some(&mut avail_bytes),
                Some(&mut total_bytes),
                Some(&mut free_bytes),
            )
            .is_ok()
        };
        if !space_ok || total_bytes == 0 {
            continue;
        }

        let mut vol_name = vec![0u16; 261];
        let label = unsafe {
            let ok = GetVolumeInformationW(
                PCWSTR(wide.as_ptr()),
                Some(&mut vol_name),
                None,
                None,
                None,
                None,
            )
            .is_ok();
            if ok {
                let nul = vol_name.iter().position(|&c| c == 0).unwrap_or(vol_name.len());
                String::from_utf16_lossy(&vol_name[..nul])
            } else {
                String::new()
            }
        };

        drives.push(DriveInfo {
            path,
            label,
            drive_type: drive_type.to_string(),
            total_bytes,
            free_bytes: avail_bytes,
        });
    }

    drives
}

#[cfg(not(windows))]
pub fn list_drives() -> Vec<DriveInfo> {
    Vec::new()
}

#[cfg(windows)]
pub fn list_known_folders() -> Vec<KnownFolderInfo> {
    use windows::Win32::Foundation::HANDLE;
    use windows::Win32::System::Com::CoTaskMemFree;
    use windows::Win32::UI::Shell::{
        FOLDERID_Desktop, FOLDERID_Documents, FOLDERID_Downloads, FOLDERID_Music,
        FOLDERID_Pictures, FOLDERID_Videos, SHGetKnownFolderPath, KF_FLAG_DEFAULT,
    };

    let targets = [
        ("pictures", "Pictures", FOLDERID_Pictures),
        ("videos", "Videos", FOLDERID_Videos),
        ("documents", "Documents", FOLDERID_Documents),
        ("music", "Music", FOLDERID_Music),
        ("downloads", "Downloads", FOLDERID_Downloads),
        ("desktop", "Desktop", FOLDERID_Desktop),
    ];

    let mut result = Vec::new();
    for (id, name, folder_id) in targets {
        unsafe {
            if let Ok(pwstr) = SHGetKnownFolderPath(&folder_id, KF_FLAG_DEFAULT, HANDLE::default()) {
                if let Ok(path_str) = pwstr.to_string() {
                    if std::path::Path::new(&path_str).exists() {
                        result.push(KnownFolderInfo {
                            id: id.to_string(),
                            name: name.to_string(),
                            path: path_str,
                        });
                    }
                }
                CoTaskMemFree(Some(pwstr.0 as *const core::ffi::c_void));
            }
        }
    }
    result
}

#[cfg(not(windows))]
pub fn list_known_folders() -> Vec<KnownFolderInfo> {
    Vec::new()
}
