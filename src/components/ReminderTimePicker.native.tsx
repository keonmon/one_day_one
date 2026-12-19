import { t, getLocale } from '../i18n';
import React, { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import type { ReminderTimePickerProps } from './ReminderTimePicker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, dark, light } from './ui';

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
      positiveButton: { label: t('확인') }, negativeButton: { label: t('취소') },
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
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.overlay }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end', padding: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('알림 시간 선택 닫기')} onPress={onCancel}
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} />
        <View style={{ width: '100%', maxWidth: 440, alignSelf: 'center', padding: 16, borderRadius: 24, backgroundColor: colors.surface, gap: 14 }}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ink, textAlign: 'center' }}>{t('알림 시간 선택')}</Text>
          <DateTimePicker value={iosValue} mode="time" display="spinner" locale={getLocale()} is24Hour themeVariant={isDark ? 'dark' : 'light'} onChange={(_, value) => { if (value) setIosValue(value); }} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button c={colors} label={t('취소')} style={{ flex: 1 }} onPress={onCancel} />
            <Button c={colors} label={t('시간 적용')} tone="primary" style={{ flex: 1 }} onPress={() => onConfirm(toTime(iosValue))} />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  </Modal>;
}
