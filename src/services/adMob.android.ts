import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, TurboModuleRegistry } from 'react-native';
import type { AdMobState } from './adMob';

const RELEASE_BANNER_ID = 'ca-app-pub-1306615891601538/3889559252';
const useReleaseUnit = !__DEV__ && process.env.EXPO_PUBLIC_ADMOB_LIVE_ANDROID === '1';
type AdsSdk = typeof import('react-native-google-mobile-ads');
type ConsentInfo = Awaited<ReturnType<AdsSdk['AdsConsent']['getConsentInfo']>>;

function canRequestAds(consent: { canRequestAds: boolean } | null) {
  return !useReleaseUnit || consent?.canRequestAds === true;
}

let initialization: Promise<void> | undefined;

function initializeAds(sdk: AdsSdk) {
  initialization ??= sdk.default().initialize().then(() => undefined).catch(error => {
    initialization = undefined;
    throw error;
  });
  return initialization;
}

async function prepareAds() {
  if (!TurboModuleRegistry.get('RNGoogleMobileAdsModule')) return null;
  const sdk = await import('react-native-google-mobile-ads');
  let consent: ConsentInfo | null = null;
  let consentNeedsRetry = false;
  if (useReleaseUnit) {
    try {
      consent = await sdk.AdsConsent.gatherConsent();
    } catch {
      // UMP may allow requests using the previous session's consent information.
      consent = await sdk.AdsConsent.getConsentInfo();
      consentNeedsRetry = true;
    }
  }
  if (canRequestAds(consent)) await initializeAds(sdk);
  return { sdk, consent, consentNeedsRetry };
}

let launch: ReturnType<typeof prepareAds> | undefined;

export function useAdMob(enabled: boolean): AdMobState {
  const [client, setClient] = useState<NonNullable<Awaited<ReturnType<typeof prepareAds>>>>();
  const [initializationFailed, setInitializationFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [privacyOptionsOpen, setPrivacyOptionsOpen] = useState(false);
  const changingPrivacy = useRef(false);
  const needsRetry = initializationFailed || client?.consentNeedsRetry === true;
  const retryInitialization = useCallback(() => {
    if (changingPrivacy.current) return;
    launch = undefined;
    setClient(undefined);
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
    if (!enabled || !needsRetry) return;
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') retryInitialization();
    });
    return () => subscription.remove();
  }, [enabled, needsRetry, retryInitialization]);

  if (!enabled) return {};
  if (!client) return initializationFailed ? { retryInitialization } : {};
  const { sdk, consent } = client;
  return {
    banner: !privacyOptionsOpen && canRequestAds(consent) ? {
      Component: sdk.BannerAd,
      size: sdk.BannerAdSize.BANNER,
      unitId: useReleaseUnit ? RELEASE_BANNER_ID : sdk.TestIds.BANNER,
    } : undefined,
    retryInitialization: needsRetry ? retryInitialization : undefined,
    openPrivacyOptions: consent?.privacyOptionsRequirementStatus === sdk.AdsConsentPrivacyOptionsRequirementStatus.REQUIRED
      ? async () => {
        if (changingPrivacy.current) return;
        changingPrivacy.current = true;
        setPrivacyOptionsOpen(true);
        try {
          const updated = await sdk.AdsConsent.showPrivacyOptionsForm();
          if (canRequestAds(updated)) await initializeAds(sdk);
          const next = { sdk, consent: updated, consentNeedsRetry: false };
          launch = Promise.resolve(next);
          setClient(next);
        } catch (error) {
          launch = undefined;
          setClient(undefined);
          setInitializationFailed(true);
          throw error;
        } finally {
          changingPrivacy.current = false;
          setPrivacyOptionsOpen(false);
        }
      }
      : undefined,
  };
}
