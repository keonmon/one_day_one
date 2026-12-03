import React, { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { dark, light } from './ui';

export type ReminderTimePickerProps = {
  visible: boolean;
  initialTime: string;
  isDark: boolean;
  onConfirm: (time: string) => void;
  onCancel: () => void;
};

const BrowserTimeInput = 'input' as unknown as React.ComponentType<any>;

export default function ReminderTimePicker({ visible, initialTime, isDark, onConfirm, onCancel }: ReminderTimePickerProps) {
  const [value, setValue] = useState(initialTime);
  const colors = isDark ? dark : light;

  useEffect(() => {
    if (visible) setValue(initialTime);
  }, [initialTime, visible]);

  if (!visible) return null;

  return <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
    <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,24,32,0.3)' }}>
      <Pressable onPress={onCancel} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} />
      <View style={{ width: '95%', maxWidth: 440, alignSelf: 'center', margin: 8, padding: 20, borderRadius: 24, backgroundColor: colors.surface, gap: 16 }}>
        <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ink, textAlign: 'center' }}>알림 시간 선택</Text>
        <BrowserTimeInput
          type="time"
          aria-label="알림 시간"
          value={value}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) => setValue(event.target.value)}
          style={{ boxSizing: 'border-box', width: '100%', height: 52, padding: '0 14px', borderRadius: 14, border: `1px solid ${colors.line}`, background: colors.bg, color: colors.ink, colorScheme: isDark ? 'dark' : 'light', fontSize: 18 }}
        />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable onPress={onCancel} style={{ flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: colors.line }}><Text style={{ color: colors.muted, fontWeight: '700' }}>취소</Text></Pressable>
          <Pressable disabled={!value} onPress={() => onConfirm(value)} style={{ flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, opacity: value ? 1 : 0.5, backgroundColor: colors.accent }}><Text style={{ color: colors.onAccent, fontWeight: '700' }}>시간 적용</Text></Pressable>
        </View>
      </View>
    </View>
  </Modal>;
}
