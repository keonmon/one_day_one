import { t } from '../i18n';
import React, { useEffect, useRef } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { Icon, type IconName } from './Icon';

export const light = {
  bg: '#F7F7F5', surface: '#FFFFFF', ink: '#222326', muted: '#616267',
  line: '#E5E5E3', accent: '#2254B8', accentSoft: '#EBF1FD', soft: '#EFEFED', onAccent: '#FFFFFF',
  danger: '#874156', dangerSoft: '#F8E5EB',
  success: '#754b78', onSuccess: '#fff8ff', overlay: '#22232666', scrollShade: 'rgba(34,35,38,0.24)',
  primaryStar: '#ac7209', onAccentStar: '#ffe08a',
};
export const dark: typeof light = {
  bg: '#17181B', surface: '#222328', ink: '#F0F0F2', muted: '#B7B8C0',
  line: '#36373D', accent: '#9AB9FF', accentSoft: '#2C3C5C', soft: '#2D2E34', onAccent: '#172649',
  danger: '#FFC2D0', dangerSoft: '#51363F',
  success: '#d7abd9', onSuccess: '#39213d', overlay: '#101114AA', scrollShade: 'rgba(0,0,0,0.46)',
  primaryStar: '#ffd46a', onAccentStar: '#684100',
};
export type Palette = typeof light;
export const CONTROL_HEIGHT = { selection: 40, auxiliary: 44, action: 48 } as const;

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

export function Button({ c, label, onPress, tone = 'quiet', compact = false, disabled, style, accessibilityLabel, icon, iconSize, leading, onLongPress, selected, pressed }: {
  c: Palette; label: string; onPress: () => void; tone?: 'primary' | 'quiet' | 'outline' | 'danger';
  compact?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; accessibilityLabel?: string;
  icon?: IconName; iconSize?: number; leading?: React.ReactNode; onLongPress?: () => void; selected?: boolean; pressed?: boolean;
}) {
  const isSelected = pressed ?? selected;
  const showSelection = isSelected && (tone === 'outline' || tone === 'quiet');
  const color = tone === 'primary' ? c.onAccent : tone === 'danger' ? c.danger : showSelection ? c.accent : c.ink;
  const trailing = icon === 'chevron-right';
  return (
    <ActionPressable
      accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: isSelected, disabled }}
      {...(Platform.OS === 'web' ? { 'aria-pressed': pressed } : {})}
      aria-selected={selected} disabled={disabled} onPress={onPress} onLongPress={onLongPress}
      style={[
        styles.button,
        compact && styles.compactButton,
        !label && icon ? styles.iconButton : null,
        label && trailing ? styles.trailingButton : null,
        showSelection ? { backgroundColor: c.accentSoft, borderWidth: 1, borderColor: c.accent }
          : tone === 'outline' ? { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line }
          : { backgroundColor: tone === 'primary' ? c.accent : tone === 'danger' ? c.dangerSoft : c.soft },
        style,
      ]}
    >
      {icon && !trailing && <Icon name={icon} color={color} size={iconSize} />}
      {leading ? <View style={[styles.row, styles.buttonLeading]}>
        {leading}
        <Text style={[styles.buttonText, styles.buttonLeadingText, { color }]}>{label}</Text>
      </View> : !!label && <Text style={[styles.buttonText, { color }]}>{label}</Text>}
      {trailing && <Icon name="chevron-right" color={color} size={iconSize} />}
    </ActionPressable>
  );
}

export function SelectionGroup<T>({ c, accessibilityLabel, options, value, onChange, variant = 'segmented', disabled }: {
  c: Palette; accessibilityLabel: string;
  options: readonly { value: T; label: string; accessibilityLabel?: string }[];
  value: T; onChange: (value: T) => void; variant?: 'segmented' | 'pills' | 'list'; disabled?: boolean;
}) {
  const segmented = variant === 'segmented';
  const listed = variant === 'list';
  return <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}
    style={[styles.selectionGroup, segmented ? [styles.segmentedGroup, { backgroundColor: c.soft }] : styles.pillGroup, listed && styles.listSelectionGroup]}>
    {options.map(option => {
      const selected = value === option.value;
      const color = selected ? (segmented ? c.onAccent : c.accent) : c.muted;
      const backgroundColor = segmented ? (selected ? c.accent : 'transparent') : (selected ? c.accentSoft : c.surface);
      const borderColor = segmented ? 'transparent' : (selected ? c.accent : c.line);
      return <ActionPressable key={option.label} accessibilityRole="radio" accessibilityLabel={option.accessibilityLabel ?? option.label}
        accessibilityState={{ checked: selected, disabled }} aria-checked={selected} disabled={disabled}
        onPress={() => { if (!selected || listed) onChange(option.value); }}
        style={[styles.selectionButton, segmented ? styles.segmentedSelection : styles.pillSelection, listed && styles.listSelection,
          { backgroundColor, borderColor }]}>
        <Text style={[styles.buttonText, listed && styles.listSelectionLabel, { color }]}>{option.label}</Text>
        {listed && selected && <Icon name="check" color={color} size={16} />}
      </ActionPressable>;
    })}
  </View>;
}

