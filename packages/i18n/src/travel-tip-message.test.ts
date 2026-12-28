import { describe, expect, it } from 'vitest';
import { LOCALES } from './locales';
import { buildTravelTipNotice, tipVisitLabel, travelTipReasonText } from './travel-tip-message';

describe('travel tip notices', () => {
  it.each(LOCALES)('%s builds every notice kind with the title and reason', (locale) => {
    const url = 'https://example.test/az/tips/mine';
    for (const kind of ['hidden_auto', 'restored'] as const) {
      const m = buildTravelTipNotice(locale, { kind, title: 'Metro', url });
      expect(m.subject).toContain('Metro');
      expect(m.subject).not.toMatch(/\{\w+\}/);
      expect(m.url).toBe(url);
    }
    const reason = travelTipReasonText(locale, 'admin:dangerous');
    const m = buildTravelTipNotice(locale, { kind: 'hidden_admin', title: 'Metro', reason, url });
    expect(m.subject).toContain(reason);
    expect(m.subject).not.toMatch(/\{\w+\}/);
  });

  it('words stored reasons', () => {
    expect(travelTipReasonText('az', 'auto')).toBe(
      'Şikayətlərə görə gizlədilib. Admin yoxlayacaq.',
    );
    expect(travelTipReasonText('en', 'admin:link')).toBe('A link (in any form)');
    expect(travelTipReasonText('en', 'admin:suspended')).toMatch(/suspended/);
    expect(travelTipReasonText('en', 'admin:unknown')).toBe('Other');
  });

  it('labels the visit month in the UI language', () => {
    expect(tipVisitLabel('az', '2026-03')).toBe('mart 2026');
    expect(tipVisitLabel('en', '2026-03-01')).toBe('March 2026');
    expect(tipVisitLabel('ru', '2026-03')).toBe('март 2026');
    expect(tipVisitLabel('tr', '2026-12')).toBe('Aralık 2026');
  });
});
