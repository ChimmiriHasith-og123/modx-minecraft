use serde::Serialize;
use sha1::Sha1;
use sha2::{Digest, Sha512};
use std::path::{Component, Path, PathBuf};
use url::Url;

pub const MAX_SINGLE_FILE_BYTES: u64 = 250 * 1024 * 1024; // 250 MB safety limit
pub const MAX_MANIFEST_BYTES: usize = 5 * 1024 * 1024; // 5 MB safety limit
pub const MAX_DEEP_LINK_BYTES: usize = 4096;

const AUTHORIZED_HOSTS: &[&str] = &[
    "cdn.modrinth.com",
    "edge.forgecdn.net",
    "mediafilez.forgecdn.net",
    "github.com",
    "objects.githubusercontent.com",
];

const FABRIC_META_HOSTS: &[&str] = &["meta.fabricmc.net"];

const ALLOWED_DEEP_LINK_ACTIONS: &[&str] = &[
    "play-solo",
    "play-friends",
    "install",
    "update",
    "repair",
    "open-instance",
];

const ALLOWED_LOADERS: &[&str] = &["fabric", "forge", "neoforge", "quilt"];

#[derive(Debug, Clone, Serialize)]
pub struct ValidatedDeepLink {
    pub action: String,
    pub project_id: String,
    pub name: String,
    pub minecraft_version: String,
    pub loader: String,
    pub loader_version: Option<String>,
    pub server_address: Option<String>,
    pub manifest_url: Option<String>,
}

/// Validates that a download URL is HTTPS, has no embedded credentials,
/// and belongs strictly to an authorized mod distribution domain.
pub fn validate_download_url(raw: &str) -> Result<Url, String> {
    let parsed = Url::parse(raw).map_err(|_| "Invalid download URL".to_string())?;
    if parsed.scheme() != "https" {
        return Err("Only HTTPS download URLs are permitted".to_string());
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("URLs containing embedded credentials are rejected".to_string());
    }
    let host = parsed
        .host_str()
        .ok_or_else(|| "Download URL is missing hostname".to_string())?
        .to_ascii_lowercase();

    if !AUTHORIZED_HOSTS.iter().any(|allowed| *allowed == host) {
        return Err(format!("Untrusted download host rejected: {host}"));
    }
    Ok(parsed)
}

/// Validates an official Fabric Meta API URL used strictly to fetch loader version JSON.
#[allow(dead_code)]
pub fn validate_fabric_meta_url(raw: &str) -> Result<Url, String> {
    let parsed = Url::parse(raw).map_err(|_| "Invalid Fabric Meta URL".to_string())?;
    if parsed.scheme() != "https" {
        return Err("Only HTTPS Fabric Meta URLs are permitted".to_string());
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("URLs containing embedded credentials are rejected".to_string());
    }
    let host = parsed
        .host_str()
        .ok_or_else(|| "Fabric Meta URL is missing hostname".to_string())?
        .to_ascii_lowercase();
    if !FABRIC_META_HOSTS.iter().any(|allowed| *allowed == host) {
        return Err(format!("Untrusted Fabric metadata host rejected: {host}"));
    }
    Ok(parsed)
}

/// Validates an Android application package name (e.g. `net.kdt.pojavlaunch`).
#[allow(dead_code)]
pub fn validate_android_package_name(pkg: &str) -> Result<String, String> {
    let trimmed = pkg.trim();
    if trimmed.is_empty() || trimmed.len() > 150 || !trimmed.contains('.') {
        return Err("Invalid Android package name.".to_string());
    }
    let valid = trimmed.split('.').all(|seg| {
        !seg.is_empty()
            && seg.chars().next().is_some_and(|c| c.is_ascii_alphabetic())
            && seg
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '_')
    });
    if !valid {
        return Err("Android package name contains invalid characters.".to_string());
    }
    Ok(trimmed.to_string())
}

/// Validates a relative path inside an instance directory against traversal,
/// absolute paths, Windows drive prefixes, backslashes, and null bytes.
pub fn validate_safe_relative_path(rel: &str) -> Result<PathBuf, String> {
    if rel.is_empty() || rel.contains('\0') || rel.contains('\\') {
        return Err("Empty or invalid archive path".to_string());
    }
    if rel.starts_with('/') {
        return Err("Absolute archive paths are rejected".to_string());
    }
    let path = Path::new(rel);
    if path.is_absolute() {
        return Err("Absolute archive paths are rejected".to_string());
    }
    let mut clean = PathBuf::new();
    for component in path.components() {
        match component {
            Component::Normal(seg) => {
                let s = seg.to_string_lossy();
                if s.contains(':') {
                    return Err("Drive prefix or colon rejected in path".to_string());
                }
                clean.push(seg);
            }
            _ => return Err(format!("Unsafe path component rejected in: {rel}")),
        }
    }
    if clean.as_os_str().is_empty() {
        return Err("Empty normalized archive path".to_string());
    }
    Ok(clean)
}

