import { describe, expect, it } from 'vitest';
import { LOCALES, getMessages } from '@travelapp/i18n';
import { accountLinks, activeTab, guideLinks, mainTabs } from './nav';

const t = getMessages('az');
const on = { holidays: true, discountCodes: true, tips: true, bestTime: true };

describe('mainTabs', () => {
  it('is the owner order: Kəşf et · Viza · Axtarış · Səfərlər · Qiymətlər', () => {
    const tabs = mainTabs('/az', t.nav);
    expect(tabs.map((x) => x.label)).toEqual([
      'Kəşf et',
      'Viza',
      'Axtarış',
      'Səfərlər',
      'Qiymətlər',
    ]);
    expect(tabs.map((x) => x.href)).toEqual([
      '/az',
      '/az/visa',
      '/az/search',
      '/az/trips',
      '/az/alerts',
    ]);
  });
  it('has a short label in every language', () => {
    for (const l of LOCALES)
      for (const tab of mainTabs(`/${l}`, getMessages(l).nav))
        expect(tab.label.length, `${l} ${tab.key}`).toBeLessThanOrEqual(11);
  });
});

describe('activeTab', () => {
  it('maps pages to their section', () => {
    expect(activeTab('/az', '/az')).toBe('explore');
    expect(activeTab('/az/country/georgia', '/az')).toBe('explore');
    expect(activeTab('/az/holidays/x', '/az')).toBe('explore');
    expect(activeTab('/az/compensation', '/az')).toBe('explore');
    expect(activeTab('/az/visa/france', '/az')).toBe('visa');
    expect(activeTab('/az/search', '/az')).toBe('search');
    expect(activeTab('/az/calendar', '/az')).toBe('search');
    expect(activeTab('/az/trips/abc', '/az')).toBe('trips');
    expect(activeTab('/az/expenses/join', '/az')).toBe('trips');
    expect(activeTab('/az/bookings', '/az')).toBe('trips');
    expect(activeTab('/az/alerts/1', '/az')).toBe('alerts');
  });
  it('marks no section for account pages and other locales', () => {
    expect(activeTab('/az/profile', '/az')).toBeNull();
    expect(activeTab('/az/compensation/claims', '/az')).toBeNull();
    expect(activeTab('/az/sign-in', '/az')).toBeNull();
    expect(activeTab('/en/visa', '/az')).toBeNull();
    expect(activeTab('/azx', '/az')).toBeNull();
  });
  it('does not confuse prefixes', () => {
    expect(activeTab('/az/visa-guide', '/az')).toBe('explore');
    expect(activeTab('/az/transit', '/az')).toBe('visa');
    expect(activeTab('/az/tripsx', '/az')).toBe('explore');
  });
});

describe('hub links', () => {
  it('lists every feature without a tab, respecting kill switches', () => {
    const all = guideLinks('/az', t, on).map((l) => l.key);
    expect(all).toEqual([
      'holidays',
      'transit',
      'calendar',
      'best-time',
      'tips',
      'discount-codes',
      'buddy',
      'compensation',
    ]);
    const off = guideLinks('/az', t, {
      holidays: false,
      discountCodes: false,
      tips: false,
      bestTime: false,
      transit: false,
    }).map((l) => l.key);
    expect(off).toEqual(['calendar', 'buddy', 'compensation']);
  });
  it('keeps the former account-menu pages one tap away', () => {
    expect(accountLinks('/az', t).map((l) => l.href)).toEqual([
      '/az/passport',
      '/az/reminders',
      '/az/bookings',
      '/az/compensation/claims',
      '/az/expenses/join',
    ]);
    const withMap = accountLinks('/az', t, { value: '4 ölkə' });
    expect(withMap[0]).toMatchObject({ href: '/az/travel-map', value: '4 ölkə' });
  });
  it('has a label for every link in every language', () => {
    for (const l of LOCALES) {
      const m = getMessages(l);
      for (const link of [...guideLinks(`/${l}`, m, on), ...accountLinks(`/${l}`, m)])
        expect(link.label.trim().length, `${l} ${link.key}`).toBeGreaterThan(0);
    }
  });
});
