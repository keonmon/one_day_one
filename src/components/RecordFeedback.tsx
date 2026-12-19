import { t, getLocale } from '../i18n';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { playRecordPulse, prepareRecordHaptics } from '../services/recordHaptics';
import { Icon } from './Icon';
import { confettiBurstTimes, RecordConfetti } from './RecordConfetti';
import type { Palette } from './ui';

export type SavedRecordFeedback = { key: number; habitId: number; date: string; count: number; kind: 'recorded' | 'cancelled' };
type FeedbackArea = { width: number; height: number };

const heartColors = ['#ed769f', '#e35c91', '#f19bb2', '#b36ab5', '#ffabc0'];
const hearts = Array.from({ length: 18 }, (_, index) => ({
  start: 0.035 + (index % 10) * 0.036,
  end: 0.79 + (index % 8) * 0.029,
  left: `${12 + (index * 17) % 76}%` as const,
  drift: (index * 191 % 65) - 32,
  rise: 0.58 + (index * 13 % 36) / 100,
  size: 13 + (index * 7) % 16,
  color: heartColors[index % heartColors.length],
}));
const focusFade = 'linear-gradient(180deg, transparent, #000 25%, #000 75%, transparent)';
const webFocus: ViewStyle & { backdropFilter: string; WebkitBackdropFilter: string; maskImage: string; WebkitMaskImage: string } = {
  backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)', maskImage: focusFade, WebkitMaskImage: focusFade,
};

function FloatingHearts({ progress, area }: { progress: Animated.Value; area: FeedbackArea }) {
  return <View testID="record-encouragement" aria-hidden style={StyleSheet.absoluteFill}>
    {hearts.map((heart, index) => {
      const { start, end } = heart;
      const middle = start + (end - start) * 0.55;
      return <Animated.View key={index} style={[s.particle, { left: heart.left,
        opacity: progress.interpolate({ inputRange: [0, start, start + 0.09, end - 0.15, end, 1],
          outputRange: [0, 0, 0.88, 0.77, 0, 0] }),
        transform: [
          { translateY: progress.interpolate({ inputRange: [0, start, middle, end, 1],
            outputRange: [12, 12, -area.height * heart.rise * 0.52, -area.height * heart.rise, -area.height * heart.rise] }) },
          { translateX: progress.interpolate({ inputRange: [0, start, middle, end, 1],
            outputRange: [0, 0, heart.drift, -heart.drift * 0.6, -heart.drift * 0.6] }) },
          { rotate: progress.interpolate({ inputRange: [0, middle, 1], outputRange: ['-12deg', '10deg', '-8deg'] }) },
          { scale: progress.interpolate({ inputRange: [0, start, middle, end, 1], outputRange: [0.65, 0.65, 1.08, 1.15, 1.15] }) },
        ],
      }]}>
        <Icon name="heart" color={heart.color} size={heart.size} />
      </Animated.View>;
    })}
  </View>;
}

export function RecordFeedback({ c, feedback, reduceMotion, onFinish }: {
  c: Palette; feedback: SavedRecordFeedback; reduceMotion: boolean; onFinish: (key: number) => void;
}) {
  const progress = useRef(new Animated.Value(reduceMotion ? 0.5 : 0)).current;
  const [area, setArea] = useState<FeedbackArea>();
  const hasArea = Boolean(area?.width && area.height);
  const cancelled = feedback.kind === 'cancelled';
  const backgroundColor = cancelled ? c.dangerSoft : c.accent;
  const color = cancelled ? c.danger : c.onAccent;
  const repeat = !cancelled && feedback.count > 1;
  const duration = cancelled ? 3100 : repeat ? 1750 : 2700;

  useEffect(() => {
    progress.setValue(reduceMotion ? 0.5 : 0);
    const animation = !reduceMotion && hasArea ? Animated.timing(progress, {
      toValue: 1, duration, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web',
    }) : undefined;
    animation?.start();
    const burstTimes = animation && !cancelled && Platform.OS !== 'web' ? confettiBurstTimes(repeat) : [];
    if (burstTimes.length && AppState.currentState === 'active') prepareRecordHaptics();
    const haptics = burstTimes.map(at => setTimeout(() => {
      if (AppState.currentState === 'active') void playRecordPulse(repeat ? 0.55 : 0.72, repeat ? 24 : 36);
    }, at));
    const hide = setTimeout(() => onFinish(feedback.key), duration);
    return () => { clearTimeout(hide); haptics.forEach(clearTimeout); animation?.stop(); };
  }, [cancelled, duration, feedback.key, hasArea, onFinish, progress, reduceMotion, repeat]);

  const opacity = progress.interpolate({ inputRange: [0, 0.06, 0.9, 1], outputRange: [0, 1, 1, 0] });
  return <View pointerEvents="none" style={s.layer} onLayout={event => {
    const { width, height } = event.nativeEvent.layout;
    setArea(current => current?.width === width && current.height === height ? current : { width, height });
  }}>
    {!repeat && !reduceMotion && <Animated.View aria-hidden style={[s.backdrop, Platform.OS === 'web' && webFocus, { opacity }]} />}
    {!reduceMotion && hasArea && area && (cancelled
      ? <FloatingHearts progress={progress} area={area} />
      : <RecordConfetti progress={progress} area={area} durationMs={duration} repeat={repeat} />)}
    <View style={s.position}>
      <Animated.View style={[s.card, { opacity, backgroundColor }]}>
        <Icon name={cancelled ? 'heart' : 'check'} color={color} size={22} />
        <Text accessibilityLiveRegion="polite" style={[s.title, { color }]}>
          {cancelled ? t('실천 1회를 취소했어요.')
            : repeat ? t('오늘 {0}번째 실천도 기록했어요.', feedback.count.toLocaleString(getLocale())) : t('오늘의 첫 실천을 기록했어요.')}
        </Text>
      </Animated.View>
    </View>
  </View>;
}

const s = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, zIndex: 5, overflow: 'hidden' },
  backdrop: { position: 'absolute', top: '28%', bottom: '22%', left: 0, right: 0,
    backgroundImage: 'linear-gradient(180deg, transparent, #17181B5E 29%, #17181B5E 71%, transparent)' },
  particle: { position: 'absolute', bottom: 0 },
  position: { position: 'absolute', top: '43%', left: 16, right: 16, alignItems: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 12, borderRadius: 18,
    borderWidth: 1, borderColor: '#FFFFFF70', elevation: 6 },
  title: { flexShrink: 1, fontSize: 15, fontWeight: '800' },
});