/// Confirms a candidate path stays strictly inside `base_dir` after canonicalization.
pub fn ensure_within_base_dir(base_dir: &Path, candidate: &Path) -> Result<PathBuf, String> {
    let canon_base = base_dir
        .canonicalize()
        .map_err(|_| "Approved base directory does not exist or cannot be resolved.".to_string())?;
    let canon_target = candidate
        .canonicalize()
        .map_err(|_| "Target directory does not exist or cannot be resolved.".to_string())?;
    if !canon_target.starts_with(&canon_base) || canon_target == canon_base {
        return Err("Target path is outside the approved base directory boundary.".to_string());
    }
    Ok(canon_target)
}

fn is_safe_token(value: &str, max_len: usize) -> bool {
    !value.is_empty()
        && value.len() <= max_len
        && value
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '+' | '-'))
}

/// Validates a Minecraft server host[:port] string without credentials, paths, or shell chars.
pub fn validate_server_address(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 253 {
        return Err("Server address is empty or too long.".to_string());
    }
    if trimmed.contains("://")
        || trimmed.contains('@')
        || trimmed.contains('/')
        || trimmed.contains('?')
        || trimmed.contains('#')
        || trimmed.starts_with('.')
        || trimmed.contains("..")
    {
        return Err("Server address must be host[:port] with no protocol or credentials.".to_string());
    }

    if trimmed.starts_with('[') {
        let Some(end_bracket) = trimmed.find(']') else {
            return Err("Malformed IPv6 server address.".to_string());
        };
        let host = &trimmed[1..end_bracket];
        if host.is_empty() || !host.chars().all(|c| c.is_ascii_hexdigit() || c == ':') {
            return Err("Invalid IPv6 host.".to_string());
        }
        let rest = &trimmed[end_bracket + 1..];
        if !rest.is_empty() {
            let port_str = rest
                .strip_prefix(':')
                .ok_or_else(|| "Invalid IPv6 port separator.".to_string())?;
            let port: u16 = port_str
                .parse()
                .map_err(|_| "Invalid server port.".to_string())?;
            if port == 0 {
                return Err("Server port must be between 1 and 65535.".to_string());
            }
        }
        return Ok(trimmed.to_string());
    }

    let mut parts = trimmed.split(':');
    let host = parts.next().unwrap_or("");
    if host.is_empty()
        || !host
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-')
    {
        return Err("Server hostname contains invalid characters.".to_string());
    }
    if let Some(port_str) = parts.next() {
        if parts.next().is_some() {
            return Err("Unexpected extra colon in server address.".to_string());
        }
        let port: u16 = port_str
            .parse()
            .map_err(|_| "Invalid server port.".to_string())?;
        if port == 0 {
            return Err("Server port must be between 1 and 65535.".to_string());
        }
    }
    Ok(trimmed.to_string())
}

/// Validates a `modx://connect/<action>?...` deep link strictly.
pub fn validate_deep_link_url(raw: &str) -> Result<ValidatedDeepLink, String> {
    if raw.is_empty() || raw.len() > MAX_DEEP_LINK_BYTES {
        return Err("Deep link URL is empty or exceeds safe length limit.".to_string());
    }
    if raw.chars().any(|c| c.is_control()) {
        return Err("Deep link contains invalid control characters.".to_string());
    }

    let parsed = Url::parse(raw).map_err(|_| "Malformed deep link URL.".to_string())?;
    if parsed.scheme() != "modx" {
        return Err("Deep link must use the modx:// protocol.".to_string());
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("Deep links containing embedded credentials are rejected.".to_string());
    }
    if parsed.host_str().map(|h| h.to_ascii_lowercase()).as_deref() != Some("connect") {
        return Err("Deep link host must be 'connect'.".to_string());
    }

    let action = parsed.path().trim_matches('/').to_ascii_lowercase();
    if !ALLOWED_DEEP_LINK_ACTIONS.contains(&action.as_str()) {
        return Err(format!("Unsupported deep link action: {action}"));
    }

    let mut project_id = String::new();
    let mut name = String::new();
    let mut minecraft_version = String::new();
    let mut loader = String::new();
    let mut loader_version: Option<String> = None;
    let mut server_address: Option<String> = None;
    let mut manifest_url: Option<String> = None;

    for (k, v) in parsed.query_pairs() {
        match k.as_ref() {
            "id" => project_id = v.trim().to_string(),
            "name" => name = v.replace(['\r', '\n', '\0'], " ").trim().chars().take(100).collect(),
            "mc" => minecraft_version = v.trim().to_string(),
            "loader" => loader = v.trim().to_ascii_lowercase(),
            "lv" => {
                let t = v.trim();
                if !t.is_empty() {
                    if !is_safe_token(t, 48) {
                        return Err("Invalid loader version in deep link.".to_string());
                    }
                    loader_version = Some(t.to_string());
                }
            }
            "server" => {
                let t = v.trim();
                if !t.is_empty() {
                    server_address = Some(validate_server_address(t)?);
                }
            }
            "manifest" => {
                let t = v.trim();
                if !t.is_empty() {
                    let valid = validate_download_url(t)?;
                    manifest_url = Some(valid.to_string());
                }
            }
            _ => {}
        }
    }

    if !is_safe_token(&project_id, 128) {
        return Err("Deep link is missing a valid project ID.".to_string());
    }
    if !is_safe_token(&minecraft_version, 48) {
        return Err("Deep link is missing a valid Minecraft version.".to_string());
    }
    if !ALLOWED_LOADERS.contains(&loader.as_str()) {
        return Err(format!("Unsupported loader in deep link: {loader}"));
    }

    Ok(ValidatedDeepLink {
        action,
        name: if name.is_empty() {
            project_id.clone()
        } else {
            name
        },
        project_id,
        minecraft_version,
        loader,
        loader_version,
        server_address,
        manifest_url,
    })
}

