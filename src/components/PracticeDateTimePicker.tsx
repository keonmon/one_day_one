import { t, getLocale } from '../i18n';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, styles, type Palette } from './ui';

export type PracticeDateTimePickerProps = {
  c: Palette; isDark: boolean; mode: 'date' | 'time'; value: string; minimumDate: string; maximumDate: string;
  onConfirm: (value: string) => void; onCancel: () => void; onError: () => void;
};

export default function PracticeDateTimePicker({ c, isDark, mode, value, minimumDate, maximumDate, onConfirm, onCancel }: PracticeDateTimePickerProps) {
  const [draft, setDraft] = useState(value);
  const choosingDate = mode === 'date';
  const label = choosingDate ? t('날짜 선택') : t('시간 선택');
  const valid = Boolean(draft && (!choosingDate || (draft >= minimumDate && draft <= maximumDate)));
  return <View style={{ gap: 8 }}>
    {React.createElement('input', {
      type: mode, lang: getLocale(), 'aria-label': label, value: draft,
      min: choosingDate ? minimumDate : undefined, max: choosingDate ? maximumDate : undefined,
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => setDraft(event.target.value),
      style: { boxSizing: 'border-box', width: '100%', minHeight: 48, padding: '0 12px', borderRadius: 12,
        border: '1px solid ' + c.line, backgroundColor: c.bg, color: c.ink, colorScheme: isDark ? 'dark' : 'light', fontSize: 16 },
    })}
    <View style={styles.wrap}>
      <Button c={c} label={t('취소')} onPress={onCancel} />
      <Button c={c} label={t('선택 적용')} tone="primary" disabled={!valid} onPress={() => onConfirm(draft)} />
    </View>
  </View>;
}
