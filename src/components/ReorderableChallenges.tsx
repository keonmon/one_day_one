import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, Animated, PanResponder, Platform, ScrollView, StyleSheet, View,
  type ScrollViewInstance, type ViewStyle,
} from 'react-native';
import type { Challenge } from '../domain/challenge';
import type { Palette } from './ui';

const webTouchStyle: ViewStyle & { touchAction: 'none'; userSelect: 'none' } = { touchAction: 'none', userSelect: 'none' };
const useNativeDriver = Platform.OS !== 'web';
type Pending = {
  id: number; from: number; to: number; origin: number; offset: number; pointer: number; delta: number;
  dragging: boolean;
};

type Props = {
  c: Palette; items: Challenge[]; horizontal?: boolean; step: number; editing: boolean; busy: boolean;
  selectedId?: number | null; primaryId: number | null;
  onMove: (id: number, steps: number) => void;
  renderItem: (item: Challenge, state: { floating?: boolean; movable: boolean }) => React.ReactNode;
  listFooter?: React.ReactNode;
  divider?: { index: number; size: number; content: React.ReactNode };
};

export function canReorderChallenges(items: Challenge[], primaryId: number | null) {
  return items.filter(item => item.id !== primaryId).length > 1;
}

export function ReorderableChallenges({ c, items, horizontal = false, step, editing, busy,
  selectedId, primaryId, onMove, renderItem, listFooter, divider }: Props) {
  const [preview, setPreview] = useState<{ from: number; to: number; id: number } | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [edges, setEdges] = useState({ left: false, right: false });
  const scroll = useRef<ScrollViewInstance>(null);
  const viewport = useRef<React.ComponentRef<typeof View>>(null);
  const limits = useRef({ start: 0, span: 0, content: 0 });
  const scrollOffset = useRef(0);
  const gesture = useRef<Pending | null>(null);
  const responders = useRef(new Map<number, ReturnType<typeof PanResponder.create>>());
  const latest = useRef({ items, primaryId, editing, busy, onMove, divider, step });
  latest.current = { items, primaryId, editing, busy, onMove, divider, step };
  const edge = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const position = useRef(new Animated.Value(0)).current;
  const wiggle = useRef(new Animated.Value(0)).current;
  const tilt = useRef(wiggle.interpolate({ inputRange: [-1, 1], outputRange: ['-1.4deg', '1.4deg'] })).current;
  const tiltReverse = useRef(wiggle.interpolate({ inputRange: [-1, 1], outputRange: ['1.4deg', '-1.4deg'] })).current;

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled?.().then(value => { if (mounted) setReduceMotion(value); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      mounted = false;
      subscription?.remove();
      clearInterval(edge.current);
    };
  }, []);

  useEffect(() => {
    if (!editing || reduceMotion) return;
    const cycle = Animated.loop(Animated.sequence([
      Animated.timing(wiggle, { toValue: 1, duration: 115, useNativeDriver, isInteraction: false }),
      Animated.timing(wiggle, { toValue: -1, duration: 150, useNativeDriver, isInteraction: false }),
    ]));
    cycle.start();
    return () => { cycle.stop(); wiggle.setValue(0); };
  }, [editing, reduceMotion, wiggle]);

  useEffect(() => {
    if (!editing) cancelGesture();
  }, [editing]);

  useEffect(() => {
    revealSelected();
  }, [selectedId, editing, items, step]);

  function revealSelected() {
    if (!horizontal || editing) return;
    const index = items.findIndex(item => item.id === selectedId);
    if (index < 0) return;
    const visible = limits.current.span;
    const leading = index * step;
    if (leading < scrollOffset.current) moveScroll(leading);
    else if (visible > 0 && leading + step > scrollOffset.current + visible) moveScroll(leading + step - visible);
  }

  function moveScroll(value: number) {
    const next = Math.max(0, Math.min(Math.max(0, limits.current.content - limits.current.span), value));
    if (next === scrollOffset.current) return;
    scrollOffset.current = next;
    updateEdges();
    scroll.current?.scrollTo(horizontal ? { x: next, animated: false } : { y: next, animated: false });
  }

  function updateEdges() {
    if (!horizontal) return;
    const { span, content } = limits.current;
    const max = span > 0 ? Math.max(0, content - span) : 0;
    const currentOffset = Math.min(max, Math.max(0, scrollOffset.current));
    const left = currentOffset > 1;
    const right = max - currentOffset > 1;
    setEdges(current => current.left === left && current.right === right ? current : { left, right });
  }

  function bounds(index: number) {
    const { items, primaryId, divider } = latest.current;
    const split = divider?.index ?? items.length;
    const start = index < split ? 0 : split;
    const end = (index < split ? split : items.length) - 1;
    return { start: start + Number(items[start]?.id === primaryId), end };
  }

  function canDrag(index: number) {
    const { start, end } = bounds(index);
    return start < end && index >= start && index <= end;
  }

  function place(current: Pending) {
    const { step, divider } = latest.current;
    const sectionOffset = divider && current.from >= divider.index ? divider.size : 0;
    const inViewport = current.from * step + sectionOffset - current.offset + current.delta;
    position.setValue(inViewport);
    const distance = current.delta + scrollOffset.current - current.offset;
    const { start, end } = bounds(current.from);
    const destination = Math.max(start, Math.min(end, current.from + Math.round(distance / step)));
    if (current.to !== destination) {
      current.to = destination;
      setPreview({ from: current.from, to: destination, id: current.id });
    }
  }

  function cancelGesture() {
    clearInterval(edge.current);
    gesture.current = null;
    setPreview(null);
  }

  function beginDrag(current: Pending) {
    current.dragging = true;
    setPreview({ from: current.from, to: current.to, id: current.id });
    place(current);
    edge.current = setInterval(() => {
      if (gesture.current !== current) return;
      const point = current.pointer - limits.current.start;
      const span = limits.current.span;
      if (point < -16 || point > span + 16) return;
      if (point < 32) moveScroll(scrollOffset.current - 10);
      else if (point > span - 32) moveScroll(scrollOffset.current + 10);
      else return;
      place(current);
    }, 32);
  }

  function responder(index: number) {
    const cached = responders.current.get(index);
    if (cached) return cached.panHandlers;
    const next = PanResponder.create({
      onStartShouldSetPanResponderCapture: () => latest.current.editing && !latest.current.busy && canDrag(index),
      onPanResponderGrant: event => {
        const { items: currentItems } = latest.current;
        const point = horizontal ? event.nativeEvent.pageX : event.nativeEvent.pageY;
        const current: Pending = { id: currentItems[index].id, from: index, to: index, origin: point,
          pointer: point, delta: 0, offset: scrollOffset.current, dragging: false };
        gesture.current = current;
        viewport.current?.measure((_x, _y, width, height, pageX, pageY) => {
          limits.current.start = horizontal ? pageX : pageY;
          limits.current.span = horizontal ? width : height;
        });
      },
      onPanResponderMove: event => {
        const current = gesture.current;
        if (!current) return;
        current.pointer = horizontal ? event.nativeEvent.pageX : event.nativeEvent.pageY;
        current.delta = current.pointer - current.origin;
        if (current.dragging) place(current);
        else if (Math.abs(current.delta) > 6) beginDrag(current);
      },
      onPanResponderRelease: () => {
        const current = gesture.current;
        cancelGesture();
        if (current?.dragging && current.to !== current.from) latest.current.onMove(current.id, current.to - current.from);
      },
      onPanResponderTerminate: cancelGesture,
      onPanResponderTerminationRequest: () => false,
    });
    responders.current.set(index, next);
    return next.panHandlers;
  }

  // Reflow real slots for the preview. Only the separate floating copy is translated.
  const slots: (Challenge | null)[] = [...items];
  if (preview) {
    slots.splice(preview.from, 1);
    slots.splice(preview.to, 0, null);
  }
  const dragged = preview ? items.find(item => item.id === preview.id) : undefined;
  const size = horizontal ? { width: step, height: 53 } : { height: step, width: '100%' as const };
  const dividerView = divider && <View style={{ height: divider.size }}>{divider.content}</View>;

  return (
    <View ref={viewport} collapsable={false} style={horizontal ? s.horizontal : s.vertical}
      onLayout={event => {
        limits.current.span = horizontal ? event.nativeEvent.layout.width : event.nativeEvent.layout.height;
        updateEdges();
        revealSelected();
      }}>
      <ScrollView horizontal={horizontal} ref={scroll} style={s.list} scrollEnabled={!preview}
        showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false} removeClippedSubviews={false}
        bounces={false} scrollEventThrottle={16}
        onContentSizeChange={(width, height) => {
          limits.current.content = horizontal ? width : height;
          updateEdges();
          revealSelected();
        }}
        onScroll={event => {
          scrollOffset.current = horizontal ? event.nativeEvent.contentOffset.x : event.nativeEvent.contentOffset.y;
          updateEdges();
        }}>
        {slots.map((item, index) => {
          const movable = canDrag(index);
          return (
            <React.Fragment key={index}>
              {divider?.index === index && dividerView}
              <View style={[size, horizontal ? s.chipSlot : s.rowSlot]}>
                {item ? (
                  <Animated.View style={[s.slot, { transform: [{ rotate: editing && movable ? (index % 2 ? tilt : tiltReverse) : '0deg' }] }]}>
                    {renderItem(item, { movable })}
                  </Animated.View>
                ) : <View style={[s.placeholder, { backgroundColor: c.soft, borderColor: c.accent }]} />}
                {editing && movable && (
                  <View collapsable={false} {...responder(index)}
                    accessibilityLabel={item ? `${item.title} 순서 이동` : undefined}
                    style={[s.grip, horizontal && s.chipGrip, Platform.OS === 'web' && webTouchStyle]} />
                )}
              </View>
            </React.Fragment>
          );
        })}
        {divider?.index === slots.length && dividerView}
        {listFooter && <View style={horizontal ? s.horizontalFooter : s.verticalFooter}>{listFooter}</View>}
      </ScrollView>
      {edges.left && (
        <View pointerEvents="none" testID="challenge-overflow-left"
          style={[s.edge, { left: 0, backgroundImage: `linear-gradient(90deg, ${c.scrollShade}, transparent)` }]} />
      )}
      {edges.right && (
        <View pointerEvents="none" testID="challenge-overflow-right"
          style={[s.edge, { right: 0, backgroundImage: `linear-gradient(270deg, ${c.scrollShade}, transparent)` }]} />
      )}
      {dragged && (
        <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={[s.float, size, horizontal ? s.chipSlot : s.rowSlot, {
            transform: horizontal ? [{ translateX: position }] : [{ translateY: position }],
          }]}>
          {renderItem(dragged, { floating: true, movable: true })}
        </Animated.View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  horizontal: { flex: 1, minWidth: 0, height: 53, overflow: 'hidden' },
  vertical: { flex: 1, minHeight: 0, overflow: 'hidden' },
  list: { flex: 1, minHeight: 0, minWidth: 0 },
  chipSlot: { flexShrink: 0, paddingRight: 7, paddingVertical: 3 },
  rowSlot: { flexShrink: 0, paddingBottom: 7, paddingHorizontal: 2 },
  slot: { flex: 1 },
  grip: { position: 'absolute', top: 0, right: 2, bottom: 7, width: 44 },
  chipGrip: { top: 3, right: 7, bottom: 3, width: 34 },
  placeholder: { flex: 1, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', opacity: 0.68 },
  float: { position: 'absolute', top: 0, left: 0, zIndex: 3, opacity: 0.78 },
  edge: { position: 'absolute', top: 3, bottom: 3, width: 18, zIndex: 2 },
  horizontalFooter: { paddingRight: 4, paddingVertical: 4, alignItems: 'center', justifyContent: 'center' },
  verticalFooter: { alignItems: 'center', paddingTop: 4, paddingBottom: 12 },
});
