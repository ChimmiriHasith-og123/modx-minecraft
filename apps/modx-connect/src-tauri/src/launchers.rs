use crate::detector::required_java_major;
use crate::library::InstalledGameRecord;
use crate::security::{sanitize_instance_folder_name, validate_server_address};
use serde::Serialize;
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::Command;

#[derive(Debug, Clone, Serialize)]
pub struct LaunchOutcome {
    pub ok: bool,
    /// "launcher-opened" | "direct-launch-requested" | "android-intent-requested" | "manual-handoff" | "launcher-missing"
    pub status: String,
    pub launcher_id: String,
    pub launcher_name: String,
    pub instance_dir: Option<String>,
    pub command_hint: Option<String>,
    pub message: String,
    pub remaining_steps: Vec<String>,
    /// Always false when opening a launcher or issuing an external launch request.
    /// MODX never falsely claims Minecraft finished booting.
    pub launch_confirmed: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProfilePrepResult {
    pub ok: bool,
    pub profile_path: String,
    pub profile_key: String,
    pub backup_path: Option<String>,
    pub message: String,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct LauncherAdapterInfo {
    pub id: String,
    pub name: String,
    pub platform: String,
    pub support_level: String,
    pub detected: bool,
    pub recommended: bool,
    pub instances_dir: Option<String>,
    pub executable_path: Option<String>,
    pub android_package_name: Option<String>,
    pub mrpack_import: bool,
    pub isolated_instances: bool,
    pub direct_launch_cli: bool,
    pub direct_server_join: bool,
    pub supports_profile_automation: bool,
    pub notes: String,
}

#[derive(Debug, Clone)]
pub struct AdapterDetection {
    pub detected: bool,
    pub instances_dir: Option<PathBuf>,
    pub executable_path: Option<PathBuf>,
}

pub trait LauncherAdapter: Send + Sync {
    fn id(&self) -> &'static str;
    fn name(&self) -> &'static str;
    fn platform(&self) -> &'static str;
    fn support_level(&self) -> &'static str;
    fn android_package_name(&self) -> Option<&'static str> {
        None
    }
    fn mrpack_import(&self) -> bool;
    fn isolated_instances(&self) -> bool;
    fn direct_launch_cli(&self) -> bool;
    fn direct_server_join(&self) -> bool;
    fn supports_profile_automation(&self) -> bool;
    fn notes(&self) -> &'static str;

    fn detect(&self, manual_exe: Option<&Path>) -> AdapterDetection;

    fn open_launcher(
        &self,
        detection: &AdapterDetection,
        work_dir: Option<&Path>,
    ) -> LaunchOutcome;

    fn launch_instance(
        &self,
        record: &InstalledGameRecord,
        detection: &AdapterDetection,
    ) -> LaunchOutcome;

    fn prepare_profile(
        &self,
        record: &InstalledGameRecord,
        base_dir: &Path,
        java_dir: Option<&str>,
    ) -> Result<ProfilePrepResult, String>;
}

/// Validates a manual launcher executable path selected by the user.
pub fn validate_manual_executable(raw: &str) -> Result<PathBuf, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.contains('\0') {
        return Err("Executable path is empty or invalid.".to_string());
    }
    let path = PathBuf::from(trimmed);
    if !path.is_absolute() {
        return Err("Please select an absolute path to the launcher executable.".to_string());
    }
    if !path.exists() || !path.is_file() {
        return Err("Selected launcher executable does not exist on disk.".to_string());
    }
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    let allowed_ext = matches!(ext.as_str(), "exe" | "jar" | "appimage" | "");
    if !allowed_ext {
        return Err("Unsupported launcher binary type. Choose an .exe, .jar, or executable file.".to_string());
    }
    Ok(path)
}

/// Spawns a legitimate launcher executable safely (no shell invocation).
fn spawn_launcher_binary(exe: &Path, args: &[String]) -> Result<(), String> {
    let ext = exe
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();

    let mut cmd = if ext == "jar" {
        let mut c = Command::new("java");
        c.arg("-jar").arg(exe);
        c
    } else {
        Command::new(exe)
    };
    for arg in args {
        cmd.arg(arg);
    }
    cmd.spawn()
        .map_err(|e| format!("Failed to start {}: {e}", exe.to_string_lossy()))?;
    Ok(())
}

/// Best-effort check whether SKlauncher is running on Windows so we never fight its save-on-exit.
#[cfg(target_os = "windows")]
fn is_process_running(exe_name: &str) -> bool {
    let output = Command::new("tasklist")
        .args(["/FI", &format!("IMAGENAME eq {exe_name}"), "/NH"])
        .output();
    match output {
        Ok(out) => {
            let text = String::from_utf8_lossy(&out.stdout).to_ascii_lowercase();
            text.contains(&exe_name.to_ascii_lowercase())
        }
        Err(_) => false,
    }
}

#[cfg(not(target_os = "windows"))]
fn is_process_running(_exe_name: &str) -> bool {
    false
}

