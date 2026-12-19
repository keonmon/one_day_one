import { t } from '../i18n';
import React, { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ScrollViewInstance, type ViewStyle } from 'react-native';
import type { Habit } from '../domain/challenge';
import { habitAccent } from './HabitVisuals';
import { Icon } from './Icon';
import { styles, type Palette } from './ui';
import { useReducedMotion } from './useReducedMotion';

const MIN_ROW_HEIGHT = 68;
const NATIVE = Platform.OS !== 'web';
const WEB_HANDLE: ViewStyle & { touchAction: 'none'; userSelect: 'none' } = { touchAction: 'none', userSelect: 'none' };
const SPRING = { stiffness: 340, damping: 30, mass: 0.7, overshootClamping: true, useNativeDriver: NATIVE, isInteraction: false };

type Placement = { id: number; from: number; to: number; order: number[] };
type Drag = Placement & { origin: number; point: number; offset: number; dragging: boolean };

function MovingSlot({ index, rowHeight, reduced, children, hidden }: {
  index: number; rowHeight: number; reduced: boolean; children: ReactNode; hidden?: boolean;
}) {
  const y = useRef(new Animated.Value(index * rowHeight)).current;
  const previous = useRef(index);
  useLayoutEffect(() => {
    if (reduced) { y.setValue(index * rowHeight); previous.current = index; return; }
    if (previous.current === index) return;
    previous.current = index;
    const animation = Animated.spring(y, { ...SPRING, toValue: index * rowHeight });
    animation.start();
    return () => animation.stop();
  }, [index, rowHeight, reduced, y]);

  return <Animated.View accessibilityElementsHidden={hidden} aria-hidden={hidden}
    importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
    style={[s.slot, { height: rowHeight, opacity: hidden ? 0 : 1, transform: [{ translateY: y }] }]}>
    {children}
  </Animated.View>;
}

type HabitOrderEditorProps = {
  c: Palette; isDark: boolean; habits: Habit[]; primaryId: number | null; busy: boolean;
  onMove: (id: number, step: number) => Promise<void>;
};

export function HabitOrderEditor(props: HabitOrderEditorProps) {
  const { fontScale } = useWindowDimensions();
  const rowHeight = Math.max(MIN_ROW_HEIGHT, Math.ceil(styles.bodyText.lineHeight * Math.max(fontScale, 1)) + 20);
  // Recreate drag geometry together when the device's font scale changes.
  return <HabitOrderEditorList key={rowHeight} {...props} rowHeight={rowHeight} />;
}

