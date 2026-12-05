import type { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';

export type AdMobState = {
  banner?: { Component: typeof BannerAd; size: BannerAdSize; unitId: string };
  diagnostic?: string;
  openPrivacyOptions?: () => Promise<void>;
};

export function useAdMob(_enabled: boolean): AdMobState {
  return {};
}