/// Non-destructively merges a custom profile into a standard Minecraft `launcher_profiles.json`.
/// Always backs up the existing file to `launcher_profiles.json.modx.bak` and preserves
/// every existing profile, authentication database, and clientToken.
pub fn merge_launcher_profile_json(
    profiles_file: &Path,
    profile_key: &str,
    profile_name: &str,
    game_dir: &Path,
    version_id: &str,
    java_dir: Option<&str>,
    max_memory_mb: Option<u32>,
) -> Result<ProfilePrepResult, String> {
    let mut root: Map<String, Value> = if profiles_file.exists() {
        let raw = std::fs::read_to_string(profiles_file)
            .map_err(|e| format!("Could not read launcher_profiles.json: {e}"))?;
        let parsed: Value = serde_json::from_str(&raw)
            .map_err(|e| format!("Existing launcher_profiles.json is invalid JSON: {e}"))?;
        match parsed {
            Value::Object(map) => map,
            _ => {
                return Err(
                    "Existing launcher_profiles.json is not a JSON object; aborting to preserve user data."
                        .to_string(),
                )
            }
        }
    } else {
        let mut m = Map::new();
        m.insert("profiles".to_string(), Value::Object(Map::new()));
        m.insert("version".to_string(), json!(3));
        m
    };

    let backup_path = if profiles_file.exists() {
        let bak = profiles_file.with_extension("json.modx.bak");
        std::fs::copy(profiles_file, &bak)
            .map_err(|e| format!("Could not create backup of launcher_profiles.json: {e}"))?;
        Some(bak.to_string_lossy().to_string())
    } else {
        None
    };

    let profiles_obj = root
        .entry("profiles".to_string())
        .or_insert_with(|| Value::Object(Map::new()));

    let Some(profiles_map) = profiles_obj.as_object_mut() else {
        return Err("launcher_profiles.json has a non-object 'profiles' field; aborting safely.".to_string());
    };

    let mut entry = Map::new();
    entry.insert("name".to_string(), json!(profile_name));
    entry.insert("type".to_string(), json!("custom"));
    entry.insert("lastVersionId".to_string(), json!(version_id));
    entry.insert(
        "gameDir".to_string(),
        json!(game_dir.to_string_lossy().to_string()),
    );
    if let Some(jdir) = java_dir.filter(|s| !s.trim().is_empty()) {
        entry.insert("javaDir".to_string(), json!(jdir));
    }
    if let Some(mb) = max_memory_mb {
        let clamped = mb.clamp(1024, 32768);
        entry.insert(
            "javaArgs".to_string(),
            json!(format!("-Xmx{clamped}M -XX:+UnlockExperimentalVMOptions -XX:+UseG1GC")),
        );
    }

    // Preserve original `created` timestamp if updating an existing MODX profile
    if let Some(existing) = profiles_map.get(profile_key).and_then(|v| v.as_object()) {
        if let Some(created) = existing.get("created") {
            entry.insert("created".to_string(), created.clone());
        }
    }

    profiles_map.insert(profile_key.to_string(), Value::Object(entry));

    if let Some(parent) = profiles_file.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create launcher config directory: {e}"))?;
    }
    let serialized = serde_json::to_string_pretty(&Value::Object(root))
        .map_err(|e| format!("Failed to serialize launcher_profiles.json: {e}"))?;
    std::fs::write(profiles_file, serialized)
        .map_err(|e| format!("Failed to write launcher_profiles.json: {e}"))?;

    Ok(ProfilePrepResult {
        ok: true,
        profile_path: profiles_file.to_string_lossy().to_string(),
        profile_key: profile_key.to_string(),
        backup_path,
        message: format!(
            "Safely registered profile '{profile_name}' pointing to {} (existing profiles preserved).",
            game_dir.to_string_lossy()
        ),
        warnings: Vec::new(),
    })
}

fn find_sklauncher_executable(manual: Option<&Path>) -> Option<PathBuf> {
    if let Some(p) = manual.filter(|p| p.exists() && p.is_file()) {
        return Some(p.to_path_buf());
    }
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Some(local) = dirs::data_local_dir() {
        candidates.push(local.join("Programs").join("SKlauncher").join("SKlauncher.exe"));
        candidates.push(local.join("SKlauncher").join("SKlauncher.exe"));
    }
    candidates.push(PathBuf::from(r"C:\Program Files\SKlauncher\SKlauncher.exe"));
    candidates.push(PathBuf::from(r"C:\Program Files (x86)\SKlauncher\SKlauncher.exe"));
    if let Some(config) = dirs::config_dir() {
        candidates.push(config.join("sklauncher").join("SKlauncher.exe"));
        candidates.push(config.join("sklauncher").join("SKlauncher.jar"));
        candidates.push(config.join(".minecraft").join("sklauncher").join("SKlauncher.jar"));
    }
    if let Some(desktop) = dirs::desktop_dir() {
        candidates.push(desktop.join("SKlauncher.exe"));
        candidates.push(desktop.join("SKlauncher.jar"));
    }
    if let Some(downloads) = dirs::download_dir() {
        candidates.push(downloads.join("SKlauncher.exe"));
        candidates.push(downloads.join("SKlauncher.jar"));
    }
    candidates.into_iter().find(|p| p.exists() && p.is_file())
}

fn find_prism_executable_internal(manual: Option<&Path>) -> Option<PathBuf> {
    if let Some(p) = manual.filter(|p| p.exists() && p.is_file()) {
        return Some(p.to_path_buf());
    }
    let candidates = [
        dirs::data_local_dir()
            .map(|d| d.join("Programs").join("PrismLauncher").join("prismlauncher.exe")),
        Some(PathBuf::from(r"C:\Program Files\PrismLauncher\prismlauncher.exe")),
        Some(PathBuf::from(r"C:\Program Files (x86)\PrismLauncher\prismlauncher.exe")),
        Some(PathBuf::from("/usr/bin/prismlauncher")),
        Some(PathBuf::from("/Applications/Prism Launcher.app/Contents/MacOS/prismlauncher")),
    ];
    candidates.into_iter().flatten().find(|p| p.exists())
}

