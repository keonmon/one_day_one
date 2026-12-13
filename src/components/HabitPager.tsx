import React, { useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useWebInert } from '../hooks/useWebInert';

function HabitPage({ width, height, current, children }: {
  width: number; height: number; current: boolean; children: ReactElement;
}) {
  const inert = useWebInert(!current);
  return <View ref={inert} style={[s.page, { width, height }]} aria-hidden={!current}
    accessibilityElementsHidden={!current} importantForAccessibility={current ? 'auto' : 'no-hide-descendants'}>
    {children}
  </View>;
}

export function HabitPager({ width, initialIndex, onPage, children }: {
  width: number; initialIndex: number; onPage: (index: number) => void; children: ReactElement[];
}) {
  const start = Math.max(0, initialIndex);
  const scroll = useRef<ScrollViewInstance>(null);
  const offset = useRef({ x: start * width, y: 0 }).current;
  const current = useRef(start);
  const contentReady = useRef(false);
  const [height, setHeight] = useState(0);
  const [active, setActive] = useState(start);
  useLayoutEffect(() => {
    if (contentReady.current) scroll.current?.scrollTo({ x: current.current * width, animated: false });
  }, [width]);

  return <View style={s.viewport} onLayout={event => setHeight(event.nativeEvent.layout.height)}>
    {height > 0 && <ScrollView ref={scroll} style={s.viewport} horizontal pagingEnabled nestedScrollEnabled directionalLockEnabled
      showsHorizontalScrollIndicator={false} decelerationRate="fast" bounces={false} scrollEventThrottle={16}
      removeClippedSubviews={false} contentOffset={offset} contentContainerStyle={{ height }}
      onContentSizeChange={contentWidth => {
        if (!contentWidth || contentReady.current) return;
        contentReady.current = true;
        scroll.current?.scrollTo({ x: current.current * width, animated: false });
      }}
      onScroll={event => {
        if (!contentReady.current) return;
        const index = Math.max(0, Math.min(children.length - 1, Math.round(event.nativeEvent.contentOffset.x / width)));
        if (index === current.current) return;
        current.current = index;
        setActive(index);
        onPage(index);
      }}>
      {children.map((child, index) => <HabitPage key={child.key} width={width} height={height} current={index === active}>
        {child}
      </HabitPage>)}
    </ScrollView>}
  </View>;
}

const s = StyleSheet.create({
  viewport: { flex: 1, minHeight: 0, overflow: 'hidden' },
  page: { flexShrink: 0, minHeight: 0 },
});
