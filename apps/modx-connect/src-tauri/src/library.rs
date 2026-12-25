use crate::security::ensure_within_base_dir;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConnectPreferences {
    pub onboarding_completed: bool,
    /// Empty string means auto-recommend first detected launcher on this platform (never defaults to unavailable Prism).
    pub preferred_launcher_id: String,
    pub preferred_instances_dir: String,
    #[serde(default)]
    pub manual_launcher_paths: HashMap<String, String>,
    pub max_concurrency: usize,
    pub theme: String,
    pub sound_enabled: bool,
}

impl Default for ConnectPreferences {
    fn default() -> Self {
        Self {
            onboarding_completed: false,
            preferred_launcher_id: String::new(),
            preferred_instances_dir: String::new(),
            manual_launcher_paths: HashMap::new(),
            max_concurrency: 3,
            theme: "dark".to_string(),
            sound_enabled: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InstalledGameRecord {
    pub id: String,
    pub name: String,
    pub project_id: Option<String>,
    pub instance_dir: String,
    pub instances_root: String,
    pub launcher_id: String,
    pub minecraft_version: String,
    pub loader: String,
    pub loader_version: String,
    pub installed_size_bytes: u64,
    pub file_count: usize,
    pub installed_at_epoch: u64,
    pub last_played_epoch: Option<u64>,
    pub health_status: String,
    pub server_address: Option<String>,
}

pub fn now_epoch_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn prefs_path(data_dir: &Path) -> PathBuf {
    data_dir.join("preferences.json")
}

fn library_path(data_dir: &Path) -> PathBuf {
    data_dir.join("installed_games.json")
}

pub fn load_preferences(data_dir: &Path) -> ConnectPreferences {
    let path = prefs_path(data_dir);
    std::fs::read_to_string(path)
        .ok()
        .and_then(|s| serde_json::from_str::<ConnectPreferences>(&s).ok())
        .unwrap_or_default()
}

pub fn save_preferences(data_dir: &Path, mut prefs: ConnectPreferences) -> Result<ConnectPreferences, String> {
    std::fs::create_dir_all(data_dir)
        .map_err(|e| format!("Failed to create app data directory: {e}"))?;
    prefs.max_concurrency = prefs.max_concurrency.clamp(1, 6);
    if prefs.theme != "light" {
        prefs.theme = "dark".to_string();
    }
    let json = serde_json::to_string_pretty(&prefs)
        .map_err(|e| format!("Failed to serialize preferences: {e}"))?;
    std::fs::write(prefs_path(data_dir), json)
        .map_err(|e| format!("Failed to save preferences: {e}"))?;
    Ok(prefs)
}

pub fn load_installed_games(data_dir: &Path) -> Vec<InstalledGameRecord> {
    let path = library_path(data_dir);
    let mut records: Vec<InstalledGameRecord> = std::fs::read_to_string(path)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();

    // Refresh real size & existence without modifying files
    for rec in &mut records {
        let p = PathBuf::from(&rec.instance_dir);
        if p.exists() {
            let (bytes, count) = compute_dir_size_safe(&p);
            rec.installed_size_bytes = bytes;
            rec.file_count = count;
        } else {
            rec.health_status = "missing".to_string();
        }
    }
    records
}

pub fn save_installed_games(data_dir: &Path, records: &[InstalledGameRecord]) -> Result<(), String> {
    std::fs::create_dir_all(data_dir)
        .map_err(|e| format!("Failed to create app data directory: {e}"))?;
    let json = serde_json::to_string_pretty(records)
        .map_err(|e| format!("Failed to serialize library: {e}"))?;
    std::fs::write(library_path(data_dir), json)
        .map_err(|e| format!("Failed to save library: {e}"))
}

pub fn upsert_installed_game(data_dir: &Path, entry: InstalledGameRecord) -> Result<(), String> {
    let mut list = load_installed_games(data_dir);
    if let Some(pos) = list.iter().position(|r| r.instance_dir == entry.instance_dir) {
        list[pos] = entry;
    } else {
        list.insert(0, entry);
    }
    save_installed_games(data_dir, &list)
}

pub fn mark_game_played(data_dir: &Path, id: &str) -> Result<(), String> {
    let mut list = load_installed_games(data_dir);
    if let Some(item) = list.iter_mut().find(|r| r.id == id) {
        item.last_played_epoch = Some(now_epoch_secs());
    }
    save_installed_games(data_dir, &list)
}

/// Switches an existing MODX instance to another compatible launcher without redownloading mods or touching saves/.
pub fn relink_installed_game(
    data_dir: &Path,
    id: &str,
    new_launcher_id: &str,
) -> Result<InstalledGameRecord, String> {
    let mut list = load_installed_games(data_dir);
    let Some(item) = list.iter_mut().find(|r| r.id == id) else {
        return Err("Installed game record not found.".to_string());
    };
    item.launcher_id = new_launcher_id.trim().to_string();
    let updated = item.clone();
    save_installed_games(data_dir, &list)?;
    Ok(updated)
}

/// Computes total file size and count while skipping symlinks to avoid loops/escape.
pub fn compute_dir_size_safe(root: &Path) -> (u64, usize) {
    let mut total_bytes = 0u64;
    let mut file_count = 0usize;
    let mut stack = vec![root.to_path_buf()];

    while let Some(dir) = stack.pop() {
        let Ok(entries) = std::fs::read_dir(dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let Ok(meta) = entry.metadata() else {
                continue;
            };
            if meta.file_type().is_symlink() {
                continue;
            }
            if meta.is_dir() {
                stack.push(entry.path());
            } else if meta.is_file() {
                total_bytes = total_bytes.saturating_add(meta.len());
                file_count += 1;
            }
        }
    }
    (total_bytes, file_count)
}

/// Safely removes an instance managed by MODX Connect while preserving `saves/` by default.
pub fn uninstall_game_safely(
    data_dir: &Path,
    id: &str,
    delete_saves: bool,
) -> Result<String, String> {
    let mut list = load_installed_games(data_dir);
    let Some(idx) = list.iter().position(|r| r.id == id) else {
        return Err("Installed game record not found.".to_string());
    };
    let record = list[idx].clone();
    let base = PathBuf::from(&record.instances_root);
    let target = PathBuf::from(&record.instance_dir);

    let mut message = String::new();
    if target.exists() {
        let confined = ensure_within_base_dir(&base, &target)?;
        if delete_saves {
            std::fs::remove_dir_all(&confined)
                .map_err(|e| format!("Failed to remove instance folder: {e}"))?;
            message = "Removed instance and worlds per your explicit confirmation.".to_string();
        } else {
            // Preserve saves/ into a sibling backup folder before removing instance files
            let saves_src = confined.join(".minecraft").join("saves");
            if saves_src.exists() {
                let backup_name = format!(
                    "{}-saved-worlds-{}",
                    target
                        .file_name()
                        .and_then(|n| n.to_str())
                        .unwrap_or("instance"),
                    now_epoch_secs()
                );
                let backup_dst = base.join(backup_name);
                let _ = std::fs::rename(&saves_src, &backup_dst);
                message = format!(
                    "Removed instance safely. Worlds preserved at {}.",
                    backup_dst.to_string_lossy()
                );
            } else {
                message = "Removed instance safely (no worlds folder found).".to_string();
            }
            std::fs::remove_dir_all(&confined)
                .map_err(|e| format!("Failed to remove instance folder: {e}"))?;
        }
    } else {
        message = "Instance folder was already missing; removed library entry.".to_string();
    }

    list.remove(idx);
    save_installed_games(data_dir, &list)?;
    Ok(message)
}

/// Opens an existing canonicalized directory in the OS file manager without invoking a shell.
pub fn open_directory_in_os(dir_path: &str) -> Result<(), String> {
    let path = PathBuf::from(dir_path);
    if !path.exists() || !path.is_dir() {
        return Err("Folder does not exist.".to_string());
    }
    let canon = path
        .canonicalize()
        .map_err(|_| "Could not resolve folder path.".to_string())?;

    #[cfg(target_os = "windows")]
    let status = Command::new("explorer").arg(&canon).spawn();
    #[cfg(target_os = "macos")]
    let status = Command::new("open").arg(&canon).spawn();
    #[cfg(target_os = "android")]
    let status: std::io::Result<std::process::Child> = Err(std::io::Error::new(
        std::io::ErrorKind::Unsupported,
        "Use your Android file manager or launcher picker to browse scoped storage.",
    ));
    #[cfg(all(unix, not(target_os = "macos"), not(target_os = "android")))]
    let status = Command::new("xdg-open").arg(&canon).spawn();

    status
        .map(|_| ())
        .map_err(|e| format!("Could not open folder in OS file manager: {e}"))
}