fn version_id_for_record(record: &InstalledGameRecord) -> String {
    if record.loader.eq_ignore_ascii_case("fabric") && !record.loader_version.is_empty() {
        format!(
            "fabric-loader-{}-{}",
            record.loader_version, record.minecraft_version
        )
    } else if record.loader.eq_ignore_ascii_case("quilt") && !record.loader_version.is_empty() {
        format!(
            "quilt-loader-{}-{}",
            record.loader_version, record.minecraft_version
        )
    } else {
        record.minecraft_version.clone()
    }
}

struct SklauncherAdapter;
impl LauncherAdapter for SklauncherAdapter {
    fn id(&self) -> &'static str {
        "sklauncher"
    }
    fn name(&self) -> &'static str {
        "SKlauncher"
    }
    fn platform(&self) -> &'static str {
        "windows"
    }
    fn support_level(&self) -> &'static str {
        "supported"
    }
    fn mrpack_import(&self) -> bool {
        false
    }
    fn isolated_instances(&self) -> bool {
        true
    }
    fn direct_launch_cli(&self) -> bool {
        false
    }
    fn direct_server_join(&self) -> bool {
        false
    }
    fn supports_profile_automation(&self) -> bool {
        true
    }
    fn notes(&self) -> &'static str {
        "Supported Windows target. Uses documented launcher_profiles.json (gameDir, javaDir, javaArgs) merged safely when closed, plus documented --workDir flag. Sign-in stays inside SKlauncher."
    }

    fn detect(&self, manual_exe: Option<&Path>) -> AdapterDetection {
        let config_dir = dirs::config_dir();
        let sk_dir = config_dir.as_ref().map(|d| d.join("sklauncher"));
        let mc_dir = config_dir.as_ref().map(|d| d.join(".minecraft"));
        let exe = find_sklauncher_executable(manual_exe);
        let dir_exists = sk_dir.as_ref().is_some_and(|p| p.exists())
            || mc_dir
                .as_ref()
                .is_some_and(|d| d.join("sklauncher").exists());
        let instances_dir = config_dir
            .as_ref()
            .map(|d| d.join("MODX-Instances"))
            .or_else(|| mc_dir.clone());
        AdapterDetection {
            detected: dir_exists || exe.is_some(),
            instances_dir,
            executable_path: exe,
        }
    }

    fn open_launcher(
        &self,
        detection: &AdapterDetection,
        work_dir: Option<&Path>,
    ) -> LaunchOutcome {
        let Some(exe) = detection.executable_path.as_ref() else {
            return LaunchOutcome {
                ok: false,
                status: "launcher-missing".to_string(),
                launcher_id: self.id().to_string(),
                launcher_name: self.name().to_string(),
                instance_dir: work_dir.map(|p| p.to_string_lossy().to_string()),
                command_hint: None,
                message: "SKlauncher executable was not found automatically. Select SKlauncher.exe or SKlauncher.jar in Settings.".to_string(),
                remaining_steps: vec![
                    "Open Settings → Manual Launcher Path and pick your SKlauncher.exe or SKlauncher.jar.".to_string(),
                    "Or open SKlauncher directly from your desktop / Start Menu.".to_string(),
                ],
                launch_confirmed: false,
            };
        };

        let mut args: Vec<String> = Vec::new();
        if let Some(wd) = work_dir.filter(|p| p.is_absolute() && p.exists()) {
            args.push("--workDir".to_string());
            args.push(wd.to_string_lossy().to_string());
        }

        match spawn_launcher_binary(exe, &args) {
            Ok(()) => LaunchOutcome {
                ok: true,
                status: "launcher-opened".to_string(),
                launcher_id: self.id().to_string(),
                launcher_name: self.name().to_string(),
                instance_dir: work_dir.map(|p| p.to_string_lossy().to_string()),
                command_hint: Some(exe.to_string_lossy().to_string()),
                message: "Opened SKlauncher. Minecraft launch is NOT yet confirmed — select your MODX profile inside SKlauncher and press Play.".to_string(),
                remaining_steps: vec![
                    "In SKlauncher, choose your MODX profile under Installations.".to_string(),
                    "Click Play inside SKlauncher (sign-in stays inside SKlauncher).".to_string(),
                ],
                launch_confirmed: false,
            },
            Err(e) => LaunchOutcome {
                ok: false,
                status: "manual-handoff".to_string(),
                launcher_id: self.id().to_string(),
                launcher_name: self.name().to_string(),
                instance_dir: work_dir.map(|p| p.to_string_lossy().to_string()),
                command_hint: None,
                message: e,
                remaining_steps: vec!["Open SKlauncher manually and pick your prepared MODX Game Directory.".to_string()],
                launch_confirmed: false,
            },
        }
    }

    fn launch_instance(
        &self,
        record: &InstalledGameRecord,
        detection: &AdapterDetection,
    ) -> LaunchOutcome {
        let mc_dir = PathBuf::from(&record.instance_dir).join(".minecraft");
        let java_major = required_java_major(&record.minecraft_version);
        let mut outcome = self.open_launcher(detection, None);
        outcome.instance_dir = Some(mc_dir.to_string_lossy().to_string());
        if outcome.ok {
            outcome.message = format!(
                "Opened SKlauncher for '{}'. Select the profile pointing to {} and click Play.",
                record.name,
                mc_dir.to_string_lossy()
            );
            outcome.remaining_steps = vec![
                format!("Confirm Fabric/loader ({} for MC {}) and Java {}+ in SKlauncher.", record.loader, record.minecraft_version, java_major),
                format!("Game Directory is already prepared at {}.", mc_dir.to_string_lossy()),
                "Press Play inside SKlauncher.".to_string(),
            ];
            if let Some(addr) = &record.server_address {
                outcome
                    .remaining_steps
                    .push(format!("To play with friends, join server: {addr}"));
            }
        } else {
            outcome.remaining_steps.insert(
                0,
                format!("Prepared instance folder: {}", mc_dir.to_string_lossy()),
            );
        }
        outcome
    }

    fn prepare_profile(
        &self,
        record: &InstalledGameRecord,
        base_dir: &Path,
        java_dir: Option<&str>,
    ) -> Result<ProfilePrepResult, String> {
        if is_process_running("SKlauncher.exe") || is_process_running("sklauncher.exe") {
            return Err("SKlauncher appears to be running. Please close SKlauncher first so it does not overwrite launcher_profiles.json on exit.".to_string());
        }
        let slug = sanitize_instance_folder_name(&record.name).to_ascii_lowercase();
        let profile_key = format!("modx-{slug}");
        let profile_name = format!("MODX: {}", record.name);
        let game_dir = PathBuf::from(&record.instance_dir).join(".minecraft");
        let profiles_file = base_dir.join("launcher_profiles.json");
        let version_id = version_id_for_record(record);
        let mut res = merge_launcher_profile_json(
            &profiles_file,
            &profile_key,
            &profile_name,
            &game_dir,
            &version_id,
            java_dir,
            Some(4096),
        )?;
        let expected_version_json = base_dir
            .join("versions")
            .join(&version_id)
            .join(format!("{version_id}.json"));
        if !expected_version_json.exists() && record.loader.eq_ignore_ascii_case("fabric") {
            res.warnings.push(format!(
                "Fabric version '{version_id}' is not yet in versions/. Open SKlauncher → Installations Manager once to let SKlauncher install Fabric natively, or use the official Fabric installer."
            ));
        }
        Ok(res)
    }
}