/// Computes lowercase SHA-512 hex digest for content-addressed caching.
pub fn compute_sha512_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha512::new();
    hasher.update(bytes);
    hex::encode(hasher.finalize())
}

/// Verifies cryptographic hashes when declared in the manifest.
pub fn verify_hashes(
    bytes: &[u8],
    expected_sha1: Option<&str>,
    expected_sha512: Option<&str>,
) -> Result<(), String> {
    if let Some(sha512_hex) = expected_sha512.filter(|s| !s.is_empty()) {
        let actual = compute_sha512_hex(bytes);
        if !actual.eq_ignore_ascii_case(sha512_hex) {
            return Err("SHA-512 hash mismatch — download rejected".to_string());
        }
    }
    if let Some(sha1_hex) = expected_sha1.filter(|s| !s.is_empty()) {
        let mut hasher = Sha1::new();
        hasher.update(bytes);
        let actual = hex::encode(hasher.finalize());
        if !actual.eq_ignore_ascii_case(sha1_hex) {
            return Err("SHA-1 hash mismatch — download rejected".to_string());
        }
    }
    Ok(())
}

/// Sanitizes an instance folder or CLI argument name so it cannot contain path separators or control chars.
pub fn sanitize_instance_folder_name(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '-'
            }
        })
        .collect();
    let trimmed = cleaned.trim_matches(|c| c == '-' || c == '.');
    if trimmed.is_empty() {
        "MODX-Instance".to_string()
    } else {
        trimmed.chars().take(64).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allows_modrinth_https_url() {
        assert!(validate_download_url(
            "https://cdn.modrinth.com/data/AANobbMI/versions/1/sodium.jar"
        )
        .is_ok());
    }

    #[test]
    fn rejects_http_and_untrusted_hosts() {
        assert!(validate_download_url("http://cdn.modrinth.com/a.jar").is_err());
        assert!(validate_download_url("https://evil.example.com/a.jar").is_err());
        assert!(validate_download_url("https://user:pass@cdn.modrinth.com/a.jar").is_err());
    }

    #[test]
    fn rejects_path_traversal() {
        assert!(validate_safe_relative_path("../mods/bad.jar").is_err());
        assert!(validate_safe_relative_path("/etc/passwd").is_err());
        assert!(validate_safe_relative_path("mods\\bad.jar").is_err());
        assert!(validate_safe_relative_path("C:/mods/bad.jar").is_err());
        assert!(validate_safe_relative_path("mods/sodium-0.6.0.jar").is_ok());
    }

    #[test]
    fn validates_deep_links_strictly() {
        let valid = "modx://connect/play-friends?id=pack-1&name=SMP&mc=1.21.1&loader=fabric&server=play.example.net:25565";
        let parsed = validate_deep_link_url(valid).expect("valid deep link");
        assert_eq!(parsed.action, "play-friends");
        assert_eq!(parsed.server_address.as_deref(), Some("play.example.net:25565"));

        assert!(validate_deep_link_url("http://connect/play-solo?id=p&mc=1.21.1&loader=fabric").is_err());
        assert!(validate_deep_link_url("modx://connect/exec?id=p&mc=1.21.1&loader=fabric").is_err());
        assert!(validate_deep_link_url("modx://connect/install?id=p&mc=1.21.1&loader=fabric&server=user:pass@host").is_err());
        assert!(validate_deep_link_url("modx://connect/install?id=p&mc=1.21.1&loader=fabric&manifest=https://evil.example/pack.json").is_err());
    }

    #[test]
    fn validates_server_addresses() {
        assert!(validate_server_address("play.example.com").is_ok());
        assert!(validate_server_address("192.0.2.10:25565").is_ok());
        assert!(validate_server_address("[2001:db8::1]:25565").is_ok());
        assert!(validate_server_address("https://play.example.com").is_err());
        assert!(validate_server_address("play.example.com;rm").is_err());
        assert!(validate_server_address("play.example.com:0").is_err());
    }

    #[test]
    fn sanitizes_instance_names() {
        assert_eq!(sanitize_instance_folder_name("My Cool Pack!"), "My-Cool-Pack");
        assert_eq!(sanitize_instance_folder_name("../.."), "MODX-Instance");
    }
}
