import React, { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

export type PagerHandle = { goTo: (index: number, animated?: boolean) => void };

export const Pager = forwardRef<PagerHandle, {
  width: number; initialIndex?: number; onPage: (index: number) => void;
  scrollEnabled?: boolean;
  children: ReactElement[];
}>(function Pager({ width, initialIndex = 0, onPage, children, scrollEnabled = true }, ref) {
  const scroll = useRef<ScrollViewInstance>(null);
  const current = useRef(initialIndex);
  const readyWidth = useRef(0);
  const hasContent = useRef(false);
  const pending = useRef<number | null>(null);
  const offset = useRef({ x: initialIndex * width, y: 0 }).current;
  const [height, setHeight] = useState(0);

  const align = (index: number) => scroll.current?.scrollTo({ x: index * width, animated: false });
  useLayoutEffect(() => {
    if (readyWidth.current > 0 && readyWidth.current !== width) align(current.current);
    readyWidth.current = width;
  }, [width]);

  useImperativeHandle(ref, () => ({
    goTo(index, animated = Math.abs(index - current.current) <= 1) {
      if (!hasContent.current || !scroll.current) {
        pending.current = index;
        return;
      }
      scroll.current.scrollTo({ x: index * width, animated });
    },
  }), [width]);

  return (
    <View style={s.viewport} onLayout={event => setHeight(event.nativeEvent.layout.height)}>
      {height > 0 && <ScrollView
        ref={scroll} horizontal pagingEnabled nestedScrollEnabled directionalLockEnabled scrollEnabled={scrollEnabled}
        bounces={false} decelerationRate="fast" showsHorizontalScrollIndicator={false}
        removeClippedSubviews={false} scrollEventThrottle={16} contentOffset={offset}
        contentContainerStyle={{ height }} style={s.scroll}
        onContentSizeChange={contentWidth => {
          if (contentWidth <= 0 || hasContent.current) return;
          hasContent.current = true;
          // Web ignores contentOffset. This also handles buttons pressed before layout.
          align(pending.current ?? current.current);
          pending.current = null;
        }}
        onScroll={event => {
          const index = Math.max(0, Math.min(children.length - 1, Math.round(event.nativeEvent.contentOffset.x / width)));
          if (index !== current.current) {
            current.current = index;
            onPage(index);
          }
        }}
      >
        {children.map(child => <View key={child.key} style={[s.page, { width, height }]}>{child}</View>)}
      </ScrollView>}
    </View>
  );
});

const s = StyleSheet.create({
  viewport: { flex: 1, minHeight: 0, overflow: 'hidden' },
  scroll: { flex: 1, minHeight: 0 },
  page: { flexShrink: 0, minHeight: 0 },
});
