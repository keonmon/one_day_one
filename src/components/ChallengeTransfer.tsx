import { t, formatDate } from '../i18n';
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getLastChallengeExport, getLastChallengeImport, importChallenge, listChallengeReminders, listPracticeEntries, listRecords, setLastChallengeExport } from '../data/database';
import { localDateKey, type Habit } from '../domain/challenge';
import { habitTitleIssue, readTransfer, TRANSFER_FOLDER, transferTitleKey, validTransferTitle, writeTransfer, type TransferHabit } from '../domain/challengeTransfer';
import { openGoogleDrive, pickChallengeFile, saveChallengeFile, type TransferLocation } from '../services/challengeTransferFiles';
import { ActionPressable, Button, CONTROL_HEIGHT, Panel, styles, type Palette } from './ui';

type Mode = 'export' | 'import';
type ImportRow = { challenge: TransferHabit; selected: boolean; title: string };
type ImportResult = { title: string; status: 'added' | 'skipped' | 'failed'; note?: string };

export function ChallengeTransfer({ c, items, onImported }: { c: Palette; items: Habit[]; onImported: () => Promise<void> }) {
  const [mode, setMode] = useState<Mode>();
  const [exportedOn, setExportedOn] = useState<string>();
  const [importedOn, setImportedOn] = useState<string>();
  useEffect(() => {
    let mounted = true;
    Promise.allSettled([getLastChallengeExport(), getLastChallengeImport()]).then(([exported, imported]) => {
      if (!mounted) return;
      if (exported.status === 'fulfilled') setExportedOn(exported.value);
      if (imported.status === 'fulfilled') setImportedOn(imported.value);
    });
    return () => { mounted = false; };
  }, []);

  return <Panel c={c}>
    <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>{t('데이터 내보내기/가져오기')}</Text>
    <View style={s.transferActions}>
      <View style={s.transferAction}>
        <Button c={c} label={t('내보내기')} disabled={!items.length} onPress={() => setMode('export')} />
        <Text style={[styles.caption, s.history, { color: c.muted }]}>{t('최근 내보낸 날짜{0}{1}', '\n', exportedOn ? formatDate(exportedOn) : t('기록 없음'))}</Text>
      </View>
      <View style={s.transferAction}>
        <Button c={c} label={t('가져오기')} onPress={() => setMode('import')} />
        <Text style={[styles.caption, s.history, { color: c.muted }]}>{t('최근 가져온 날짜{0}{1}', '\n', importedOn ? formatDate(importedOn) : t('기록 없음'))}</Text>
      </View>
    </View>
    {mode && <TransferDialog c={c} mode={mode} items={items} onClose={() => setMode(undefined)}
      onExported={setExportedOn} onImported={async date => { setImportedOn(date); await onImported(); }} />}
  </Panel>;
}