struct PrismAdapter;
impl LauncherAdapter for PrismAdapter {
    fn id(&self) -> &'static str {
        "prism"
    }
    fn name(&self) -> &'static str {
        "Prism Launcher"
    }
    fn platform(&self) -> &'static str {
        "cross-platform"
    }
    fn support_level(&self) -> &'static str {
        "supported"
    }
    fn mrpack_import(&self) -> bool {
        true
    }
    fn isolated_instances(&self) -> bool {
        true
    }
    fn direct_launch_cli(&self) -> bool {
        true
    }
    fn direct_server_join(&self) -> bool {
        true
    }
    fn supports_profile_automation(&self) -> bool {
        true
    }
    fn notes(&self) -> &'static str {
        "Supported desktop target with isolated instances, instance.cfg, .mrpack import, and documented CLI flags (-l, --server)."
    }

    fn detect(&self, manual_exe: Option<&Path>) -> AdapterDetection {
        let config_dir = dirs::config_dir();
        let prism_dir = config_dir.map(|d| d.join("PrismLauncher").join("instances"));
        let exe = find_prism_executable_internal(manual_exe);
        let detected = prism_dir.as_ref().is_some_and(|p| p.exists()) || exe.is_some();
        AdapterDetection {
            detected,
            instances_dir: prism_dir,
            executable_path: exe,
        }
    }

    fn open_launcher(
        &self,
        detection: &AdapterDetection,
        _work_dir: Option<&Path>,
    ) -> LaunchOutcome {
        let Some(exe) = detection.executable_path.as_ref() else {
            return LaunchOutcome {
                ok: false,
                status: "launcher-missing".to_string(),
                launcher_id: self.id().to_string(),
                launcher_name: self.name().to_string(),
                instance_dir: None,
                command_hint: None,
                message: "Prism Launcher executable was not found. Select it manually in Settings or switch to a detected launcher (such as SKlauncher).".to_string(),
                remaining_steps: vec!["Choose an installed launcher in Settings.".to_string()],
                launch_confirmed: false,
            };
        };
        match spawn_launcher_binary(exe, &[]) {
            Ok(()) => LaunchOutcome {
                ok: true,
                status: "launcher-opened".to_string(),
                launcher_id: self.id().to_string(),
                launcher_name: self.name().to_string(),
                instance_dir: None,
                command_hint: Some(exe.to_string_lossy().to_string()),
                message: "Opened Prism Launcher.".to_string(),
                remaining_steps: vec!["Select your instance inside Prism Launcher and click Play.".to_string()],
                launch_confirmed: false,
            },
            Err(e) => LaunchOutcome {
                ok: false,
                status: "manual-handoff".to_string(),
                launcher_id: self.id().to_string(),
                launcher_name: self.name().to_string(),
                instance_dir: None,
                command_hint: None,
                message: e,
                remaining_steps: vec!["Open Prism Launcher manually.".to_string()],
                launch_confirmed: false,
            },
        }
    }

    fn launch_instance(
        &self,
        record: &InstalledGameRecord,
        detection: &AdapterDetection,
    ) -> LaunchOutcome {
        let Some(exe) = detection.executable_path.as_ref() else {
            return LaunchOutcome {
                ok: false,
                status: "launcher-missing".to_string(),
                launcher_id: self.id().to_string(),
                launcher_name: self.name().to_string(),
                instance_dir: Some(record.instance_dir.clone()),
                command_hint: None,
                message: "Prism Launcher is not installed on this PC. Switch this instance to SKlauncher or another detected launcher in Library — no mods need to be redownloaded.".to_string(),
                remaining_steps: vec![
                    "Click 'Switch Launcher' on this instance card to connect it to SKlauncher or another installed launcher.".to_string(),
                ],
                launch_confirmed: false,
            };
        };
        let safe_name = sanitize_instance_folder_name(&record.id);
        let mut args = vec!["-l".to_string(), safe_name.clone()];
        if let Some(raw_addr) = record.server_address.as_deref().filter(|s| !s.trim().is_empty()) {
            if let Ok(valid) = validate_server_address(raw_addr) {
                args.push("--server".to_string());
                args.push(valid);
            }
        }
        let hint = format!("{} {}", exe.to_string_lossy(), args.join(" "));
        match spawn_launcher_binary(exe, &args) {
            Ok(()) => LaunchOutcome {
                ok: true,
                status: "direct-launch-requested".to_string(),
                launcher_id: self.id().to_string(),
                launcher_name: self.name().to_string(),
                instance_dir: Some(record.instance_dir.clone()),
                command_hint: Some(hint),
                message: format!(
                    "Requested Prism Launcher to start '{}'. Finish sign-in or loader prompts inside Prism if shown.",
                    record.name
                ),
                remaining_steps: vec!["Confirm Minecraft opens inside Prism Launcher.".to_string()],
                launch_confirmed: false,
            },
            Err(e) => LaunchOutcome {
                ok: false,
                status: "manual-handoff".to_string(),
                launcher_id: self.id().to_string(),
                launcher_name: self.name().to_string(),
                instance_dir: Some(record.instance_dir.clone()),
                command_hint: Some(hint),
                message: e,
                remaining_steps: vec!["Open Prism Launcher manually and launch the instance.".to_string()],
                launch_confirmed: false,
            },
        }
    }

    fn prepare_profile(
        &self,
        record: &InstalledGameRecord,
        _base_dir: &Path,
        _java_dir: Option<&str>,
    ) -> Result<ProfilePrepResult, String> {
        let cfg_path = PathBuf::from(&record.instance_dir).join("instance.cfg");
        if !cfg_path.exists() {
            let content = format!(
                "InstanceType=OneSix\nname={}\n",
                record.name.replace(['\r', '\n'], " ")
            );
            std::fs::write(&cfg_path, content)
                .map_err(|e| format!("Failed to write instance.cfg: {e}"))?;
        }
        Ok(ProfilePrepResult {
            ok: true,
            profile_path: cfg_path.to_string_lossy().to_string(),
            profile_key: sanitize_instance_folder_name(&record.id),
            backup_path: None,
            message: "Prism Launcher instance.cfg is ready.".to_string(),
            warnings: Vec::new(),
        })
    }
}

