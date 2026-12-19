import { getLanguage, SUPPORTED_LANGUAGES, t, type AppLanguage } from '../i18n';
import React, { useRef, useState } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import type { ReminderPermission } from '../services/reminderPermission';
import type { Habit } from '../domain/challenge';
import { ChallengeTransfer } from './ChallengeTransfer';
import { DismissibleDialog } from './DismissibleDialog';
import { Button, Panel, SelectionGroup, styles, type Palette } from './ui';

const THEME_OPTIONS = [
  { label: '기기 설정', value: undefined, accessibilityLabel: '기기 설정 따르기' },
  { label: '라이트', value: false },
  { label: '다크', value: true },
] as const;

const LANGUAGE_NAMES: Record<AppLanguage, string> = {
  ko: '한국어', en: 'English', ja: '日本語', es: 'Español', 'pt-BR': 'Português (Brasil)',
};

const LEGAL_SITE = 'https://keonmon.github.io/keonmonstudio';
const LEGAL_LINKS = [
  { path: 'privacy', label: '개인정보처리방침' },
  { path: 'terms', label: '이용약관' },
  { path: 'support', label: '고객지원' },
] as const;

export function Settings({ c, themePreference, onTheme, languagePreference, onLanguage, permission, onPermission, onPreview, onSeed, onAdPrivacy, onAdRetry,
  reminderSyncFailed, reminderFailureCount, onReminderSync, challenges, onImported }: {
  c: Palette; themePreference: boolean | undefined; onTheme: (preference: boolean | undefined) => void;
  languagePreference: AppLanguage | undefined; onLanguage: (preference: AppLanguage | undefined) => Promise<void>;
  permission: ReminderPermission; onPermission: () => Promise<ReminderPermission>;
  onPreview: () => void; onSeed?: () => Promise<void>;
  onAdPrivacy?: () => Promise<void>;
  onAdRetry?: () => void;
  reminderSyncFailed: boolean; reminderFailureCount: number; onReminderSync: () => Promise<boolean>;
  challenges: Habit[]; onImported: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [languagePickerOpen, setLanguagePickerOpen] = useState(false);
  const [languageError, setLanguageError] = useState('');
  const languageSaving = useRef(false);
  const languageOptions = [{ value: undefined, label: t('기기 언어') },
    ...SUPPORTED_LANGUAGES.map(value => ({ value, label: LANGUAGE_NAMES[value] }))];
  const currentLanguage = languagePreference === undefined
    ? `${t('기기 언어')} · ${LANGUAGE_NAMES[getLanguage()]}` : LANGUAGE_NAMES[languagePreference];
  const status = {
    checking: t('권한 확인 중'), granted: t('허용됨'), requestable: t('허용 필요'),
    blocked: t('기기 설정에서 허용 필요'), unsupported: t('웹 미리보기에서 지원하지 않음'), error: t('권한 상태 확인 실패'),
  }[permission];
  async function run(action: () => Promise<string | void>, failure: string) {
    setBusy(true);
    setNotice('');
    try { setNotice(await action() ?? ''); }
    catch { setNotice(failure); }
    finally { setBusy(false); }
  }

  function closeLanguagePicker() {
    if (!languageSaving.current) setLanguagePickerOpen(false);
  }

  async function chooseLanguage(value: AppLanguage | undefined) {
    if (languageSaving.current) return;
    if (value === languagePreference) { closeLanguagePicker(); return; }
    languageSaving.current = true;
    setBusy(true);
    setLanguageError('');
    setNotice('');
    try {
      await onLanguage(value);
      setLanguagePickerOpen(false);
    } catch { setLanguageError(t('언어 설정을 저장하지 못했어요.')); }
    finally { languageSaving.current = false; setBusy(false); }
  }
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body}>
      <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>{t('설정')}</Text>
      <Panel c={c}>
        <Text style={[styles.section, { color: c.ink }]}>{t('언어')}</Text>
        <Button c={c} label={currentLanguage} accessibilityLabel={`${t('언어')}, ${currentLanguage}`} icon="chevron-right" tone="outline"
          disabled={busy} onPress={() => { setLanguageError(''); setLanguagePickerOpen(true); }} />
      </Panel>
      {languagePickerOpen && <DismissibleDialog c={c} busy={busy} onClose={closeLanguagePicker}>
        <View style={styles.row}>
          <Text accessibilityRole="header" style={[styles.section, { flex: 1, color: c.ink }]}>{t('언어')}</Text>
          <Button c={c} label="" icon="close" accessibilityLabel={t('닫기')} disabled={busy} onPress={closeLanguagePicker} />
        </View>
        <SelectionGroup<AppLanguage | undefined> c={c} accessibilityLabel={t('언어')} variant="list" disabled={busy}
          options={languageOptions} value={languagePreference} onChange={value => void chooseLanguage(value)} />
        {!!languageError && <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.danger }]}>{languageError}</Text>}
      </DismissibleDialog>}
      <Panel c={c}>
        <Text style={[styles.section, { color: c.ink }]}>{t('화면 모드')}</Text>
        <SelectionGroup<boolean | undefined> c={c} accessibilityLabel={t('화면 모드')}
          options={THEME_OPTIONS.map(option => ({ ...option, label: t(option.label), accessibilityLabel: 'accessibilityLabel' in option ? t(option.accessibilityLabel) : undefined }))}
          value={themePreference} onChange={onTheme} />
      </Panel>
      <ChallengeTransfer c={c} items={challenges} onImported={onImported} />
      <Panel c={c}>
        <Text style={[styles.section, { color: c.ink }]}>{t('앱 권한')}</Text>
        <Text style={[styles.bodyText, { color: c.ink }]}>{t('습관 알림 · {0}', status)}</Text>
        <Text style={[styles.caption, { color: c.muted }]}>{t('진행 중인 습관에 알림을 보내요. 앱을 열면 다가오는 예약을 갱신해요.')}</Text>
        {permission !== 'unsupported' && permission !== 'granted' && (
          <Button c={c} label={permission === 'blocked' ? t('기기 설정 열기') : permission === 'error' ? t('권한 다시 확인') : t('알림 권한 허용')}
            icon="settings" disabled={busy || permission === 'checking'} onPress={() => void run(async () => {
              const next = await onPermission();
              if (next === 'error') throw new Error(t('권한 확인 실패'));
              if (next === 'granted') return t('습관 알림을 허용했어요.');
              if (next === 'blocked') return t('기기 설정에서 ONE DAY ONE의 알림을 허용해 주세요.');
            }, t('알림 권한을 확인하지 못했어요. 기기 설정에서 앱의 알림 권한을 확인해 주세요.'))} />
        )}
        {reminderSyncFailed && <>
          {reminderFailureCount > 0 && <Text style={[styles.caption, { color: c.muted }]}>{t('예약하지 못한 알림 {0}개 · 습관 상세에서 날짜를 확인할 수 있어요.', reminderFailureCount)}</Text>}
          <Button c={c} label={t('알림 갱신 다시 시도')} icon="refresh" disabled={busy} onPress={() => void run(async () => {
            if (!await onReminderSync()) throw new Error(t('알림 갱신 실패'));
            return t('기기 알림을 갱신했어요.');
          }, t('기기 알림을 갱신하지 못했어요. 알림 권한을 확인한 뒤 다시 시도해 주세요.'))} />
        </>}
      </Panel>
      {(onAdPrivacy || onAdRetry) && <Panel c={c}>
        {onAdRetry && <>
          <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.muted }]}>{t('광고 설정을 불러오지 못했어요.')}</Text>
          <Button c={c} label={t('광고 설정 다시 연결')} disabled={busy} onPress={() => { setNotice(''); onAdRetry(); }} />
        </>}
        {onAdPrivacy && <Button c={c} label={t('광고 개인정보 설정')} disabled={busy}
          onPress={() => void run(onAdPrivacy, t('광고 개인정보 설정을 열지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.'))} />}
      </Panel>}
      <Panel c={c}>
        <Text style={[styles.section, { color: c.ink }]}>{t('미리보기')}</Text>
        <Button c={c} label={t('온보딩 다시 보기')} icon="play" onPress={onPreview} />
        {onSeed && <Button c={c} label={t('테스트 습관 추가')} icon="plus" disabled={busy}
          onPress={() => void run(async () => {
            await onSeed();
            return t('테스트 습관을 추가했어요.');
          }, t('테스트 습관을 추가하지 못했어요. 저장 공간을 확인한 뒤 다시 시도해 주세요.'))} />}
      </Panel>
      <Panel c={c}>
        <Text style={[styles.section, { color: c.ink }]}>{t('정책 및 지원')}</Text>
        {LEGAL_LINKS.map(({ path, label }) => (
          <Button key={path} c={c} label={t(label)} icon="chevron-right" tone="outline" disabled={busy}
            onPress={() => void run(async () => {
              const language = getLanguage();
              const localePath = language === 'en' ? '' : `${language}/`;
              await Linking.openURL(`${LEGAL_SITE}/${path}/one-day-one/${localePath}`);
            }, t('페이지를 열지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.'))} />
        ))}
        <Text style={[styles.caption, { color: c.muted }]}>keonmon Studio</Text>
      </Panel>
      {!!notice && <Text accessibilityLiveRegion="polite" style={[styles.bodyText, { color: c.accent }]}>{notice}</Text>}
    </ScrollView>
  );
}