function TransferDialog({ c, mode, items, onClose, onExported, onImported }: {
  c: Palette; mode: Mode; items: Habit[]; onClose: () => void;
  onExported: (date: string) => void; onImported: (date: string) => Promise<void>;
}) {
  const [selected, setSelected] = useState<number[]>([]);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [results, setResults] = useState<ImportResult[]>();
  const [location, setLocation] = useState<TransferLocation>();
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [drivePending, setDrivePending] = useState(false);
  const locked = useRef(false);
  const exporting = mode === 'export';
  const heading = exporting ? t('습관 내보내기') : t('습관 가져오기');
  const usedTitles = new Set(items.map(item => transferTitleKey(item.title)));
  const conflicts = rows.map(row => {
    const title = transferTitleKey(row.title);
    const conflict = usedTitles.has(title);
    if (row.selected && validTransferTitle(row.title)) usedTitles.add(title);
    return conflict;
  });

  function close() {
    if (!locked.current) onClose();
  }

  async function run(action: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setNotice('');
    try { await action(); }
    catch (error) { setNotice(error instanceof Error ? error.message : t('파일 작업을 완료하지 못했어요.')); }
    finally { locked.current = false; setBusy(false); }
  }

  async function recordSuccessfulExport(message: string) {
    const date = localDateKey();
    try { await setLastChallengeExport(date); }
    catch { setNotice(t('파일을 저장했지만 마지막 내보낸 날짜를 기록하지 못했어요.')); return; }
    onExported(date);
    setNotice(message);
    setLocation(undefined);
  }

  async function openPicker(destination: TransferLocation, sendToDrive = false) {
    if (exporting) {
      const fileName = `one-day-one-${localDateKey()}-${Date.now().toString(36)}.json`;
      const getText = async () => {
        const data = await Promise.all(items.filter(item => selected.includes(item.id)).map(async item => {
          const { id, title, category, startDate, color, archivePeriods } = item;
          const [records, reminders, practice] = await Promise.all([listRecords(id), listChallengeReminders(id), listPracticeEntries(id)]);
          return {
            title, category, startDate, color, archivePeriods, records,
            entries: practice.map(({ date, time, note }) => ({ date, time, note })),
            reminders: reminders.map(({ time, message, enabled }) => ({ time, message, enabled })),
          };
        }));
        return writeTransfer(data);
      };
      if (sendToDrive) {
        await openGoogleDrive(fileName, await getText());
        setDrivePending(true);
        return;
      }
      const saved = await saveChallengeFile(fileName, destination, getText);
      if (!saved) { setNotice(t('내보내기를 취소했어요.')); return; }
      await recordSuccessfulExport(t('습관 {0}개를 ‘{1}’ 폴더에 저장했어요.', selected.length, TRANSFER_FOLDER));
      return;
    }
    const text = await pickChallengeFile(destination);
    if (text === undefined) { setNotice(t('파일 선택을 취소했어요.')); return; }
    setRows(readTransfer(text).map(challenge => ({ challenge, selected: false, title: challenge.title })));
    setResults(undefined);
    setLocation(undefined);
  }

  async function saveSelection() {
    const summary: ImportResult[] = [];
    let lastAddedOn: string | undefined;
    for (const row of rows) {
      const title = row.title.trim() || row.challenge.title;
      if (!row.selected) {
        summary.push({ title: row.challenge.title, status: 'skipped', note: t('선택하지 않음') });
        continue;
      }
      try {
        const date = localDateKey();
        const added = await importChallenge(row.challenge, title, date);
        if (added) lastAddedOn = date;
        summary.push(added ? { title, status: 'added' } : { title, status: 'skipped', note: t('같은 이름이 있음') });
      } catch {
        summary.push({ title, status: 'failed', note: t('저장 실패') });
      }
    }
    setResults(summary);
    if (lastAddedOn) {
      try { await onImported(lastAddedOn); }
      catch { setNotice(t('파일 내용은 저장됐어요. 목록이 갱신되지 않으면 앱을 다시 열어 주세요.')); }
    }
  }

  function updateRow(index: number, patch: Partial<ImportRow>) {
    setRows(current => current.map((row, i) => i === index ? { ...row, ...patch } : row));
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <SafeAreaView style={[s.overlay, { backgroundColor: c.overlay }]}>
        <KeyboardAvoidingView style={s.dialogLayout} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable accessible={false} disabled={busy} onPress={close} style={StyleSheet.absoluteFill} />
          <View style={[s.dialog, { backgroundColor: c.bg, borderColor: c.line }]}>
            <View style={styles.toolbar}>
              <Button c={c} label={t('닫기')} disabled={busy} onPress={close} />
              <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>{heading}</Text>
            </View>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
              {exporting && <>
                <Text style={[styles.bodyText, { color: c.muted }]}>{t('고른 습관의 기록, 메모, 색상, 보관 이력, 알림 설정을 JSON 파일 하나에 담아요.')}</Text>
                <View style={styles.row}>
                  <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.muted, flex: 1 }]}>{t('선택한 습관 {0}개', selected.length)}</Text>
                  <Button c={c} label={t('모두 선택')} style={s.selectAll}
                    disabled={busy || drivePending || items.every(item => selected.includes(item.id))}
                    onPress={() => setSelected(items.map(item => item.id))} />
                </View>
                {items.map(item => {
                  const checked = selected.includes(item.id);
                  return <ActionPressable key={item.id} accessibilityRole="checkbox" accessibilityLabel={item.title}
                    accessibilityState={{ checked, disabled: busy || drivePending }} aria-checked={checked} disabled={busy || drivePending}
                    style={[s.checkboxRow, { borderColor: checked ? c.accent : c.line, backgroundColor: checked ? c.soft : c.surface }]}
                    onPress={() => setSelected(current => current.includes(item.id) ? current.filter(id => id !== item.id) : [...current, item.id])}>
                    <View style={[s.checkbox, { borderColor: checked ? c.accent : c.muted, backgroundColor: checked ? c.accent : c.surface }]}>
                      {checked && <Text accessible={false} style={{ color: c.onAccent, fontWeight: '800' }}>✓</Text>}
                    </View>
                    <Text style={[styles.bodyText, { color: c.ink, flex: 1 }]}>{item.title}</Text>
                  </ActionPressable>;
                })}
              </>}
              {!exporting && !rows.length && <>
                <Text style={[styles.bodyText, { color: c.muted }]}>{t('ONE DAY ONE에서 내보낸 JSON 파일을 골라 주세요. 가져오기 전에 기록 수와 습관 이름을 확인할 수 있어요.')}</Text>
                <Text style={[styles.caption, { color: c.ink }]}>{t('파일 이름 예시{0}one-day-one-2026-12-14-mj2abc.json', '\n')}</Text>
                <Button c={c} label={t('기기에서 파일 선택')} disabled={busy} onPress={() => void run(() => openPicker('device'))} />
                {Platform.OS === 'web' ? <Panel c={c}>
                  <Text style={[styles.caption, { color: c.muted }]}>{t('클라우드에서 JSON 파일을 다운로드한 뒤 위의 ‘기기에서 파일 선택’을 눌러 주세요.')}</Text>
                  <View style={s.transferActions}>
                    <Button c={c} style={s.transferAction} label={t('Google Drive 열기')} disabled={busy}
                      onPress={() => void run(() => Linking.openURL('https://drive.google.com/drive/my-drive'))} />
                    <Button c={c} style={s.transferAction} label={t('iCloud Drive 열기')} disabled={busy}
                      onPress={() => void run(() => Linking.openURL('https://www.icloud.com/iclouddrive/'))} />
                  </View>
                </Panel> : <Panel c={c}>
                  <Text style={[styles.caption, { color: c.muted }]}>{Platform.OS === 'android'
                    ? t('파일 선택 창의 ☰ 메뉴에서 Drive를 선택해 주세요. Drive가 보이지 않으면 Drive 앱에서 파일을 다운로드한 뒤 기기에서 선택할 수 있어요.')
                    : t('파일 선택 창의 ‘둘러보기 → 위치’에서 iCloud Drive를 선택해 주세요. iCloud Drive가 보이지 않으면 기기의 iCloud 설정을 확인해 주세요.')}</Text>
                  <Button c={c} label={Platform.OS === 'android' ? t('Google Drive 파일 선택') : t('iCloud Drive 파일 선택')}
                    disabled={busy} onPress={() => void run(() => openPicker('cloud'))} />
                </Panel>}
              </>}
              {exporting && !drivePending && <>
                <Button c={c} label={t('기기로 내보내기')} disabled={busy || !selected.length}
                  pressed={location === 'device'} onPress={() => setLocation('device')} />
                <Button c={c} label={t('외부로 내보내기 (클라우드)')} disabled={busy || !selected.length}
                  pressed={location === 'cloud'} onPress={() => setLocation('cloud')} />
                {location === 'cloud' ? <Panel c={c}>
                  {Platform.OS === 'android' && <>
                    <Text style={[styles.bodyText, { color: c.muted }]}>{t('Google Drive에 파일을 전달해요. Drive에서 폴더를 고르고 저장해 주세요.')}</Text>
                    <Button c={c} label="Google Drive" tone="primary" disabled={busy || !selected.length}
                      onPress={() => void run(() => openPicker('cloud', true))} />
                  </>}
                  {Platform.OS === 'ios' && <>
                    <Text style={[styles.bodyText, { color: c.muted }]}>{t('파일 앱의 위치에서 iCloud Drive를 선택해 주세요.')}</Text>
                    <Button c={c} label="iCloud Drive" tone="primary" disabled={busy || !selected.length}
                      onPress={() => void run(() => openPicker('cloud'))} />
                  </>}
                  {Platform.OS === 'web' && <Text style={[styles.bodyText, { color: c.muted }]}>{t('Google Drive와 iCloud로 내보내려면 휴대폰 앱에서 이용해 주세요.')}</Text>}
                </Panel> : location && <Panel c={c}>
                  <Text style={[styles.bodyText, { color: c.muted }]}>{t('선택한 위치 아래 ‘{0}’ 폴더에 저장해요.', TRANSFER_FOLDER)}</Text>
                  <Button c={c} label={t('저장 위치 열기')} tone="primary"
                    disabled={busy || !selected.length} onPress={() => void run(() => openPicker('device'))} />
                </Panel>}
              </>}
              {drivePending && <Panel c={c}>
                <Text style={[styles.bodyText, { color: c.muted }]}>{t('Google Drive에서 업로드를 마쳤다면 저장 완료를 확인해 주세요.')}</Text>
                <View style={styles.wrap}>
                  <Button c={c} label={t('Drive에 저장했어요')} tone="primary" disabled={busy} onPress={() => void run(async () => {
                    setDrivePending(false);
                    await recordSuccessfulExport(t('Google Drive에 저장한 날짜를 기록했어요.'));
                  })} />
                  <Button c={c} label={t('저장하지 않았어요')} disabled={busy} onPress={() => {
                    setDrivePending(false); setNotice(t('내보낸 날짜를 그대로 유지했어요.'));
                  }} />
                </View>
              </Panel>}
              {!exporting && rows.length > 0 && !results && <>
                <Text style={[styles.bodyText, { color: c.muted }]}>{t('선택한 항목은 새 습관으로 추가해요. 기존 습관은 그대로 남아요. 같은 이름은 바꿔 추가하거나 건너뛸 수 있어요.')}</Text>
                {rows.map(({ challenge, title, selected: checked }, i) => <Panel c={c} key={i}>
                  <Button c={c} label={challenge.title} accessibilityLabel={t('{0}번째 습관 {1}', i + 1, challenge.title)}
                    pressed={checked} tone="outline" disabled={busy}
                    onPress={() => updateRow(i, { selected: !checked })} />
                  <Text style={[styles.caption, { color: c.muted }]}>{t('일일 기록 {0}개 · 시작일 {1}', challenge.records.length, formatDate(challenge.startDate))}</Text>
                  {checked && <>
                    <Text style={[styles.caption, { color: c.ink }]}>{t('추가할 이름')}</Text>
                    <TextInput accessibilityLabel={t('{0}번째 습관 추가할 이름', i + 1)} maxLength={60} value={title}
                      editable={!busy} onChangeText={value => updateRow(i, { title: value })}
                      style={[styles.input, { color: c.ink, backgroundColor: c.bg,
                        borderColor: !validTransferTitle(title) || conflicts[i] ? c.danger : c.line }]} />
                    {!validTransferTitle(title) ? <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.danger }]}>
                      {habitTitleIssue(title)}
                    </Text> : conflicts[i] && <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.danger }]}>{t('같은 이름이에요. 이름을 바꾸지 않으면 건너뛰어요.')}</Text>}
                  </>}
                </Panel>)}
                <Button c={c} label={t('선택한 습관 가져오기')} tone="primary"
                  disabled={busy || !rows.some(row => row.selected) || rows.some(row => row.selected && !validTransferTitle(row.title))}
                  onPress={() => void run(saveSelection)} />
                <Button c={c} label={t('다른 파일 선택')} disabled={busy} onPress={() => { setRows([]); setNotice(''); }} />
              </>}
              {results && ([
                { status: 'added', label: t('추가된 항목') },
                { status: 'skipped', label: t('건너뛴 항목') },
                { status: 'failed', label: t('실패한 항목') },
              ] as const).map(group => {
                const matches = results.filter(item => item.status === group.status);
                return <Panel c={c} key={group.status}>
                  <Text style={[styles.section, { color: c.ink }]}>{t('{0} {1}개', group.label, matches.length)}</Text>
                  {matches.map((item, i) => <Text key={i} style={[styles.bodyText, { color: c.muted }]}>
                    {item.title}{item.note ? ` · ${item.note}` : ''}
                  </Text>)}
                </Panel>;
              })}
              {busy && <Text accessibilityLiveRegion="polite" style={[styles.bodyText, { color: c.muted }]}>{t('처리 중…')}</Text>}
              {!!notice && <Text accessibilityLiveRegion="polite" style={[styles.bodyText, { color: c.ink }]}>{notice}</Text>}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1 },
  dialogLayout: { flex: 1, alignItems: 'center', paddingHorizontal: 14, paddingVertical: 16 },
  dialog: { flex: 1, minHeight: 0, width: '100%', maxWidth: 620, borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
  transferActions: { flexDirection: 'row', gap: 8 },
  transferAction: { flex: 1, minWidth: 0, gap: 6 },
  history: { textAlign: 'center' },
  selectAll: { minHeight: CONTROL_HEIGHT.auxiliary, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  checkboxRow: {
    minHeight: CONTROL_HEIGHT.action, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  checkbox: { width: 22, height: 22, borderWidth: 1.5, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
});
