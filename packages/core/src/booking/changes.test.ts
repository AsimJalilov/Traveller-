import { describe, expect, it } from 'vitest';
import {
  AIRLINE_CHANGE_EVENT,
  DuffelBookingChangeProvider,
  MockBookingChangeProvider,
  createBookingChangeProvider,
  mapDuffelChange,
  parseDuffelWebhook,
  signDuffelWebhook,
  verifyDuffelSignature,
} from './changes';

const slice = (dep: string, num = '8023') => ({
  duration: 'PT2H30M',
  segments: [
    {
      origin: { iata_code: 'GYD' },
      destination: { iata_code: 'IST' },
      departing_at: dep,
      arriving_at: '2027-01-05T11:30:00',
      marketing_carrier: { iata_code: 'J2' },
      marketing_carrier_flight_number: num,
    },
  ],
});

describe('Duffel webhook signature', () => {
  const secret = 'whsec_test';
  const body = JSON.stringify({ data: { id: 'wev_1', type: AIRLINE_CHANGE_EVENT } });
  const now = new Date('2027-01-01T10:00:00Z');
  it('accepts a correct signature and rejects the rest', () => {
    const h = signDuffelWebhook(body, secret, now);
    expect(verifyDuffelSignature(body, h, secret, now)).toBe(true);
    expect(verifyDuffelSignature(`${body} `, h, secret, now)).toBe(false);
    expect(verifyDuffelSignature(body, h, 'other', now)).toBe(false);
    expect(verifyDuffelSignature(body, null, secret, now)).toBe(false);
    expect(verifyDuffelSignature(body, 't=1,v1=zz', secret, now)).toBe(false);
    expect(verifyDuffelSignature(body, h, secret, new Date(now.getTime() + 6 * 60_000))).toBe(
      false,
    );
    expect(verifyDuffelSignature(body, h, '', now)).toBe(false);
  });
});

describe('Duffel changes', () => {
  it('maps changes and webhook payloads', () => {
    const c = mapDuffelChange({
      id: 'aic_1',
      order_id: 'ord_1',
      removed: [slice('2027-01-05T10:00:00')],
      added: [slice('2027-01-05T14:00:00', '8025')],
      action_taken: null,
      created_at: '2027-01-01T00:00:00Z',
    });
    expect(c).toMatchObject({ kind: 'schedule_change', orderId: 'ord_1', actionTaken: null });
    expect(c?.added[0]?.segments[0]?.flightNumber).toBe('J28025');
    expect(mapDuffelChange({ id: 'aic_2', order_id: 'ord_1', removed: [slice('x')] })?.kind).toBe(
      'cancellation',
    );
    expect(mapDuffelChange({ id: 'aic_3' })).toBeNull();
    const p = parseDuffelWebhook({
      data: {
        id: 'wev_1',
        type: AIRLINE_CHANGE_EVENT,
        object: { id: 'aic_1', order_id: 'ord_9', added: [], removed: [slice('x')] },
      },
    });
    expect(p).toMatchObject({ eventId: 'wev_1', type: AIRLINE_CHANGE_EVENT, orderId: 'ord_9' });
    expect(p.change?.kind).toBe('cancellation');
    expect(
      parseDuffelWebhook({ id: 'wev_2', type: 'order.created', data: { object: { id: 'ord_5' } } }),
    ).toMatchObject({ orderId: 'ord_5', change: null, type: 'order.created' });
    expect(parseDuffelWebhook(null)).toMatchObject({ orderId: null, type: null });
  });

  it('reads changes by order id (mocked HTTP)', async () => {
    let url = '';
    const p = new DuffelBookingChangeProvider('duffel_test_x', (async (u: string) => {
      url = u;
      return new Response(
        JSON.stringify({
          data: [{ id: 'aic_1', order_id: 'ord_1', removed: [slice('x')], added: [] }],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch);
    const list = await p.listChanges('ord_1');
    expect(url).toBe('https://api.duffel.com/air/airline_initiated_changes?order_id=ord_1');
    expect(list).toHaveLength(1);
  });

  it('mock changes only with a scenario and a mock order', async () => {
    const itinerary = [
      {
        durationMinutes: 150,
        segments: [
          {
            from: 'GYD',
            to: 'IST',
            departAt: '2027-01-05T06:00:00.000Z',
            arriveAt: '2027-01-05T08:30:00.000Z',
            carrier: 'J2',
            flightNumber: 'J28023',
          },
        ],
      },
    ];
    expect(
      await new MockBookingChangeProvider(null).listChanges('mock_ord_1', { itinerary }),
    ).toEqual([]);
    const [c] = await new MockBookingChangeProvider('schedule_change').listChanges('mock_ord_1', {
      itinerary,
    });
    expect(c?.added[0]?.segments[0]).toMatchObject({
      departAt: '2027-01-05T10:00:00.000Z',
      flightNumber: 'J28025',
    });
    const [x] = await new MockBookingChangeProvider('cancellation').listChanges('mock_ord_1', {
      itinerary,
    });
    expect(x?.kind).toBe('cancellation');
    expect(
      await new MockBookingChangeProvider('cancellation').listChanges('ord_1', { itinerary }),
    ).toEqual([]);
    expect(createBookingChangeProvider({})?.name).toBe('mock');
    expect(createBookingChangeProvider({ BOOKING_PROVIDER: 'off' })).toBeNull();
    expect(() => createBookingChangeProvider({ BOOKING_PROVIDER: 'duffel' })).toThrow(/DUFFEL/);
  });
});