function HabitOrderEditorList({ c, isDark, habits, primaryId, busy, onMove, rowHeight }: HabitOrderEditorProps & { rowHeight: number }) {
  const [preview, setPreview] = useState<Placement>();
  const drag = useRef<Drag | undefined>(undefined);
  const settling = useRef(false);
  const mounted = useRef(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const viewport = useRef<React.ComponentRef<typeof View>>(null);
  const geometry = useRef({ offset: 0, top: 0, height: 0 });
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const position = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;
  const scale = useRef(lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.025] })).current;
  const responders = useRef(new Map<number, ReturnType<typeof PanResponder.create>>());
  const reduced = useReducedMotion();
  const latest = useRef({ habits, primaryId, busy, onMove, reduced });
  latest.current = { habits, primaryId, busy, onMove, reduced };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearInterval(timer.current);
      position.stopAnimation();
      lift.stopAnimation();
    };
  }, [lift, position]);

  function show(current: Drag) {
    setPreview({ id: current.id, from: current.from, to: current.to, order: current.order });
  }

  function place(current: Drag) {
    const { offset } = geometry.current;
    const distance = current.point - current.origin + offset - current.offset;
    position.setValue(current.from * rowHeight + distance - offset);

    // A small dead zone around the midpoint keeps nearby rows from oscillating.
    const difference = current.from + distance / rowHeight - current.to;
    const step = Math.sign(difference) * Math.floor(Math.abs(difference) + 0.42);
    const first = current.order[0] === latest.current.primaryId ? 1 : 0;
    const target = Math.max(first, Math.min(current.order.length - 1, current.to + step));
    if (target !== current.to) { current.to = target; show(current); }
  }

  function beginDrag(current: Drag) {
    current.dragging = true;
    lift.setValue(0);
    if (!latest.current.reduced) Animated.spring(lift, { ...SPRING, toValue: 1 }).start();
    place(current);
    show(current);

    timer.current = setInterval(() => {
      const { offset, top, height } = geometry.current;
      const cursor = current.point - top;
      if (drag.current !== current || height <= 0 || cursor < -22 || cursor > height + 22) return;
      const edge = Math.min(56, height / 4);
      const speed = cursor < edge ? -14 * Math.min(1, (edge - cursor) / edge)
        : cursor > height - edge ? 14 * Math.min(1, (cursor - height + edge) / edge) : 0;
      const next = Math.max(0, Math.min(Math.max(0, current.order.length * rowHeight - height), offset + speed));
      if (next === offset) return;
      geometry.current.offset = next;
      scroll.current?.scrollTo({ y: next, animated: false });
      place(current);
    }, 16);
  }

  async function finish(commit: boolean) {
    const current = drag.current;
    if (!current || settling.current) return;
    clearInterval(timer.current);
    if (!current.dragging) { drag.current = undefined; return; }

    settling.current = true;
    const target = commit ? current.to : current.from;
    current.to = target;
    show(current);

    const y = target * rowHeight - geometry.current.offset;
    let motion = Promise.resolve();
    if (latest.current.reduced) { position.setValue(y); lift.setValue(0); }
    else motion = new Promise<void>(resolve => {
      Animated.parallel([
        Animated.spring(position, { ...SPRING, toValue: y }),
        Animated.spring(lift, { ...SPRING, toValue: 0 }),
      ]).start(() => resolve());
    });

    try {
      await Promise.allSettled([motion, target === current.from ? undefined : latest.current.onMove(current.id, target - current.from)]);
    } finally {
      settling.current = false;
      drag.current = undefined;
      if (mounted.current) setPreview(undefined);
    }
  }

  function handleFor(id: number) {
    const cached = responders.current.get(id);
    if (cached) return cached.panHandlers;
    const responder = PanResponder.create({
      onStartShouldSetPanResponderCapture: () => !drag.current && !latest.current.busy && id !== latest.current.primaryId,
      onPanResponderGrant: event => {
        const order = latest.current.habits.map(habit => habit.id);
        const from = order.indexOf(id);
        if (from < 0) return;
        const point = event.nativeEvent.pageY;
        drag.current = { id, from, to: from, order, origin: point, point, offset: geometry.current.offset, dragging: false };
        viewport.current?.measure((_x, _y, _width, height, _pageX, top) => {
          geometry.current.height = height;
          geometry.current.top = top;
        });
      },
      onPanResponderMove: event => {
        const current = drag.current;
        if (!current || settling.current) return;
        current.point = event.nativeEvent.pageY;
        if (current.dragging) place(current);
        else if (Math.abs(current.point - current.origin) > 6) beginDrag(current);
      },
      onPanResponderRelease: () => void finish(true),
      onPanResponderTerminate: () => void finish(false),
      onPanResponderTerminationRequest: () => false,
    });
    responders.current.set(id, responder);
    return responder.panHandlers;
  }

  // Hold the visual order until both the landing animation and the save have finished.
  const projected = preview ? preview.order.slice() : habits.map(habit => habit.id);
  if (preview) { projected.splice(preview.from, 1); projected.splice(preview.to, 0, preview.id); }
  const rank = new Map(projected.map((id, index) => [id, index]));
  const floating = habits.find(habit => habit.id === preview?.id);
  const first = habits[0]?.id === primaryId ? 1 : 0;

  function row(habit: Habit, lifted = false) {
    const pinned = habit.id === primaryId;
    return <View style={[s.row, { backgroundColor: lifted ? c.soft : c.surface, borderColor: lifted ? c.muted : c.line },
      lifted && s.raised]}>
      <View style={[s.dot, { backgroundColor: habitAccent(isDark, habit.color) }]} />
      <Text numberOfLines={1} style={[styles.bodyText, s.name, { color: c.ink }]}>{habit.title}</Text>
      {pinned ? <Text style={[styles.caption, { color: c.muted }]}>{t('대표')}</Text>
        : <View pointerEvents="none" style={s.handle}><Icon name="grip" color={c.muted} /></View>}
    </View>;
  }

  return <View ref={viewport} collapsable={false} style={s.viewport}>
    <ScrollView ref={scroll} scrollEnabled={!preview} scrollEventThrottle={16} bounces={false}
      onScroll={event => {
        if (!drag.current?.dragging) geometry.current.offset = event.nativeEvent.contentOffset.y;
      }}>
      <View style={{ height: habits.length * rowHeight }}>
        {preview && <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <MovingSlot index={preview.to} rowHeight={rowHeight} reduced={reduced}>
            <View style={[s.placeholder, { borderColor: c.accent, backgroundColor: c.soft }]} />
          </MovingSlot>
        </View>}
        {habits.map((habit, index) => {
          const pinned = habit.id === primaryId;
          return <MovingSlot key={habit.id} index={rank.get(habit.id) ?? index} rowHeight={rowHeight} reduced={reduced} hidden={habit.id === preview?.id}>
            {row(habit)}
            {!pinned && <View {...handleFor(habit.id)} accessible
              accessibilityLabel={habit.title + t(' 순서 이동')} accessibilityRole="adjustable"
              accessibilityState={{ disabled: busy || Boolean(preview) }}
              accessibilityActions={[
                ...(index > first ? [{ name: 'decrement', label: t('한 칸 위로 이동') }] : []),
                ...(index < habits.length - 1 ? [{ name: 'increment', label: t('한 칸 아래로 이동') }] : []),
              ]}
              onAccessibilityAction={event => {
                if (!busy && !drag.current) void onMove(habit.id, event.nativeEvent.actionName === 'decrement' ? -1 : 1);
              }}
              style={[s.grip, Platform.OS === 'web' && WEB_HANDLE]} />}
          </MovingSlot>;
        })}
      </View>
    </ScrollView>
    {floating && <Animated.View aria-hidden pointerEvents="none" style={[s.slot, s.floating, {
      height: rowHeight, transform: [{ translateY: position }, { scale }],
    }]}>
      {row(floating, true)}
    </Animated.View>}
  </View>;
}

const s = StyleSheet.create({
  viewport: { flex: 1, minHeight: 0, overflow: 'hidden' },
  slot: { position: 'absolute', top: 0, left: 4, right: 4, paddingBottom: 8 },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, borderWidth: 1, paddingLeft: 10, paddingRight: 3 },
  raised: { elevation: 6, boxShadow: '0 5px 15px rgba(0, 0, 0, 0.22)' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  name: { flex: 1, minWidth: 0 },
  handle: { width: 42, alignItems: 'center', justifyContent: 'center' },
  grip: { position: 'absolute', top: 0, right: 0, bottom: 8, width: 48 },
  placeholder: { flex: 1, opacity: 0.7, borderWidth: 1, borderStyle: 'dashed', borderRadius: 14 },
  floating: { zIndex: 2 },
});
