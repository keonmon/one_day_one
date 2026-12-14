import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { playRecordPulse, prepareRecordHaptics } from '../services/recordHaptics';
import { Icon } from './Icon';

const colors = [
  '#ff4c95', '#ff7952', '#ffb43b', '#ffe36a', '#38dfae',
  '#7ce9ef', '#40bdff', '#6f88ff', '#aa72fc', '#f58ae5',
];
const emojis = ['🎉', '🥳', '🌟'];
const paperShapes = [
  'square', 'circle', 'ribbon', 'oval', 'star', 'square', 'pill', 'circle',
  'triangle', 'ribbon', 'twist', 'square', 'circle', 'oval', 'ribbon', 'pill',
] as const;
const FIRST_BURSTS = [175, 325] as const;
const REPEAT_BURSTS = [28] as const;
export const confettiBurstTimes = (repeat: boolean): readonly number[] => repeat ? REPEAT_BURSTS : FIRST_BURSTS;
const releaseSpreadMs = 30;
const launchFadeMs = 20;
const ascentSteps = 8;
const descentSteps = 12;

// The three layouts cross the screen in either order or open out toward the sides.
const patterns = [
  [{ origin: 0.11, from: 0.01, to: 0.965 }, { origin: 0.89, from: 0.035, to: 0.99 }],
  [{ origin: 0.89, from: 0.035, to: 0.99 }, { origin: 0.11, from: 0.01, to: 0.965 }],
  [{ origin: 0.27, from: 0.01, to: 0.83 }, { origin: 0.73, from: 0.17, to: 0.99 }],
];

const range = (min: number, max: number) => min + Math.random() * (max - min);

function makeRotation(initialSpread: number, minSweep: number, maxSweep: number) {
  return {
    initial: range(-initialSpread, initialSpread),
    sweep: range(minSweep, maxSweep) * (Math.random() < 0.5 ? -1 : 1),
    launchShare: range(0.16, 0.28),
  };
}

function makeBursts(durationMs: number, repeat: boolean) {
  const particlesPerBurst = repeat ? 30 : 72;
  const layout = patterns[Math.floor(Math.random() * patterns.length)];
  const firstEmoji = Math.floor(Math.random() * emojis.length);

  return confettiBurstTimes(repeat).map((burstStartMs, burst) => {
    const { origin, from, to } = layout[burst];
    return Array.from({ length: particlesPerBurst }, (_, index) => {
      // Spread pieces into lanes so even a random burst reaches the edges.
      const lane = (index * 11 + burst * 5) % particlesPerBurst;
      const shape = !repeat && index === 11 ? 'emoji' : paperShapes[(index + burst * 3) % paperShapes.length];
      const isEmoji = shape === 'emoji';
      const size = index % 5 === 0 ? range(12, 19) : range(5, 11);

      return {
        shape,
        color: colors[(index + burst * 3) % colors.length],
        emoji: emojis[(firstEmoji + burst) % emojis.length],
        origin: origin + range(-0.038, 0.038),
        target: isEmoji
          ? origin < 0.5 ? range(0.21, 0.35) : range(0.63, 0.76)
          : from + (to - from) * (lane + range(0.15, 0.85)) / particlesPerBurst,
        start: (burstStartMs + (index === 0 ? 0 : range(0, releaseSpreadMs))) / durationMs,
        end: range(0.74, 0.992),
        ascentDuration: range(305, 475) / durationMs,
        rise: isEmoji ? range(0.69, 0.87) : range(0.42, 1.13),
        spin: isEmoji ? makeRotation(12, 18, 48) : makeRotation(180, 540, 2160),
        tumble: isEmoji ? null : makeRotation(180, 300, 1590),
        tumbleAxis: (index + burst) % 2 === 0 ? 'x' : 'y',
        size: isEmoji ? range(58, 76) : shape === 'twist' ? range(16, 29) : size,
      };
    });
  });
}

type Piece = ReturnType<typeof makeBursts>[number][number];
type Area = { width: number; height: number };

const horizontalDisplacement = (time: number) => -Math.expm1(-14 * time);
const fullHorizontalDisplacement = horizontalDisplacement(1);

function trajectory(piece: Piece, area: Area) {
  const lift = area.height * piece.rise;
  const travel = (piece.target - piece.origin) * area.width;
  const lifetime = piece.end - piece.start;
  const apex = piece.ascentDuration / lifetime;
  const input = [0];
  const x = [0];
  const y = [28];

  // Sample the short ascent more densely so the initial impulse is visible.
  for (let i = 0; i <= ascentSteps + descentSteps; i++) {
    const ascent = Math.min(1, i / ascentSteps);
    const falling = Math.max(0, (i - ascentSteps) / descentSteps);
    const time = ascent * apex + falling * (1 - apex);
    input.push(piece.start + time * lifetime);
    x.push(travel * horizontalDisplacement(time) / fullHorizontalDisplacement);
    y.push(28 - lift * (1 - (1 - ascent) ** 3) + (lift + 8) * falling ** 2);
  }

  input.push(1);
  x.push(x[x.length - 1]);
  y.push(y[y.length - 1]);
  return { input, x, y };
}

