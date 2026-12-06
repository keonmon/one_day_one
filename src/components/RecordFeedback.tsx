import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import type { DayRecord } from '../domain/challenge';
import { Icon } from './Icon';
import { ActionPressable, styles, type Palette } from './ui';

type Outcome = DayRecord['outcome'];
type FeedbackArea = { width: number; height: number };

export type SavedRecordFeedback = {
  key: number;
  challengeId: number;
  date: string;
  outcome: Outcome;
  isToday: boolean;
  pledge?: string;
};

const useNativeDriver = Platform.OS !== 'web';
const feedbackDuration = 5000;
const prism = require('../../assets/ui-effects/record-prism.png');
const confettiColors = ['#f94c88', '#ffad2e', '#f9e148', '#46d69c', '#43bdf8', '#9464ed', '#f56abc'];
const heartColors = ['#ed769f', '#e35c91', '#f19bb2', '#b36ab5', '#ffabc0'];
const confetti = Array.from({ length: 42 }, (_, index) => {
  const side = index % 2 === 0 ? 1 : -1;
  const start = 0.015 + (index % 9) * 0.011;
  return {
    side, start,
    apex: start + 0.18 + (index * 7 % 9) * 0.009,
    end: 0.91 + (index % 7) * 0.012,
    left: `${side === 1 ? 9 + index % 12 : 91 - index % 12}%` as const,
    reach: 0.14 + (index * 17 % 38) / 100,
    rise: 0.61 + (index * 13 % 34) / 100,
    size: 4 + (index * 7) % 6,
    color: confettiColors[index % confettiColors.length],
  };
});
const hearts = Array.from({ length: 18 }, (_, index) => ({
  start: 0.035 + (index % 10) * 0.036,
  end: 0.79 + (index % 8) * 0.029,
  left: `${12 + (index * 17) % 76}%` as const,
  drift: (index * 191 % 65) - 32,
  rise: 0.58 + (index * 13 % 36) / 100,
  size: 13 + (index * 7) % 16,
  color: heartColors[index % heartColors.length],
}));

export function RecordCompletion({ c, outcome, feedbackKey, reduceMotion, onEdit }: {
  c: Palette; outcome: Outcome; feedbackKey?: number; reduceMotion: boolean; onEdit: () => void;
}) {
  const animate = feedbackKey !== undefined && !reduceMotion;
  const progress = useRef(new Animated.Value(animate ? 0 : 1)).current;
  useEffect(() => {
    progress.setValue(animate ? 0 : 1);
    if (!animate) return;
    const lightTravel = Animated.timing(progress, { toValue: 1, duration: feedbackDuration, easing: Easing.linear, useNativeDriver });
    lightTravel.start();
    return () => lightTravel.stop();
  }, [animate, feedbackKey, progress]);

  const success = outcome === 'success';
  return (
    <View style={[s.completion, { backgroundColor: c.surface, borderColor: c.line }]}>
      {animate && <Animated.View testID="record-completion-glow" pointerEvents="none" aria-hidden style={[StyleSheet.absoluteFill, {
        opacity: progress.interpolate({ inputRange: [0, 0.12, 0.48, 0.8, 1], outputRange: [0, 0.36, 0.32, 0.22, 0] }),
      }]}>
        <Animated.Image source={prism} resizeMode="stretch" style={[s.lightImage, {
          transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-22, 22] }) }, { scale: 1.32 }],
        }]} />
      </Animated.View>}
      <View style={s.completionContent}>
        <Animated.View style={[s.completionStatus, {
          opacity: progress.interpolate({ inputRange: [0, 0.12, 1], outputRange: [0.68, 1, 1] }),
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 0.15, 1], outputRange: [4, 0, 0] }) }],
        }]}>
          <Icon name={success ? 'check' : 'heart'} size={14} color={success ? c.success : c.danger} />
          <Text style={[styles.caption, s.completionLabel, { color: c.ink }]}>오늘 기록 완료</Text>
        </Animated.View>
        <ActionPressable accessibilityRole="button" accessibilityLabel="오늘 기록 수정"
          onPress={onEdit} style={[s.edit, { borderColor: c.line }]}>
          <Icon name="edit" size={15} color={c.accent} />
          <Text style={[s.editLabel, { color: c.accent }]}>수정</Text>
        </ActionPressable>
      </View>
    </View>
  );
}

