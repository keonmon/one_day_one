import React, { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';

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
  const colors = isDark
    ? { bg: '#292C31', ink: '#E7E8EA', muted: '#9B9EA5', line: '#393C42', blue: '#9AAED0' }
    : { bg: '#FFFFFF', ink: '#202124', muted: '#92949B', line: '#E8E8E4', blue: '#657DAF' };

  useEffect(() => {
    if (visible) setValue(initialTime);
  }, [initialTime, visible]);

  if (!visible) return null;

  return <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
    <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,24,32,0.3)' }}>
      <Pressable onPress={onCancel} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} />
      <View style={{ margin: 8, padding: 20, borderRadius: 24, backgroundColor: colors.bg, gap: 16 }}>
        <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ink, textAlign: 'center' }}>알림 시간 선택</Text>
        <BrowserTimeInput
          type="time"
          value={value}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) => setValue(event.target.value)}
          style={{ boxSizing: 'border-box', width: '100%', height: 52, padding: '0 14px', borderRadius: 14, border: `1px solid ${colors.line}`, background: colors.bg, color: colors.ink, fontSize: 18 }}
        />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable onPress={onCancel} style={{ flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: colors.line }}><Text style={{ color: colors.muted, fontWeight: '700' }}>취소</Text></Pressable>
          <Pressable onPress={() => onConfirm(value)} style={{ flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.blue }}><Text style={{ color: '#fff', fontWeight: '700' }}>시간 적용</Text></Pressable>
        </View>
      </View>
    </View>
  </Modal>;
}
