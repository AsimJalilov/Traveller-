import { describe, expect, it } from 'vitest';
import { parseForm } from '../admin/admin';
import {
  canRequestJoin,
  canSeeContacts,
  joinRequestInputSchema,
  tripPlanInputSchema,
} from './plans';

const today = new Date('2026-12-13T10:00:00Z');
const base = {
  destinationCode: 'ge',
  city: ' Tbilisi ',
  startDate: '2027-01-10',
  endDate: '2027-01-15',
  spots: '2',
  budgetUsd: '',
  description: 'Hiking around Kazbegi and some wine tasting in Kakheti.',
};

describe('trip plan input', () => {
  it('normalizes a valid plan', () => {
    const r = parseForm(tripPlanInputSchema(today), base);
    expect(r.ok && r.data).toMatchObject({
      destinationCode: 'GE',
      city: 'Tbilisi',
      spots: 2,
      budgetUsd: null,
    });
  });
  it('rejects bad dates, sizes and short descriptions', () => {
    const r = parseForm(tripPlanInputSchema(today), {
      ...base,
      startDate: '2026-12-01',
      spots: '20',
      description: 'short',
      budgetUsd: '5',
    });
    expect(!r.ok && r.errors).toMatchObject({
      startDate: 'pastDate',
      spots: 'spots',
      description: 'description',
      budgetUsd: 'budget',
    });
    const order = parseForm(tripPlanInputSchema(today), { ...base, endDate: '2027-01-01' });
    expect(!order.ok && order.errors.endDate).toBe('endBeforeStart');
    const long = parseForm(tripPlanInputSchema(today), { ...base, endDate: '2027-04-01' });
    expect(!long.ok && long.errors.endDate).toBe('tooLong');
    const far = parseForm(tripPlanInputSchema(today), {
      ...base,
      startDate: '2028-06-01',
      endDate: '2028-06-05',
    });
    expect(!far.ok && far.errors.startDate).toBe('tooFar');
    // Starting today is fine.
    expect(parseForm(tripPlanInputSchema(today), { ...base, startDate: '2026-12-13' }).ok).toBe(
      true,
    );
  });
  it('requires a real join message', () => {
    expect(parseForm(joinRequestInputSchema, { message: 'hi' }).ok).toBe(false);
    expect(parseForm(joinRequestInputSchema, { message: 'Hi! I love hiking too.' }).ok).toBe(true);
  });
});

describe('join rules', () => {
  const plan = { ownerId: 'o', status: 'open' as const, endDate: new Date('2027-01-15') };
  it('decides who may ask to join', () => {
    expect(canRequestJoin(plan, 'u', null, today)).toBe('ok');
    expect(canRequestJoin(plan, 'o', null, today)).toBe('own');
    expect(canRequestJoin({ ...plan, status: 'full' }, 'u', null, today)).toBe('closed');
    expect(canRequestJoin({ ...plan, endDate: new Date('2026-12-01') }, 'u', null, today)).toBe(
      'past',
    );
    expect(canRequestJoin(plan, 'u', 'declined', today)).toBe('already');
  });
  it('shares contacts only after acceptance, between the two people', () => {
    const p = { ownerId: 'o' };
    expect(canSeeContacts('o', p, { requesterId: 'u', status: 'pending' })).toBe(false);
    expect(canSeeContacts('o', p, { requesterId: 'u', status: 'accepted' })).toBe(true);
    expect(canSeeContacts('u', p, { requesterId: 'u', status: 'accepted' })).toBe(true);
    expect(canSeeContacts('x', p, { requesterId: 'u', status: 'accepted' })).toBe(false);
  });
});
