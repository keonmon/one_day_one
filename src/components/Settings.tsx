import React, { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import type { ReminderPermission } from '../services/reminderPermission';
import type { Challenge } from '../domain/challenge';
import { ChallengeTransfer } from './ChallengeTransfer';
import { Button, Panel, styles, type Palette } from './ui';

export function Settings({ c, permission, onPermission, onPreview, onSeed, onAdPrivacy, reminderSyncFailed, onReminderSync, challenges, onImported }: {
  c: Palette; permission: ReminderPermission; onPermission: () => Promise<void>;
  onPreview: () => void; onSeed?: () => Promise<void>;
  onAdPrivacy?: () => Promise<void>;
  reminderSyncFailed: boolean; onReminderSync: () => Promise<boolean>;
  challenges: Challenge[]; onImported: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const status = {
    checking: '권한 확인 중', granted: '허용됨', requestable: '허용 필요',
    blocked: '기기 설정에서 허용 필요', unsupported: '웹 미리보기에서 지원하지 않음', error: '권한 상태 확인 실패',
  }[permission];
  async function run(action: () => Promise<void>, success = '') {
    setBusy(true);
    setNotice('');
    try { await action(); setNotice(success); }
    catch { setNotice('작업을 완료하지 못했어요. 다시 시도해 주세요.'); }
    finally { setBusy(false); }
  }
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body}>
      <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>설정</Text>
      <ChallengeTransfer c={c} items={challenges} onImported={onImported} />
      <Panel c={c}>
        <Text style={[styles.section, { color: c.ink }]}>앱 권한</Text>
        <Text style={[styles.bodyText, { color: c.ink }]}>챌린지 알림 · {status}</Text>
        <Text style={[styles.caption, { color: c.muted }]}>목표일까지 알림을 보내요. 앱을 열면 다가오는 알림 예약을 갱신해요.</Text>
        {permission !== 'unsupported' && permission !== 'granted' && (
          <Button c={c} label={permission === 'blocked' ? '기기 설정 열기' : permission === 'error' ? '권한 다시 확인' : '알림 권한 허용'}
            icon="settings" disabled={busy || permission === 'checking'} onPress={() => void run(onPermission)} />
        )}
        {reminderSyncFailed && (
          <Button c={c} label="알림 갱신 다시 시도" icon="refresh" disabled={busy} onPress={() => void run(async () => {
            if (!await onReminderSync()) throw new Error('알림 갱신 실패');
          }, '기기 알림을 갱신했어요.')} />
        )}
      </Panel>
      {onAdPrivacy && <Panel c={c}>
        <Button c={c} label="광고 개인정보 설정" disabled={busy} onPress={() => void run(onAdPrivacy)} />
      </Panel>}
      <Panel c={c}>
        <Text style={[styles.section, { color: c.ink }]}>미리보기</Text>
        <Button c={c} label="온보딩 다시 보기" icon="play" onPress={onPreview} />
        {onSeed && <Button c={c} label="테스트 챌린지 데이터 추가" icon="plus" disabled={busy}
          onPress={() => void run(onSeed, '12가지 테스트 상황을 준비했어요. 챌린지 목록에서 확인할 수 있어요.')} />}
      </Panel>
      {!!notice && <Text accessibilityLiveRegion="polite" style={[styles.bodyText, { color: c.accent }]}>{notice}</Text>}
    </ScrollView>
  );
}
