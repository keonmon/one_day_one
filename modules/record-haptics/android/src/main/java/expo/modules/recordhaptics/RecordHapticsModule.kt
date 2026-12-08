package expo.modules.recordhaptics

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.math.roundToInt

class RecordHapticsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("OneDayOneRecordHaptics")

    AsyncFunction("pulse") { strength: Double, durationMs: Int ->
      val context = appContext.reactContext ?: return@AsyncFunction
      val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        context.getSystemService(VibratorManager::class.java)?.defaultVibrator
      } else {
        @Suppress("DEPRECATION")
        context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
      } ?: return@AsyncFunction
      if (!vibrator.hasVibrator()) return@AsyncFunction

      val duration = durationMs.coerceIn(1, 60).toLong()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val amplitude = if (vibrator.hasAmplitudeControl()) {
          (strength.coerceIn(0.0, 1.0) * 255).roundToInt().coerceAtLeast(1)
        } else VibrationEffect.DEFAULT_AMPLITUDE
        vibrator.vibrate(VibrationEffect.createOneShot(duration, amplitude))
      } else {
        @Suppress("DEPRECATION")
        vibrator.vibrate(duration)
      }
    }
  }
}
