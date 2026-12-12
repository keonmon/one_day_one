import { useCallback, useEffect, useState } from 'react';
import { AppState, TurboModuleRegistry } from 'react-native';
import type { AdMobState } from './adMob';

const RELEASE_BANNER_ID = 'ca-app-pub-1306615891601538/3889559252';
const useReleaseUnit = !__DEV__ && process.env.EXPO_PUBLIC_ADMOB_LIVE_ANDROID === '1';

function canRequestAds(consent: { canRequestAds: boolean } | null) {
  return !useReleaseUnit || consent?.canRequestAds === true;
}

async function prepareAds() {
  if (!TurboModuleRegistry.get('RNGoogleMobileAdsModule')) return null;
  const sdk = await import('react-native-google-mobile-ads');
  const consent = useReleaseUnit
    ? await sdk.AdsConsent.gatherConsent().catch(() => sdk.AdsConsent.getConsentInfo())
    : null;
  if (canRequestAds(consent)) await sdk.default().initialize();
  return { sdk, consent };
}

let launch: ReturnType<typeof prepareAds> | undefined;

export function useAdMob(enabled: boolean): AdMobState {
  const [client, setClient] = useState<NonNullable<Awaited<ReturnType<typeof prepareAds>>>>();
  const [initializationFailed, setInitializationFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retryInitialization = useCallback(() => {
    setInitializationFailed(false);
    setAttempt(value => value + 1);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let mounted = true;
    launch ??= prepareAds().catch(error => {
      launch = undefined;
      throw error;
    });
    void launch.then(value => {
      if (!mounted) return;
      setInitializationFailed(false);
      if (value) setClient(value);
    }).catch(error => {
      if (mounted) {
        setClient(undefined);
        setInitializationFailed(true);
      }
      if (__DEV__) {
        console.warn('AdMob initialization failed', error);
      }
    });
    return () => { mounted = false; };
  }, [enabled, attempt]);

  useEffect(() => {
    if (!enabled || !initializationFailed) return;
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') retryInitialization();
    });
    return () => subscription.remove();
  }, [enabled, initializationFailed, retryInitialization]);

  if (!enabled) return {};
  if (!client) return initializationFailed ? { retryInitialization } : {};
  const { sdk, consent } = client;
  return {
    banner: canRequestAds(consent) ? {
      Component: sdk.BannerAd,
      size: sdk.BannerAdSize.BANNER,
      unitId: useReleaseUnit ? RELEASE_BANNER_ID : sdk.TestIds.BANNER,
    } : undefined,
    openPrivacyOptions: consent?.privacyOptionsRequirementStatus === sdk.AdsConsentPrivacyOptionsRequirementStatus.REQUIRED
      ? async () => {
        try {
          const updated = await sdk.AdsConsent.showPrivacyOptionsForm();
          if (canRequestAds(updated)) await sdk.default().initialize();
          const next = { sdk, consent: updated };
          launch = Promise.resolve(next);
          setClient(next);
        } catch (error) {
          launch = undefined;
          setClient(undefined);
          setInitializationFailed(true);
          throw error;
        }
      }
      : undefined,
  };
}
