use crate::security::{validate_download_url, validate_safe_relative_path, MAX_MANIFEST_BYTES};
use serde::{Deserialize, Serialize};
use std::fs::File;
use std::io::Read;
use std::path::Path;
use zip::ZipArchive;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ManifestHashes {
    pub sha1: Option<String>,
    pub sha512: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ManifestFileEntry {
    pub title: String,
    pub path: String,
    pub download_url: String,
    pub file_size: u64,
    pub hashes: ManifestHashes,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidatedManifest {
    pub source_format: String,
    pub name: String,
    pub minecraft_version: String,
    pub loader: String,
    pub loader_version: String,
    pub files: Vec<ManifestFileEntry>,
    pub warnings: Vec<String>,
}

#[derive(Deserialize)]
struct RawModxManifest {
    format: Option<String>,
    project: RawModxProject,
    #[serde(default)]
    files: Vec<RawModxFile>,
    #[serde(default, rename = "manualFiles")]
    manual_files: Vec<RawManualFile>,
}

#[derive(Deserialize)]
struct RawModxProject {
    name: String,
    #[serde(rename = "minecraftVersion")]
    minecraft_version: String,
    loader: String,
    #[serde(rename = "loaderVersion")]
    loader_version: Option<String>,
}

#[derive(Deserialize)]
struct RawModxFile {
    title: String,
    folder: String,
    #[serde(rename = "fileName")]
    file_name: String,
    #[serde(rename = "downloadUrl")]
    download_url: String,
    #[serde(rename = "fileSize")]
    file_size: u64,
    hashes: ManifestHashes,
}

#[derive(Deserialize)]
struct RawManualFile {
    title: String,
}

#[derive(Deserialize)]
struct RawMrpackIndex {
    name: Option<String>,
    dependencies: std::collections::HashMap<String, String>,
    #[serde(default)]
    files: Vec<RawMrpackFile>,
}

#[derive(Deserialize)]
struct RawMrpackFile {
    path: String,
    #[serde(default)]
    downloads: Vec<String>,
    #[serde(default, rename = "fileSize")]
    file_size: u64,
    hashes: ManifestHashes,
}

pub fn load_manifest_from_path(file_path: &Path) -> Result<ValidatedManifest, String> {
    let ext = file_path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();

    match ext.as_str() {
        "json" => parse_modx_json(file_path),
        "mrpack" | "zip" => parse_mrpack(file_path),
        _ => Err("Unsupported file type. Choose a .modx.json or .mrpack manifest.".to_string()),
    }
}

fn parse_modx_json(file_path: &Path) -> Result<ValidatedManifest, String> {
    let meta = std::fs::metadata(file_path).map_err(|_| "Could not read manifest metadata".to_string())?;
    if meta.len() as usize > MAX_MANIFEST_BYTES {
        return Err("Manifest exceeds 5 MB safety limit".to_string());
    }
    let raw = std::fs::read_to_string(file_path).map_err(|_| "Could not read .modx.json file".to_string())?;
    let parsed: RawModxManifest = serde_json::from_str(&raw).map_err(|e| format!("Invalid .modx.json: {e}"))?;

    if parsed.format.as_deref() != Some("modx-connect-manifest") {
        return Err("JSON file is not a valid MODX Connect manifest".to_string());
    }

    let mut files = Vec::new();
    let mut warnings = Vec::new();

    for f in parsed.files {
        let rel = format!("{}/{}", f.folder.trim_matches('/'), f.file_name);
        validate_safe_relative_path(&rel)?;
        validate_download_url(&f.download_url)?;
        if f.hashes.sha1.is_none() && f.hashes.sha512.is_none() {
            warnings.push(format!("{} is missing cryptographic hashes.", f.title));
        }
        files.push(ManifestFileEntry {
            title: f.title,
            path: rel,
            download_url: f.download_url,
            file_size: f.file_size,
            hashes: f.hashes,
        });
    }

    for mf in parsed.manual_files {
        warnings.push(format!("{} requires separate manual download.", mf.title));
    }

    Ok(ValidatedManifest {
        source_format: "modx.json".to_string(),
        name: parsed.project.name,
        minecraft_version: parsed.project.minecraft_version,
        loader: parsed.project.loader,
        loader_version: parsed.project.loader_version.unwrap_or_default(),
        files,
        warnings,
    })
}

fn parse_mrpack(file_path: &Path) -> Result<ValidatedManifest, String> {
    let file = File::open(file_path).map_err(|_| "Could not open .mrpack archive".to_string())?;
    let mut archive = ZipArchive::new(file).map_err(|_| "Invalid ZIP/.mrpack archive".to_string())?;
    let mut index_entry = archive
        .by_name("modrinth.index.json")
        .map_err(|_| "Archive is missing modrinth.index.json".to_string())?;

    if index_entry.size() as usize > MAX_MANIFEST_BYTES {
        return Err("modrinth.index.json exceeds 5 MB safety limit".to_string());
    }

    let mut buf = String::new();
    index_entry
        .read_to_string(&mut buf)
        .map_err(|_| "Could not read modrinth.index.json".to_string())?;
    let parsed: RawMrpackIndex = serde_json::from_str(&buf).map_err(|e| format!("Invalid modrinth.index.json: {e}"))?;

    let mc_version = parsed
        .dependencies
        .get("minecraft")
        .cloned()
        .ok_or_else(|| "Manifest is missing Minecraft version".to_string())?;

    let (loader, loader_version) = if let Some(v) = parsed.dependencies.get("fabric-loader") {
        ("fabric".to_string(), v.clone())
    } else if let Some(v) = parsed.dependencies.get("neoforge") {
        ("neoforge".to_string(), v.clone())
    } else if let Some(v) = parsed.dependencies.get("quilt-loader") {
        ("quilt".to_string(), v.clone())
    } else if let Some(v) = parsed.dependencies.get("forge") {
        ("forge".to_string(), v.clone())
    } else {
        ("unknown".to_string(), String::new())
    };

    let mut files = Vec::new();
    let mut warnings = Vec::new();

    for f in parsed.files {
        validate_safe_relative_path(&f.path)?;
        let Some(url) = f.downloads.first() else {
            warnings.push(format!("Skipped {} (no remote download URL).", f.path));
            continue;
        };
        if validate_download_url(url).is_err() {
            warnings.push(format!("Skipped {} (untrusted download URL).", f.path));
            continue;
        }
        let title = Path::new(&f.path)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or(&f.path)
            .to_string();
        files.push(ManifestFileEntry {
            title,
            path: f.path,
            download_url: url.clone(),
            file_size: f.file_size,
            hashes: f.hashes,
        });
    }

    Ok(ValidatedManifest {
        source_format: "mrpack".to_string(),
        name: parsed.name.unwrap_or_else(|| "Imported Modpack".to_string()),
        minecraft_version: mc_version,
        loader,
        loader_version,
        files,
        warnings,
    })
}
