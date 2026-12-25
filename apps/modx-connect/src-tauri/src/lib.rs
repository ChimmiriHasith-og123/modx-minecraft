mod detector;
mod doctor;
mod installer;
mod launchers;
mod library;
mod manifest;
mod security;

use detector::{detect_java_installations, DetectedJava};
use doctor::{diagnose_instance, repair_instance_safely, DoctorReport, RepairSummary};
use installer::{clear_cache, get_cache_stats, install_manifest_safely, CacheStats, InstallSummary};
use launchers::{
    detect_all_with_prefs, find_adapter, launch_instance_by_adapter, open_launcher_by_id,
    validate_manual_executable, LaunchOutcome, LauncherAdapterInfo, ProfilePrepResult,
};
use library::{
    load_installed_games, load_preferences, mark_game_played, open_directory_in_os,
    relink_installed_game, save_preferences, uninstall_game_safely, ConnectPreferences,
    InstalledGameRecord,
};
use manifest::{load_manifest_from_path, ValidatedManifest};
use security::{validate_deep_link_url, ValidatedDeepLink};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Manager, State};

struct AppState {
    cancel_flag: Arc<AtomicBool>,
    pending_deep_link: Option<ValidatedDeepLink>,
}

fn app_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map_err(|e| format!("Could not resolve MODX Connect data directory: {e}"))
}

#[tauri::command]
fn get_detected_launchers(app: AppHandle) -> Vec<LauncherAdapterInfo> {
    let prefs = app_data_dir(&app)
        .map(|d| load_preferences(&d))
        .unwrap_or_default();
    detect_all_with_prefs(&prefs.preferred_launcher_id, &prefs.manual_launcher_paths)
}

#[tauri::command]
fn detect_java_installs() -> Vec<DetectedJava> {
    detect_java_installations()
}

#[tauri::command]
fn get_pending_deep_link(state: State<'_, AppState>) -> Option<ValidatedDeepLink> {
    state.pending_deep_link.clone()
}

#[tauri::command]
fn parse_deep_link(raw_url: String) -> Result<ValidatedDeepLink, String> {
    validate_deep_link_url(&raw_url)
}

#[tauri::command]
fn load_user_preferences(app: AppHandle) -> Result<ConnectPreferences, String> {
    let dir = app_data_dir(&app)?;
    Ok(load_preferences(&dir))
}

#[tauri::command]
fn save_user_preferences(
    app: AppHandle,
    prefs: ConnectPreferences,
) -> Result<ConnectPreferences, String> {
    let dir = app_data_dir(&app)?;
    save_preferences(&dir, prefs)
}

#[tauri::command]
fn set_manual_launcher_path(
    app: AppHandle,
    launcher_id: String,
    path: String,
) -> Result<ConnectPreferences, String> {
    let dir = app_data_dir(&app)?;
    let valid_path = validate_manual_executable(&path)?;
    let mut prefs = load_preferences(&dir);
    prefs
        .manual_launcher_paths
        .insert(launcher_id, valid_path.to_string_lossy().to_string());
    save_preferences(&dir, prefs)
}

#[tauri::command]
fn get_installed_games(app: AppHandle) -> Result<Vec<InstalledGameRecord>, String> {
    let dir = app_data_dir(&app)?;
    Ok(load_installed_games(&dir))
}

#[tauri::command]
fn run_instance_doctor(app: AppHandle, id: String) -> Result<DoctorReport, String> {
    let dir = app_data_dir(&app)?;
    let list = load_installed_games(&dir);
    let rec = list
        .into_iter()
        .find(|r| r.id == id)
        .ok_or_else(|| "Installed game not found.".to_string())?;
    Ok(diagnose_instance(&rec))
}

#[tauri::command]
fn repair_instance(app: AppHandle, id: String) -> Result<RepairSummary, String> {
    let dir = app_data_dir(&app)?;
    let list = load_installed_games(&dir);
    let rec = list
        .into_iter()
        .find(|r| r.id == id)
        .ok_or_else(|| "Installed game not found.".to_string())?;
    repair_instance_safely(&rec)
}

#[tauri::command]
fn uninstall_game(app: AppHandle, id: String, delete_saves: bool) -> Result<String, String> {
    let dir = app_data_dir(&app)?;
    uninstall_game_safely(&dir, &id, delete_saves)
}

#[tauri::command]
fn relink_instance(
    app: AppHandle,
    id: String,
    target_launcher_id: String,
) -> Result<InstalledGameRecord, String> {
    if find_adapter(&target_launcher_id).is_none() {
        return Err(format!("Unsupported launcher adapter: {target_launcher_id}"));
    }
    let dir = app_data_dir(&app)?;
    let updated = relink_installed_game(&dir, &id, &target_launcher_id)?;
    if let Some(adapter) = find_adapter(&target_launcher_id) {
        let base_dir = PathBuf::from(&updated.instances_root);
        let _ = adapter.prepare_profile(&updated, &base_dir, None);
    }
    Ok(updated)
}

