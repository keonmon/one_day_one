import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

export const light = {
  bg: '#f4f6f7', surface: '#ffffff', ink: '#17282e', muted: '#52656d',
  line: '#dbe3e6', accent: '#126254', soft: '#deeee9', onAccent: '#ffffff',
  danger: '#a33544', dangerSoft: '#f8e7eb',
};
export const dark: typeof light = {
  bg: '#111b20', surface: '#1b292f', ink: '#edf5f5', muted: '#adbfc5',
  line: '#35464e', accent: '#a0dccd', soft: '#244039', onAccent: '#132821',
  danger: '#ffb6c1', dangerSoft: '#482b35',
};
export type Palette = typeof light;

export function Button({ c, label, onPress, tone = 'quiet', disabled, style, accessibilityLabel }: {
  c: Palette; label: string; onPress: () => void; tone?: 'primary' | 'quiet' | 'danger';
  disabled?: boolean; style?: StyleProp<ViewStyle>; accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label}
      disabled={disabled} onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: tone === 'primary' ? c.accent : tone === 'danger' ? c.dangerSoft : c.soft,
          opacity: disabled ? 0.48 : pressed ? 0.78 : 1 },
        style,
      ]}
    >
      <Text style={[styles.buttonText, { color: tone === 'primary' ? c.onAccent : tone === 'danger' ? c.danger : c.accent }]}>{label}</Text>
    </Pressable>
  );
}

export function Panel({ c, children, style }: React.PropsWithChildren<{ c: Palette; style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.panel, { borderColor: c.line, backgroundColor: c.surface }, style]}>{children}</View>;
}

export const styles = StyleSheet.create({
  frame: { flex: 1, width: '100%', maxWidth: 540, alignSelf: 'center', minHeight: 0 },
  body: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24, gap: 14 },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
  panel: { borderWidth: 1, borderRadius: 20, padding: 14, gap: 10 },
  button: { minHeight: 44, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 13, fontWeight: '700', textAlign: 'center' },
  title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.7 },
  section: { fontSize: 16, fontWeight: '800' },
  bodyText: { fontSize: 14, lineHeight: 21 },
  caption: { fontSize: 12, lineHeight: 17 },
  input: { minHeight: 46, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wrap: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
});
