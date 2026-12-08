import React, { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import type { AdMobState } from '../services/adMob';

const BANNER_WIDTH = 320;
const BANNER_HEIGHT = 50;
const REFRESH_INTERVAL_MS = 60_000;

export function AdSpace({ banner, width, screen, covered }: {
  banner?: AdMobState['banner']; width: number; screen: string; covered: boolean;
}) {
  if (!banner || width < BANNER_WIDTH) return null;
  return <ForegroundBanner key={banner.unitId} banner={banner} screen={screen} covered={covered} />;
}

type Banner = NonNullable<AdMobState['banner']>;

function ForegroundBanner({ banner, screen, covered }: { banner: Banner; screen: string; covered: boolean }) {
  const [activity, setActivity] = useState(() => ({ active: AppState.currentState === 'active', resumes: 0 }));
  const [started, setStarted] = useState(activity.active && !covered);
  useEffect(() => {
    let wasBackgrounded = false;
    function update(state: typeof AppState.currentState) {
      const active = state === 'active';
      if (state === 'background') wasBackgrounded = true;
      const resumed = active && wasBackgrounded;
      if (active) wasBackgrounded = false;
      setActivity(current => ({ active, resumes: current.resumes + Number(resumed) }));
    }
    const subscription = AppState.addEventListener('change', update);
    update(AppState.currentState);
    return () => subscription.remove();
  }, []);

  const visible = activity.active && !covered;
  useEffect(() => { if (visible) setStarted(true); }, [visible]);
  return started || visible ? <BannerSlot banner={banner} screen={screen} visible={visible} resumes={activity.resumes} /> : null;
}

function BannerSlot({ banner, screen, visible, resumes }: { banner: Banner; screen: string; visible: boolean; resumes: number }) {
  const [visit, setVisit] = useState({ screen, id: 0 });
  const [loadedVisit, setLoadedVisit] = useState<number>();
  const [settledRequests, setSettledRequests] = useState(0);
  const ad = useRef<React.ComponentRef<Banner['Component']>>(null);
  // Mounting the SDK banner starts the first request automatically.
  const pending = useRef(true);
  const lastRequest = useRef({ visitId: visit.id, resumes });

  // A return to the same screen is a new visit, even if the previous ad is still loading.
  if (visit.screen !== screen) setVisit({ screen, id: visit.id + 1 });
  const visitId = visit.id;
  const loaded = loadedVisit === visitId;

  useEffect(() => {
    if (!visible || pending.current) return;
    function request() {
      if (AppState.currentState !== 'active' || !ad.current || pending.current) return;
      pending.current = true;
      lastRequest.current = { visitId, resumes };
      ad.current.load();
    }
    if (lastRequest.current.visitId !== visitId || lastRequest.current.resumes !== resumes) {
      request();
      return;
    }
    const timer = setTimeout(request, REFRESH_INTERVAL_MS);
    return () => clearTimeout(timer);
  }, [settledRequests, visitId, visible, resumes]);

  function settleRequest(success: boolean) {
    pending.current = false;
    setLoadedVisit(success ? lastRequest.current.visitId : undefined);
    setSettledRequests(count => count + 1);
  }

  const { Component, size, unitId } = banner;
  return (
    <View style={[s.slot, { height: loaded ? BANNER_HEIGHT + 12 : 0 }]}
      pointerEvents={loaded ? 'auto' : 'none'} accessibilityElementsHidden={!loaded}
      importantForAccessibility={loaded ? 'auto' : 'no-hide-descendants'}>
      <View style={s.banner}>
        <Component ref={ad} unitId={unitId} size={size} onAdLoaded={() => settleRequest(true)} onAdFailedToLoad={error => {
          settleRequest(false);
          if (__DEV__) console.warn('AdMob banner load failed', error);
        }} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  slot: { width: BANNER_WIDTH, flexShrink: 0, alignSelf: 'center', overflow: 'hidden' },
  banner: { position: 'absolute', top: 6, left: 0, width: BANNER_WIDTH, height: BANNER_HEIGHT },
});
