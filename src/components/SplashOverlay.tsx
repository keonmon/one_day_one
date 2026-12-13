import { useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { BlurView } from 'expo-blur';
import { Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';
import { hideLaunchScreen } from '../services/launchScreen';

const LIGHT_ART = require('../../assets/splash-screen-light.jpg');
const DARK_ART = require('../../assets/splash-screen-dark.jpg');
const LIGHT_BACKGROUND = '#F6D3CD';
const DARK_BACKGROUND = '#37202F';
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
  const [laidOut, setLaidOut] = useState(false);
  const [loadedArtwork, setLoadedArtwork] = useState<number>();
  const artwork = dark ? DARK_ART : LIGHT_ART;
  const [nativeHidden, setNativeHidden] = useState(false);
  const [minimumElapsed, setMinimumElapsed] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!laidOut || loadedArtwork !== artwork || nativeHidden) return;
    const frame = requestAnimationFrame(() => {
      try { hideLaunchScreen(); }
      finally { setNativeHidden(true); }
    });
    return () => cancelAnimationFrame(frame);
  }, [artwork, laidOut, loadedArtwork, nativeHidden]);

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

  const mainBlur = progress.interpolate({ inputRange: [0, 0.36, 1], outputRange: [1, 1, 0] });
  const opacity = progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const tint = dark ? 'dark' : 'light';
  const backgroundColor = dark ? DARK_BACKGROUND : LIGHT_BACKGROUND;

  return (
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      onLayout={() => setLaidOut(true)} style={styles.overlay}>
      {ready && !reduceMotion && (Platform.OS === 'web'
        ? <AnimatedBlurView tint={tint} intensity={50} style={[StyleSheet.absoluteFill, { opacity: mainBlur }]} />
        : <Animated.View style={[StyleSheet.absoluteFill, { opacity: mainBlur }]}>
          <BlurView blurTarget={blurTarget} blurMethod="dimezisBlurView" tint={tint}
            intensity={50} style={StyleSheet.absoluteFill} />
        </Animated.View>)}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor, opacity }]}>
        <Image key={artwork} source={artwork} resizeMode="cover" fadeDuration={0}
          style={styles.fill} onLoadEnd={() => setLoadedArtwork(artwork)} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 100, overflow: 'hidden' },
  fill: { width: '100%', height: '100%' },
});
