'use client';

import { createContext, useContext } from 'react';
import type { Locale, Messages } from '@travelapp/i18n';

const Ctx = createContext<{ locale: Locale; t: Messages['airportField'] } | null>(null);

/** Gives every AirportField the UI language and its few strings (set once in the layout). */
export function AirportFieldProvider({
  locale,
  t,
  children,
}: {
  locale: Locale;
  t: Messages['airportField'];
  children: React.ReactNode;
}) {
  return <Ctx.Provider value={{ locale, t }}>{children}</Ctx.Provider>;
}

export function useAirportFieldContext() {
  const v = useContext(Ctx);
  if (!v) throw new Error('AirportField needs AirportFieldProvider');
  return v;
}