function animateRotation(progress: Animated.Value, piece: Piece, rotation: ReturnType<typeof makeRotation>) {
  const { initial, sweep, launchShare } = rotation;
  const atApex = initial + sweep * launchShare;
  const atEnd = initial + sweep;

  return progress.interpolate({
    inputRange: [0, piece.start, piece.start + piece.ascentDuration, piece.end, 1],
    outputRange: [initial, initial, atApex, atEnd, atEnd].map(angle => `${angle}deg`),
  });
}

function PieceShape({ piece }: { piece: Piece }) {
  const { color, shape, size } = piece;
  const fill = { backgroundColor: color };

  switch (shape) {
    case 'emoji':
      return <Text allowFontScaling={false} style={[s.emoji, { fontSize: size, lineHeight: size + 6 }]}>{piece.emoji}</Text>;
    case 'star':
      return <Icon name="star-filled" color={color} size={size + 3} />;
    case 'twist':
      return <Icon name="confetti-twist" color={color} size={size} />;
    case 'triangle':
      return <View style={[s.triangle, {
        borderLeftWidth: size / 2, borderRightWidth: size / 2,
        borderBottomWidth: size, borderBottomColor: color,
      }]} />;
    case 'ribbon':
      return <View style={[fill, { width: size * 1.6, height: size * 0.36, borderRadius: 0.8 }]} />;
    case 'pill':
      return <View style={[fill, { width: size * 1.45, height: size * 0.53, borderRadius: size / 2 }]} />;
    case 'oval':
      return <View style={[fill, { width: size * 1.25, height: size * 0.67, borderRadius: size / 2 }]} />;
    case 'circle':
      return <View style={[fill, { width: size, height: size, borderRadius: size / 2 }]} />;
    case 'square':
      return <View style={[fill, { width: size, height: size, borderRadius: 1 }]} />;
  }
}

const GOAL_CONFETTI_DURATION_MS = 2900;

export function GoalConfetti() {
  const progress = useRef(new Animated.Value(0)).current;
  const [area, setArea] = useState<Area>();
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (!area || finished) return;
    const animation = Animated.timing(progress, {
      toValue: 1, duration: GOAL_CONFETTI_DURATION_MS, easing: Easing.linear,
      useNativeDriver: Platform.OS !== 'web', isInteraction: false,
    });
    animation.start(({ finished: completed }) => { if (completed) setFinished(true); });
    const haptics = Platform.OS !== 'web' && AppState.currentState === 'active'
      ? confettiBurstTimes(false).map(delay => setTimeout(() => {
        if (AppState.currentState === 'active') void playRecordPulse(0.72, 36);
      }, delay))
      : [];
    if (haptics.length) prepareRecordHaptics();
    return () => { animation.stop(); haptics.forEach(clearTimeout); };
  }, [area, finished, progress]);

  if (finished) return null;
  return (
    <View testID="badge-award-confetti" pointerEvents="none" aria-hidden style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}
      onLayout={({ nativeEvent: { layout: { width, height } } }) => {
        if (width > 0 && height > 0) setArea(current => current ?? { width, height });
      }}>
      {area && <RecordConfetti progress={progress} area={area} durationMs={GOAL_CONFETTI_DURATION_MS} />}
    </View>
  );
}

export function RecordConfetti({ progress, area, durationMs, repeat = false }: {
  progress: Animated.Value; area: Area; durationMs: number; repeat?: boolean;
}) {
  const [bursts] = useState(() => makeBursts(durationMs, repeat));
  const paths = useMemo(() => bursts.map(burst => burst.map(piece => trajectory(piece, area))), [area, bursts]);
  const launchFade = launchFadeMs / durationMs;

  return (
    <View testID="record-confetti" aria-hidden style={StyleSheet.absoluteFill}>
      {bursts.map((burst, wave) => (
        <View key={wave} testID={`record-confetti-burst-${wave + 1}`} style={StyleSheet.absoluteFill}>
          {burst.map((piece, index) => {
            const path = paths[wave][index];
            const tumble = piece.tumble && animateRotation(progress, piece, piece.tumble);
            return (
              <Animated.View key={index} style={[s.piece, {
                left: area.width * piece.origin - piece.size / 2,
                opacity: progress.interpolate({
                  inputRange: [0, piece.start, piece.start + launchFade, piece.end - 0.11, piece.end, 1],
                  outputRange: [0, 0, 1, 0.95, 0, 0],
                }),
                transform: [
                  { translateX: progress.interpolate({ inputRange: path.input, outputRange: path.x }) },
                  { translateY: progress.interpolate({ inputRange: path.input, outputRange: path.y }) },
                  { rotate: animateRotation(progress, piece, piece.spin) },
                  ...(tumble ? [
                    { perspective: 400 },
                    piece.tumbleAxis === 'x' ? { rotateX: tumble } : { rotateY: tumble },
                  ] : []),
                ],
              }]}>
                <PieceShape piece={piece} />
              </Animated.View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  piece: { position: 'absolute', bottom: 0 },
  emoji: { textAlign: 'center', includeFontPadding: false },
  triangle: { width: 0, height: 0, borderLeftColor: 'transparent', borderRightColor: 'transparent' },
});
