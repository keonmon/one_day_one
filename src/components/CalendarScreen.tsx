import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { DayRecord } from '../domain/challenge';
import { onboardingTitle, type OnboardingPlan } from '../content/onboarding';
import type { useAppNavigation } from '../hooks/useAppNavigation';
import type { useChallengeData } from '../hooks/useChallengeData';
import { ChallengeCalendar } from './ChallengeCalendar';
import { Icon } from './Icon';
import { Pager, useWebInert } from './Pager';
import type { SavedRecordFeedback } from './RecordFeedback';
import { canReorderChallenges, ReorderableChallenges } from './ReorderableChallenges';
import { ActionPressable, AddChallengeButton, Button, styles, WarmPanel, type Palette } from './ui';

const EMPTY_RECORDS: DayRecord[] = [];
const CHIP_ROW_INSET = 16;
const CHIP_CONTROL_WIDTH = 48;
const CHIP_CONTROL_GAP = 6;
const CALENDAR_TABS = [
  { status: 'active', label: '내 챌린지' },
  { status: 'completed', label: '완료된 챌린지' },
] as const;

export function CalendarScreen({ c, targetPalette, width, today, reduceMotion, data, navigation, resumeOnboarding,
  currentFeedback, openRecord, openTodayRecord, openGoal, openPlan }: {
  c: Palette; targetPalette: Palette; width: number; today: string; reduceMotion: boolean;
  data: Pick<ReturnType<typeof useChallengeData>, 'items' | 'records' | 'primaryId' | 'orderBusy' | 'makePrimary' | 'moveChallenge'>;
  navigation: Pick<ReturnType<typeof useAppNavigation>,
    'calendarHidden' | 'calendarItems' | 'calendarStatus' | 'calendarEditing' | 'calendarSelectedId' |
    'dashboardCalendar' | 'selectedIndex' | 'pager' | 'goBack' | 'openOverview' | 'openCreate' |
    'switchCalendarTab' | 'openChallengeCalendar' | 'setCalendarEditing' | 'setSelectedId' | 'openDetails'>;
  resumeOnboarding?: OnboardingPlan; currentFeedback: SavedRecordFeedback | null;
  openRecord: (id: number, date: string) => void; openTodayRecord: (id: number) => void;
  openGoal: (id: number) => void; openPlan: (id: number) => void;
}) {
  const { items, records, primaryId, orderBusy, makePrimary, moveChallenge } = data;
  const { calendarHidden, calendarItems, calendarStatus, calendarEditing, calendarSelectedId, dashboardCalendar,
    selectedIndex, pager, goBack, openOverview, openCreate, switchCalendarTab, openChallengeCalendar,
    setCalendarEditing, setSelectedId, openDetails } = navigation;
  const calendarInert = useWebInert(calendarHidden);
  const canReorderCalendar = canReorderChallenges(calendarItems, primaryId);
  const chipControls = Number(calendarStatus === 'active') + Number(calendarEditing);
  const chipListWidth = width - CHIP_ROW_INSET * 2 - chipControls * (CHIP_CONTROL_WIDTH + CHIP_CONTROL_GAP);
  // Keep the chip widths when the add button moves back into the scrollable list.
  const chipStep = Math.max(1, Math.floor(chipListWidth / 2.2));

  return (
    <View ref={calendarInert} style={s.calendarLayer} pointerEvents={calendarHidden ? 'none' : 'auto'}
      aria-hidden={calendarHidden} accessibilityElementsHidden={calendarHidden}
      importantForAccessibility={calendarHidden ? 'no-hide-descendants' : 'auto'}>
      <View style={s.calendarNavigation}>
        <View accessibilityRole="tablist" accessibilityLabel="챌린지 상태" style={[s.calendarTabs, { backgroundColor: c.soft }]}>
          {CALENDAR_TABS.map(({ status, label }) => {
            const selected = status === calendarStatus;
            return (
              <ActionPressable key={status} accessibilityRole="tab" aria-selected={selected}
                onPress={() => switchCalendarTab(status)} style={s.calendarTab}>
                <View pointerEvents="none" style={[s.calendarTabFace, selected && { backgroundColor: c.accent }]}>
                  <Text style={[styles.buttonText, { color: selected ? c.onAccent : c.accent }]}>{label}</Text>
                </View>
              </ActionPressable>
            );
          })}
        </View>
        <Button c={c} label="전체 기록" icon="chart" iconSize={15} tone="outline"
          style={s.overviewButton} onPress={dashboardCalendar ? goBack : openOverview} />
      </View>
      {calendarItems.length > 0 ? (
        <>
          <View style={s.nav}>
            {width > 0 && <ReorderableChallenges key={calendarStatus} c={c} items={calendarItems} primaryId={primaryId}
              horizontal step={chipStep}
              selectedId={calendarSelectedId} editing={calendarEditing} busy={orderBusy}
              listFooter={calendarStatus === 'active' ? <AddChallengeButton c={c} onPress={openCreate} /> : undefined}
              onMove={(id, steps) => void moveChallenge(id, steps)}
              renderItem={(item, state) => {
                const selected = item.id === calendarSelectedId;
                const color = selected ? c.onAccent : c.ink;
                const showHandle = calendarEditing && state.movable;
                return (
                  <ActionPressable accessibilityRole="button" accessibilityLabel={`${item.title}${item.id === primaryId ? ', 대표 챌린지' : ''}`}
                    onPress={calendarEditing ? undefined : () => openChallengeCalendar(item.id)}
                    onLongPress={!calendarEditing && !orderBusy && canReorderCalendar ? () => setCalendarEditing(true) : undefined}
                    aria-selected={selected} style={[s.chip, showHandle && s.chipWithHandle, {
                      backgroundColor: selected ? c.accent : state.floating ? c.soft : c.surface,
                      borderColor: selected || state.floating ? c.accent : c.line,
                    }]}>
                    {item.id === primaryId ? (
                      <View style={[s.chipStar, { backgroundColor: '#4b3026' }]}>
                        <Icon name="star-filled" size={12} color="#ffda73" />
                      </View>
                    ) : <Icon name="star" size={12} color={color} />}
                    <Text numberOfLines={1} style={[styles.buttonText, { color }]}>{item.title}</Text>
                    {showHandle && <View pointerEvents="none" style={s.chipHandle}>
                      <Icon name="grip" color={color} size={15} />
                    </View>}
                  </ActionPressable>
                );
              }} />}
            {calendarEditing && <Button c={c} label="" icon="check" accessibilityLabel="캘린더 순서 편집 완료" onPress={() => setCalendarEditing(false)} />}
          </View>
          {width > 0 && <Pager key={calendarItems.map(item => item.id).join(',')} ref={pager} width={width} initialIndex={selectedIndex}
            scrollEnabled={!calendarEditing}
            onPage={index => setSelectedId(calendarItems[index].id)}>
            {calendarItems.map(item => (
              <ChallengeCalendar key={item.id} c={!calendarHidden && item.id === calendarSelectedId ? c : targetPalette}
                challenge={item} records={records[item.id] ?? EMPTY_RECORDS}
                today={today} primary={item.id === primaryId} onPrimary={makePrimary} onDetails={openDetails} onRecord={openRecord}
                reduceMotion={reduceMotion} compact={width <= 370}
                feedbackKey={currentFeedback?.challengeId === item.id && currentFeedback.date === today ? currentFeedback.key : undefined}
                onGoal={openGoal} onTodayRecord={openTodayRecord} onPlan={openPlan} />
            ))}
          </Pager>}
        </>
      ) : (
        <View style={s.center}>
          <WarmPanel c={c} style={s.empty}>
            <Text style={[styles.title, { color: c.ink }]}>
              {calendarStatus === 'completed' ? '아직 완료한 챌린지가 없어요' : items.length ? '진행 중인 챌린지가 없어요' : '오늘, 한 걸음.'}
            </Text>
            <Text style={[styles.bodyText, { color: c.muted }]}>
              {calendarStatus === 'completed' ? '마무리한 챌린지와 기록은 이곳에서 다시 볼 수 있어요.'
                : resumeOnboarding ? `${onboardingTitle(resumeOnboarding)} 계획을 저장했어요.`
                  : '이어가고 싶은 변화가 있나요? 오늘 할 수 있는 만큼부터 시작해 봐요.'}
            </Text>
            {calendarStatus === 'active' && <Button c={c} label={resumeOnboarding ? '이어서 만들기' : items.length ? '새 챌린지 만들기' : '첫 챌린지 만들기'}
              icon={resumeOnboarding ? 'edit' : 'plus'} tone="primary" onPress={openCreate} />}
          </WarmPanel>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  calendarLayer: { flex: 1, minHeight: 0, gap: 8 },
  calendarNavigation: { flexDirection: 'row', gap: 12, paddingHorizontal: CHIP_ROW_INSET },
  calendarTabs: { flex: 1, minWidth: 0, flexDirection: 'row', borderRadius: 15 },
  calendarTab: { flex: 1, minWidth: 0, minHeight: 48, padding: 3 },
  calendarTabFace: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingHorizontal: 2 },
  overviewButton: { width: 80, paddingHorizontal: 4, gap: 3, borderRadius: 12 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: CHIP_CONTROL_GAP, paddingHorizontal: CHIP_ROW_INSET, marginBottom: 4 },
  chip: { flex: 1, borderWidth: 1, borderRadius: 14, paddingHorizontal: 6, gap: 3,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  chipStar: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  chipWithHandle: { paddingRight: 34 },
  chipHandle: { position: 'absolute', top: 0, bottom: 0, right: 0, width: 34, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, justifyContent: 'center', padding: 18, gap: 14 },
  empty: { padding: 22, gap: 18 },
});
