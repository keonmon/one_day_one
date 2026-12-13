import React, { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { playRecordPulse, prepareRecordHaptics } from '../services/recordHaptics';
import { Icon } from './Icon';
import { confettiBurstTimes, RecordConfetti } from './RecordConfetti';

export type SavedRecordFeedback = { key: number; habitId: number; date: string; count: number };
const focusFade = 'linear-gradient(180deg, transparent, #000 25%, #000 75%, transparent)';
const webFocus: ViewStyle & { backdropFilter: string; WebkitBackdropFilter: string; maskImage: string; WebkitMaskImage: string } = {
  backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)', maskImage: focusFade, WebkitMaskImage: focusFade,
};

export function RecordFeedback({ feedback, reduceMotion, onFinish }: {
  feedback: SavedRecordFeedback; reduceMotion: boolean; onFinish: (key: number) => void;
}) {
  const progress = useRef(new Animated.Value(reduceMotion ? 0.5 : 0)).current;
  const [area, setArea] = useState<{ width: number; height: number }>();
  const hasArea = Boolean(area?.width && area.height);
  const repeat = feedback.count > 1;
  const duration = repeat ? 1750 : 2700;

  useEffect(() => {
    progress.setValue(reduceMotion ? 0.5 : 0);
    const animation = !reduceMotion && hasArea ? Animated.timing(progress, {
      toValue: 1, duration, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web',
    }) : undefined;
    animation?.start();
    const burstTimes = animation && Platform.OS !== 'web' ? confettiBurstTimes(repeat) : [];
    if (burstTimes.length && AppState.currentState === 'active') prepareRecordHaptics();
    const haptics = burstTimes.map(at => setTimeout(() => {
      if (AppState.currentState === 'active') void playRecordPulse(repeat ? 0.55 : 0.72, repeat ? 24 : 36);
    }, at));
    const hide = setTimeout(() => onFinish(feedback.key), duration);
    return () => { clearTimeout(hide); haptics.forEach(clearTimeout); animation?.stop(); };
  }, [duration, feedback.key, hasArea, onFinish, progress, reduceMotion, repeat]);

  const opacity = progress.interpolate({ inputRange: [0, 0.06, 0.9, 1], outputRange: [0, 1, 1, 0] });
  return <View pointerEvents="none" style={s.layer} onLayout={event => {
    const { width, height } = event.nativeEvent.layout;
    setArea(current => current?.width === width && current.height === height ? current : { width, height });
  }}>
    {!repeat && !reduceMotion && <Animated.View aria-hidden style={[s.backdrop, Platform.OS === 'web' && webFocus, { opacity }]} />}
    {!reduceMotion && hasArea && area && <RecordConfetti progress={progress} area={area} durationMs={duration} repeat={repeat} />}
    <View style={s.position}>
      <Animated.View style={[s.card, { opacity }]}>
        <Icon name="check" color="#fff8ff" size={22} />
        <Text accessibilityLiveRegion="polite" style={s.title}>
          {repeat ? `오늘 ${feedback.count.toLocaleString('ko-KR')}번째 실천도 기록했어요.` : '오늘의 첫 실천을 기록했어요.'}
        </Text>
      </Animated.View>
    </View>
  </View>;
}

const s = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, zIndex: 5, overflow: 'hidden' },
  backdrop: { position: 'absolute', top: '28%', bottom: '22%', left: 0, right: 0,
    backgroundImage: 'linear-gradient(180deg, transparent, #2a17285e 29%, #2a17285e 71%, transparent)' },
  position: { position: 'absolute', top: '43%', left: 16, right: 16, alignItems: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 12, borderRadius: 18,
    borderWidth: 1, borderColor: '#ffffff70', backgroundColor: '#563167', elevation: 6 },
  title: { flexShrink: 1, color: '#fffaff', fontSize: 15, fontWeight: '800' },
});
