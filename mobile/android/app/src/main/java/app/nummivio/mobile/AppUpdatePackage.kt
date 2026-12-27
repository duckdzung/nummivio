package app.nummivio.mobile

import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.io.File
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors
import javax.net.ssl.HttpsURLConnection

class AppUpdateFileProvider : FileProvider()

class AppUpdatePackage : ReactPackage {
    override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
        listOf(AppUpdateModule(context))
    override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}

@Suppress("DEPRECATION")
class AppUpdateModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    private val worker = Executors.newSingleThreadExecutor()
    private val pm get() = context.packageManager
    private val flags get() = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
    private fun version(info: PackageInfo): Long =
        if (Build.VERSION.SDK_INT >= 28) info.longVersionCode else info.versionCode.toLong()
    private fun signers(info: PackageInfo): Set<String> {
        val signatures = if (Build.VERSION.SDK_INT >= 28) info.signingInfo?.apkContentsSigners else info.signatures
        return signatures?.map { sha(it.toByteArray()) }?.toSet() ?: emptySet()
    }
    private fun sha(bytes: ByteArray) = digestHex(MessageDigest.getInstance("SHA-256").digest(bytes))
    private fun digestHex(bytes: ByteArray) = bytes.joinToString("") { "%02x".format(it.toInt() and 255) }

    override fun getName() = "NummivioAppUpdate"
    @ReactMethod
    fun getVersion(promise: Promise) {
        try {
            val info = pm.getPackageInfo(context.packageName, 0)
            promise.resolve(Arguments.createMap().apply { putString("versionName", info.versionName); putDouble("versionCode", version(info).toDouble()) })
        } catch (e: Exception) { promise.reject("VERSION", "Không đọc được phiên bản ứng dụng.") }
    }

    @ReactMethod
    fun install(versionCode: Double, size: Double, hash: String, token: String, promise: Promise) {
        val installed = try { pm.getPackageInfo(context.packageName, flags) } catch (e: Exception) {
            promise.reject("VERSION", "Không đọc được phiên bản hiện tại."); return
        }
        val code = versionCode.toLong()
        val length = size.toLong()
        if (code.toDouble() != versionCode || code <= version(installed) || code > 2100000000L ||
            length.toDouble() != size || length !in 1L..100_000_000L ||
            !hash.matches(Regex("[a-f0-9]{64}")) || token.isBlank() || token.length > 8192) {
            promise.reject("UPDATE_METADATA", "Thông tin bản cập nhật không hợp lệ."); return
        }
        if (Build.VERSION.SDK_INT >= 26 && !pm.canRequestPackageInstalls()) {
            try {
                val intent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + context.packageName))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(intent)
                promise.reject("PERMISSION", "Cho phép cài đặt từ Nummivio, sau đó quay lại và bấm cập nhật.")
            } catch (e: Exception) { promise.reject("PERMISSION", "Không mở được quyền cài đặt ứng dụng.") }
            return
        }
        worker.execute {
            val directory = File(context.cacheDir, "app-updates")
            val file = File(directory, "nummivio-$code.apk")
            var connection: HttpsURLConnection? = null
            try {
                if (!directory.exists() && !directory.mkdirs()) error("Không tạo được nơi tải bản cập nhật.")
                directory.listFiles()?.forEach { if (it.isFile) it.delete() }
                val conn = URL("https://nummivio-api.eastasia.cloudapp.azure.com/api/v1/app-updates/android/$code/apk")
                    .openConnection() as HttpsURLConnection
                connection = conn
                conn.instanceFollowRedirects = false
                conn.connectTimeout = 15000
                conn.readTimeout = 30000
                conn.setRequestProperty("Authorization", "Bearer $token")
                conn.setRequestProperty("Accept", "application/vnd.android.package-archive")
                conn.setRequestProperty("Accept-Encoding", "identity")
                if (conn.responseCode != 200 || conn.contentLengthLong != length) error("Không tải được bản cập nhật. Vui lòng thử lại.")
                val digest = MessageDigest.getInstance("SHA-256")
                var count = 0L
                conn.inputStream.use { input ->
                    file.outputStream().use { output ->
                        val buffer = ByteArray(64 * 1024)
                        while (true) {
                            val n = input.read(buffer)
                            if (n < 0) break
                            count += n
                            if (count > length) error("Kích thước bản cập nhật không đúng.")
                            digest.update(buffer, 0, n)
                            output.write(buffer, 0, n)
                        }
                    }
                }
                if (count != length || digestHex(digest.digest()) != hash) error("Bản cập nhật bị lỗi kiểm tra toàn vẹn.")
                val archive = pm.getPackageArchiveInfo(file.absolutePath, flags) ?: error("APK không hợp lệ.")
                val existing = signers(installed)
                if (archive.packageName != context.packageName || version(archive) != code || existing.isEmpty() || signers(archive) != existing)
                    error("Chữ ký hoặc phiên bản APK không khớp.")
                val uri = FileProvider.getUriForFile(context, context.packageName + ".updates", file)
                val intent = Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(intent)
                promise.resolve(null)
            } catch (e: Exception) {
                file.delete()
                // Never forward request headers, URLs or exception descriptions that may contain credentials.
                promise.reject("UPDATE_FAILED", "Không cài được bản cập nhật. Kiểm tra mạng hoặc thử lại.")
            } finally {
                connection?.disconnect()
            }
        }
    }
}
