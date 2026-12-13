import React, { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, ScrollView, StyleSheet, Text, View, type ScrollViewInstance, type ViewStyle } from 'react-native';
import type { Habit } from '../domain/challenge';
import { habitPalette } from './HabitVisuals';
import { Icon } from './Icon';
import { styles, type Palette } from './ui';
import { useReducedMotion } from './useReducedMotion';

const STEP = 68;
const TOUCH_STYLE: ViewStyle & { touchAction: 'none'; userSelect: 'none' } = { touchAction: 'none', userSelect: 'none' };
type Drag = { id: number; from: number; to: number; origin: number; point: number; offset: number; dragging: boolean };

export function HabitOrderEditor({ c, isDark, habits, primaryId, busy, onMove }: {
  c: Palette; isDark: boolean; habits: Habit[]; primaryId: number | null; busy: boolean;
  onMove: (id: number, step: number) => void;
}) {
  const [preview, setPreview] = useState<{ id: number; from: number; to: number }>();
  const drag = useRef<Drag | undefined>(undefined);
  const scroll = useRef<ScrollViewInstance>(null);
  const viewport = useRef<React.ComponentRef<typeof View>>(null);
  const geometry = useRef({ offset: 0, top: 0, height: 0 });
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const position = useRef(new Animated.Value(0)).current;
  const responders = useRef(new Map<number, ReturnType<typeof PanResponder.create>>());
  const latest = useRef({ habits, primaryId, busy, onMove });
  latest.current = { habits, primaryId, busy, onMove };

  const reduceMotion = useReducedMotion();
  const wiggle = useRef(new Animated.Value(0)).current;
  const tilt = useRef(wiggle.interpolate({ inputRange: [-1, 1], outputRange: ['-1deg', '1deg'] })).current;
  useEffect(() => () => clearInterval(timer.current), []);
  useEffect(() => {
    if (reduceMotion) return;
    const useNativeDriver = Platform.OS !== 'web';
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(wiggle, { toValue: 1, duration: 135, useNativeDriver, isInteraction: false }),
      Animated.timing(wiggle, { toValue: -1, duration: 160, useNativeDriver, isInteraction: false }),
    ]));
    animation.start();
    return () => { animation.stop(); wiggle.setValue(0); };
  }, [reduceMotion, wiggle]);

  function place(current: Drag) {
    const distance = current.point - current.origin + geometry.current.offset - current.offset;
    const first = latest.current.habits[0]?.id === latest.current.primaryId ? 1 : 0;
    const target = Math.max(first, Math.min(latest.current.habits.length - 1, current.from + Math.round(distance / STEP)));
    position.setValue(current.from * STEP + distance - geometry.current.offset);
    if (target !== current.to) {
      current.to = target;
      setPreview({ id: current.id, from: current.from, to: target });
    }
  }

  function finish(commit: boolean) {
    const current = drag.current;
    clearInterval(timer.current);
    drag.current = undefined;
    setPreview(undefined);
    if (commit && current?.dragging && current.to !== current.from) latest.current.onMove(current.id, current.to - current.from);
  }

  function beginDrag(current: Drag) {
    current.dragging = true;
    setPreview({ id: current.id, from: current.from, to: current.to });
    timer.current = setInterval(() => {
      const { offset, top, height } = geometry.current;
      const cursor = current.point - top;
      if (drag.current !== current || height === 0 || cursor < -22 || cursor > height + 22) return;
      const speed = cursor < 35 ? -12 : cursor > height - 35 ? 12 : 0;
      const next = Math.max(0, Math.min(Math.max(0, latest.current.habits.length * STEP - height), offset + speed));
      if (next === offset) return;
      geometry.current.offset = next;
      scroll.current?.scrollTo({ y: next, animated: false });
      place(current);
    }, 30);
    place(current);
  }

  function handleFor(index: number) {
    const existing = responders.current.get(index);
    if (existing) return existing.panHandlers;
    const responsive = PanResponder.create({
      onStartShouldSetPanResponderCapture: () => !drag.current && !latest.current.busy && latest.current.habits[index]?.id !== latest.current.primaryId,
      onPanResponderGrant: event => {
        const item = latest.current.habits[index];
        if (!item) return;
        const point = event.nativeEvent.pageY;
        const current: Drag = { id: item.id, from: index, to: index, origin: point, point, offset: geometry.current.offset, dragging: false };
        drag.current = current;
        viewport.current?.measure((_x, _y, _width, height, _pageX, pageY) => {
          geometry.current.height = height;
          geometry.current.top = pageY;
        });
      },
      onPanResponderMove: event => {
        if (!drag.current) return;
        drag.current.point = event.nativeEvent.pageY;
        if (drag.current.dragging) place(drag.current);
        else if (Math.abs(drag.current.point - drag.current.origin) > 6) beginDrag(drag.current);
      },
      onPanResponderRelease: () => finish(true),
      onPanResponderTerminate: () => finish(false),
      onPanResponderTerminationRequest: () => false,
    });
    responders.current.set(index, responsive);
    return responsive.panHandlers;
  }

  const slots: (Habit | null)[] = [...habits];
  if (preview) { slots.splice(preview.from, 1); slots.splice(preview.to, 0, null); }
  const floating = habits.find(habit => habit.id === preview?.id);
  const first = habits[0]?.id === primaryId ? 1 : 0;

  function row(habit: Habit, lifted = false) {
    const theme = habitPalette(c, isDark, habit.color);
    const pinned = habit.id === primaryId;
    return <View style={[s.row, { backgroundColor: lifted ? theme.soft : c.surface, borderColor: lifted ? theme.accent : c.line }]}>
      <View style={[s.dot, { backgroundColor: theme.accent }]} />
      <Text numberOfLines={1} style={[styles.bodyText, s.name, { color: c.ink }]}>{habit.title}</Text>
      {pinned && <Text style={[styles.caption, { color: c.muted }]}>대표</Text>}
      {!pinned && <View pointerEvents="none" style={s.handle}><Icon name="grip" color={theme.accent} /></View>}
    </View>;
  }

  return <View ref={viewport} collapsable={false} style={s.viewport}>
    <ScrollView ref={scroll} scrollEnabled={!preview} scrollEventThrottle={16} bounces={false}
      onScroll={event => { geometry.current.offset = event.nativeEvent.contentOffset.y; }}>
      {slots.map((habit, index) => <View key={index} style={s.slot}>
        {habit ? <Animated.View style={[s.rowFrame, index >= first && !preview && !reduceMotion && { transform: [{ rotate: tilt }] }]}>
          {row(habit)}
        </Animated.View> : <View style={[s.placeholder, { borderColor: c.accent, backgroundColor: c.soft }]} />}
        {index >= first && <View {...handleFor(index)} accessible={Boolean(habit)}
          accessibilityLabel={habit ? habit.title + ' 순서 이동' : undefined}
          accessibilityRole="adjustable" accessibilityState={{ disabled: busy }}
          accessibilityActions={[
            ...(index > first ? [{ name: 'decrement', label: '한 칸 위로 이동' }] : []),
            ...(index < habits.length - 1 ? [{ name: 'increment', label: '한 칸 아래로 이동' }] : []),
          ]}
          onAccessibilityAction={event => {
            if (habit && !busy && !drag.current) {
              onMove(habit.id, event.nativeEvent.actionName === 'decrement' ? -1 : 1);
            }
          }}
          style={[s.grip, Platform.OS === 'web' && TOUCH_STYLE]} />}
      </View>)}
    </ScrollView>
    {floating && preview && <Animated.View aria-hidden pointerEvents="none" style={[s.slot, s.floating, { transform: [{ translateY: position }] }]}>
      {row(floating, true)}
    </Animated.View>}
  </View>;
}

const s = StyleSheet.create({
  viewport: { flex: 1, minHeight: 0, overflow: 'hidden' },
  slot: { height: STEP, paddingBottom: 8 },
  rowFrame: { flex: 1 },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 14, borderWidth: 1, paddingLeft: 10, paddingRight: 2 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  name: { flex: 1, minWidth: 0 },
  handle: { width: 39, alignItems: 'center', justifyContent: 'center' },
  grip: { position: 'absolute', top: 0, right: 0, bottom: 8, width: 41 },
  placeholder: { flex: 1, opacity: 0.75, borderWidth: 1, borderStyle: 'dashed', borderRadius: 14 },
  floating: { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0.9, zIndex: 2 },
});
