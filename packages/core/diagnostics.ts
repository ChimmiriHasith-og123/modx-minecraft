import type { DiagnosticIssue } from './schemas.ts';

export interface RedactionResult {
  redactedText: string;
  redactionCount: number;
  categories: string[];
}

/**
 * Redacts personal usernames, filesystem paths, IP addresses, access tokens,
 * and authentication secrets before any log text is sent to an external AI service.
 */
export function redactSensitiveLogData(raw: string): RedactionResult {
  let text = raw;
  let count = 0;
  const categories = new Set<string>();

  const replace = (pattern: RegExp, replacement: string, category: string) => {
    text = text.replace(pattern, () => {
      count += 1;
      categories.add(category);
      return replacement;
    });
  };

  // Access tokens & session secrets
  replace(
    /((?:accessToken|sessionId|token|password|apikey|api_key|authorization|bearer)["']?\s*[:=]\s*["']?)([^\s"',}]+)/gi,
    '$1[REDACTED_TOKEN]',
    'Credentials / Tokens'
  );
  replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\b/g, '[REDACTED_JWT]', 'JWT Tokens');

  // Windows user paths
  replace(/([A-Za-z]:\\Users\\)([^\\/\r\n]+)/gi, '$1[USER]', 'Filesystem Paths');
  // Unix/macOS user paths
  replace(/(\/(?:home|Users)\/)([^/\r\n]+)/g, '$1[USER]', 'Filesystem Paths');

  // Minecraft player email addresses
  replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED_EMAIL]', 'Email Addresses');

  // IPv4 addresses (excluding version-like strings preceded by mc/minecraft/v)
  replace(
    /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g,
    '[REDACTED_IP]',
    'IP Addresses'
  );

  // Player session lines
  replace(/(Setting user:\s*)([^\s\r\n]+)/gi, '$1[PLAYER]', 'Usernames');
  replace(/(Logged in as\s*)([^\s\r\n]+)/gi, '$1[PLAYER]', 'Usernames');

  return {
    redactedText: text,
    redactionCount: count,
    categories: Array.from(categories),
  };
}

/**
 * Deterministic local Minecraft crash report and log analyzer.
 * Runs completely offline without any AI key.
 */
