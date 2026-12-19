import { t, getLocale } from '../i18n';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, dark, light } from './ui';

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
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.overlay }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end', padding: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('알림 시간 선택 닫기')} onPress={onCancel}
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} />
        <View style={{ width: '100%', maxWidth: 440, alignSelf: 'center', padding: 20, borderRadius: 24, backgroundColor: colors.surface, gap: 16 }}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ink, textAlign: 'center' }}>{t('알림 시간 선택')}</Text>
          <BrowserTimeInput
            type="time"
            lang={getLocale()}
            aria-label={t('알림 시간')}
            value={value}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => setValue(event.target.value)}
            style={{ boxSizing: 'border-box', width: '100%', height: 52, padding: '0 14px', borderRadius: 14, border: `1px solid ${colors.line}`, background: colors.bg, color: colors.ink, colorScheme: isDark ? 'dark' : 'light', fontSize: 18 }}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button c={colors} label={t('취소')} style={{ flex: 1 }} onPress={onCancel} />
            <Button c={colors} label={t('시간 적용')} tone="primary" style={{ flex: 1 }} disabled={!value} onPress={() => onConfirm(value)} />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  </Modal>;
}
