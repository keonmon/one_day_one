import { useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { BlurView } from 'expo-blur';
import { Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';
import { hideLaunchScreen } from '../services/launchScreen';

const LIGHT_BRAND = require('../../assets/splash-brand.png');
const DARK_BRAND = require('../../assets/icon-dark.png');
const DISSOLVE = require('../../assets/splash-dissolve.png');
const FEATHERED_COVER = require('../../assets/splash-cover.png');
const LIGHT_BACKGROUND = '#FFF2E5';
const DARK_BACKGROUND = '#603860';
const MINIMUM_VISIBLE_MS = 1500;
const EXIT_DURATION_MS = 360;
const AnimatedBlurView = Animated.createAnimatedComponent(BlurView);

export function SplashOverlay({ ready, reduceMotion, blurTarget, dark, onFinish }: {
  ready: boolean;
  reduceMotion: boolean;
  blurTarget: RefObject<ComponentRef<typeof View> | null>;
  dark: boolean;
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

  // The stationary cover hides the tapered edge until the exit begins.
  const initialCover = progress.interpolate({ inputRange: [0, 0.18, 1], outputRange: [1, 0, 0] });
  const background = progress.interpolate({ inputRange: [0, 0.12, 0.47, 1], outputRange: [1, 1, 0, 0] });
  const wash = progress.interpolate({ inputRange: [0, 0.63, 1], outputRange: [1, 1, 0] });
  const mainBlur = progress.interpolate({ inputRange: [0, 0.36, 0.96, 1], outputRange: [1, 1, 0, 0] });
  const sharpBrand = progress.interpolate({ inputRange: [0, 0.06, 0.38, 1], outputRange: [1, 1, 0, 0] });
  const softBrand = progress.interpolate({ inputRange: [0, 0.05, 0.38, 0.65, 1], outputRange: [0, 0, 1, 0.84, 0] });
  const translateX = progress.interpolate({
    inputRange: [0, 0.4, 0.7, 1], outputRange: [0, -width * 0.19, -width * 0.46, -width],
  });
  const tint = dark ? 'dark' : 'light';
  const brand = dark ? DARK_BRAND : LIGHT_BRAND;
  const coverColor = dark ? DARK_BACKGROUND : LIGHT_BACKGROUND;

  return (
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      onLayout={event => setWidth(event.nativeEvent.layout.width)} style={styles.overlay}>
      {ready && !reduceMotion && (Platform.OS === 'web'
        ? <AnimatedBlurView tint={tint} intensity={50} style={[StyleSheet.absoluteFill, { opacity: mainBlur }]} />
        : <Animated.View style={[StyleSheet.absoluteFill, { opacity: mainBlur }]}>
          <BlurView blurTarget={blurTarget} blurMethod="dimezisBlurView" tint={tint}
            intensity={50} style={StyleSheet.absoluteFill} />
        </Animated.View>)}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: coverColor, opacity: initialCover }]} />
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, { transform: [{ translateX }] }]}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: wash }]}>
          <Image source={DISSOLVE} resizeMode="stretch" fadeDuration={0}
            style={[styles.fill, dark && styles.darkDissolve]} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: background }]}>
          <Image source={FEATHERED_COVER} resizeMode="stretch" fadeDuration={0}
            style={[styles.fill, dark && styles.darkCover]} />
        </Animated.View>
        <View style={styles.brand}>
          {!reduceMotion && <Animated.View style={[StyleSheet.absoluteFill, { opacity: softBrand }]}>
            <Image source={brand} blurRadius={14} resizeMethod="resize" fadeDuration={0} style={styles.fill} />
          </Animated.View>}
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: sharpBrand }]}>
            <Image source={brand} style={styles.fill} fadeDuration={0} onLoadEnd={() => setBrandLoaded(true)} />
          </Animated.View>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 100, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  darkCover: { tintColor: DARK_BACKGROUND },
  darkDissolve: { tintColor: '#523150' },
  brand: { width: 150, height: 150 },
  fill: { width: '100%', height: '100%' },
});
