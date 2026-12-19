import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { getLocales } from 'expo-localization';
import { getLanguagePreference, setLanguagePreference } from '../data/database';
import { getLanguage, getLocale, resolveDeviceLanguage, setLanguage, subscribeLanguage, type AppLanguage } from '../i18n';

function deviceLanguage() {
  return resolveDeviceLanguage(getLocales()[0]?.languageTag);
}

export function useAppLanguage() {
  const language = useSyncExternalStore(subscribeLanguage, getLanguage, getLanguage);
  const [preference, setPreference] = useState<AppLanguage | undefined>();
  const saved = useRef<AppLanguage | undefined>(undefined);
  const ready = useRef(false);

  const apply = useCallback((value: AppLanguage | undefined) => {
    saved.current = value;
    ready.current = true;
    setLanguage(value ?? deviceLanguage());
    setPreference(value);
  }, []);

  const restoreLanguage = useCallback(async () => {
    apply(await getLanguagePreference());
  }, [apply]);

  const selectLanguage = useCallback(async (value: AppLanguage | undefined) => {
    await setLanguagePreference(value);
    apply(value);
  }, [apply]);

  useEffect(() => {
    const update = () => { if (ready.current && saved.current === undefined) setLanguage(deviceLanguage()); };
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') update(); });
    if (Platform.OS === 'web') window.addEventListener('languagechange', update);
    return () => {
      subscription.remove();
      if (Platform.OS === 'web') window.removeEventListener('languagechange', update);
    };
  }, []);
  useEffect(() => {
    if (Platform.OS === 'web') document.documentElement.lang = getLocale();
  }, [language]);

  return { language, languagePreference: preference, restoreLanguage, selectLanguage };
}