export function Panel({ c, children, style }: React.PropsWithChildren<{ c: Palette; style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.panel, { borderColor: c.line, backgroundColor: c.surface }, style]}>{children}</View>;
}

export function ThemeToggle({ c, isDark, reduceMotion, onPress }: {
  c: Palette; isDark: boolean; reduceMotion: boolean; onPress: () => void;
}) {
  const shift = useRef(new Animated.Value(isDark ? 21 : 0)).current;
  useEffect(() => {
    const target = isDark ? 21 : 0;
    if (reduceMotion) { shift.setValue(target); return; }
    const animation = Animated.timing(shift, { toValue: target, duration: 160, useNativeDriver: Platform.OS !== 'web' });
    animation.start();
    return () => animation.stop();
  }, [isDark, reduceMotion, shift]);

  return (
    <ActionPressable accessibilityRole="switch" accessibilityState={{ checked: isDark }} aria-checked={isDark}
      accessibilityLabel={t('다크 모드')} onPress={onPress} style={styles.themeButton}>
      <View style={[styles.themeTrack, { backgroundColor: c.soft, borderColor: c.line }]}>
        <View style={styles.themeHints} accessible={false}>
          <ThemeGlyph kind="sun" color={c.muted} backdrop={c.soft} />
          <ThemeGlyph kind="moon" color={c.muted} backdrop={c.soft} />
        </View>
        <Animated.View style={[styles.themeThumb, { backgroundColor: c.surface, borderColor: c.line, transform: [{ translateX: shift }] }]}>
          <ThemeGlyph kind={isDark ? 'moon' : 'sun'} color={c.ink} backdrop={c.surface} />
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
  button: { minHeight: CONTROL_HEIGHT.action, minWidth: CONTROL_HEIGHT.action, borderRadius: 15, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 5 },
  compactButton: { minHeight: CONTROL_HEIGHT.selection, minWidth: CONTROL_HEIGHT.selection, borderRadius: 12, paddingVertical: 6 },
  trailingButton: { justifyContent: 'space-between', gap: 8 },
  iconButton: { width: CONTROL_HEIGHT.action, height: CONTROL_HEIGHT.action, paddingHorizontal: 0, paddingVertical: 0 },
  pressGlow: { ...StyleSheet.absoluteFill, backgroundColor: '#FFFFFF', zIndex: 1 },
  buttonText: { fontSize: 14, lineHeight: 20, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  buttonLeading: { flex: 1, minWidth: 0, gap: 6 },
  buttonLeadingText: { textAlign: 'left', flexShrink: 1 },
  selectionGroup: { flexDirection: 'row', alignItems: 'stretch' },
  segmentedGroup: { gap: 2, borderRadius: 12 },
  pillGroup: { gap: 5 },
  listSelectionGroup: { flexDirection: 'column', gap: 6 },
  selectionButton: { flex: 1, minWidth: 0, minHeight: CONTROL_HEIGHT.selection,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, paddingVertical: 6, borderWidth: 1 },
  segmentedSelection: { borderRadius: 12 },
  pillSelection: { borderRadius: 999 },
  listSelection: { flex: 0, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12, borderRadius: 12 },
  listSelectionLabel: { flex: 1, textAlign: 'left' },
  title: { fontSize: 26, lineHeight: 34, fontWeight: '800', letterSpacing: -0.6 },
  section: { fontSize: 17, lineHeight: 24, fontWeight: '700' },
  bodyText: { fontSize: 15, lineHeight: 23 },
  caption: { fontSize: 13, lineHeight: 19 },
  input: { minHeight: CONTROL_HEIGHT.action, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, lineHeight: 22 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wrap: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  themeButton: { minWidth: 54, minHeight: CONTROL_HEIGHT.action, justifyContent: 'center', alignItems: 'center' },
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
