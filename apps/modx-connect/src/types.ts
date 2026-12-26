export interface DetectedLauncher {
  id: string;
  name: string;
  platform: 'windows' | 'android' | 'cross-platform' | string;
  support_level: string;
  detected: boolean;
  recommended: boolean;
  instances_dir: string | null;
  executable_path: string | null;
  android_package_name: string | null;
  mrpack_import: boolean;
  isolated_instances: boolean;
  direct_launch_cli: boolean;
  direct_server_join: boolean;
  supports_profile_automation: boolean;
  notes: string;
}

export interface DetectedJava {
  path: string;
  version_raw: string;
  major_version: number;
}

export interface ConnectPreferences {
  onboarding_completed: boolean;
  preferred_launcher_id: string;
  preferred_instances_dir: string;
  manual_launcher_paths: Record<string, string>;
  max_concurrency: number;
  theme: 'dark' | 'light';
  sound_enabled: boolean;
}

export interface LaunchOutcome {
  ok: boolean;
  status: 'launcher-opened' | 'direct-launch-requested' | 'android-intent-guided' | 'manual-handoff' | 'launcher-missing' | string;
  launcher_id: string;
  launcher_name: string;
  instance_dir: string | null;
  command_hint: string | null;
  message: string;
  remaining_steps: string[];
  launch_confirmed: boolean;
}

export interface ProfilePrepResult {
  ok: boolean;
  profile_path: string;
  profile_key: string;
  backup_path: string | null;
  message: string;
  warnings: string[];
}

export interface ValidatedDeepLink {
  action: string;
  project_id: string;
  name: string;
  minecraft_version: string;
  loader: string;
  loader_version: string | null;
  server_address: string | null;
  manifest_url: string | null;
}

export interface ValidatedManifest {
  source_format: string;
  name: string;
  minecraft_version: string;
  loader: string;
  loader_version: string;
  files: Array<{ title: string; path: string; file_size: number }>;
  warnings: string[];
}

export interface ProgressPayload {
  current: number;
  total: number;
  file_name: string;
  phase: string;
  bytes_downloaded: number;
  total_bytes: number;
  speed_bps: number;
  eta_seconds: number | null;
  cache_hits: number;
}

export interface InstallSummary {
  instance_dir: string;
  installed_count: number;
  cache_hits: number;
  failed_files: string[];
  rolled_back: boolean;
}

export interface InstalledGameRecord {
  id: string;
  name: string;
  project_id: string | null;
  instance_dir: string;
  instances_root: string;
  launcher_id: string;
  minecraft_version: string;
  loader: string;
  loader_version: string;
  installed_size_bytes: number;
  file_count: number;
  installed_at_epoch: number;
  last_played_epoch: number | null;
  health_status: string;
  server_address: string | null;
}

export interface DoctorIssue {
  id: string;
  severity: 'critical' | 'warning' | 'info' | string;
  category: string;
  title: string;
  detail: string;
  can_auto_repair: boolean;
}

export interface DoctorReport {
  instance_dir: string;
  required_java: number;
  detected_java_majors: number[];
  mod_file_count: number;
  issues: DoctorIssue[];
  healthy: boolean;
}

export interface RepairSummary {
  repaired_count: number;
  moved_to_backup: string[];
  notes: string[];
}

export interface CacheStats {
  file_count: number;
  total_bytes: number;
  cache_dir: string;
}

export interface ReleaseAssetInfo {
  name: string;
  size_bytes: number;
  download_url: string;
  platform: 'windows' | 'android' | 'other' | string;
}

export interface AppUpdateCheckResult {
  status: 'up-to-date' | 'update-available' | 'not-configured' | 'error' | string;
  current_version: string;
  latest_version: string | null;
  release_url: string | null;
  release_notes: string | null;
  assets: ReleaseAssetInfo[];
  preserves_user_data: boolean;
  auto_install_enabled: boolean;
  message: string;
}
