import { describe, expect, it } from 'vitest';
import {
  applicationUpdateSchema,
  applyApplicationUpdate,
  dueApplicationReminders,
  trackerStep,
} from './tracker';

const base = {
  documentsReadyAt: null,
  appointmentBookedAt: null,
  appointmentDate: null,
  appliedAt: null,
  decision: 'pending' as const,
  decisionAt: null,
  remindAppointment: true,
};
const now = new Date('2027-02-01T08:00:00Z');

describe('trackerStep', () => {
  it('shows the next step and "step n of 4"', () => {
    expect(trackerStep(base)).toMatchObject({ next: 'documents', number: 1, total: 4 });
    expect(trackerStep({ ...base, documentsReadyAt: now })).toMatchObject({
      next: 'appointment',
      number: 2,
    });
    expect(
      trackerStep({ ...base, documentsReadyAt: now, appointmentBookedAt: now, appliedAt: now }),
    ).toMatchObject({
      next: 'decision',
      number: 4,
    });
    expect(trackerStep({ ...base, decision: 'approved' })).toMatchObject({ next: null, number: 4 });
  });
});

describe('applyApplicationUpdate', () => {
  it('stores step dates and the appointment date only', () => {
    const next = applyApplicationUpdate(
      base,
      applicationUpdateSchema.parse({
        documentsReady: true,
        appointmentBooked: true,
        appointmentDate: '2027-02-10',
      }),
      now,
    );
    expect(next.documentsReadyAt).toEqual(now);
    expect(next.appointmentDate).toEqual(new Date('2027-02-10T00:00:00Z'));
    const again = applyApplicationUpdate(
      { ...base, ...next },
      { documentsReady: true },
      new Date('2027-03-01'),
    );
    expect(again.documentsReadyAt).toEqual(now); // first date kept
    expect(
      applyApplicationUpdate({ ...base, ...next }, { documentsReady: false }, now).documentsReadyAt,
    ).toBeNull();
    expect(applyApplicationUpdate(base, { decision: 'refused' }, now).decisionAt).toEqual(now);
  });
  it('refuses unknown fields such as reference numbers', () => {
    expect(applicationUpdateSchema.safeParse({ referenceNumber: 'ABC123' }).success).toBe(false);
    expect(applicationUpdateSchema.safeParse({ appointmentDate: '2027-02-10T09:30' }).success).toBe(
      false,
    );
  });
});

describe('dueApplicationReminders', () => {
  const app = {
    ...base,
    appointmentBookedAt: now,
    appointmentDate: new Date('2027-02-10T00:00:00Z'),
  };
  it('is due from 09:00 Baku the day before, once', () => {
    expect(dueApplicationReminders(app, new Date('2027-02-09T04:59:00Z'))).toEqual([]);
    expect(dueApplicationReminders(app, new Date('2027-02-09T05:00:00Z'))).toEqual([
      { kind: 'appointment_tomorrow', step: '2027-02-10' },
    ]);
    expect(
      dueApplicationReminders(
        app,
        new Date('2027-02-09T10:00:00Z'),
        new Set(['appointment_tomorrow:2027-02-10']),
      ),
    ).toEqual([]);
    expect(
      dueApplicationReminders(
        { ...app, remindAppointment: false },
        new Date('2027-02-09T06:00:00Z'),
      ),
    ).toEqual([]);
    expect(dueApplicationReminders(app, new Date('2027-02-08T06:00:00Z'))).toEqual([]);
  });
});
