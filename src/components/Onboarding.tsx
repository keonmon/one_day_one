import React, { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ONBOARDING_PAGES } from '../content/onboarding';
import { Pager, type PagerHandle } from './Pager';
import { Button, styles, WarmPanel, type Palette } from './ui';

export function Onboarding({ c, width, onFinish, preview = false }: { c: Palette; width: number; onFinish: () => Promise<void>; preview?: boolean }) {
  const pager = useRef<PagerHandle>(null);
  const completing = useRef(false);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const last = ONBOARDING_PAGES.length - 1;

  async function finish() {
    if (completing.current) return;
    completing.current = true;
    setBusy(true);
    try { await onFinish(); }
    catch { setError('설정을 저장하지 못했어요. 다시 시도해 주세요.'); }
    finally { completing.current = false; setBusy(false); }
  }

  return (
    <>
      <View style={styles.toolbar}>
        <Text style={[s.brand, { color: c.ink }]}>ONE DAY ONE</Text>
        <Button c={c} label={preview ? '미리보기 닫기' : '건너뛰기'} disabled={busy} onPress={finish} />
      </View>
      <Pager ref={pager} width={width} onPage={setIndex}>
        {ONBOARDING_PAGES.map(page => (
          <ScrollView key={page.title} nestedScrollEnabled style={{ flex: 1 }} contentContainerStyle={s.content}>
            <WarmPanel c={c} style={s.hero}>
              <Text accessibilityRole="header" style={[s.title, { color: c.ink }]}>{page.title}</Text>
              <Text style={[styles.bodyText, { color: c.muted }]}>{page.body}</Text>
            </WarmPanel>
            <Text style={[styles.section, { color: c.accent }]}>{page.accent}</Text>
          </ScrollView>
        ))}
      </Pager>
      <View style={s.footer}>
        <View style={[styles.row, { justifyContent: 'center' }]} accessibilityLabel={`${index + 1}/${last + 1} 단계`}>
          {ONBOARDING_PAGES.map((page, i) => <View key={page.title} style={{ height: 6, borderRadius: 3, width: index === i ? 22 : 6, backgroundColor: index === i ? c.accent : c.line }} />)}
        </View>
        {!!error && <Text accessibilityLiveRegion="polite" style={{ color: c.danger }}>{error}</Text>}
        <View style={styles.row}>
          {index > 0 && <Button c={c} label="이전" onPress={() => pager.current?.goTo(index - 1)} />}
          <Button c={c} label={index === last ? preview ? '설정으로 돌아가기' : '시작하기' : '다음'} tone="primary" disabled={busy} style={{ flex: 1 }}
            onPress={index === last ? finish : () => pager.current?.goTo(index + 1)} />
        </View>
      </View>
    </>
  );
}

const s = StyleSheet.create({
  brand: { fontSize: 13, fontWeight: '800', letterSpacing: 1.7 },
  content: { flexGrow: 1, justifyContent: 'center', padding: 20, gap: 18 },
  hero: { padding: 24, paddingVertical: 32, gap: 18, borderRadius: 28 },
  title: { fontSize: 36, fontWeight: '800', letterSpacing: -1 },
  footer: { padding: 16, gap: 14 },
});
