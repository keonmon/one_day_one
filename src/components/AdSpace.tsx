import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { AdMobState } from '../services/adMob';

const BANNER_WIDTH = 320;
const BANNER_HEIGHT = 50;

export function AdSpace({ banner, width }: { banner?: AdMobState['banner']; width: number }) {
  if (!banner || width < BANNER_WIDTH) return null;
  return <BannerSlot key={banner.unitId} banner={banner} />;
}

function BannerSlot({ banner }: { banner: NonNullable<AdMobState['banner']> }) {
  const [loaded, setLoaded] = useState(false);
  const { Component, size, unitId } = banner;
  return (
    <View style={[s.slot, { height: loaded ? BANNER_HEIGHT + 12 : 0 }]}
      pointerEvents={loaded ? 'auto' : 'none'} accessibilityElementsHidden={!loaded}
      importantForAccessibility={loaded ? 'auto' : 'no-hide-descendants'}>
      <View style={s.banner}>
        <Component unitId={unitId} size={size} onAdLoaded={() => setLoaded(true)} onAdFailedToLoad={error => {
          setLoaded(false);
          if (__DEV__) console.warn('AdMob banner load failed', error);
        }} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  slot: { width: BANNER_WIDTH, alignSelf: 'center', overflow: 'hidden' },
  banner: { position: 'absolute', top: 6, left: 0, width: BANNER_WIDTH, height: BANNER_HEIGHT },
});
