import React, { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, Text, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import type { ReminderTimePickerProps } from './ReminderTimePicker';
import { dark, light } from './ui';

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
  const colors = isDark ? dark : light;

  return <Modal visible transparent animationType="slide" onRequestClose={onCancel}>
    <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,24,32,0.3)' }}>
      <Pressable onPress={onCancel} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} />
      <View style={{ width: '95%', maxWidth: 440, alignSelf: 'center', margin: 8, padding: 16, borderRadius: 24, backgroundColor: colors.surface, gap: 14 }}>
        <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ink, textAlign: 'center' }}>알림 시간 선택</Text>
        <DateTimePicker value={iosValue} mode="time" display="spinner" is24Hour themeVariant={isDark ? 'dark' : 'light'} onChange={(_, value) => { if (value) setIosValue(value); }} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable onPress={onCancel} style={{ flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: colors.line }}><Text style={{ color: colors.muted, fontWeight: '700' }}>취소</Text></Pressable>
          <Pressable onPress={() => onConfirm(toTime(iosValue))} style={{ flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.accent }}><Text style={{ color: colors.onAccent, fontWeight: '700' }}>시간 적용</Text></Pressable>
        </View>
      </View>
    </View>
  </Modal>;
}
