import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';
import { hideLaunchScreen } from '../services/launchScreen';

const BRAND = require('../../assets/splash-brand.png');
const DISSOLVE = require('../../assets/splash-dissolve.png');
const BACKGROUND = '#FFF2E5';
const MINIMUM_VISIBLE_MS = 1500;
const EXIT_DURATION_MS = 360;

export function SplashOverlay({ ready, reduceMotion, onFinish }: {
  ready: boolean;
  reduceMotion: boolean;
  onFinish: () => void;
}) {
  const [width, setWidth] = useState(0);
  const [brandLoaded, setBrandLoaded] = useState(false);
  const [nativeHidden, setNativeHidden] = useState(false);
  const [minimumElapsed, setMinimumElapsed] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!width || !brandLoaded || nativeHidden) return;
    const frame = requestAnimationFrame(() => {
      try { hideLaunchScreen(); }
      finally { setNativeHidden(true); }
    });
    return () => cancelAnimationFrame(frame);
  }, [width, brandLoaded, nativeHidden]);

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
      duration: EXIT_DURATION_MS,
      easing: Easing.bezier(0.3, 0.2, 0.7, 0.8),
      useNativeDriver: Platform.OS !== 'web',
      isInteraction: false,
    });
    animation.start(({ finished }) => { if (finished) onFinish(); });
    return () => animation.stop();
  }, [minimumElapsed, onFinish, progress, ready, reduceMotion]);

  // Let the uneven wash remain visible after the solid cover has lifted.
  const background = progress.interpolate({ inputRange: [0, 0.08, 0.44, 1], outputRange: [1, 1, 0, 0] });
  const wash = progress.interpolate({ inputRange: [0, 0.63, 1], outputRange: [1, 1, 0] });
  const sharpBrand = progress.interpolate({ inputRange: [0, 0.06, 0.38, 1], outputRange: [1, 1, 0, 0] });
  const softBrand = progress.interpolate({ inputRange: [0, 0.05, 0.38, 0.65, 1], outputRange: [0, 0, 1, 0.84, 0] });
  const translateX = progress.interpolate({
    inputRange: [0, 0.4, 0.7, 1], outputRange: [0, -width * 0.19, -width * 0.46, -width],
  });

  return (
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      onLayout={event => setWidth(event.nativeEvent.layout.width)} style={styles.overlay}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, { transform: [{ translateX }] }]}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: wash }]}>
          <Image source={DISSOLVE} resizeMode="stretch" fadeDuration={0} style={styles.fill} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, styles.background, { opacity: background }]} />
        <View style={styles.brand}>
          {!reduceMotion && <Animated.View style={[StyleSheet.absoluteFill, { opacity: softBrand }]}>
            <Image source={BRAND} blurRadius={14} resizeMethod="resize" fadeDuration={0} style={styles.fill} />
          </Animated.View>}
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: sharpBrand }]}>
            <Image source={BRAND} style={styles.fill} fadeDuration={0} onLoadEnd={() => setBrandLoaded(true)} />
          </Animated.View>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 100, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  background: { backgroundColor: BACKGROUND },
  brand: { width: 150, height: 150 },
  fill: { width: '100%', height: '100%' },
});