struct GenericGuidedAdapter {
    id: &'static str,
    name: &'static str,
    support_level: &'static str,
    mrpack_import: bool,
    notes: &'static str,
    subpath: &'static [&'static str],
    use_home: bool,
    uses_launcher_profiles: bool,
}

impl LauncherAdapter for GenericGuidedAdapter {
    fn id(&self) -> &'static str {
        self.id
    }
    fn name(&self) -> &'static str {
        self.name
    }
    fn platform(&self) -> &'static str {
        "cross-platform"
    }
    fn support_level(&self) -> &'static str {
        self.support_level
    }
    fn mrpack_import(&self) -> bool {
        self.mrpack_import
    }
    fn isolated_instances(&self) -> bool {
        self.id != "minecraft-official"
    }
    fn direct_launch_cli(&self) -> bool {
        false
    }
    fn direct_server_join(&self) -> bool {
        false
    }
    fn supports_profile_automation(&self) -> bool {
        self.uses_launcher_profiles
    }
    fn notes(&self) -> &'static str {
        self.notes
    }

    fn detect(&self, manual_exe: Option<&Path>) -> AdapterDetection {
        let base = if self.use_home {
            dirs::home_dir()
        } else {
            dirs::config_dir()
        };
        let dir = base.map(|mut p| {
            for seg in self.subpath {
                p.push(seg);
            }
            p
        });
        let exe = manual_exe.filter(|p| p.exists() && p.is_file()).map(|p| p.to_path_buf());
        let detected = dir.as_ref().is_some_and(|p| p.exists()) || exe.is_some();
        AdapterDetection {
            detected,
            instances_dir: dir,
            executable_path: exe,
        }
    }

    fn open_launcher(
        &self,
        detection: &AdapterDetection,
        _work_dir: Option<&Path>,
    ) -> LaunchOutcome {
        if let Some(exe) = detection.executable_path.as_ref() {
            if spawn_launcher_binary(exe, &[]).is_ok() {
                return LaunchOutcome {
                    ok: true,
                    status: "launcher-opened".to_string(),
                    launcher_id: self.id().to_string(),
                    launcher_name: self.name().to_string(),
                    instance_dir: None,
                    command_hint: Some(exe.to_string_lossy().to_string()),
                    message: format!("Opened {}. Select your profile inside the launcher to play.", self.name),
                    remaining_steps: vec![format!("Click Play inside {}.", self.name)],
                    launch_confirmed: false,
                };
            }
        }
        LaunchOutcome {
            ok: false,
            status: "manual-handoff".to_string(),
            launcher_id: self.id().to_string(),
            launcher_name: self.name().to_string(),
            instance_dir: None,
            command_hint: None,
            message: format!(
                "{} does not expose a guaranteed automatic launch executable. Open {} manually or set its path in Settings.",
                self.name, self.name
            ),
            remaining_steps: vec![format!("Open {} and select your MODX instance.", self.name)],
            launch_confirmed: false,
        }
    }

    fn launch_instance(
        &self,
        record: &InstalledGameRecord,
        detection: &AdapterDetection,
    ) -> LaunchOutcome {
        let mut out = self.open_launcher(detection, None);
        out.instance_dir = Some(record.instance_dir.clone());
        out.remaining_steps.insert(
            0,
            format!("Instance directory: {}", record.instance_dir),
        );
        out
    }

    fn prepare_profile(
        &self,
        record: &InstalledGameRecord,
        base_dir: &Path,
        java_dir: Option<&str>,
    ) -> Result<ProfilePrepResult, String> {
        if self.uses_launcher_profiles {
            let slug = sanitize_instance_folder_name(&record.name).to_ascii_lowercase();
            let game_dir = PathBuf::from(&record.instance_dir).join(".minecraft");
            return merge_launcher_profile_json(
                &base_dir.join("launcher_profiles.json"),
                &format!("modx-{slug}"),
                &format!("MODX: {}", record.name),
                &game_dir,
                &version_id_for_record(record),
                java_dir,
                Some(4096),
            );
        }
        Err(format!("{} does not use automated external profile files.", self.name))
    }
}

