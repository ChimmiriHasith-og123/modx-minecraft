#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod detector;
mod doctor;
mod installer;
mod library;
mod manifest;
mod security;

use detector::{detect_java_installations, get_launcher_capabilities as detect_all_launchers, DetectedJava, DetectedLauncher};
use doctor::{diagnose_instance, repair_instance_safely, DoctorReport, RepairSummary};
use installer::{
    clear_cache, get_cache_stats, install_manifest_safely, launch_prism_instance,
    open_prism_launcher, CacheStats, InstallSummary,
};
use library::{
    load_installed_games, load_preferences, mark_game_played, open_directory_in_os,
    save_preferences, uninstall_game_safely, ConnectPreferences, InstalledGameRecord,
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
fn get_detected_launchers() -> Vec<DetectedLauncher> {
    detect_all_launchers()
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
    confirm_existing: bool,
    concurrency: Option<usize>,
    server_address: Option<String>,
) -> Result<InstallSummary, String> {
    state.cancel_flag.store(false, Ordering::Relaxed);
    let dir = app_data_dir(&app)?;
    let manifest = load_manifest_from_path(&PathBuf::from(manifest_path))?;
    install_manifest_safely(
        &app,
        &dir,
        &manifest,
        &PathBuf::from(target_instances_dir),
        confirm_existing,
        concurrency.unwrap_or(3),
        server_address,
        state.cancel_flag.clone(),
    )
    .await
}

#[tauri::command]
fn launch_prism() -> Result<(), String> {
    open_prism_launcher()
}

#[tauri::command]
fn launch_instance(
    app: AppHandle,
    id: String,
    instance_folder_name: String,
    server_address: Option<String>,
) -> Result<(), String> {
    let dir = app_data_dir(&app)?;
    launch_prism_instance(&instance_folder_name, server_address.as_deref())?;
    let _ = mark_game_played(&dir, &id);
    Ok(())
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

fn main() {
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
            get_installed_games,
            run_instance_doctor,
            repair_instance,
            uninstall_game,
            open_instance_folder,
            get_download_cache_stats,
            clear_download_cache,
            inspect_manifest,
            cancel_install,
            run_install,
            launch_prism,
            launch_instance
        ])
        .run(tauri::generate_context!())
        .expect("error while running MODX Connect");
}
