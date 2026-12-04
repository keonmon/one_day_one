import React, { useEffect, useRef } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

export const light = {
  bg: '#fbf4ec', surface: '#fffaf5', ink: '#3c2927', muted: '#74605a',
  line: '#e8d8ce', accent: '#8c4638', soft: '#f4e2d8', onAccent: '#fffaf5',
  danger: '#874156', dangerSoft: '#f8e5eb', gradientStart: '#f9dfcc', gradientEnd: '#eee0ed',
  success: '#754b78', onSuccess: '#fff8ff', overlay: '#39231c66', scrollShade: 'rgba(203,137,110,0.46)',
};
export const dark: typeof light = {
  bg: '#251d21', surface: '#32272a', ink: '#f6e9e5', muted: '#c8afa6',
  line: '#584246', accent: '#f4b7a3', soft: '#4d3335', onAccent: '#412923',
  danger: '#ffc2d0', dangerSoft: '#51363f', gradientStart: '#4a302c', gradientEnd: '#403044',
  success: '#d7abd9', onSuccess: '#39213d', overlay: '#180f15aa', scrollShade: 'rgba(158,94,111,0.48)',
};
export type Palette = typeof light;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function ActionPressable({ style, onPressIn, onPressOut, disabled, children, ...props }:
  Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }) {
  const feedback = useRef(new Animated.Value(0)).current;
  const scale = useRef(feedback.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] })).current;
  const glow = useRef(feedback.interpolate({ inputRange: [0, 1], outputRange: [0, 0.18] })).current;
  const radius = StyleSheet.flatten(style)?.borderRadius ?? 12;
  const animate = (value: number) => Animated.timing(feedback, {
    toValue: value, duration: value ? 70 : 160, useNativeDriver: Platform.OS !== 'web',
  }).start();

  return (
    <AnimatedPressable {...props} disabled={disabled}
      onPressIn={event => { animate(1); onPressIn?.(event); }}
      onPressOut={event => { animate(0); onPressOut?.(event); }}
      style={[style, disabled && { opacity: 0.48 }, { transform: [{ scale }] }]}>
      {state => <>
        {typeof children === 'function' ? children(state) : children}
        <Animated.View pointerEvents="none" style={[styles.pressGlow, { borderRadius: radius, opacity: glow }]} />
      </>}
    </AnimatedPressable>
  );
}

export function AddChallengeButton({ c, onPress, selected, label }: { c: Palette; onPress: () => void; selected?: boolean; label?: string }) {
  const outline = { backgroundColor: selected ? c.accent : c.surface, borderColor: c.accent };
  const plus = <Text accessible={false} style={[styles.addIcon, { color: selected ? c.onAccent : c.accent }]}>+</Text>;
  return (
    <ActionPressable accessibilityRole="button" accessibilityLabel="새 챌린지 추가" aria-selected={selected}
      onPress={onPress} style={label ? styles.labeledAdd : [styles.addButton, outline]}>
      {label ? <>
        <View style={[styles.addButton, outline]}>{plus}</View>
        <Text style={[styles.buttonText, { color: c.accent }]}>{label}</Text>
      </> : plus}
    </ActionPressable>
  );
}

export function Button({ c, label, onPress, tone = 'quiet', disabled, style, accessibilityLabel, icon, onLongPress, selected }: {
  c: Palette; label: string; onPress: () => void; tone?: 'primary' | 'quiet' | 'danger';
  disabled?: boolean; style?: StyleProp<ViewStyle>; accessibilityLabel?: string;
  icon?: string; onLongPress?: () => void; selected?: boolean;
}) {
  const color = tone === 'primary' ? c.onAccent : tone === 'danger' ? c.danger : c.accent;
  return (
    <ActionPressable
      accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label}
      aria-selected={selected} disabled={disabled} onPress={onPress} onLongPress={onLongPress}
      style={[
        styles.button,
        !label && icon ? styles.iconButton : null,
        { backgroundColor: tone === 'primary' ? c.accent : tone === 'danger' ? c.dangerSoft : c.soft,
        },
        style,
      ]}
    >
      {!!icon && <Text accessible={false} style={[styles.icon, { color }]}>{icon}</Text>}
      {!!label && <Text style={[styles.buttonText, { color }]}>{label}</Text>}
    </ActionPressable>
  );
}

export function Panel({ c, children, style }: React.PropsWithChildren<{ c: Palette; style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.panel, { borderColor: c.line, backgroundColor: c.surface }, style]}>{children}</View>;
}

