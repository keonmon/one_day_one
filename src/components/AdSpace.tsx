import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { AdMobState } from '../services/adMob';
import { styles, type Palette } from './ui';

const BANNER_WIDTH = 320;
const BANNER_HEIGHT = 50;

export function AdSpace({ c, banner, diagnostic }: {
  c: Palette; banner?: AdMobState['banner']; diagnostic?: string;
}) {
  const [fitsBanner, setFitsBanner] = useState(false);

  return (
    <View style={s.bannerSlot} onLayout={event => setFitsBanner(event.nativeEvent.layout.width >= BANNER_WIDTH)}>
      {banner && fitsBanner
        ? <LoadedBanner key={banner.unitId} banner={banner} c={c} />
        : <AdPlaceholder c={c} message={diagnostic} />}
    </View>
  );
}

function LoadedBanner({ banner, c }: {
  banner: NonNullable<AdMobState['banner']>; c: Palette;
}) {
  const [loaded, setLoaded] = useState(false);
  const [loadMessage, setLoadMessage] = useState('테스트 배너 요청 중');
  const { Component, size, unitId } = banner;
  return (
    <>
      <Component unitId={unitId} size={size}
        onAdLoaded={({ height }) => {
          setLoaded(height > 0);
          if (__DEV__ && height <= 0) setLoadMessage('광고 응답 수신 · 배너 높이 0');
        }}
        onSizeChange={({ height }) => { if (height > 0) setLoaded(true); }}
        onAdFailedToLoad={error => {
          if (__DEV__) {
            setLoadMessage(`테스트 배너 로드 실패 · ${error.reason ?? error.code ?? 'unknown'}`);
            console.warn('AdMob banner load failed', error);
          }
        }} />
      {!loaded && <AdPlaceholder c={c} message={__DEV__ ? loadMessage : undefined} />}
    </>
  );
}

function AdPlaceholder({ c, message = '광고 영역' }: { c: Palette; message?: string }) {
  return (
    <View accessibilityLabel={message} accessibilityLiveRegion="polite" pointerEvents="none"
      style={[s.placeholder, { borderColor: c.line, backgroundColor: c.surface }]}>
      <Text style={[styles.caption, { color: c.muted }]}>{message}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  bannerSlot: { width: '100%', maxWidth: BANNER_WIDTH, height: BANNER_HEIGHT, alignSelf: 'center',
    alignItems: 'center', justifyContent: 'center' },
  placeholder: { ...StyleSheet.absoluteFill, borderWidth: 1, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center' },
});
