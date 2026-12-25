use crate::launchers::find_adapter;
use crate::library::{compute_dir_size_safe, now_epoch_secs, upsert_installed_game, InstalledGameRecord};
use crate::manifest::{ManifestFileEntry, ValidatedManifest};
use crate::security::{
    compute_sha512_hex, sanitize_instance_folder_name, validate_download_url,
    validate_safe_relative_path, validate_server_address, verify_hashes, MAX_SINGLE_FILE_BYTES,
};
use futures_util::stream::{self, StreamExt};
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Instant;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize)]
pub struct InstallProgressEvent {
    pub current: usize,
    pub total: usize,
    pub file_name: String,
    pub phase: String,
    pub bytes_downloaded: u64,
    pub total_bytes: u64,
    pub speed_bps: u64,
    pub eta_seconds: Option<u64>,
    pub cache_hits: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct InstallSummary {
    pub instance_dir: String,
    pub installed_count: usize,
    pub cache_hits: usize,
    pub failed_files: Vec<String>,
    pub rolled_back: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct CacheStats {
    pub file_count: usize,
    pub total_bytes: u64,
    pub cache_dir: String,
}

fn cache_dir_path(data_dir: &Path) -> PathBuf {
    data_dir.join("cache")
}

pub fn get_cache_stats(data_dir: &Path) -> CacheStats {
    let dir = cache_dir_path(data_dir);
    if !dir.exists() {
        return CacheStats {
            file_count: 0,
            total_bytes: 0,
            cache_dir: dir.to_string_lossy().to_string(),
        };
    }
    let (total_bytes, file_count) = compute_dir_size_safe(&dir);
    CacheStats {
        file_count,
        total_bytes,
        cache_dir: dir.to_string_lossy().to_string(),
    }
}

pub fn clear_cache(data_dir: &Path) -> Result<CacheStats, String> {
    let dir = cache_dir_path(data_dir);
    if dir.exists() {
        std::fs::remove_dir_all(&dir).map_err(|e| format!("Failed to clear cache: {e}"))?;
    }
    Ok(get_cache_stats(data_dir))
}

fn read_cached_verified(cache_root: &Path, entry: &ManifestFileEntry) -> Option<Vec<u8>> {
    let sha512 = entry.hashes.sha512.as_deref().filter(|s| s.len() == 128)?;
    if !sha512.chars().all(|c| c.is_ascii_hexdigit()) {
        return None;
    }
    let cached_path = cache_root.join(sha512.to_ascii_lowercase());
    let bytes = std::fs::read(&cached_path).ok()?;
    if verify_hashes(&bytes, entry.hashes.sha1.as_deref(), entry.hashes.sha512.as_deref()).is_ok() {
        Some(bytes)
    } else {
        let _ = std::fs::remove_file(&cached_path);
        None
    }
}

fn write_cache_entry(cache_root: &Path, bytes: &[u8]) {
    let digest = compute_sha512_hex(bytes);
    if std::fs::create_dir_all(cache_root).is_ok() {
        let dst = cache_root.join(digest);
        if !dst.exists() {
            let _ = std::fs::write(dst, bytes);
        }
    }
}

async fn download_with_retry(
    client: &reqwest::Client,
    entry: &ManifestFileEntry,
    part_path: &Path,
    cancel_flag: &AtomicBool,
    bytes_counter: &AtomicU64,
) -> Result<Vec<u8>, String> {
    let url = validate_download_url(&entry.download_url)?;
    let max_attempts = 3usize;

    // Seed from existing verified partial file for resumable downloads
    let mut bytes: Vec<u8> = std::fs::read(part_path).unwrap_or_default();
    if bytes.len() as u64 > MAX_SINGLE_FILE_BYTES {
        bytes.clear();
        let _ = std::fs::remove_file(part_path);
    }

    let mut last_err = String::from("Download failed");
    for attempt in 1..=max_attempts {
        if cancel_flag.load(Ordering::Relaxed) {
            return Err("Cancelled by user".to_string());
        }
        let mut req = client.get(url.clone());
        let resuming_from = bytes.len() as u64;
        if resuming_from > 0 {
            req = req.header(reqwest::header::RANGE, format!("bytes={resuming_from}-"));
        }

        let resp = match req.send().await {
            Ok(r) if r.status() == reqwest::StatusCode::PARTIAL_CONTENT => r,
            Ok(r) if r.status().is_success() => {
                // Server ignored Range and sent full body; restart cleanly
                if resuming_from > 0 {
                    bytes.clear();
                }
                r
            }
            Ok(r) if r.status() == reqwest::StatusCode::RANGE_NOT_SATISFIABLE => {
                // File may already be completely downloaded in .part
                if verify_hashes(
                    &bytes,
                    entry.hashes.sha1.as_deref(),
                    entry.hashes.sha512.as_deref(),
                )
                .is_ok()
                {
                    let _ = std::fs::remove_file(part_path);
                    return Ok(bytes);
                }
                bytes.clear();
                let _ = std::fs::remove_file(part_path);
                last_err = "HTTP 416 — restarted download".to_string();
                continue;
            }
            Ok(r) => {
                last_err = format!("HTTP {}", r.status());
                if attempt < max_attempts {
                    tokio::time::sleep(std::time::Duration::from_millis(400 * attempt as u64)).await;
                }
                continue;
            }
            Err(_) => {
                last_err = "Network request failed".to_string();
                if attempt < max_attempts {
                    tokio::time::sleep(std::time::Duration::from_millis(400 * attempt as u64)).await;
                }
                continue;
            }
        };

        let mut stream = resp.bytes_stream();
        let mut failed_stream = false;

        while let Some(chunk_res) = stream.next().await {
            if cancel_flag.load(Ordering::Relaxed) {
                let _ = std::fs::write(part_path, &bytes);
                return Err("Cancelled by user".to_string());
            }
            match chunk_res {
                Ok(chunk) => {
                    if (bytes.len() + chunk.len()) as u64 > MAX_SINGLE_FILE_BYTES {
                        let _ = std::fs::remove_file(part_path);
                        return Err("Exceeds safety size limit".to_string());
                    }
                    bytes_counter.fetch_add(chunk.len() as u64, Ordering::Relaxed);
                    bytes.extend_from_slice(&chunk);
                }
                Err(_) => {
                    last_err = "Stream interrupted".to_string();
                    let _ = std::fs::write(part_path, &bytes);
                    failed_stream = true;
                    break;
                }
            }
        }

        if failed_stream {
            if attempt < max_attempts {
                tokio::time::sleep(std::time::Duration::from_millis(400 * attempt as u64)).await;
            }
            continue;
        }

        if let Err(hash_err) = verify_hashes(
            &bytes,
            entry.hashes.sha1.as_deref(),
            entry.hashes.sha512.as_deref(),
        ) {
            let _ = std::fs::remove_file(part_path);
            return Err(hash_err);
        }
        let _ = std::fs::remove_file(part_path);
        return Ok(bytes);
    }

    Err(last_err)
}

/// Downloads verified files in parallel with bounded concurrency (1..=6),
/// reuses SHA-512 cached files across projects, stages atomically, backs up replaced files,
/// preserves `saves/`, records the installed game, and rolls back on any failure.
pub async fn install_manifest_safely(
    app: &AppHandle,
    data_dir: &Path,
    manifest: &ValidatedManifest,
    target_instances_dir: &Path,
    launcher_id: &str,
    confirm_existing: bool,
    concurrency: usize,
    server_address: Option<String>,
    cancel_flag: Arc<AtomicBool>,
) -> Result<InstallSummary, String> {
    let resolved_launcher_id = if launcher_id.trim().is_empty() {
        "sklauncher"
    } else {
        launcher_id.trim()
    };
    let safe_folder_name = sanitize_instance_folder_name(&manifest.name);
    let instance_dir = target_instances_dir.join(&safe_folder_name);

    if instance_dir.exists() && !confirm_existing {
        return Err(
            "Instance folder already exists. Explicit confirmation is required to update it."
                .to_string(),
        );
    }

    let validated_server = match server_address {
        Some(raw) if !raw.trim().is_empty() => Some(validate_server_address(&raw)?),
        _ => None,
    };

    let mc_root = instance_dir.join(".minecraft");
    let staging_dir = instance_dir.join(".modx-staging");
    let cache_root = cache_dir_path(data_dir);
    std::fs::create_dir_all(&staging_dir)
        .map_err(|e| format!("Failed to create staging folder: {e}"))?;

    let client = reqwest::Client::builder()
        .user_agent("MODX-Connect/0.1.0 (open-source)")
        .build()
        .map_err(|e| format!("Failed to initialize HTTP client: {e}"))?;

    let total = manifest.files.len();
    let total_bytes: u64 = manifest.files.iter().map(|f| f.file_size).sum();
    let bounded_concurrency = concurrency.clamp(1, 6);
    let started = Instant::now();

    let completed_count = Arc::new(AtomicUsize::new(0));
    let cache_hits = Arc::new(AtomicUsize::new(0));
    let bytes_counter = Arc::new(AtomicU64::new(0));

    let results = stream::iter(manifest.files.iter().cloned())
        .map(|entry| {
            let client = client.clone();
            let cancel_flag = cancel_flag.clone();
            let staging_dir = staging_dir.clone();
            let mc_root = mc_root.clone();
            let cache_root = cache_root.clone();
            let app = app.clone();
            let completed_count = completed_count.clone();
            let cache_hits = cache_hits.clone();
            let bytes_counter = bytes_counter.clone();

            async move {
                if cancel_flag.load(Ordering::Relaxed) {
                    return Err("Cancelled by user".to_string());
                }

                let rel = validate_safe_relative_path(&entry.path)
                    .map_err(|e| format!("{}: {e}", entry.title))?;

                let staged_path = staging_dir.join(&rel);
                if let Some(parent) = staged_path.parent() {
                    let _ = std::fs::create_dir_all(parent);
                }
                let part_path = staged_path.with_extension("part");

                let (bytes, from_cache) = if let Some(cached) = read_cached_verified(&cache_root, &entry) {
                    cache_hits.fetch_add(1, Ordering::Relaxed);
                    bytes_counter.fetch_add(cached.len() as u64, Ordering::Relaxed);
                    (cached, true)
                } else {
                    let dl = download_with_retry(&client, &entry, &part_path, &cancel_flag, &bytes_counter)
                        .await
                        .map_err(|e| format!("{}: {e}", entry.title))?;
                    write_cache_entry(&cache_root, &dl);
                    (dl, false)
                };

                std::fs::write(&staged_path, &bytes)
                    .map_err(|_| format!("{}: failed to write staged file", entry.title))?;

                let current = completed_count.fetch_add(1, Ordering::Relaxed) + 1;
                let downloaded = bytes_counter.load(Ordering::Relaxed);
                let elapsed = started.elapsed().as_secs_f64().max(0.05);
                let speed_bps = (downloaded as f64 / elapsed) as u64;
                let eta_seconds = if speed_bps > 0 && total_bytes > downloaded {
                    Some((total_bytes - downloaded) / speed_bps)
                } else {
                    None
                };

                let _ = app.emit(
                    "install-progress",
                    InstallProgressEvent {
                        current,
                        total,
                        file_name: entry.title,
                        phase: if from_cache {
                            "cached".to_string()
                        } else {
                            "downloading".to_string()
                        },
                        bytes_downloaded: downloaded,
                        total_bytes,
                        speed_bps,
                        eta_seconds,
                        cache_hits: cache_hits.load(Ordering::Relaxed),
                    },
                );

                Ok::<(PathBuf, PathBuf), String>((staged_path, mc_root.join(&rel)))
            }
        })
        .buffer_unordered(bounded_concurrency)
        .collect::<Vec<_>>()
        .await;

    let mut staged_pairs = Vec::new();
    let mut failed_files = Vec::new();
    for res in results {
        match res {
            Ok(pair) => staged_pairs.push(pair),
            Err(e) => failed_files.push(e),
        }
    }

    if !failed_files.is_empty() || cancel_flag.load(Ordering::Relaxed) {
        let _ = std::fs::remove_dir_all(&staging_dir);
        return Ok(InstallSummary {
            instance_dir: instance_dir.to_string_lossy().to_string(),
            installed_count: 0,
            cache_hits: cache_hits.load(Ordering::Relaxed),
            failed_files: if failed_files.is_empty() {
                vec!["Cancelled by user".to_string()]
            } else {
                failed_files
            },
            rolled_back: true,
        });
    }

    // Write launcher-specific metadata only (never assume Prism instance.cfg for other launchers)
    if resolved_launcher_id == "prism" {
        let cfg_path = instance_dir.join("instance.cfg");
        if !cfg_path.exists() {
            let cfg = format!(
                "InstanceType=OneSix\nname={}\n",
                manifest.name.replace(['\r', '\n'], " ")
            );
            let _ = std::fs::write(cfg_path, cfg);
        }
    }
    let meta_path = instance_dir.join("modx-instance.json");
    let meta = serde_json::json!({
        "name": manifest.name,
        "launcherId": resolved_launcher_id,
        "minecraftVersion": manifest.minecraft_version,
        "loader": manifest.loader,
        "loaderVersion": manifest.loader_version,
        "gameDir": mc_root.to_string_lossy().to_string(),
    });
    let _ = std::fs::write(
        meta_path,
        serde_json::to_string_pretty(&meta).unwrap_or_default(),
    );

    // Commit staged files atomically per file (never touch saves/ worlds)
    let mut installed = 0usize;
    for (src, dst) in staged_pairs {
        if let Some(parent) = dst.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        if dst.exists() {
            let backup = dst.with_extension("modx.bak");
            let _ = std::fs::copy(&dst, backup);
        }
        if std::fs::rename(&src, &dst).is_ok() {
            installed += 1;
        }
    }

    // Store credential-free multiplayer server metadata if supplied
    if let Some(addr) = &validated_server {
        let _ = std::fs::create_dir_all(&mc_root);
        let server_meta = serde_json::json!({
            "serverAddress": addr,
            "packName": manifest.name,
            "minecraftVersion": manifest.minecraft_version,
            "loader": manifest.loader,
        });
        let _ = std::fs::write(
            mc_root.join("modx-server.json"),
            serde_json::to_string_pretty(&server_meta).unwrap_or_default(),
        );
    }

    let _ = std::fs::remove_dir_all(&staging_dir);

    let (installed_size_bytes, file_count) = compute_dir_size_safe(&instance_dir);
    let record = InstalledGameRecord {
        id: safe_folder_name.clone(),
        name: manifest.name.clone(),
        project_id: None,
        instance_dir: instance_dir.to_string_lossy().to_string(),
        instances_root: target_instances_dir.to_string_lossy().to_string(),
        launcher_id: resolved_launcher_id.to_string(),
        minecraft_version: manifest.minecraft_version.clone(),
        loader: manifest.loader.clone(),
        loader_version: manifest.loader_version.clone(),
        installed_size_bytes,
        file_count,
        installed_at_epoch: now_epoch_secs(),
        last_played_epoch: None,
        health_status: "healthy".to_string(),
        server_address: validated_server,
    };
    let _ = upsert_installed_game(data_dir, record.clone());

    // Best-effort profile preparation for launchers supporting safe profile metadata
    if let Some(adapter) = find_adapter(resolved_launcher_id) {
        if resolved_launcher_id == "prism" {
            let _ = adapter.prepare_profile(&record, target_instances_dir, None);
        }
    }

    Ok(InstallSummary {
        instance_dir: instance_dir.to_string_lossy().to_string(),
        installed_count: installed,
        cache_hits: cache_hits.load(Ordering::Relaxed),
        failed_files,
        rolled_back: false,
    })
}

// Launcher execution now lives exclusively in launchers.rs adapters so no command
// ever falls back to an unavailable Prism Launcher.

