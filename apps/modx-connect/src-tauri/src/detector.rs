use serde::Serialize;
use std::path::PathBuf;
use std::process::Command;

#[allow(dead_code)]
#[derive(Debug, Clone, Serialize)]
pub struct DetectedLauncher {
    pub id: String,
    pub name: String,
    pub support_level: String,
    pub detected: bool,
    pub instances_dir: Option<String>,
    pub executable_path: Option<String>,
    pub mrpack_import: bool,
    pub isolated_instances: bool,
    pub direct_launch_cli: bool,
    pub direct_server_join: bool,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DetectedJava {
    pub path: String,
    pub version_raw: String,
    pub major_version: u32,
}

#[allow(dead_code)]
pub fn find_prism_executable() -> Option<PathBuf> {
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

/// Returns the documented capability registry alongside actual filesystem detection results.
#[allow(dead_code)]
pub fn get_launcher_capabilities() -> Vec<DetectedLauncher> {
    let config_dir = dirs::config_dir();
    let home_dir = dirs::home_dir();

    // Prism Launcher (Primary)
    let prism_dir = config_dir
        .as_ref()
        .map(|d| d.join("PrismLauncher").join("instances"));
    let prism_exe = find_prism_executable();
    let prism_detected = prism_dir.as_ref().map(|p| p.exists()).unwrap_or(false) || prism_exe.is_some();

    // Modrinth App (Supported .mrpack import, guided launch)
    let modrinth_dir = config_dir
        .as_ref()
        .map(|d| d.join("ModrinthApp").join("profiles"));
    let modrinth_detected = modrinth_dir.as_ref().map(|p| p.exists()).unwrap_or(false);

    // CurseForge App (Guided)
    let cf_dir = home_dir
        .as_ref()
        .map(|h| h.join("curseforge").join("minecraft").join("Instances"));
    let cf_detected = cf_dir.as_ref().map(|p| p.exists()).unwrap_or(false);

    // ATLauncher (Guided)
    let atl_dir = config_dir
        .as_ref()
        .map(|d| d.join("ATLauncher").join("instances"));
    let atl_detected = atl_dir.as_ref().map(|p| p.exists()).unwrap_or(false);

    // SKlauncher (Creator's primary Windows target — no undocumented CLI flags assumed)
    let sklauncher_dir = config_dir.as_ref().map(|d| d.join("sklauncher"));
    let sklauncher_detected = sklauncher_dir.as_ref().map(|p| p.exists()).unwrap_or(false)
        || config_dir
            .as_ref()
            .map(|d| d.join(".minecraft").join("sklauncher").exists())
            .unwrap_or(false);

    // Official Minecraft Launcher (Guided)
    let official_dir = config_dir.as_ref().map(|d| d.join(".minecraft"));
    let official_detected = official_dir.as_ref().map(|p| p.exists()).unwrap_or(false);

    vec![
        DetectedLauncher {
            id: "sklauncher".to_string(),
            name: "SKlauncher".to_string(),
            support_level: "guided".to_string(),
            detected: sklauncher_detected,
            instances_dir: official_dir.clone().map(|p| p.to_string_lossy().to_string()),
            executable_path: None,
            mrpack_import: false,
            isolated_instances: true,
            direct_launch_cli: false,
            direct_server_join: false,
            notes: "Guided Windows target. Select an approved custom Game Directory to isolate instances; launch and sign-in stay inside SKlauncher (no undocumented CLI flags assumed).".to_string(),
        },
        DetectedLauncher {
            id: "prism".to_string(),
            name: "Prism Launcher".to_string(),
            support_level: "primary".to_string(),
            detected: prism_detected,
            instances_dir: prism_dir.map(|p| p.to_string_lossy().to_string()),
            executable_path: prism_exe.map(|p| p.to_string_lossy().to_string()),
            mrpack_import: true,
            isolated_instances: true,
            direct_launch_cli: true,
            direct_server_join: true,
            notes: "Primary verified target with isolated instances, instance.cfg, and documented CLI flags (-l, --server).".to_string(),
        },
        DetectedLauncher {
            id: "modrinth-app".to_string(),
            name: "Modrinth App".to_string(),
            support_level: "supported".to_string(),
            detected: modrinth_detected,
            instances_dir: modrinth_dir.map(|p| p.to_string_lossy().to_string()),
            executable_path: None,
            mrpack_import: true,
            isolated_instances: true,
            direct_launch_cli: false,
            direct_server_join: false,
            notes: "Import exported .mrpack files directly inside Modrinth App. External CLI launch is guided.".to_string(),
        },
        DetectedLauncher {
            id: "curseforge".to_string(),
            name: "CurseForge App".to_string(),
            support_level: "guided".to_string(),
            detected: cf_detected,
            instances_dir: cf_dir.map(|p| p.to_string_lossy().to_string()),
            executable_path: None,
            mrpack_import: false,
            isolated_instances: true,
            direct_launch_cli: false,
            direct_server_join: false,
            notes: "Uses CurseForge manifest.json ZIP format and respects author distribution permissions.".to_string(),
        },
        DetectedLauncher {
            id: "atlauncher".to_string(),
            name: "ATLauncher".to_string(),
            support_level: "guided".to_string(),
            detected: atl_detected,
            instances_dir: atl_dir.map(|p| p.to_string_lossy().to_string()),
            executable_path: None,
            mrpack_import: true,
            isolated_instances: true,
            direct_launch_cli: false,
            direct_server_join: false,
            notes: "Supports importing .mrpack archives through the ATLauncher UI.".to_string(),
        },
        DetectedLauncher {
            id: "minecraft-official".to_string(),
            name: "Official Minecraft Launcher".to_string(),
            support_level: "manual-only".to_string(),
            detected: official_detected,
            instances_dir: official_dir.map(|p| p.to_string_lossy().to_string()),
            executable_path: None,
            mrpack_import: false,
            isolated_instances: false,
            direct_launch_cli: false,
            direct_server_join: false,
            notes: "No direct third-party modpack import. Use Manual Install ZIP with a custom Game Directory or Prism Launcher.".to_string(),
        },
        DetectedLauncher {
            id: "pojavlauncher".to_string(),
            name: "PojavLauncher (Android)".to_string(),
            support_level: "manual-only".to_string(),
            detected: false,
            instances_dir: None,
            executable_path: None,
            mrpack_import: false,
            isolated_instances: true,
            direct_launch_cli: false,
            direct_server_join: false,
            notes: "Android guidance only (not applicable to Windows desktop detection). Follow the web Manual Installation Wizard for scoped storage steps.".to_string(),
        },
        DetectedLauncher {
            id: "mj-launcher".to_string(),
            name: "MJ Launcher (Android)".to_string(),
            support_level: "manual-only".to_string(),
            detected: false,
            instances_dir: None,
            executable_path: None,
            mrpack_import: false,
            isolated_instances: true,
            direct_launch_cli: false,
            direct_server_join: false,
            notes: "Android guidance only (not applicable to Windows desktop detection). Use Manual Install ZIP inside MJ Launcher.".to_string(),
        },
    ]
}

/// Parses a `java -version` output line (e.g. `openjdk version "21.0.4"` or `java version "1.8.0_401"`).
pub fn parse_java_major(output: &str) -> Option<(u32, String)> {
    let first_line = output.lines().next()?.trim();
    let start = first_line.find('"')? + 1;
    let rest = &first_line[start..];
    let end = rest.find('"')?;
    let version = &rest[..end];
    let major = if let Some(after_one) = version.strip_prefix("1.") {
        after_one.split('.').next()?.parse::<u32>().ok()?
    } else {
        version.split(['.', '_', '+', '-']).next()?.parse::<u32>().ok()?
    };
    Some((major, version.to_string()))
}

/// Recommends the minimum Java major version for a given Minecraft release.
pub fn required_java_major(mc_version: &str) -> u32 {
    let trimmed = mc_version.trim();
    if let Some(rest) = trimmed.strip_prefix("1.") {
        let mut parts = rest.split('.');
        let minor = parts.next().and_then(|s| s.parse::<u32>().ok()).unwrap_or(21);
        let patch = parts.next().and_then(|s| s.parse::<u32>().ok()).unwrap_or(0);
        if minor > 20 || (minor == 20 && patch >= 5) {
            return 21;
        }
        if minor >= 18 {
            return 17;
        }
        if minor == 17 {
            return 16;
        }
        return 8;
    }
    21
}

/// Safely probes standard Java binary paths (no shell execution, fixed known binaries only).
pub fn detect_java_installations() -> Vec<DetectedJava> {
    let mut candidates: Vec<PathBuf> = Vec::new();

    if let Ok(java_home) = std::env::var("JAVA_HOME") {
        let base = PathBuf::from(java_home).join("bin");
        candidates.push(base.join("java.exe"));
        candidates.push(base.join("java"));
    }

    // Standard Windows JDK vendor roots
    let roots = [
        r"C:\Program Files\Eclipse Adoptium",
        r"C:\Program Files\Java",
        r"C:\Program Files\Microsoft",
        r"C:\Program Files\Zulu",
    ];
    for root in roots {
        let root_path = PathBuf::from(root);
        if let Ok(entries) = std::fs::read_dir(root_path) {
            for entry in entries.flatten() {
                let exe = entry.path().join("bin").join("java.exe");
                if exe.exists() {
                    candidates.push(exe);
                }
            }
        }
    }

    // Prism Launcher managed Java folder
    if let Some(config_dir) = dirs::config_dir() {
        let prism_java = config_dir.join("PrismLauncher").join("java");
        if let Ok(entries) = std::fs::read_dir(prism_java) {
            for entry in entries.flatten() {
                let exe = entry.path().join("bin").join("java.exe");
                if exe.exists() {
                    candidates.push(exe);
                }
                let unix_exe = entry.path().join("bin").join("java");
                if unix_exe.exists() {
                    candidates.push(unix_exe);
                }
            }
        }
    }

    let mut found: Vec<DetectedJava> = Vec::new();
    let mut seen = std::collections::HashSet::new();

    for bin in candidates {
        if !bin.exists() {
            continue;
        }
        let canon = bin.canonicalize().unwrap_or(bin);
        let path_str = canon.to_string_lossy().to_string();
        if !seen.insert(path_str.clone()) {
            continue;
        }
        if let Ok(out) = Command::new(&canon).arg("-version").output() {
            let combined = format!(
                "{}\n{}",
                String::from_utf8_lossy(&out.stderr),
                String::from_utf8_lossy(&out.stdout)
            );
            if let Some((major, raw)) = parse_java_major(&combined) {
                found.push(DetectedJava {
                    path: path_str,
                    version_raw: raw,
                    major_version: major,
                });
            }
        }
    }

    found.sort_by(|a, b| b.major_version.cmp(&a.major_version));
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_java_versions() {
        assert_eq!(parse_java_major("openjdk version \"21.0.4\" 2024-07-16"), Some((21, "21.0.4".into())));
        assert_eq!(parse_java_major("java version \"1.8.0_401\""), Some((8, "1.8.0_401".into())));
        assert_eq!(parse_java_major("openjdk version \"17.0.12\""), Some((17, "17.0.12".into())));
    }

    #[test]
    fn computes_required_java_major() {
        assert_eq!(required_java_major("1.21.4"), 21);
        assert_eq!(required_java_major("1.20.5"), 21);
        assert_eq!(required_java_major("1.20.1"), 17);
        assert_eq!(required_java_major("1.19.2"), 17);
        assert_eq!(required_java_major("1.17.1"), 16);
        assert_eq!(required_java_major("1.12.2"), 8);
    }
}
