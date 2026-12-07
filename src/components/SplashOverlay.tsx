import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';
import { hideLaunchScreen } from '../services/launchScreen';

const BRAND = require('../../assets/splash-brand.png');
const DISSOLVE = require('../../assets/splash-dissolve.png');
const BACKGROUND = '#FFF2E5';
const MINIMUM_VISIBLE_MS = 1500;

export function SplashOverlay({ ready, reduceMotion, onFinish }: {
  ready: boolean;
  reduceMotion: boolean;
  onFinish: () => void;
}) {
  const [laidOut, setLaidOut] = useState(false);
  const [brandLoaded, setBrandLoaded] = useState(false);
  const [nativeHidden, setNativeHidden] = useState(false);
  const [minimumElapsed, setMinimumElapsed] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!laidOut || !brandLoaded) return;
    const frame = requestAnimationFrame(() => {
      try { hideLaunchScreen(); }
      finally { setNativeHidden(true); }
    });
    return () => cancelAnimationFrame(frame);
  }, [laidOut, brandLoaded]);

  useEffect(() => {
    if (!nativeHidden) return;
    const timer = setTimeout(() => setMinimumElapsed(true), MINIMUM_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [nativeHidden]);

  useEffect(() => {
    if (!ready || !minimumElapsed) return;
    if (reduceMotion) { onFinish(); return; }
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 240,
      easing: Easing.bezier(0.22, 0.61, 0.36, 1),
      useNativeDriver: Platform.OS !== 'web',
      isInteraction: false,
    });
    animation.start(({ finished }) => { if (finished) onFinish(); });
    return () => animation.stop();
  }, [minimumElapsed, onFinish, progress, ready, reduceMotion]);

  const background = progress.interpolate({ inputRange: [0, 0.18, 0.72, 1], outputRange: [1, 0.97, 0, 0] });
  const wash = progress.interpolate({ inputRange: [0, 0.36, 1], outputRange: [1, 0.92, 0] });
  const sharpBrand = progress.interpolate({ inputRange: [0, 0.12, 0.56, 1], outputRange: [1, 0.85, 0, 0] });
  const softBrand = progress.interpolate({ inputRange: [0, 0.37, 0.84, 1], outputRange: [0, 0.52, 0, 0] });

  return (
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      onLayout={() => setLaidOut(true)} style={styles.overlay}>
      <Animated.Image source={DISSOLVE} resizeMode="stretch" fadeDuration={0}
        style={[StyleSheet.absoluteFill, styles.dissolve, { opacity: wash }]} />
      <Animated.View style={[StyleSheet.absoluteFill, styles.background, { opacity: background }]} />
      <View style={styles.brand}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: sharpBrand }]}>
          <Image source={BRAND} style={styles.brandImage} fadeDuration={0} onLoadEnd={() => setBrandLoaded(true)} />
        </Animated.View>
        {!reduceMotion && <Animated.Image source={BRAND} blurRadius={6} fadeDuration={0}
          style={[styles.brandImage, { opacity: softBrand }]} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 100, alignItems: 'center', justifyContent: 'center' },
  background: { backgroundColor: BACKGROUND },
  dissolve: { width: '100%', height: '100%' },
  brand: { width: 150, height: 150 },
  brandImage: { width: '100%', height: '100%' },
});