export function WarmPanel({ c, children, style }: React.PropsWithChildren<{ c: Palette; style?: StyleProp<ViewStyle> }>) {
  return (
    <Panel c={c} style={[{ backgroundColor: c.soft, backgroundImage: `linear-gradient(135deg, ${c.gradientStart}, ${c.gradientEnd})` }, style]}>
      {children}
    </Panel>
  );
}

export function ThemeToggle({ c, isDark, onPress }: { c: Palette; isDark: boolean; onPress: () => void }) {
  const shift = useRef(new Animated.Value(isDark ? 21 : 0)).current;
  useEffect(() => {
    const animation = Animated.timing(shift, { toValue: isDark ? 21 : 0, duration: 160, useNativeDriver: Platform.OS !== 'web' });
    animation.start();
    return () => animation.stop();
  }, [isDark, shift]);

  return (
    <ActionPressable accessibilityRole="switch" accessibilityState={{ checked: isDark }} aria-checked={isDark}
      accessibilityLabel="다크 모드" onPress={onPress} style={styles.themeButton}>
      <View style={[styles.themeTrack, { backgroundColor: c.soft, borderColor: c.line }]}>
        <View style={styles.themeHints} accessible={false}>
          <ThemeGlyph kind="sun" color={c.muted} backdrop={c.soft} />
          <ThemeGlyph kind="moon" color={c.muted} backdrop={c.soft} />
        </View>
        <Animated.View style={[styles.themeThumb, { backgroundColor: c.surface, borderColor: c.line, transform: [{ translateX: shift }] }]}>
          <ThemeGlyph kind={isDark ? 'moon' : 'sun'} color={c.accent} backdrop={c.surface} />
        </Animated.View>
      </View>
    </ActionPressable>
  );
}

function ThemeGlyph({ kind, color, backdrop }: { kind: 'sun' | 'moon'; color: string; backdrop: string }) {
  return (
    <View accessible={false} style={styles.glyph}>
      {kind === 'moon' ? <>
        <View style={[styles.moon, { backgroundColor: color }]} />
        <View style={[styles.moonCutout, { backgroundColor: backdrop }]} />
      </> : <>
        {[0, 45, 90, 135].map(angle => <View key={angle}
          style={[styles.sunRay, { backgroundColor: color, transform: [{ rotate: `${angle}deg` }] }]} />)}
        <View style={[styles.sunCenter, { backgroundColor: backdrop, borderColor: color }]} />
      </>}
    </View>
  );
}

export const styles = StyleSheet.create({
  frame: { flex: 1, width: '100%', maxWidth: 540, alignSelf: 'center', minHeight: 0 },
  body: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 24, gap: 16 },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
  panel: { borderWidth: 1, borderRadius: 22, padding: 15, gap: 10 },
  button: { minHeight: 44, minWidth: 44, borderRadius: 15, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 5 },
  iconButton: { width: 44, height: 44, paddingHorizontal: 0, paddingVertical: 0 },
  pressGlow: { ...StyleSheet.absoluteFill, backgroundColor: '#fff8ef', zIndex: 1 },
  addButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderStyle: 'dashed',
    alignItems: 'center', justifyContent: 'center' },
  labeledAdd: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingRight: 8 },
  addIcon: { fontSize: 24, lineHeight: 27, fontWeight: '600' },
  icon: { fontSize: 19, lineHeight: 23, textAlign: 'center', fontWeight: '700' },
  buttonText: { fontSize: 13, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.9 },
  section: { fontSize: 16, fontWeight: '800' },
  bodyText: { fontSize: 14, lineHeight: 21 },
  caption: { fontSize: 12, lineHeight: 17 },
  input: { minHeight: 46, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wrap: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  themeButton: { minWidth: 54, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  themeTrack: { width: 52, height: 30, borderRadius: 15, borderWidth: 1, justifyContent: 'center' },
  themeHints: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6, alignItems: 'center' },
  themeThumb: { position: 'absolute', top: 2, left: 2, width: 24, height: 24, borderRadius: 12,
    borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  glyph: { width: 14, height: 14, alignItems: 'center', justifyContent: 'center' },
  moon: { width: 10, height: 10, borderRadius: 5 },
  moonCutout: { position: 'absolute', top: 0, right: 0, width: 8, height: 8, borderRadius: 4 },
  sunRay: { position: 'absolute', width: 1, height: 14, borderRadius: 1 },
  sunCenter: { width: 8, height: 8, borderWidth: 1, borderRadius: 4 },
});
