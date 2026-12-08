import { requireOptionalNativeModule } from 'expo';
import { impactAsync, ImpactFeedbackStyle } from 'expo-haptics';

const nativeHaptics = requireOptionalNativeModule<{
  prepare?: () => Promise<void>;
  pulse: (strength: number, duration: number) => Promise<void>;
}>('OneDayOneRecordHaptics');

export function prepareRecordHaptics() {
  void nativeHaptics?.prepare?.().catch(() => {});
}

export async function playRecordPulse(strength: number, duration: number) {
  if (nativeHaptics) {
    try {
      await nativeHaptics.pulse(strength, duration);
      return;
    } catch { /* Use the standard haptic if custom playback is unavailable. */ }
  }
  await impactAsync(strength >= 0.65 ? ImpactFeedbackStyle.Heavy : ImpactFeedbackStyle.Medium).catch(() => {});
}
