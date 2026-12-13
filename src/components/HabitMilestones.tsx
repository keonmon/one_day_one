import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { MILESTONES } from '../domain/challenge';
import { ActionPressable, Button, Panel, styles, type Palette } from './ui';

const METALS = {
  30: { rim: '#985227', face: '#F7CD9A', ink: '#57301D', ribbon: '#8C4934' },
  60: { rim: '#637B8D', face: '#E0EAF2', ink: '#263E52', ribbon: '#496A89' },
  90: { rim: '#9C691A', face: '#FFE08A', ink: '#583900', ribbon: '#9E6721' },
};
type Milestone = typeof MILESTONES[number];

export function HabitMilestones({ c, activeDays, title }: { c: Palette; activeDays: number; title: string }) {
  const [selected, setSelected] = useState<Milestone>();
  const earned = MILESTONES.filter(day => activeDays >= day);
  if (!earned.length) return null;
  const dismiss = () => setSelected(undefined);

  return <View style={styles.wrap}>
    {earned.map(day => {
      const metal = METALS[day];
      return <ActionPressable key={day} accessibilityRole="button" accessibilityLabel={`${title}, ${day}일 메달 설명`}
        onPress={() => setSelected(day)} style={s.touch}>
        <View aria-hidden style={[s.ribbon, { backgroundColor: metal.ribbon }]} />
        <View style={[s.medal, { backgroundColor: metal.face, borderColor: metal.rim }]}>
          <Text allowFontScaling={false} style={[s.number, { color: metal.ink }]}>{day}</Text>
        </View>
      </ActionPressable>;
    })}
    {selected !== undefined && <Modal visible transparent animationType="fade" onRequestClose={dismiss}>
      <View style={[s.scrim, { backgroundColor: c.overlay }]}>
        <Pressable accessible={false} onPress={dismiss} style={StyleSheet.absoluteFill} />
        <Panel c={c} style={s.dialog}>
          <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>{selected}일 메달</Text>
          <Text style={[styles.bodyText, { color: c.ink }]}>{title} 습관을 시작하고 누적 진행일이 {selected}일에 도달했어요.</Text>
          <Text style={[styles.caption, { color: c.muted }]}>기록 없이 보관한 기간은 진행일에서 제외해요.</Text>
          <Button c={c} label="닫기" onPress={dismiss} />
        </Panel>
      </View>
    </Modal>}
  </View>;
}

export function HabitStreaks({ c, currentStreak, bestStreak }: { c: Palette; currentStreak: number; bestStreak: number }) {
  return <View style={styles.wrap}>
    <Text style={[styles.caption, { color: c.ink }]}>연속 실천 {currentStreak}일</Text>
    <Text style={[styles.caption, { color: c.ink }]}>최고 연속 실천 {bestStreak}일</Text>
  </View>;
}

const s = StyleSheet.create({
  touch: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  ribbon: { position: 'absolute', top: 4, width: 12, height: 17, borderRadius: 2 },
  medal: { width: 27, height: 27, marginTop: 6, borderWidth: 2, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  number: { fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'] },
  scrim: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  dialog: { width: '100%', maxWidth: 360 },
});
