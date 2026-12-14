import { describe, expect, it } from 'vitest';
import { VISA_TYPES, isValidSourceUrl, needsReview } from '@travelapp/core';
import {
  RULE_SOURCE_URL,
  SEED_SOURCE_URL,
  SEED_VERIFIED_AT,
  azPassportRules,
  countries,
  guides,
} from '../src/fixtures/seed-data';

const codes = new Set(countries.map((c) => c.code));

describe('seed data integrity', () => {
  it('has unique country codes, iso3 and slugs', () => {
    expect(codes.size).toBe(countries.length);
    expect(new Set(countries.map((c) => c.iso3)).size).toBe(countries.length);
    expect(new Set(countries.map((c) => c.slug)).size).toBe(countries.length);
  });

  it('uses URL-safe slugs', () => {
    for (const c of countries) expect(c.slug).toMatch(/^[a-z0-9-]+$/);
  });

  it('references only known destinations with valid visa types', () => {
    for (const r of azPassportRules) {
      expect(codes.has(r.destination)).toBe(true);
      expect(VISA_TYPES).toContain(r.type);
    }
  });

  it('has guides for known countries, with tips in all 4 locales', () => {
    for (const g of guides) {
      expect(codes.has(g.countryCode)).toBe(true);
      for (const l of ['az', 'en', 'ru', 'tr'] as const)
        expect(g.tips[l].length).toBeGreaterThan(0);
    }
  });

  it('has the full AZ passport table with https sources and known 2026 rules', () => {
    expect(azPassportRules.length).toBeGreaterThan(180);
    expect(new Set(azPassportRules.map((r) => r.destination)).size).toBe(azPassportRules.length);
    expect(azPassportRules.some((r) => r.destination === 'AZ')).toBe(false);
    expect(isValidSourceUrl(RULE_SOURCE_URL)).toBe(true);
    for (const r of azPassportRules) if (r.evisaUrl) expect(r.evisaUrl).toMatch(/^https:\/\//);
    const rule = (c: string) => azPassportRules.find((r) => r.destination === c);
    expect(rule('CO')?.type).toBe('visa_free');
    expect(rule('CN')?.type).toBe('visa_free');
    expect(rule('DE')?.type).toBe('visa_required');
  });

  it('marks sample data as needing review and uses a valid source URL', () => {
    expect(needsReview(SEED_VERIFIED_AT)).toBe(true);
    expect(isValidSourceUrl(SEED_SOURCE_URL)).toBe(true);
  });
});