struct AndroidLauncherAdapter {
    id: &'static str,
    name: &'static str,
    package_name: &'static str,
    mrpack_import: bool,
    uses_launcher_profiles: bool,
    notes: &'static str,
}

impl LauncherAdapter for AndroidLauncherAdapter {
    fn id(&self) -> &'static str {
        self.id
    }
    fn name(&self) -> &'static str {
        self.name
    }
    fn platform(&self) -> &'static str {
        "android"
    }
    fn support_level(&self) -> &'static str {
        "guided"
    }
    fn android_package_name(&self) -> Option<&'static str> {
        Some(self.package_name)
    }
    fn mrpack_import(&self) -> bool {
        self.mrpack_import
    }
    fn isolated_instances(&self) -> bool {
        true
    }
    fn direct_launch_cli(&self) -> bool {
        false
    }
    fn direct_server_join(&self) -> bool {
        false
    }
    fn supports_profile_automation(&self) -> bool {
        self.uses_launcher_profiles
    }
    fn notes(&self) -> &'static str {
        self.notes
    }

    fn detect(&self, _manual_exe: Option<&Path>) -> AdapterDetection {
        // Real Android package detection runs through Kotlin `PackageManager` in ModxLauncherBridge.kt
        // when compiled for target_os = "android". Desktop builds always report false honestly.
        #[cfg(target_os = "android")]
        let detected = false;
        #[cfg(not(target_os = "android"))]
        let detected = false;

        AdapterDetection {
            detected,
            instances_dir: None,
            executable_path: None,
        }
    }

    fn open_launcher(
        &self,
        _detection: &AdapterDetection,
        _work_dir: Option<&Path>,
    ) -> LaunchOutcome {
        LaunchOutcome {
            ok: false,
            status: "android-intent-guided".to_string(),
            launcher_id: self.id().to_string(),
            launcher_name: self.name().to_string(),
            instance_dir: None,
            command_hint: Some(format!("android-intent://{}", self.package_name)),
            message: format!(
                "{} ({}) launches via Android PackageManager intent on Android devices.",
                self.name, self.package_name
            ),
            remaining_steps: vec![
                format!("On Android, open {} using MODX Connect's Android APK bridge.", self.name),
                "Physical Android device testing is pending.".to_string(),
            ],
            launch_confirmed: false,
        }
    }

    fn launch_instance(
        &self,
        record: &InstalledGameRecord,
        detection: &AdapterDetection,
    ) -> LaunchOutcome {
        let mut out = self.open_launcher(detection, None);
        out.instance_dir = Some(record.instance_dir.clone());
        out
    }

    fn prepare_profile(
        &self,
        record: &InstalledGameRecord,
        base_dir: &Path,
        java_dir: Option<&str>,
    ) -> Result<ProfilePrepResult, String> {
        if self.uses_launcher_profiles {
            let slug = sanitize_instance_folder_name(&record.name).to_ascii_lowercase();
            let game_dir = PathBuf::from(&record.instance_dir).join(".minecraft");
            return merge_launcher_profile_json(
                &base_dir.join("launcher_profiles.json"),
                &format!("modx-{slug}"),
                &format!("MODX: {}", record.name),
                &game_dir,
                &version_id_for_record(record),
                java_dir,
                Some(2560),
            );
        }
        Err(format!("{} imports .mrpack archives directly via its Android UI.", self.name))
    }
}

