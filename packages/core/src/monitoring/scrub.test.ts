import { describe, expect, it } from 'vitest';
import { scrubEvent, scrubText } from './scrub';

describe('scrubText', () => {
  it('removes e-mails, long numbers and secret query params', () => {
    expect(scrubText('user ali@example.com failed')).toBe('user [email] failed');
    expect(scrubText('chat 123456789 blocked')).toBe('chat [number] blocked');
    expect(scrubText('/auth/callback?code=abc123&next=/az')).toBe(
      '/auth/callback?code=[redacted]&next=/az',
    );
    expect(scrubText('price 1250 AZN')).toBe('price 1250 AZN');
  });
});

describe('scrubEvent', () => {
  it('keeps only safe parts of an event', () => {
    const e = scrubEvent({
      message: 'Unique constraint on ali@example.com',
      user: { id: 'u1', email: 'ali@example.com', ip_address: '1.2.3.4' },
      request: {
        url: 'https://app.test/az/profile?token=xyz',
        query_string: 'token=xyz',
        cookies: { sb: 'session' },
        data: { email: 'ali@example.com' },
        headers: {
          cookie: 'sb=1',
          authorization: 'Bearer x',
          'user-agent': 'UA',
          referer: 'https://x.test/?code=1',
        },
      },
      exception: { values: [{ value: 'Telegram chat 987654321 not found' }] },
      breadcrumbs: [{ message: 'fetch ali@example.com', data: { url: 'secret' } }],
      extra: { body: 'x' },
    });
    expect(e.message).toBe('Unique constraint on [email]');
    expect(e.user).toEqual({ id: 'u1' });
    expect(e.request).toEqual({
      url: 'https://app.test/az/profile',
      headers: { 'user-agent': 'UA', referer: 'https://x.test/' },
    });
    expect(e.exception?.values?.[0]?.value).toBe('Telegram chat [number] not found');
    expect(e.breadcrumbs).toEqual([{ message: 'fetch [email]' }]);
    expect(e.extra).toBeUndefined();
  });
});
