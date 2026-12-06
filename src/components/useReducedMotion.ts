import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

function motionPreference() {
  return Platform.OS === 'web' && typeof window !== 'undefined'
    ? window.matchMedia?.('(prefers-reduced-motion: reduce)')
    : undefined;
}

export function useReducedMotion() {
  const [reduceMotion, setReduceMotion] = useState(() => motionPreference()?.matches ?? false);

  useEffect(() => {
    const preference = motionPreference();
    if (preference) {
      const update = () => setReduceMotion(preference.matches);
      preference.addEventListener('change', update);
      update();
      return () => preference.removeEventListener('change', update);
    }
    let mounted = true;
    let changed = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      changed = true;
      setReduceMotion(value);
    });
    void AccessibilityInfo.isReduceMotionEnabled?.().then(value => {
      if (mounted && !changed) setReduceMotion(value);
    });
    return () => { mounted = false; subscription?.remove(); };
  }, []);

  return reduceMotion;
}