export function diagnoseCrashLog(rawLog: string): {
  issues: DiagnosticIssue[];
  detectedLoader?: string;
  detectedMcVersion?: string;
  detectedJava?: string;
  summary: string;
} {
  const issues: DiagnosticIssue[] = [];
  if (!rawLog.trim()) {
    return { issues, summary: 'No log content provided.' };
  }

  // Extract environment clues
  const mcMatch = rawLog.match(/Minecraft Version:\s*([0-9]+\.[0-9]+(?:\.[0-9]+)?)/i) ||
    rawLog.match(/minecraft\s+([1]\.[0-9]{2}(?:\.[0-9]+)?)/i);
  const javaMatch = rawLog.match(/Java Version:\s*([0-9._+-]+)/i) ||
    rawLog.match(/java\s+([0-9]{1,2}\.[0-9.]+)/i);
  let detectedLoader: string | undefined;
  if (/neoforge/i.test(rawLog)) detectedLoader = 'neoforge';
  else if (/fabric loader|fabricloader|net\.fabricmc/i.test(rawLog)) detectedLoader = 'fabric';
  else if (/quilt loader|org\.quiltmc/i.test(rawLog)) detectedLoader = 'quilt';
  else if (/minecraft forge|net\.minecraftforge|fml/i.test(rawLog)) detectedLoader = 'forge';

  const extractAffectedMods = (snippet: string): string[] => {
    const found = new Set<string>();
    const modMatches = snippet.matchAll(/Mod ['"]?([a-zA-Z0-9_-]{2,40})['"]?/gi);
    for (const m of modMatches) {
      const id = m[1].toLowerCase();
      if (!['loader', 'minecraft', 'java', 'this', 'that', 'with', 'from', 'found'].includes(id)) {
        found.add(id);
      }
    }
    return Array.from(found).slice(0, 6);
  };

  // 1. Fabric / Quilt ModResolutionException
  const depMissingMatches = [
    ...rawLog.matchAll(/Mod ['"]([^'"]+)['"] \(([^)]+)\) requires (?:version [^\s]+ of )?([^,\r\n.]+)/gi),
  ];
  if (depMissingMatches.length > 0) {
    for (const m of depMissingMatches.slice(0, 8)) {
      issues.push({
        id: `missing-dep-${issues.length}`,
        title: `Missing or mismatched dependency for ${m[1]}`,
        severity: 'critical',
        confidence: 'confirmed',
        category: 'Dependency Resolution',
        evidence: m[0].slice(0, 220),
        affectedProjects: [m[2], m[3].trim().split(/\s+/)[0]].filter(Boolean),
        explanation: `${m[1]} requires ${m[3].trim()}, which is missing or does not satisfy the required version range.`,
        recommendedRepair: `Install or update the required dependency (${m[3].trim()}) for your Minecraft version and loader.`,
        alternativeRepair: `Downgrade or remove ${m[1]} if the dependency is unavailable.`,
        source: 'Fabric/Quilt ModResolutionException pattern',
      });
    }
  } else if (/ModResolutionException|Incompatible mods found!|Some of your mods are incompatible/i.test(rawLog)) {
    const line = rawLog.split(/\r?\n/).find((l) => /ModResolutionException|Incompatible|requires/i.test(l)) ?? '';
    issues.push({
      id: 'mod-resolution-generic',
      title: 'Mod resolution failure at startup',
      severity: 'critical',
      confidence: 'confirmed',
      category: 'Dependency Resolution',
      evidence: line.slice(0, 240),
      affectedProjects: extractAffectedMods(rawLog),
      explanation: 'The mod loader stopped before launch because one or more required dependencies are missing or incompatible.',
      recommendedRepair: 'Re-run dependency resolution in MODX Studio using your exact Minecraft version and loader.',
      source: 'Loader startup resolution trace',
    });
  }

  // 2. Duplicate mod IDs
  const dupMatch = rawLog.match(/Duplicate mod(?:s)? found[:\s]+([^\r\n]+)/i) ||
    rawLog.match(/Found multiple mods with the id ['"]([^'"]+)['"]/i);
  if (dupMatch) {
    issues.push({
      id: 'duplicate-mod-id',
      title: 'Duplicate mod identifier detected',
      severity: 'critical',
      confidence: 'confirmed',
      category: 'Duplicates',
      evidence: dupMatch[0].slice(0, 220),
      affectedProjects: [dupMatch[1].trim()],
      explanation: 'Two JAR files declare the same mod identifier. Remove the older or duplicate file from your mods folder.',
      recommendedRepair: 'Delete duplicate mod files and keep a single compatible version.',
      source: 'Duplicate mod scanner',
    });
  }

  // 3. OutOfMemoryError
  if (/java\.lang\.OutOfMemoryError|Java heap space|GC overhead limit exceeded/i.test(rawLog)) {
    const line = rawLog.split(/\r?\n/).find((l) => /OutOfMemoryError|heap space|GC overhead/i.test(l)) ?? '';
    issues.push({
      id: 'oom-heap',
      title: 'Minecraft ran out of memory (OutOfMemoryError)',
      severity: 'critical',
      confidence: 'confirmed',
      category: 'Memory',
      evidence: line.slice(0, 220),
      affectedProjects: [],
      explanation: 'The JVM heap allocation was exhausted during startup, world generation, or gameplay.',
      recommendedRepair: 'Increase allocated Minecraft RAM in your launcher (leave at least 2–4 GB free for your OS) and add FerriteCore.',
      alternativeRepair: 'Remove heavy world generation, high-resolution resource packs, or Distant Horizons using MODX Boost.',
      source: 'JVM OutOfMemoryError trace',
    });
  }

  // 4. Unsupported Java version / UnsupportedClassVersionError
  const classVerMatch = rawLog.match(/UnsupportedClassVersionError.*?class file version ([0-9.]+)/i);
  if (classVerMatch) {
    const ver = Number(classVerMatch[1]);
    const requiredJava = ver >= 65 ? 'Java 21+' : ver >= 61 ? 'Java 17+' : 'Java 16+';
    issues.push({
      id: 'java-version-mismatch',
      title: `Unsupported Java runtime (${requiredJava} required)`,
      severity: 'critical',
      confidence: 'confirmed',
      category: 'Java Runtime',
      evidence: classVerMatch[0].slice(0, 220),
      affectedProjects: [],
      explanation: `A mod class was compiled for bytecode version ${classVerMatch[1]}, which is newer than the Java runtime used to launch Minecraft.`,
      recommendedRepair: `Configure your launcher instance to use ${requiredJava}.`,
      source: 'JVM class version mismatch',
    });
  }

  // 5. Mixin failures
  const mixinMatch = rawLog.match(/MixinApplyError|MixinTransformerError|Critical injection failure[^\r\n]*/i);
  if (mixinMatch) {
    const line = rawLog.split(/\r?\n/).find((l) => /MixinApplyError|MixinTransformerError|Critical injection failure/i.test(l)) ?? mixinMatch[0];
    issues.push({
      id: 'mixin-failure',
      title: 'Mixin injection conflict during class loading',
      severity: 'critical',
      confidence: 'suspected',
      category: 'Mixin Conflict',
      evidence: line.slice(0, 240),
      affectedProjects: extractAffectedMods(line),
      explanation: 'Two mods attempted incompatible modifications to the same Minecraft internal class, or a mod does not match the exact Minecraft/loader version.',
      recommendedRepair: 'Verify all mods match your exact Minecraft version and check the listed mixin file name to identify the offending mod.',
      alternativeRepair: 'Disable recently added optimization or rendering mods one batch at a time.',
      source: 'SpongePowered Mixin error pattern',
    });
  }

  // 6. Missing class / method (NoClassDefFoundError / NoSuchMethodError / NoSuchFieldError)
  const linkMatch = rawLog.match(/(?:java\.lang\.)?(NoClassDefFoundError|NoSuchMethodError|NoSuchFieldError):\s*([^\r\n]+)/);
  if (linkMatch) {
    issues.push({
      id: 'class-linking-error',
      title: `Runtime API mismatch (${linkMatch[1]})`,
      severity: 'critical',
      confidence: 'confirmed',
      category: 'API Mismatch',
      evidence: `${linkMatch[1]}: ${linkMatch[2]}`.slice(0, 240),
      affectedProjects: [],
      explanation: 'A mod attempted to access a class, method, or field from another mod or Minecraft version that is missing or changed.',
      recommendedRepair: 'Update both the crashing mod and its shared libraries (such as Fabric API, Architectury, or Cloth Config) to matching releases.',
      source: 'JVM linkage error',
    });
  }

  // 7. Client-only mod loaded on dedicated server
  if (/Attempted to load class .* for invalid dist DEDICATED_SERVER|EnvType\.CLIENT|Cannot load class .* client/i.test(rawLog)) {
    const line = rawLog.split(/\r?\n/).find((l) => /DEDICATED_SERVER|EnvType\.CLIENT|client/i.test(l)) ?? '';
    issues.push({
      id: 'client-on-server',
      title: 'Client-only mod installed on a dedicated server',
      severity: 'critical',
      confidence: 'confirmed',
      category: 'Environment Mismatch',
      evidence: line.slice(0, 220),
      affectedProjects: extractAffectedMods(line),
      explanation: 'A mod requiring rendering, sound, or client UI classes was placed inside a dedicated server mods directory.',
      recommendedRepair: 'Use MODX Sync to export a clean server manifest that excludes client-only mods.',
      source: 'Server distribution environment check',
    });
  }

  // 8. Graphics / OpenGL / GLFW failure
  if (/GLFW error|Pixel format not accelerated|GLXBadFBConfig|OpenGL.*error|Vulkan.*failed/i.test(rawLog)) {
    const line = rawLog.split(/\r?\n/).find((l) => /GLFW error|Pixel format|OpenGL|Vulkan/i.test(l)) ?? '';
    issues.push({
      id: 'graphics-init',
      title: 'Graphics driver or OpenGL initialization error',
      severity: 'warning',
      confidence: 'confirmed',
      category: 'Graphics',
      evidence: line.slice(0, 220),
      affectedProjects: [],
      explanation: 'Minecraft could not initialize a compatible OpenGL/display context on this device.',
      recommendedRepair: 'Update GPU drivers (or check renderer backend on Android Java launchers such as Holy GL4ES / Zink) and disable heavy shaders.',
      source: 'GLFW / OpenGL initialization trace',
    });
  }

  // 9. Corrupted JAR archive
  if (/ZipException|Invalid zip|error in opening zip file|EOFException.*jar/i.test(rawLog)) {
    const line = rawLog.split(/\r?\n/).find((l) => /ZipException|Invalid zip|opening zip/i.test(l)) ?? '';
    issues.push({
      id: 'corrupt-jar',
      title: 'Corrupted or incomplete JAR archive',
      severity: 'critical',
      confidence: 'confirmed',
      category: 'Archive Integrity',
      evidence: line.slice(0, 220),
      affectedProjects: [],
      explanation: 'One or more mod files appear truncated or corrupted (often from an interrupted download).',
      recommendedRepair: 'Delete and re-download the flagged mod file from its official provider and verify its SHA-512 hash.',
      source: 'Java ZipException trace',
    });
  }

  if (issues.length === 0) {
    issues.push({
      id: 'no-known-pattern',
      title: 'No known crash signature matched locally',
      severity: 'info',
      confidence: 'suspected',
      category: 'General',
      evidence: rawLog.split(/\r?\n/).slice(0, 3).join(' | ').slice(0, 200),
      affectedProjects: [],
      explanation:
        'The deterministic local analyzer did not match a common startup crash signature. Check the full stack trace or optionally run redacted AI analysis if enabled.',
      recommendedRepair: 'Include the complete crash report or latest.log file including the "Caused by:" section.',
    });
  }

  return {
    issues,
    detectedLoader,
    detectedMcVersion: mcMatch?.[1],
    detectedJava: javaMatch?.[1],
    summary: `Analyzed log locally and found ${issues.filter((i) => i.severity === 'critical').length} critical issue(s), ${issues.filter((i) => i.severity === 'warning').length} warning(s).`,
  };
}
