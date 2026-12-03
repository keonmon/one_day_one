import React, { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, Text, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import type { ReminderTimePickerProps } from './ReminderTimePicker';

function toDate(value: string) {
  const [hour, minute] = value.split(':').map(Number);
  const date = new Date();
  date.setHours(hour || 0, minute || 0, 0, 0);
  return date;
}

function toTime(value: Date) {
  return `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`;
}

export default function ReminderTimePicker({ visible, initialTime, isDark, onConfirm, onCancel }: ReminderTimePickerProps) {
  const [iosValue, setIosValue] = useState(() => toDate(initialTime));
  const callbacks = useRef({ onConfirm, onCancel });
  callbacks.current = { onConfirm, onCancel };

  useEffect(() => {
    if (visible) setIosValue(toDate(initialTime));
  }, [initialTime, visible]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'android') return;
    let active = true;
    DateTimePickerAndroid.open({
      value: toDate(initialTime),
      mode: 'time',
      display: 'default',
      is24Hour: true,
      onChange: (event, selectedDate) => {
        if (!active) return;
        if (event.type === 'set' && selectedDate) callbacks.current.onConfirm(toTime(selectedDate));
        else callbacks.current.onCancel();
      },
    });
    return () => {
      active = false;
      DateTimePickerAndroid.dismiss('time');
    };
  }, [visible, initialTime]);

  if (!visible || Platform.OS === 'android') return null;
  const colors = isDark
    ? { bg: '#292C31', ink: '#E7E8EA', muted: '#9B9EA5', line: '#393C42', blue: '#9AAED0' }
    : { bg: '#FFFFFF', ink: '#202124', muted: '#92949B', line: '#E8E8E4', blue: '#657DAF' };

  return <Modal visible transparent animationType="slide" onRequestClose={onCancel}>
    <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,24,32,0.3)' }}>
      <Pressable onPress={onCancel} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} />
      <View style={{ margin: 8, padding: 20, borderRadius: 24, backgroundColor: colors.bg, gap: 14 }}>
        <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ink, textAlign: 'center' }}>알림 시간 선택</Text>
        <DateTimePicker value={iosValue} mode="time" display="spinner" is24Hour themeVariant={isDark ? 'dark' : 'light'} onChange={(_, value) => { if (value) setIosValue(value); }} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable onPress={onCancel} style={{ flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: colors.line }}><Text style={{ color: colors.muted, fontWeight: '700' }}>취소</Text></Pressable>
          <Pressable onPress={() => onConfirm(toTime(iosValue))} style={{ flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.blue }}><Text style={{ color: '#fff', fontWeight: '700' }}>시간 적용</Text></Pressable>
        </View>
      </View>
    </View>
  </Modal>;
}
