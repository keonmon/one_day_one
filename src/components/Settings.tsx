import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { ReminderPermission } from '../services/reminderPermission';
import type { Challenge } from '../domain/challenge';
import { ChallengeTransfer } from './ChallengeTransfer';
import { Button, Panel, styles, type Palette } from './ui';

const THEME_OPTIONS = [
  { label: '기기 설정 따르기', value: undefined },
  { label: '라이트', value: false },
  { label: '다크', value: true },
] as const;

export function Settings({ c, themePreference, onTheme, permission, onPermission, onPreview, onSeed, onAdPrivacy, onAdRetry,
  reminderSyncFailed, reminderFailureCount, onReminderSync, challenges, onImported }: {
  c: Palette; themePreference: boolean | undefined; onTheme: (preference: boolean | undefined) => void;
  permission: ReminderPermission; onPermission: () => Promise<ReminderPermission>;
  onPreview: () => void; onSeed?: () => Promise<void>;
  onAdPrivacy?: () => Promise<void>;
  onAdRetry?: () => void;
  reminderSyncFailed: boolean; reminderFailureCount: number; onReminderSync: () => Promise<boolean>;
  challenges: Challenge[]; onImported: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const status = {
    checking: '권한 확인 중', granted: '허용됨', requestable: '허용 필요',
    blocked: '기기 설정에서 허용 필요', unsupported: '웹 미리보기에서 지원하지 않음', error: '권한 상태 확인 실패',
  }[permission];
  async function run(action: () => Promise<string | void>, failure: string) {
    setBusy(true);
    setNotice('');
    try { setNotice(await action() ?? ''); }
    catch { setNotice(failure); }
    finally { setBusy(false); }
  }
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body}>
      <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>설정</Text>
      <Panel c={c}>
        <Text style={[styles.section, { color: c.ink }]}>화면 모드</Text>
        <View style={styles.wrap}>
          {THEME_OPTIONS.map(({ label, value }) => {
            const selected = value === themePreference;
            return <Button key={label} c={c} label={label} pressed={selected}
              icon={selected ? 'check' : undefined} tone={selected ? 'primary' : 'outline'}
              onPress={() => { if (!selected) onTheme(value); }} />;
          })}
        </View>
      </Panel>
      <ChallengeTransfer c={c} items={challenges} onImported={onImported} />
      <Panel c={c}>
        <Text style={[styles.section, { color: c.ink }]}>앱 권한</Text>
        <Text style={[styles.bodyText, { color: c.ink }]}>챌린지 알림 · {status}</Text>
        <Text style={[styles.caption, { color: c.muted }]}>목표일까지 알림을 보내요. 앱을 열면 다가오는 알림 예약을 갱신해요.</Text>
        {permission !== 'unsupported' && permission !== 'granted' && (
          <Button c={c} label={permission === 'blocked' ? '기기 설정 열기' : permission === 'error' ? '권한 다시 확인' : '알림 권한 허용'}
            icon="settings" disabled={busy || permission === 'checking'} onPress={() => void run(async () => {
              const next = await onPermission();
              if (next === 'error') throw new Error('권한 확인 실패');
              if (next === 'granted') return '챌린지 알림을 허용했어요.';
              if (next === 'blocked') return '기기 설정에서 ONE DAY ONE의 알림을 허용해 주세요.';
            }, '알림 권한을 확인하지 못했어요. 기기 설정에서 앱의 알림 권한을 확인해 주세요.')} />
        )}
        {reminderSyncFailed && <>
          {reminderFailureCount > 0 && <Text style={[styles.caption, { color: c.muted }]}>
            예약하지 못한 알림 {reminderFailureCount}개 · 챌린지 상세에서 날짜를 확인할 수 있어요.
          </Text>}
          <Button c={c} label="알림 갱신 다시 시도" icon="refresh" disabled={busy} onPress={() => void run(async () => {
            if (!await onReminderSync()) throw new Error('알림 갱신 실패');
            return '기기 알림을 갱신했어요.';
          }, '기기 알림을 갱신하지 못했어요. 알림 권한을 확인한 뒤 다시 시도해 주세요.')} />
        </>}
      </Panel>
      {(onAdPrivacy || onAdRetry) && <Panel c={c}>
        {onAdRetry && <>
          <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.muted }]}>광고 설정을 불러오지 못했어요.</Text>
          <Button c={c} label="광고 설정 다시 연결" disabled={busy} onPress={() => { setNotice(''); onAdRetry(); }} />
        </>}
        {onAdPrivacy && <Button c={c} label="광고 개인정보 설정" disabled={busy}
          onPress={() => void run(onAdPrivacy, '광고 개인정보 설정을 열지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.')} />}
      </Panel>}
      <Panel c={c}>
        <Text style={[styles.section, { color: c.ink }]}>미리보기</Text>
        <Button c={c} label="온보딩 다시 보기" icon="play" onPress={onPreview} />
        {onSeed && <Button c={c} label="테스트 챌린지 데이터 추가" icon="plus" disabled={busy}
          onPress={() => void run(async () => {
            await onSeed();
            return '12가지 테스트 상황을 준비했어요. 챌린지 목록에서 확인할 수 있어요.';
          }, '테스트 챌린지를 준비하지 못했어요. 저장 공간을 확인한 뒤 다시 시도해 주세요.')} />}
      </Panel>
      {!!notice && <Text accessibilityLiveRegion="polite" style={[styles.bodyText, { color: c.accent }]}>{notice}</Text>}
    </ScrollView>
  );
}
