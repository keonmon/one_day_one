import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Challenge } from '../domain/challenge';
import { canReorderChallenges, ReorderableChallenges } from './ReorderableChallenges';
import { ActionPressable, AddChallengeButton, Button, styles, type Palette } from './ui';

export function NavigationMenu({ c, activeItems, completedItems, primaryId, selectedChallengeId, createSelected, dashboardSelected, settingsSelected,
  onClose, onChallenge, onCreate, onDashboard, onSettings, onMove, busy, collapsedSections, onToggleSection }: {
  c: Palette; activeItems: Challenge[]; completedItems: Challenge[]; primaryId: number | null; selectedChallengeId: number | null;
  createSelected: boolean; dashboardSelected: boolean; settingsSelected: boolean;
  onClose: () => void; onChallenge: (id: number) => void; onCreate: () => void; onDashboard: () => void;
  onSettings: () => void; onMove: (id: number, steps: number) => void; busy: boolean;
  collapsedSections: Record<Challenge['status'], boolean>;
  onToggleSection: (status: Challenge['status']) => void;
}) {
  const [editing, setEditing] = useState(false);
  const stop = () => editing ? setEditing(false) : onClose();
  const visibleActive = collapsedSections.active ? [] : activeItems;
  const visibleCompleted = collapsedSections.completed ? [] : completedItems;
  const canReorder = canReorderChallenges(visibleActive, primaryId) || canReorderChallenges(visibleCompleted, primaryId);
  const toggle = (status: Challenge['status']) => {
    setEditing(false);
    onToggleSection(status);
  };
  const divider = {
    index: visibleActive.length, size: 104,
    content: <>
      <View style={s.add}>
        <AddChallengeButton c={c} label="새 챌린지" selected={createSelected} onPress={onCreate} />
      </View>
      <View style={[s.completed, { borderTopColor: c.line }]}>
        <SectionToggle c={c} label="완료된 챌린지" count={completedItems.length} expanded={!collapsedSections.completed}
          onPress={() => toggle('completed')} />
      </View>
    </>,
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={stop}>
      <View style={[s.overlay, { backgroundColor: c.overlay }]}>
        <Pressable accessibilityLabel="메뉴 바깥 영역 닫기" style={StyleSheet.absoluteFill} onPress={onClose} />
        <SafeAreaView accessibilityViewIsModal style={[s.drawer, { backgroundColor: c.bg }]}>
          <View style={styles.toolbar}>
            <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>메뉴</Text>
            <Button c={c} label="" icon="×" accessibilityLabel="닫기" onPress={onClose} />
          </View>
          <View style={s.content}>
            <MenuItem c={c} label="한눈에 보기" icon="◫" selected={dashboardSelected} onPress={onDashboard} />
            <MenuItem c={c} label="설정" icon="⚙" selected={settingsSelected} onPress={onSettings} />
            <View style={[s.group, { borderTopColor: c.line }]}>
              <View style={[styles.row, s.groupHeader]}>
                <SectionToggle c={c} label="진행 중인 챌린지" count={activeItems.length} expanded={!collapsedSections.active}
                  onPress={() => toggle('active')} />
                {editing && <Button c={c} label="완료" icon="✓" tone="primary" accessibilityLabel="순서 편집 완료" onPress={stop} />}
              </View>
              {canReorder && <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.muted }]}>
                {editing ? '≡ 손잡이로 옮겨 보세요.' : '챌린지를 길게 눌러 순서를 바꿔요.'}
              </Text>}
            </View>
            <View style={s.children}>
              <ReorderableChallenges c={c} items={[...visibleActive, ...visibleCompleted]} primaryId={primaryId}
                step={56} editing={editing} busy={busy} onMove={onMove} divider={divider}
                listFooter={!collapsedSections.completed && completedItems.length === 0
                  ? <Text style={[styles.caption, { color: c.muted }]}>아직 완료한 챌린지가 없어요.</Text>
                  : undefined}
                renderItem={(item, state) => (
                  <MenuItem c={c} compact label={item.title} icon={item.id === primaryId ? '✦' : '·'}
                    trailing={state.movable ? '≡' : undefined}
                    selected={item.id === selectedChallengeId} floating={state.floating}
                    disabled={editing} onPress={() => onChallenge(item.id)}
                    onLongPress={!editing && !busy && canReorder ? () => setEditing(true) : undefined} />
                )} />
            </View>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

function SectionToggle({ c, label, count, expanded, onPress }: {
  c: Palette; label: string; count: number; expanded: boolean; onPress: () => void;
}) {
  return (
    <ActionPressable accessibilityRole="button" accessibilityLabel={label} aria-expanded={expanded}
      onPress={onPress} style={s.sectionToggle}>
      <Text style={[styles.section, s.sectionLabel, { color: c.ink }]}>{label}</Text>
      <Text style={[styles.caption, { color: c.muted }]}>{count}</Text>
      <Text accessible={false} style={[styles.icon, { color: c.accent }]}>{expanded ? '▾' : '▸'}</Text>
    </ActionPressable>
  );
}

function MenuItem({ c, label, icon, selected, onPress, onLongPress, compact, trailing, floating, disabled }: {
  c: Palette; label: string; icon: string; selected: boolean; onPress: () => void;
  compact?: boolean; trailing?: string; floating?: boolean; disabled?: boolean;
  onLongPress?: () => void;
}) {
  const color = selected || floating ? c.accent : c.ink;
  return (
    <ActionPressable accessibilityRole="button" aria-selected={selected}
      accessibilityLabel={selected ? `${label}, 현재 위치` : label} onPress={disabled ? undefined : onPress}
      onLongPress={disabled ? undefined : onLongPress}
      style={[s.item, compact && s.compact, {
        backgroundColor: selected || floating ? c.soft : c.surface,
        borderColor: selected || floating ? c.accent : c.line,
      }, floating && s.lifted]}>
      <Text accessible={false} style={[s.icon, { color: c.accent }]}>{icon}</Text>
      <Text numberOfLines={compact ? 1 : 2} style={[styles.bodyText, s.itemLabel, { color }]}>{label}</Text>
      {!!trailing && <View style={s.handle}><Text accessible={false} style={{ color: c.muted, fontSize: 18 }}>{trailing}</Text></View>}
    </ActionPressable>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1 },
  drawer: { flex: 1, width: '83%', maxWidth: 330 },
  content: { flex: 1, minHeight: 0, paddingHorizontal: 16, paddingVertical: 8, gap: 8 },
  group: { minHeight: 46, borderTopWidth: 1, marginTop: 8, paddingTop: 8, gap: 4 },
  groupHeader: { minHeight: 44 },
  children: { flex: 1, minHeight: 0, marginLeft: 16, marginRight: 6 },
  add: { height: 56, alignItems: 'center', justifyContent: 'center' },
  completed: { flex: 1, flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, marginTop: 3 },
  sectionToggle: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionLabel: { flex: 1 },
  item: { minHeight: 49, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 16, borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', gap: 8 },
  compact: { flex: 1, paddingVertical: 0, borderRadius: 13 },
  icon: { width: 20, fontSize: 18, textAlign: 'center', fontWeight: '700' },
  handle: { width: 44, marginRight: -13, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  itemLabel: { flex: 1, fontWeight: '700' },
  lifted: { elevation: 5, shadowColor: '#624033', shadowOpacity: 0.23,
    shadowOffset: { width: 0, height: 4 }, shadowRadius: 8 },
});