function Confetti({ progress, area }: { progress: Animated.Value; area: FeedbackArea }) {
  return (
    <View testID="record-confetti" aria-hidden style={StyleSheet.absoluteFill}>
      {confetti.map((piece, index) => {
        const { start, apex, end } = piece;
        const altitude = area.height * piece.rise;
        const outward = piece.side * area.width * piece.reach;
        const fastAscent = start + (apex - start) * 0.47;
        const firstDrift = apex + (end - apex) * 0.39;
        const lastDrift = apex + (end - apex) * 0.78;
        return (
          <Animated.View key={index} style={[s.particle, {
            left: piece.left, backgroundColor: piece.color, width: piece.size, height: index % 3 ? piece.size * 1.65 : piece.size,
            borderRadius: index % 3 ? 1 : piece.size / 2,
            opacity: progress.interpolate({ inputRange: [0, start, start + 0.035, end - 0.1, end, 1],
              outputRange: [0, 0, 1, 0.93, 0, 0] }),
            transform: [
              { translateY: progress.interpolate({
                inputRange: [0, start, fastAscent, apex, firstDrift, lastDrift, end, 1],
                outputRange: [24, 24, -altitude * 0.77, -altitude, -altitude * 0.87, -altitude * 0.46, 32, 32],
              }) },
              { translateX: progress.interpolate({
                inputRange: [0, start, apex, firstDrift, lastDrift, end, 1],
                outputRange: [0, 0, outward, outward + piece.side * 13, outward - piece.side * 9, outward + piece.side * 22, outward + piece.side * 22],
              }) },
              { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', index % 2 ? '500deg' : '-500deg'] }) },
            ],
          }]} />
        );
      })}
    </View>
  );
}

function FloatingHearts({ progress, area }: { progress: Animated.Value; area: FeedbackArea }) {
  return (
    <View testID="record-encouragement" aria-hidden style={StyleSheet.absoluteFill}>
      {hearts.map((heart, index) => {
        const { start, end } = heart;
        const middle = start + (end - start) * 0.55;
        return (
          <Animated.View key={index} style={[s.particle, { left: heart.left,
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
          </Animated.View>
        );
      })}
    </View>
  );
}

export function RecordFeedback({ feedback, reduceMotion, onFinish }: {
  feedback: SavedRecordFeedback; reduceMotion: boolean; onFinish: (key: number) => void;
}) {
  const progress = useRef(new Animated.Value(reduceMotion ? 0.5 : 0)).current;
  const [area, setArea] = useState<FeedbackArea | null>(null);
  const success = feedback.outcome === 'success';

  useEffect(() => {
    progress.setValue(reduceMotion ? 0.5 : 0);
    const show = reduceMotion ? undefined : Animated.timing(progress, {
      toValue: 1, duration: feedbackDuration, easing: Easing.linear, useNativeDriver,
    });
    show?.start();
    const timer = setTimeout(() => onFinish(feedback.key), feedbackDuration);
    return () => { clearTimeout(timer); show?.stop(); };
  }, [feedback.key, onFinish, progress, reduceMotion]);

  const headline = success
    ? feedback.isToday ? '오늘의 한 걸음을 남겼어요' : '해낸 하루를 기록했어요'
    : '어려웠던 하루도 남겼어요';
  const message = feedback.pledge ?? (success ? '해낸 오늘을 기억해요.' : '오늘을 남긴 것도 한 걸음이에요.');

  return (
    <View pointerEvents="none" style={s.feedbackLayer} onLayout={event => {
      const { width, height } = event.nativeEvent.layout;
      setArea(current => current?.width === width && current.height === height ? current : { width, height });
    }}>
      {!reduceMotion && area && (success ? <Confetti progress={progress} area={area} /> : <FloatingHearts progress={progress} area={area} />)}
      <View style={s.bannerPosition}>
        <Animated.View testID="record-feedback-message" style={[s.feedbackCard, success ? s.successCard : s.encouragementCard, {
          opacity: progress.interpolate({ inputRange: [0, 0.06, 0.9, 1], outputRange: [0, 1, 1, 0] }),
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 0.08, 0.9, 1], outputRange: [10, 0, 0, -8] }) }],
        }]}>
          <View style={s.feedbackBadge}>
            <Icon name={success ? 'check' : 'heart'} color="#fff8ff" size={23} />
          </View>
          <View style={s.feedbackCopy}>
            <Text accessibilityLiveRegion="polite" style={s.feedbackTitle}>{headline}</Text>
            <Text numberOfLines={2} style={s.feedbackBody}>{message}</Text>
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  completion: { maxWidth: '66%', padding: 1, borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  completionContent: { flexDirection: 'row', alignItems: 'center' },
  completionStatus: { flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', paddingLeft: 8, paddingRight: 6, gap: 4 },
  completionLabel: { flexShrink: 1, fontWeight: '800' },
  edit: { width: 48, minHeight: 48, borderLeftWidth: 1, borderRadius: 13, alignItems: 'center', justifyContent: 'center', gap: 1 },
  editLabel: { fontSize: 10, lineHeight: 13, fontWeight: '700' },
  lightImage: { width: '100%', height: '100%' },
  feedbackLayer: { ...StyleSheet.absoluteFill, zIndex: 5, overflow: 'hidden' },
  particle: { position: 'absolute', bottom: 0 },
  bannerPosition: { position: 'absolute', top: '43%', left: 16, right: 16, alignItems: 'center' },
  feedbackCard: { width: '100%', maxWidth: 360, flexDirection: 'row', alignItems: 'center', gap: 11, padding: 12,
    borderRadius: 18, borderWidth: 1, borderColor: '#ffffff45', boxShadow: '0 9px 25px rgba(48, 21, 47, 0.38)', elevation: 5 },
  successCard: { backgroundColor: '#563167', backgroundImage: 'linear-gradient(135deg, #6f4084, #472852)' },
  encouragementCard: { backgroundColor: '#754557', backgroundImage: 'linear-gradient(135deg, #934f67, #643649)' },
  feedbackBadge: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#ffffff35', alignItems: 'center', justifyContent: 'center' },
  feedbackCopy: { flex: 1, minWidth: 0, gap: 3 },
  feedbackTitle: { color: '#fffaff', fontSize: 16, fontWeight: '800' },
  feedbackBody: { color: '#fff1f7', fontSize: 12, lineHeight: 17 },
});