#[tauri::command]
fn prepare_launcher_profile(
    app: AppHandle,
    id: String,
    launcher_base_dir: Option<String>,
) -> Result<ProfilePrepResult, String> {
    let dir = app_data_dir(&app)?;
    let list = load_installed_games(&dir);
    let rec = list
        .into_iter()
        .find(|r| r.id == id)
        .ok_or_else(|| "Installed game not found.".to_string())?;
    let Some(adapter) = find_adapter(&rec.launcher_id) else {
        return Err(format!("No launcher adapter found for '{}'.", rec.launcher_id));
    };
    let java_dir = detect_java_installations()
        .into_iter()
        .find(|j| j.major_version >= detector::required_java_major(&rec.minecraft_version))
        .map(|j| j.path);
    let base_dir = launcher_base_dir
        .filter(|s| !s.trim().is_empty())
        .map(PathBuf::from)
        .or_else(|| {
            if rec.launcher_id == "sklauncher" || rec.launcher_id == "minecraft-official" {
                dirs::config_dir().map(|c| c.join(".minecraft"))
            } else {
                Some(PathBuf::from(&rec.instances_root))
            }
        })
        .ok_or_else(|| "Could not determine launcher configuration directory.".to_string())?;
    adapter.prepare_profile(&rec, &base_dir, java_dir.as_deref())
}

#[tauri::command]
fn open_instance_folder(path: String) -> Result<(), String> {
    open_directory_in_os(&path)
}

#[tauri::command]
fn get_download_cache_stats(app: AppHandle) -> Result<CacheStats, String> {
    let dir = app_data_dir(&app)?;
    Ok(get_cache_stats(&dir))
}

#[tauri::command]
fn clear_download_cache(app: AppHandle) -> Result<CacheStats, String> {
    let dir = app_data_dir(&app)?;
    clear_cache(&dir)
}

#[tauri::command]
fn inspect_manifest(path: String) -> Result<ValidatedManifest, String> {
    load_manifest_from_path(&PathBuf::from(path))
}

#[tauri::command]
fn cancel_install(state: State<'_, AppState>) {
    state.cancel_flag.store(true, Ordering::Relaxed);
}

#[tauri::command]
async fn run_install(
    app: AppHandle,
    state: State<'_, AppState>,
    manifest_path: String,
    target_instances_dir: String,
    launcher_id: Option<String>,
    confirm_existing: bool,
    concurrency: Option<usize>,
    server_address: Option<String>,
) -> Result<InstallSummary, String> {
    state.cancel_flag.store(false, Ordering::Relaxed);
    let dir = app_data_dir(&app)?;
    let prefs = load_preferences(&dir);
    let detected = detect_all_with_prefs(&prefs.preferred_launcher_id, &prefs.manual_launcher_paths);
    let chosen_launcher = launcher_id
        .filter(|s| !s.trim().is_empty())
        .or_else(|| {
            detected
                .iter()
                .find(|l| l.recommended)
                .map(|l| l.id.clone())
        })
        .unwrap_or_else(|| "sklauncher".to_string());

    let manifest = load_manifest_from_path(&PathBuf::from(manifest_path))?;
    install_manifest_safely(
        &app,
        &dir,
        &manifest,
        &PathBuf::from(target_instances_dir),
        &chosen_launcher,
        confirm_existing,
        concurrency.unwrap_or(prefs.max_concurrency),
        server_address,
        state.cancel_flag.clone(),
    )
    .await
}

#[tauri::command]
fn open_launcher(app: AppHandle, launcher_id: Option<String>) -> LaunchOutcome {
    let prefs = app_data_dir(&app)
        .map(|d| load_preferences(&d))
        .unwrap_or_default();
    let detected = detect_all_with_prefs(&prefs.preferred_launcher_id, &prefs.manual_launcher_paths);
    let target_id = launcher_id
        .filter(|s| !s.trim().is_empty())
        .or_else(|| detected.iter().find(|l| l.recommended).map(|l| l.id.clone()))
        .unwrap_or_else(|| "sklauncher".to_string());
    open_launcher_by_id(&target_id, &prefs.manual_launcher_paths, None)
}

#[tauri::command]
fn launch_instance(
    app: AppHandle,
    id: String,
    launcher_id: Option<String>,
) -> Result<LaunchOutcome, String> {
    let dir = app_data_dir(&app)?;
    let prefs = load_preferences(&dir);
    let list = load_installed_games(&dir);
    let rec = list
        .into_iter()
        .find(|r| r.id == id)
        .ok_or_else(|| "Installed game not found.".to_string())?;
    let outcome = launch_instance_by_adapter(
        &rec,
        launcher_id.as_deref(),
        &prefs.preferred_launcher_id,
        &prefs.manual_launcher_paths,
    );
    if outcome.ok {
        let _ = mark_game_played(&dir, &id);
    }
    Ok(outcome)
}

fn read_cli_deep_link() -> Option<ValidatedDeepLink> {
    for arg in std::env::args().skip(1) {
        if arg.starts_with("modx://") {
            if let Ok(validated) = validate_deep_link_url(&arg) {
                return Some(validated);
            }
        }
    }
    None
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let pending_deep_link = read_cli_deep_link();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState {
            cancel_flag: Arc::new(AtomicBool::new(false)),
            pending_deep_link,
        })
        .invoke_handler(tauri::generate_handler![
            get_detected_launchers,
            detect_java_installs,
            get_pending_deep_link,
            parse_deep_link,
            load_user_preferences,
            save_user_preferences,
            set_manual_launcher_path,
            get_installed_games,
            run_instance_doctor,
            repair_instance,
            uninstall_game,
            relink_instance,
            prepare_launcher_profile,
            open_instance_folder,
            get_download_cache_stats,
            clear_download_cache,
            inspect_manifest,
            cancel_install,
            run_install,
            open_launcher,
            launch_instance
        ])
        .run(tauri::generate_context!())
        .expect("error while running MODX Connect");
}
