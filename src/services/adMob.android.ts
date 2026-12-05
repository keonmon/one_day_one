import { useEffect, useState } from 'react';
import { TurboModuleRegistry } from 'react-native';
import type { AdMobState } from './adMob';

const RELEASE_BANNER_ID = 'ca-app-pub-1306615891601538/3889559252';
const useReleaseUnit = !__DEV__ && process.env.EXPO_PUBLIC_ADMOB_LIVE_ANDROID === '1';

async function prepareAds() {
  if (!TurboModuleRegistry.get('RNGoogleMobileAdsModule')) return null;
  const sdk = await import('react-native-google-mobile-ads');
  const consent = useReleaseUnit
    ? await sdk.AdsConsent.gatherConsent().catch(() => sdk.AdsConsent.getConsentInfo())
    : null;
  if (!consent || consent.canRequestAds) await sdk.default().initialize();
  return { sdk, consent };
}

let launch: ReturnType<typeof prepareAds> | undefined;

export function useAdMob(enabled: boolean): AdMobState {
  const [client, setClient] = useState<NonNullable<Awaited<ReturnType<typeof prepareAds>>>>();
  const [diagnostic, setDiagnostic] = useState('광고 SDK 초기화 중');

  useEffect(() => {
    if (!enabled || client) return;
    let mounted = true;
    launch ??= prepareAds().catch(error => {
      launch = undefined;
      throw error;
    });
    void launch.then(value => {
      if (!mounted) return;
      if (value) setClient(value);
      else if (__DEV__) setDiagnostic('현재 설치된 앱에 광고 SDK 없음');
    }).catch(error => {
      if (__DEV__) {
        if (mounted) setDiagnostic('광고 SDK 초기화 실패');
        console.warn('AdMob initialization failed', error);
      }
    });
    return () => { mounted = false; };
  }, [enabled, client]);

  if (!enabled) return {};
  if (!client) return { diagnostic: __DEV__ ? diagnostic : undefined };
  const { sdk, consent } = client;
  return {
    banner: !consent || consent.canRequestAds ? {
      Component: sdk.BannerAd,
      size: sdk.BannerAdSize.BANNER,
      unitId: useReleaseUnit ? RELEASE_BANNER_ID : sdk.TestIds.BANNER,
    } : undefined,
    openPrivacyOptions: consent?.privacyOptionsRequirementStatus === sdk.AdsConsentPrivacyOptionsRequirementStatus.REQUIRED
      ? async () => {
        const updated = await sdk.AdsConsent.showPrivacyOptionsForm();
        if (updated.canRequestAds) await sdk.default().initialize();
        setClient({ sdk, consent: updated });
      }
      : undefined,
  };
}
