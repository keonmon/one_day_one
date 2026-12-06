package expo.modules.driveexport

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Intent
import androidx.core.content.FileProvider
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class DriveExportFileProvider : FileProvider()

class DriveExportModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("OneDayOneDriveExport")

    AsyncFunction("openDrive") { name: String, text: String ->
      val context = appContext.reactContext ?: throw CodedException("앱을 다시 열어 주세요.")
      require(Regex("one-day-one-[0-9]{4}-[0-9]{2}-[0-9]{2}-[a-z0-9]+\\.json").matches(name))
      val folder = File(context.cacheDir, "drive-exports").apply { mkdirs() }
      val expiry = System.currentTimeMillis() - 86_400_000
      folder.listFiles()?.filter { it.isFile && it.lastModified() < expiry }?.forEach { it.delete() }
      val file = File(folder, name)
      try {
        file.writeText(text, Charsets.UTF_8)
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.drive-export", file)
        val intent = Intent(Intent.ACTION_SEND).apply {
          setPackage("com.google.android.apps.docs")
          type = "application/json"
          putExtra(Intent.EXTRA_STREAM, uri)
          clipData = ClipData.newRawUri(name, uri)
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
      } catch (error: ActivityNotFoundException) {
        file.delete()
        throw CodedException("Google Drive를 열 수 없어요. 앱이 설치되어 있는지 확인해 주세요.")
      } catch (error: Exception) {
        file.delete()
        throw error
      }
    }
  }
}
