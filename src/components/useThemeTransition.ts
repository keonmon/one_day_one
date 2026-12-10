import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Appearance, Easing, useColorScheme } from 'react-native';
import { setThemePreference } from '../data/database';
import { dark, light, type Palette } from './ui';

function colorChannels(color: string) {
  if (color.startsWith('#')) {
    const hex = color.slice(1);
    return [0, 2, 4].map(offset => parseInt(hex.slice(offset, offset + 2), 16))
      .concat(hex.length === 8 ? parseInt(hex.slice(6), 16) / 255 : 1);
  }
  return color.slice(5, -1).split(',').map(Number);
}

const paletteStops = (Object.keys(light) as (keyof Palette)[]).map(key => ({
  key, from: colorChannels(light[key]), to: colorChannels(dark[key]),
}));

function blendPalette(progress: number): Palette {
  if (progress <= 0) return light;
  if (progress >= 1) return dark;
  return Object.fromEntries(paletteStops.map(({ key, from, to }) => {
    const [red, green, blue, alpha] = from.map((channel, i) => channel + (to[i] - channel) * progress);
    return [key, `rgba(${Math.round(red)}, ${Math.round(green)}, ${Math.round(blue)}, ${alpha.toFixed(3)})`];
  })) as Palette;
}

export function useThemeTransition(reduceMotion: boolean) {
  const systemDark = useColorScheme() === 'dark';
  const [preference, setPreference] = useState<boolean>();
  const isDark = preference ?? systemDark;
  const [progress, setProgress] = useState(() => Number(systemDark));
  const transition = useRef(new Animated.Value(Number(systemDark))).current;
  const selection = useRef<boolean | undefined>(undefined);
  const pendingSave = useRef(Promise.resolve());

  const restoreTheme = useCallback((savedPreference?: boolean) => {
    selection.current = savedPreference;
    const initial = Number(savedPreference ?? (Appearance.getColorScheme() === 'dark'));
    transition.setValue(initial);
    setProgress(initial);
    setPreference(savedPreference);
  }, [transition]);

  function selectTheme(next: boolean | undefined, onSaveError: () => void) {
    selection.current = next;
    setPreference(next);
    pendingSave.current = pendingSave.current.then(() => setThemePreference(next)).catch(() => {
      if (selection.current === next) onSaveError();
    });
  }

  useEffect(() => {
    const listener = transition.addListener(({ value }) => setProgress(value));
    return () => transition.removeListener(listener);
  }, [transition]);

  useEffect(() => {
    const target = Number(isDark);
    if (reduceMotion) { transition.setValue(target); return; }
    const animation = Animated.timing(transition, {
      toValue: target, duration: 420, easing: Easing.inOut(Easing.cubic), useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [isDark, reduceMotion, transition]);

  const targetPalette = isDark ? dark : light;
  return {
    isDark, targetPalette, palette: reduceMotion ? targetPalette : blendPalette(progress),
    preference, restoreTheme, selectTheme,
    toggleTheme: (onSaveError: () => void) => selectTheme(!(selection.current ?? systemDark), onSaveError),
  };
}
