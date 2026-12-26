package dev.modx.connect

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri

/**
 * Native Android launcher bridge for MODX Connect.
 *
 * Strictly uses documented Android APIs only:
 * - Respects Android 11+ package visibility via <queries> in AndroidManifest.xml.
 * - Uses standard PackageManager.getLaunchIntentForPackage(...) — zero undocumented extras.
 * - Never bypasses Android scoped storage or requests MANAGE_EXTERNAL_STORAGE.
 */
object ModxLauncherBridge {
    const val POJAV_PACKAGE = "net.kdt.pojavlaunch"
    const val MJ_LAUNCHER_PACKAGE = "git.artdeell.mjlaunch"

    private val ALLOWED_PACKAGES = setOf(
        POJAV_PACKAGE,
        MJ_LAUNCHER_PACKAGE,
    )

    fun isLauncherInstalled(context: Context, packageName: String): Boolean {
        if (packageName !in ALLOWED_PACKAGES) return false
        return try {
            context.packageManager.getPackageInfo(packageName, 0)
            true
        } catch (_: PackageManager.NameNotFoundException) {
            false
        }
    }

    fun getInstalledLauncherIds(context: Context): List<String> {
        val found = mutableListOf<String>()
        if (isLauncherInstalled(context, MJ_LAUNCHER_PACKAGE)) found.add("mj-launcher")
        if (isLauncherInstalled(context, POJAV_PACKAGE)) found.add("pojavlauncher")
        return found
    }

    /**
     * Opens the selected launcher via its standard Android launch intent.
     * Returns true ONLY if Android accepted the launch intent (does NOT confirm Minecraft booted).
     */
    fun openLauncher(context: Context, packageName: String): Boolean {
        if (packageName !in ALLOWED_PACKAGES) return false
        val intent = context.packageManager.getLaunchIntentForPackage(packageName) ?: return false
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return try {
            context.startActivity(intent)
            true
        } catch (_: Exception) {
            false
        }
    }

    /**
     * Only permits standard Android content URIs (and app-private file URIs where provided by FileProvider).
     * Never bypasses Android scoped storage or requests MANAGE_EXTERNAL_STORAGE.
     */
    private fun isSafeShareUri(uri: Uri): Boolean {
        val scheme = uri.scheme?.lowercase() ?: return false
        return scheme == "content" || scheme == "file"
    }

    /**
     * Shares a verified .mrpack archive with MJ Launcher or PojavLauncher using Android ACTION_VIEW + content URI.
     * Falls back cleanly to ACTION_SEND or opening the launcher if VIEW is not handled.
     * Always returns whether Android accepted an intent (launchConfirmed remains false).
     */
    fun shareMrpackToLauncher(context: Context, contentUri: Uri, packageName: String): Boolean {
        if (packageName !in ALLOWED_PACKAGES || !isSafeShareUri(contentUri)) return false
        val viewIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(contentUri, "application/x-modrinth-modpack+zip")
            setPackage(packageName)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return try {
            context.startActivity(viewIntent)
            true
        } catch (_: Exception) {
            sendFileToLauncher(context, contentUri, packageName)
        }
    }

    /**
     * Fallback Android share-sheet handoff (ACTION_SEND) scoped strictly to the selected launcher package.
     */
    fun sendFileToLauncher(context: Context, contentUri: Uri, packageName: String): Boolean {
        if (packageName !in ALLOWED_PACKAGES || !isSafeShareUri(contentUri)) return false
        val sendIntent = Intent(Intent.ACTION_SEND).apply {
            type = "application/x-modrinth-modpack+zip"
            putExtra(Intent.EXTRA_STREAM, contentUri)
            setPackage(packageName)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return try {
            context.startActivity(sendIntent)
            true
        } catch (_: Exception) {
            openLauncher(context, packageName)
        }
    }
}