pub fn all_adapters() -> Vec<Box<dyn LauncherAdapter>> {
    vec![
        Box::new(SklauncherAdapter),
        Box::new(PrismAdapter),
        Box::new(GenericGuidedAdapter {
            id: "modrinth-app",
            name: "Modrinth App",
            support_level: "supported",
            mrpack_import: true,
            notes: "Supports one-file .mrpack import and isolated profiles. Launch directly inside Modrinth App.",
            subpath: &["ModrinthApp", "profiles"],
            use_home: false,
            uses_launcher_profiles: false,
        }),
        Box::new(GenericGuidedAdapter {
            id: "curseforge",
            name: "CurseForge App",
            support_level: "guided",
            mrpack_import: false,
            notes: "Uses CurseForge manifest.json ZIP format and respects author distribution permissions.",
            subpath: &["curseforge", "minecraft", "Instances"],
            use_home: true,
            uses_launcher_profiles: false,
        }),
        Box::new(GenericGuidedAdapter {
            id: "atlauncher",
            name: "ATLauncher",
            support_level: "guided",
            mrpack_import: true,
            notes: "Supports importing .mrpack archives through the ATLauncher UI.",
            subpath: &["ATLauncher", "instances"],
            use_home: false,
            uses_launcher_profiles: false,
        }),
        Box::new(GenericGuidedAdapter {
            id: "minecraft-official",
            name: "Official Minecraft Launcher",
            support_level: "manual-only",
            mrpack_import: false,
            notes: "No direct third-party modpack import. Supports custom Game Directory in launcher_profiles.json.",
            subpath: &[".minecraft"],
            use_home: false,
            uses_launcher_profiles: true,
        }),
        Box::new(AndroidLauncherAdapter {
            id: "pojavlauncher",
            name: "PojavLauncher",
            package_name: "net.kdt.pojavlaunch",
            mrpack_import: false,
            uses_launcher_profiles: true,
            notes: "Android launcher (net.kdt.pojavlaunch). Respects scoped storage and uses standard Android launch intent.",
        }),
        Box::new(AndroidLauncherAdapter {
            id: "mj-launcher",
            name: "MJ Launcher",
            package_name: "git.artdeell.mjlaunch",
            mrpack_import: true,
            uses_launcher_profiles: false,
            notes: "Android launcher (git.artdeell.mjlaunch / MojoLauncher). Supports .mrpack import and standard Android launch intent.",
        }),
    ]
}

pub fn find_adapter(id: &str) -> Option<Box<dyn LauncherAdapter>> {
    all_adapters().into_iter().find(|a| a.id() == id)
}

/// Pure recommendation function: NEVER defaults to Prism when Prism is missing!
pub fn recommend_launcher_id(
    entries: &[(String, bool, String)], // (id, detected, platform)
    preferred_id: &str,
    target_platform: &str,
) -> String {
    let matches_platform = |plat: &str| {
        if target_platform == "android" {
            plat == "android"
        } else {
            plat == "windows" || plat == "cross-platform"
        }
    };

    if !preferred_id.is_empty()
        && entries
            .iter()
            .any(|(id, det, plat)| id == preferred_id && *det && matches_platform(plat))
    {
        return preferred_id.to_string();
    }

    if let Some((id, _, _)) = entries
        .iter()
        .find(|(_, det, plat)| *det && matches_platform(plat))
    {
        return id.clone();
    }

    if !preferred_id.is_empty()
        && entries
            .iter()
            .any(|(id, _, plat)| id == preferred_id && matches_platform(plat))
    {
        return preferred_id.to_string();
    }

    if target_platform == "android" {
        "mj-launcher".to_string()
    } else {
        "sklauncher".to_string()
    }
}

pub fn current_target_platform() -> &'static str {
    #[cfg(target_os = "android")]
    {
        "android"
    }
    #[cfg(not(target_os = "android"))]
    {
        "windows"
    }
}

pub fn detect_all_with_prefs(
    preferred_id: &str,
    manual_paths: &HashMap<String, String>,
) -> Vec<LauncherAdapterInfo> {
    let adapters = all_adapters();
    let detections: Vec<(Box<dyn LauncherAdapter>, AdapterDetection)> = adapters
        .into_iter()
        .map(|adapter| {
            let manual = manual_paths
                .get(adapter.id())
                .map(PathBuf::from)
                .filter(|p| p.exists() && p.is_file());
            let det = adapter.detect(manual.as_deref());
            (adapter, det)
        })
        .collect();

    let summary: Vec<(String, bool, String)> = detections
        .iter()
        .map(|(a, d)| (a.id().to_string(), d.detected, a.platform().to_string()))
        .collect();

    let recommended_id = recommend_launcher_id(&summary, preferred_id, current_target_platform());

    detections
        .into_iter()
        .map(|(adapter, det)| LauncherAdapterInfo {
            id: adapter.id().to_string(),
            name: adapter.name().to_string(),
            platform: adapter.platform().to_string(),
            support_level: adapter.support_level().to_string(),
            detected: det.detected,
            recommended: adapter.id() == recommended_id,
            instances_dir: det.instances_dir.map(|p| p.to_string_lossy().to_string()),
            executable_path: det.executable_path.map(|p| p.to_string_lossy().to_string()),
            android_package_name: adapter.android_package_name().map(|s| s.to_string()),
            mrpack_import: adapter.mrpack_import(),
            isolated_instances: adapter.isolated_instances(),
            direct_launch_cli: adapter.direct_launch_cli(),
            direct_server_join: adapter.direct_server_join(),
            supports_profile_automation: adapter.supports_profile_automation(),
            notes: adapter.notes().to_string(),
        })
        .collect()
}

