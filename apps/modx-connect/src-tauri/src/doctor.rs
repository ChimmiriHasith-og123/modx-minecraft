use crate::detector::{detect_java_installations, required_java_major};
use crate::library::InstalledGameRecord;
use serde::Serialize;
use std::collections::HashMap;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize)]
pub struct DoctorIssue {
    pub id: String,
    pub severity: String, // "critical" | "warning" | "info"
    pub category: String,
    pub title: String,
    pub detail: String,
    pub can_auto_repair: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct DoctorReport {
    pub instance_dir: String,
    pub required_java: u32,
    pub detected_java_majors: Vec<u32>,
    pub mod_file_count: usize,
    pub issues: Vec<DoctorIssue>,
    pub healthy: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct RepairSummary {
    pub repaired_count: usize,
    pub moved_to_backup: Vec<String>,
    pub notes: Vec<String>,
}

/// Normalizes a mod JAR filename to spot likely duplicates (e.g. `sodium-0.5.8.jar` & `sodium-0.6.0.jar`).
fn mod_base_stem(file_name: &str) -> String {
    let lower = file_name.to_ascii_lowercase();
    let without_ext = lower.strip_suffix(".jar").unwrap_or(&lower);
    let mut parts = Vec::new();
    for seg in without_ext.split(['-', '_', '+']) {
        if seg.is_empty() {
            continue;
        }
        if seg.starts_with("mc") && seg.len() > 2 && seg[2..].chars().next().is_some_and(|c| c.is_ascii_digit()) {
            break;
        }
        if seg.chars().next().is_some_and(|c| c.is_ascii_digit()) {
            break;
        }
        parts.push(seg);
    }
    if parts.is_empty() {
        without_ext.to_string()
    } else {
        parts.join("-")
    }
}

pub fn diagnose_instance(record: &InstalledGameRecord) -> DoctorReport {
    let instance_dir = PathBuf::from(&record.instance_dir);
    let mods_dir = instance_dir.join(".minecraft").join("mods");
    let cfg_path = instance_dir.join("instance.cfg");
    let required_java = required_java_major(&record.minecraft_version);
    let java_installs = detect_java_installations();
    let detected_majors: Vec<u32> = java_installs.iter().map(|j| j.major_version).collect();

    let mut issues: Vec<DoctorIssue> = Vec::new();

    if !instance_dir.exists() {
        issues.push(DoctorIssue {
            id: "missing-dir".to_string(),
            severity: "critical".to_string(),
            category: "storage".to_string(),
            title: "Instance directory missing".to_string(),
            detail: "The recorded instance folder no longer exists on disk. Reinstall from your manifest.".to_string(),
            can_auto_repair: false,
        });
        return DoctorReport {
            instance_dir: record.instance_dir.clone(),
            required_java,
            detected_java_majors: detected_majors,
            mod_file_count: 0,
            issues,
            healthy: false,
        };
    }

    // Java compatibility checks
    if detected_majors.is_empty() {
        issues.push(DoctorIssue {
            id: "missing-java".to_string(),
            severity: "warning".to_string(),
            category: "java".to_string(),
            title: "No Java runtime auto-detected".to_string(),
            detail: format!(
                "Minecraft {} recommends Java {} or newer. Install Eclipse Temurin {} or verify the Java path inside your selected launcher.",
                record.minecraft_version, required_java, required_java
            ),
            can_auto_repair: false,
        });
    } else if !detected_majors.iter().any(|&m| m >= required_java) {
        issues.push(DoctorIssue {
            id: "wrong-java".to_string(),
            severity: "critical".to_string(),
            category: "java".to_string(),
            title: format!("Java {required_java}+ required"),
            detail: format!(
                "Detected Java version(s) {:?}, which may crash Minecraft {}.",
                detected_majors, record.minecraft_version
            ),
            can_auto_repair: false,
        });
    }

    // Launcher-specific metadata check (never demand Prism instance.cfg for SKlauncher / Android)
    if record.launcher_id == "prism" && !cfg_path.exists() {
        issues.push(DoctorIssue {
            id: "missing-cfg".to_string(),
            severity: "warning".to_string(),
            category: "launcher".to_string(),
            title: "Missing Prism instance.cfg".to_string(),
            detail: "Recreating a minimal instance.cfg helps Prism Launcher recognize this isolated instance.".to_string(),
            can_auto_repair: true,
        });
    } else if (record.launcher_id == "sklauncher" || record.launcher_id == "minecraft-official")
        && !instance_dir.join("modx-instance.json").exists()
    {
        issues.push(DoctorIssue {
            id: "missing-modx-meta".to_string(),
            severity: "info".to_string(),
            category: "launcher".to_string(),
            title: "Launcher profile link can be refreshed".to_string(),
            detail: format!(
                "Close {} and run 'Prepare Profile' to safely register this isolated Game Directory in launcher_profiles.json.",
                record.launcher_id
            ),
            can_auto_repair: true,
        });
    } else if record.launcher_id == "prism" {
        if let Ok(cfg_text) = std::fs::read_to_string(&cfg_path) {
            for line in cfg_text.lines() {
                if let Some(raw_mem) = line.strip_prefix("MaxMemAlloc=") {
                    if let Ok(mb) = raw_mem.trim().parse::<u32>() {
                        if mb < 1024 {
                            issues.push(DoctorIssue {
                                id: "low-ram".to_string(),
                                severity: "warning".to_string(),
                                category: "memory".to_string(),
                                title: format!("Low memory allocation ({mb} MB)"),
                                detail: "Modded Minecraft typically needs at least 2048 MB RAM.".to_string(),
                                can_auto_repair: false,
                            });
                        }
                    }
                }
            }
        }
    }

    // Scan mods/ for zero-byte corrupt JARs and likely duplicates
    let mut mod_file_count = 0usize;
    let mut stem_map: HashMap<String, Vec<String>> = HashMap::new();

    if let Ok(entries) = std::fs::read_dir(&mods_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            let Ok(meta) = entry.metadata() else { continue };
            if !meta.is_file() {
                continue;
            }
            let Some(name) = path.file_name().and_then(|n| n.to_str()) else { continue };
            if !name.to_ascii_lowercase().ends_with(".jar") {
                continue;
            }
            mod_file_count += 1;

            if meta.len() == 0 {
                issues.push(DoctorIssue {
                    id: format!("corrupt-{name}"),
                    severity: "critical".to_string(),
                    category: "corruption".to_string(),
                    title: format!("Corrupted empty download: {name}"),
                    detail: "File is 0 bytes. Auto-repair moves it to .modx-backup so you can safely re-download it.".to_string(),
                    can_auto_repair: true,
                });
            } else {
                stem_map
                    .entry(mod_base_stem(name))
                    .or_default()
                    .push(name.to_string());
            }
        }
    }

    for (stem, files) in stem_map {
        if files.len() > 1 {
            issues.push(DoctorIssue {
                id: format!("dup-{stem}"),
                severity: "warning".to_string(),
                category: "duplicates".to_string(),
                title: format!("Possible duplicate mods for '{stem}'"),
                detail: format!("Found multiple JAR files: {}. Verify which version should remain.", files.join(", ")),
                can_auto_repair: false,
            });
        }
    }

    let healthy = !issues.iter().any(|i| i.severity == "critical");
    DoctorReport {
        instance_dir: record.instance_dir.clone(),
        required_java,
        detected_java_majors: detected_majors,
        mod_file_count,
        issues,
        healthy,
    }
}

/// Applies safe, reversible repairs only (never deletes user worlds or unrelated files).
pub fn repair_instance_safely(record: &InstalledGameRecord) -> Result<RepairSummary, String> {
    let instance_dir = Path::new(&record.instance_dir);
    if !instance_dir.exists() {
        return Err("Instance folder does not exist.".to_string());
    }

    let mut repaired_count = 0usize;
    let mut moved_to_backup = Vec::new();
    let mut notes = Vec::new();

    // Restore launcher-specific metadata only for the linked launcher
    if record.launcher_id == "prism" {
        let cfg_path = instance_dir.join("instance.cfg");
        if !cfg_path.exists() {
            let cfg = format!(
                "InstanceType=OneSix\nname={}\n",
                record.name.replace(['\r', '\n'], " ")
            );
            std::fs::write(&cfg_path, cfg)
                .map_err(|e| format!("Failed to restore instance.cfg: {e}"))?;
            repaired_count += 1;
            notes.push("Restored minimal Prism Launcher instance.cfg.".to_string());
        }
    } else {
        let meta_path = instance_dir.join("modx-instance.json");
        if !meta_path.exists() {
            let meta = serde_json::json!({
                "name": record.name,
                "launcherId": record.launcher_id,
                "minecraftVersion": record.minecraft_version,
                "loader": record.loader,
                "loaderVersion": record.loader_version,
            });
            if std::fs::write(&meta_path, serde_json::to_string_pretty(&meta).unwrap_or_default()).is_ok() {
                repaired_count += 1;
                notes.push(format!("Restored modx-instance.json metadata for {}.", record.launcher_id));
            }
        }
    }

    // Move zero-byte corrupted JARs into .modx-backup/
    let mods_dir = instance_dir.join(".minecraft").join("mods");
    let backup_dir = instance_dir.join(".modx-backup");
    if let Ok(entries) = std::fs::read_dir(&mods_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            let Ok(meta) = entry.metadata() else { continue };
            if !meta.is_file() || meta.len() != 0 {
                continue;
            }
            let Some(name) = path.file_name().and_then(|n| n.to_str()) else { continue };
            if !name.to_ascii_lowercase().ends_with(".jar") {
                continue;
            }
            std::fs::create_dir_all(&backup_dir)
                .map_err(|e| format!("Failed to create backup folder: {e}"))?;
            let dst = backup_dir.join(name);
            if std::fs::rename(&path, &dst).is_ok() {
                moved_to_backup.push(name.to_string());
                repaired_count += 1;
            }
        }
    }

    if !moved_to_backup.is_empty() {
        notes.push("Moved zero-byte corrupt JAR(s) to .modx-backup/. Re-run install to download clean verified copies.".to_string());
    }
    if repaired_count == 0 {
        notes.push("No auto-repairable issues were found.".to_string());
    }

    Ok(RepairSummary {
        repaired_count,
        moved_to_backup,
        notes,
    })
}
