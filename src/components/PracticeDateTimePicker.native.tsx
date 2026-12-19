import { t, getLocale } from '../i18n';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { localDateKey } from '../domain/challenge';
import { localPracticeTime } from '../domain/habitPractice';
import type { PracticeDateTimePickerProps } from './PracticeDateTimePicker';
import { Button, styles } from './ui';

function localPickerDate(key: string) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

function pickerValue(value: string, mode: 'date' | 'time') {
  if (mode === 'date') return localPickerDate(value);
  const [hours, minutes] = value.split(':').map(Number);
  return new Date(2000, 0, 15, hours, minutes);
}

function selectedValue(value: Date, mode: 'date' | 'time') {
  return mode === 'date' ? localDateKey(value) : localPracticeTime(value).slice(0, 5);
}

export default function PracticeDateTimePicker({ c, isDark, mode, value, minimumDate, maximumDate,
  onConfirm, onCancel, onError }: PracticeDateTimePickerProps) {
  const [draft, setDraft] = useState(() => pickerValue(value, mode));
  const callbacks = useRef({ onConfirm, onCancel, onError });
  callbacks.current = { onConfirm, onCancel, onError };

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let active = true;
    DateTimePickerAndroid.open({
      mode, display: 'default', value: pickerValue(value, mode),
      positiveButton: { label: t('확인') }, negativeButton: { label: t('취소') },
      ...(mode === 'date' ? { minimumDate: localPickerDate(minimumDate), maximumDate: localPickerDate(maximumDate) } : { is24Hour: true }),
      onValueChange: (_, date) => { if (active) callbacks.current.onConfirm(selectedValue(date, mode)); },
      onDismiss: () => { if (active) callbacks.current.onCancel(); },
      onError: () => { if (active) callbacks.current.onError(); },
    });
    return () => {
      active = false;
      void DateTimePickerAndroid.dismiss(mode);
    };
  }, [maximumDate, minimumDate, mode, value]);

  if (Platform.OS === 'android') return null;
  return <View style={{ gap: 8 }}>
    <DateTimePicker mode={mode} display="spinner" value={draft} locale={getLocale()} themeVariant={isDark ? 'dark' : 'light'}
      minimumDate={mode === 'date' ? localPickerDate(minimumDate) : undefined}
      maximumDate={mode === 'date' ? localPickerDate(maximumDate) : undefined}
      onValueChange={(_, date) => setDraft(date)} />
    <View style={styles.wrap}>
      <Button c={c} label={t('취소')} onPress={onCancel} />
      <Button c={c} label={t('선택 적용')} tone="primary" onPress={() => onConfirm(selectedValue(draft, mode))} />
    </View>
  </View>;
}
