import { getLocales } from 'expo-localization';
import * as SecureStore from 'expo-secure-store';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { MESSAGES, isLocale, pickLocale, type Locale, type Messages } from './i18n-core';
import { setColorScheme } from './theme';

interface I18n {
  locale: Locale;
  t: Messages;
  setLocale: (l: Locale) => void;
  /** Current appearance; changes re-render every screen (theme colours are read in render). */
  scheme: 'light' | 'dark';
}

const LOCALE_KEY = 'locale';
const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() =>
    pickLocale(getLocales().map((l) => l.languageTag)),
  );
  useEffect(() => {
    SecureStore.getItemAsync(LOCALE_KEY)
      .then((saved) => {
        if (isLocale(saved)) setLocaleState(saved);
      })
      .catch(() => undefined);
  }, []);
  // Light / dark: theme colours are read while rendering, so a new appearance gives a new
  // context value and every screen (all call useI18n) renders again with the new colours.
  const scheme = useColorScheme();
  setColorScheme(scheme);
  const value = useMemo<I18n>(
    () => ({
      locale,
      t: MESSAGES[locale],
      setLocale: (l) => {
        setLocaleState(l);
        SecureStore.setItemAsync(LOCALE_KEY, l).catch(() => undefined);
      },
      scheme: scheme === 'dark' ? 'dark' : 'light',
    }),
    [locale, scheme],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error('useI18n outside I18nProvider');
  return v;
}