pub fn open_launcher_by_id(
    launcher_id: &str,
    manual_paths: &HashMap<String, String>,
    work_dir: Option<&Path>,
) -> LaunchOutcome {
    let Some(adapter) = find_adapter(launcher_id) else {
        return LaunchOutcome {
            ok: false,
            status: "launcher-missing".to_string(),
            launcher_id: launcher_id.to_string(),
            launcher_name: launcher_id.to_string(),
            instance_dir: None,
            command_hint: None,
            message: format!("Unknown launcher adapter: {launcher_id}"),
            remaining_steps: vec!["Select a supported launcher in Settings.".to_string()],
            launch_confirmed: false,
        };
    };
    let manual = manual_paths
        .get(adapter.id())
        .map(PathBuf::from)
        .filter(|p| p.exists() && p.is_file());
    let detection = adapter.detect(manual.as_deref());
    adapter.open_launcher(&detection, work_dir)
}

pub fn launch_instance_by_adapter(
    record: &InstalledGameRecord,
    launcher_override: Option<&str>,
    preferred_launcher_id: &str,
    manual_paths: &HashMap<String, String>,
) -> LaunchOutcome {
    let target_id = if let Some(ov) = launcher_override.filter(|s| !s.trim().is_empty()) {
        ov
    } else if !record.launcher_id.trim().is_empty() {
        record.launcher_id.as_str()
    } else {
        preferred_launcher_id
    };

    let all_info = detect_all_with_prefs(target_id, manual_paths);
    let resolved_id = if all_info.iter().any(|l| l.id == target_id && l.detected) {
        target_id.to_string()
    } else if let Some(rec) = all_info.iter().find(|l| l.recommended) {
        rec.id.clone()
    } else {
        target_id.to_string()
    };

    let Some(adapter) = find_adapter(&resolved_id) else {
        return LaunchOutcome {
            ok: false,
            status: "launcher-missing".to_string(),
            launcher_id: resolved_id,
            launcher_name: "Unknown Launcher".to_string(),
            instance_dir: Some(record.instance_dir.clone()),
            command_hint: None,
            message: "No compatible launcher adapter found.".to_string(),
            remaining_steps: vec!["Select an installed launcher in Settings.".to_string()],
            launch_confirmed: false,
        };
    };

    let manual = manual_paths
        .get(adapter.id())
        .map(PathBuf::from)
        .filter(|p| p.exists() && p.is_file());
    let detection = adapter.detect(manual.as_deref());
    adapter.launch_instance(record, &detection)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn regression_sklauncher_detected_prism_missing_never_picks_prism() {
        let detected = vec![
            ("sklauncher".to_string(), true, "windows".to_string()),
            ("prism".to_string(), false, "cross-platform".to_string()),
            ("modrinth-app".to_string(), false, "cross-platform".to_string()),
        ];
        // Even if legacy prefs said "prism", because Prism is missing and SKlauncher is detected,
        // the engine MUST pick SKlauncher!
        assert_eq!(
            recommend_launcher_id(&detected, "prism", "windows"),
            "sklauncher"
        );
        // With empty preference, SKlauncher is also selected.
        assert_eq!(
            recommend_launcher_id(&detected, "", "windows"),
            "sklauncher"
        );
    }

    #[test]
    fn selects_android_launcher_only_on_android() {
        let detected = vec![
            ("sklauncher".to_string(), true, "windows".to_string()),
            ("pojavlauncher".to_string(), false, "android".to_string()),
            ("mj-launcher".to_string(), true, "android".to_string()),
        ];
        assert_eq!(
            recommend_launcher_id(&detected, "pojavlauncher", "android"),
            "mj-launcher"
        );
    }

    #[test]
    fn merges_launcher_profiles_non_destructively_with_backup() {
        let tmp = std::env::temp_dir().join(format!(
            "modx-sklauncher-test-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&tmp);
        std::fs::create_dir_all(&tmp).expect("create temp dir");
        let profiles_file = tmp.join("launcher_profiles.json");
        let initial = json!({
            "clientToken": "preserve-me",
            "profiles": {
                "existing-user-profile": {
                    "name": "My Survival World",
                    "lastVersionId": "1.21.1"
                }
            }
        });
        std::fs::write(&profiles_file, serde_json::to_string_pretty(&initial).unwrap()).unwrap();

        let game_dir = tmp.join("MODX-Instances").join("cool-pack").join(".minecraft");
        let res = merge_launcher_profile_json(
            &profiles_file,
            "modx-cool-pack",
            "MODX: Cool Pack",
            &game_dir,
            "fabric-loader-0.16.9-1.21.1",
            None,
            Some(4096),
        )
        .expect("merge succeeds");

        assert!(res.ok);
        assert!(res.backup_path.is_some());
        assert!(PathBuf::from(res.backup_path.unwrap()).exists());

        let updated: Value =
            serde_json::from_str(&std::fs::read_to_string(&profiles_file).unwrap()).unwrap();
        assert_eq!(updated["clientToken"], "preserve-me");
        assert_eq!(
            updated["profiles"]["existing-user-profile"]["name"],
            "My Survival World"
        );
        assert_eq!(
            updated["profiles"]["modx-cool-pack"]["lastVersionId"],
            "fabric-loader-0.16.9-1.21.1"
        );
        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn sklauncher_missing_exe_returns_honest_outcome_never_claims_launched() {
        let adapter = SklauncherAdapter;
        let det = AdapterDetection {
            detected: false,
            instances_dir: None,
            executable_path: None,
        };
        let out = adapter.open_launcher(&det, None);
        assert!(!out.ok);
        assert!(!out.launch_confirmed);
        assert_eq!(out.status, "launcher-missing");
        assert_eq!(out.launcher_id, "sklauncher");
    }
}
